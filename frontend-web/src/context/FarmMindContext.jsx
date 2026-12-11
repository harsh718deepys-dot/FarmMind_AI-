import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { CROP_DURATIONS_DAYS, DISEASE_LIBRARY, KNOWLEDGE_BASE, TRANSLATIONS } from '../data/farmData';
import { translateStaticPhrase } from '../data/translations';
import { speakWithSarvamOrFallback, startSpeechRecognition, translateWithSarvam, isSarvamConfigured } from '../services/sarvamService';
import { formatLocationString } from '../services/weatherService';
import { apiRequest, getStoredToken, setStoredToken } from '../services/apiClient';
import {
  isFirebaseConfigured,
  firebaseSignUp,
  firebaseSignIn,
  firebaseSignOut,
  getActiveFirebaseIdToken,
  pushStateToFirestore,
  pullStateFromFirestore,
} from '../services/firebaseService';

const FarmMindContext = createContext(null);
const STORAGE_KEY = 'farmmind_modular_state_v2';
const CURRENT_SCHEMA_VERSION = 4;

const enqueueSyncOp = (prev, type, recordId, summary, payload = {}) => {
  const ownerId = prev.currentUser?.id || 'anonymous';
  const dedupeKey = `${ownerId}:${type}:${recordId}`;
  const queue = Array.isArray(prev.syncQueue) ? prev.syncQueue : [];
  const existingIdx = queue.findIndex((op) => op.dedupeKey === dedupeKey && op.status === 'pending');

  if (existingIdx >= 0) {
    const updated = [...queue];
    updated[existingIdx] = {
      ...updated[existingIdx],
      summary,
      payload,
      updatedAt: new Date().toISOString(),
    };
    return updated;
  }

  return [
    ...queue,
    {
      id: `op-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      dedupeKey,
      ownerId,
      type,
      recordId,
      summary,
      payload,
      createdAt: new Date().toISOString(),
      retryCount: 0,
      status: 'pending',
      error: null,
    },
  ];
};

// Non-cryptographic demo digest only — production auth MUST use server-side Argon2id/bcrypt
const hashSecret = (str) => {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `h_${(h >>> 0).toString(16)}`;
};

const createEmptyCrop = (id, name, variety, sowingDate, area) => ({
  id,
  name,
  variety: variety || '',
  sowingDate,
  area,
  healthScore: null, // "Not assessed" until a real scan is recorded
  nextIrrigation: null,
  nextFertilizer: null,
  scans: [],
  treatments: [],
  chatHistory: [
    {
      sender: 'ai',
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      text: `Assistant ready for ${name}${variety ? ` (${variety})` : ''}. Ask about growth, irrigation, fertilizer, weather side-effects, or diseases.`,
      tag: `${name} Context`,
    },
  ],
});

const DEFAULT_STATE = {
  schemaVersion: CURRENT_SCHEMA_VERSION,
  language: 'en',
  users: [
    {
      id: 'user-demo',
      username: 'ramesh',
      fullName: 'Ramesh Patil',
      age: '42',
      mobile: '9822011223',
      village: 'Baramati, Pune',
      location: { state: 'Maharashtra', district: 'Pune', taluka: 'Baramati', village: 'Baramati' },
      passwordHash: hashSecret('123'),
    },
  ],
  currentUser: null, // Unauthenticated by default until login
  authToken: '',
  farms: [
    {
      id: 'farm-1',
      ownerId: 'user-demo',
      name: 'Shivar Plot 1',
      area: '3.5 Acres',
      soilType: 'Black Cotton Soil',
      soilPH: 6.8,
      village: 'Baramati, Pune',
      location: { state: 'Maharashtra', district: 'Pune', taluka: 'Baramati', village: 'Baramati' },
      nitrogen: 'Medium (240 kg/ha)',
      phosphorus: 'Optimal (22 kg/ha)',
      potassium: 'High (290 kg/ha)',
      crops: [
        createEmptyCrop('crop-1', 'Cotton', 'BG-II Hybrid', '2026-09-15', '2.0 Acres'),
        createEmptyCrop('crop-2', 'Maize', 'Bio-9544', '2026-10-05', '1.5 Acres'),
      ],
    },
  ],
  activeFarmId: null,
  reminders: [
    { id: 'rem-1', ownerId: 'user-demo', title: 'Morning Leaf Scan (Day 10 Check)', category: 'Monitoring', due: 'Today, 7:30 AM', done: false },
    { id: 'rem-2', ownerId: 'user-demo', title: 'Skip Irrigation (Rain Forecast 65%)', category: 'Irrigation', due: 'Today', done: false },
  ],
  communityPosts: [
    { id: 'p1', author: 'Suresh Jadhav (Satara)', crop: 'Cotton', text: 'Used Neemastra @ 30 ml/L early morning — aphids reduced within 3 days without chemical spray.', time: '2h ago', replies: 4 },
    { id: 'p2', author: 'Anita Shinde (Kolhapur)', crop: 'Rice', text: 'Heavy humidity this week. Checking lower paddy leaves for Rice Blast spindle spots.', time: '5h ago', replies: 7 },
  ],
  syncQueue: [],
  assistantThreads: [],
  activeAssistantThreadId: null,
  sync: {
    lastSynced: null,
    lastAttempted: null,
    backendConnected: false,
    isSyncing: false,
    firebaseUid: '',
    firebaseEmail: '',
    cloudStatus: '',
  },
};

function migrateState(rawState) {
  if (!rawState || typeof rawState !== 'object') return DEFAULT_STATE;
  const fallbackOwner = rawState.currentUser?.id || 'user-demo';
  const migratedFarms = Array.isArray(rawState.farms)
    ? rawState.farms.map((f) => ({
        ...f,
        ownerId: f.ownerId || fallbackOwner,
        crops: Array.isArray(f.crops)
          ? f.crops.map((c) => ({
              ...c,
              scans: Array.isArray(c.scans) ? c.scans : [],
              treatments: Array.isArray(c.treatments) ? c.treatments : [],
              chatHistory: Array.isArray(c.chatHistory) ? c.chatHistory : [],
              healthScore: c.scans && c.scans.length > 0 ? c.healthScore : null,
            }))
          : [],
      }))
    : DEFAULT_STATE.farms;

  const migratedReminders = Array.isArray(rawState.reminders)
    ? rawState.reminders.map((r) => ({ ...r, ownerId: r.ownerId || fallbackOwner }))
    : DEFAULT_STATE.reminders;

  return {
    ...DEFAULT_STATE,
    ...rawState,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    farms: migratedFarms,
    reminders: migratedReminders,
    assistantThreads: Array.isArray(rawState.assistantThreads) ? rawState.assistantThreads : [],
    activeAssistantThreadId: rawState.activeAssistantThreadId || null,
    syncQueue: Array.isArray(rawState.syncQueue) ? rawState.syncQueue : [],
    sync: {
      ...DEFAULT_STATE.sync,
      ...(rawState.sync || {}),
      isSyncing: false,
    },
  };
}

export const FarmMindProvider = ({ children }) => {
  const computeOnlineStatus = () => {
    const navOnline = typeof navigator === 'undefined' ? true : navigator.onLine !== false;
    const androidOnline =
      typeof window !== 'undefined' && typeof window.FarmMindAndroid?.isNetworkOnline === 'function'
        ? Boolean(window.FarmMindAndroid.isNetworkOnline())
        : true;
    return navOnline && androidOnline;
  };

  const [isOnline, setIsOnline] = useState(computeOnlineStatus);

  const [state, setState] = useState(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = migrateState(JSON.parse(raw));
        if (parsed.authToken && !getStoredToken()) setStoredToken(parsed.authToken);
        if (parsed.currentUser) return parsed;
      }
      if (typeof window !== 'undefined' && window.FarmMindAndroid?.loadSessionJson) {
        const nativeRaw = window.FarmMindAndroid.loadSessionJson();
        if (nativeRaw) {
          const parsedNative = migrateState(JSON.parse(nativeRaw));
          if (parsedNative.authToken) setStoredToken(parsedNative.authToken);
          return parsedNative;
        }
      }
      return raw ? migrateState(JSON.parse(raw)) : DEFAULT_STATE;
    } catch {
      return DEFAULT_STATE;
    }
  });

  useEffect(() => {
    const refreshConnectivity = () => setIsOnline(computeOnlineStatus());
    const handleNativeConnectivity = (e) => {
      if (typeof e?.detail?.online === 'boolean') {
        const navOnline = typeof navigator === 'undefined' ? true : navigator.onLine !== false;
        setIsOnline(e.detail.online && navOnline);
      } else {
        refreshConnectivity();
      }
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') refreshConnectivity();
    };
    window.addEventListener('online', refreshConnectivity);
    window.addEventListener('offline', refreshConnectivity);
    window.addEventListener('farmmind:connectivity', handleNativeConnectivity);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('online', refreshConnectivity);
      window.removeEventListener('offline', refreshConnectivity);
      window.removeEventListener('farmmind:connectivity', handleNativeConnectivity);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  const latestSerializedRef = useRef('');

  const persistSnapshotNow = (targetState) => {
    try {
      const token = targetState.authToken || getStoredToken() || '';
      const serialized = JSON.stringify(
        token && targetState.authToken !== token ? { ...targetState, authToken: token } : targetState
      );
      latestSerializedRef.current = serialized;
      localStorage.setItem(STORAGE_KEY, serialized);
      if (typeof window !== 'undefined' && window.FarmMindAndroid?.saveSessionJson) {
        window.FarmMindAndroid.saveSessionJson(serialized);
      }
    } catch {
      // Ignore quota errors
    }
  };



  useEffect(() => {
    persistSnapshotNow(state);
  }, [state]);

  useEffect(() => {
    const flushOnBackground = () => {
      const raw = latestSerializedRef.current;
      if (!raw) return;
      try {
        localStorage.setItem(STORAGE_KEY, raw);
        if (typeof window !== 'undefined' && window.FarmMindAndroid?.saveSessionJson) {
          window.FarmMindAndroid.saveSessionJson(raw);
        }
      } catch {
        // Ignore flush errors
      }
    };
    window.addEventListener('pagehide', flushOnBackground);
    window.addEventListener('beforeunload', flushOnBackground);
    return () => {
      window.removeEventListener('pagehide', flushOnBackground);
      window.removeEventListener('beforeunload', flushOnBackground);
    };
  }, []);

  const t = (key) => TRANSLATIONS[state.language]?.[key] || TRANSLATIONS.en[key] || key;
  const setLanguage = (language) => setState((prev) => ({ ...prev, language }));

  // Hydrate unified farmer data from FastAPI /sync/pull + Cloud Firestore without wiping local progress
  const applyRemoteSnapshot = (remotePull, cloudSnapshot, safeUser, fbMeta = {}, extraStatePatch = {}) => {
    const pullFarms = Array.isArray(remotePull?.farms) ? remotePull.farms : null;
    const cloudFarms = Array.isArray(cloudSnapshot?.farms) ? cloudSnapshot.farms : null;
    const chosenFarms = pullFarms && pullFarms.length > 0 ? pullFarms : (cloudFarms || pullFarms);
    const chosenReminders = Array.isArray(remotePull?.reminders)
      ? remotePull.reminders
      : (Array.isArray(cloudSnapshot?.reminders) ? cloudSnapshot.reminders : null);
    const chosenPosts = Array.isArray(remotePull?.communityPosts) && remotePull.communityPosts.length > 0
      ? remotePull.communityPosts
      : null;
    const remoteAssistantThreads = Array.isArray(remotePull?.assistantThreads)
      ? remotePull.assistantThreads
      : (Array.isArray(cloudSnapshot?.assistantThreads) ? cloudSnapshot.assistantThreads : []);
    const canonicalUser = remotePull?.user?.id ? remotePull.user : safeUser;

    setState((prev) => {
      const mergedFarms = chosenFarms
        ? (() => {
            const otherFarms = prev.farms.filter((f) => f.ownerId !== canonicalUser.id);
            const prevUserFarms = prev.farms.filter((f) => f.ownerId === canonicalUser.id);
            const pendingDeleteCropIds = new Set(
              (prev.syncQueue || [])
                .filter((op) => op.ownerId === canonicalUser.id && op.type === 'DELETE_CROP')
                .map((op) => op.recordId)
            );
            const pendingCreateCropIds = new Set(
              (prev.syncQueue || [])
                .filter((op) => op.ownerId === canonicalUser.id && op.type === 'CREATE_CROP' && op.status !== 'synced')
                .map((op) => op.recordId)
            );
            const remoteFarmIds = new Set(chosenFarms.map((bf) => bf.id));

            const mappedRemoteFarms = chosenFarms.map((bf) => {
              const prevFarm = prevUserFarms.find((pf) => pf.id === bf.id);
              const remoteCrops = (bf.crops || []).filter((c) => !pendingDeleteCropIds.has(c.id));
              const remoteCropIds = new Set(remoteCrops.map((c) => c.id));
              const localUnsyncedCrops = (prevFarm?.crops || []).filter(
                (pc) =>
                  !remoteCropIds.has(pc.id) &&
                  !pendingDeleteCropIds.has(pc.id) &&
                  (!pc._synced || pendingCreateCropIds.has(pc.id))
              );
              const mergedCrops = [...remoteCrops.map((c) => ({ ...c, _synced: true })), ...localUnsyncedCrops].map((c) => {
                const prevCrop = (prevFarm?.crops || []).find((pc) => pc.id === c.id);
                const scans = (c.scans?.length || 0) >= (prevCrop?.scans?.length || 0) ? (c.scans || []) : (prevCrop?.scans || []);
                const treatments =
                  (c.treatments?.length || 0) >= (prevCrop?.treatments?.length || 0)
                    ? (c.treatments || [])
                    : (prevCrop?.treatments || []);
                const chatHistory =
                  (prevCrop?.chatHistory?.length || 0) >= (c.chatHistory?.length || 0)
                    ? (prevCrop?.chatHistory || [])
                    : (c.chatHistory || []);
                return {
                  ...prevCrop,
                  ...c,
                  sowingDate: c.sowingDate || prevCrop?.sowingDate || '',
                  healthScore: c.healthScore ?? prevCrop?.healthScore ?? null,
                  scans,
                  treatments,
                  chatHistory:
                    chatHistory.length > 0
                      ? chatHistory
                      : [
                          {
                            sender: 'ai',
                            time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                            text: `Assistant ready for ${c.name}. Ask about growth, weather, or diseases.`,
                            tag: `${c.name} Context`,
                          },
                        ],
                };
              });
              return {
                ...prevFarm,
                ...bf,
                _synced: true,
                ownerId: canonicalUser.id,
                crops: mergedCrops,
              };
            });

            const localOnlyFarms = prevUserFarms.filter((pf) => !remoteFarmIds.has(pf.id) && !pf._synced);
            return [...otherFarms, ...mappedRemoteFarms, ...localOnlyFarms];
          })()
        : prev.farms;

      const ownedFarms = mergedFarms.filter((f) => f.ownerId === canonicalUser.id);
      const nextActiveFarm = ownedFarms.some((f) => f.id === prev.activeFarmId)
        ? prev.activeFarmId
        : (ownedFarms[0]?.id || null);

      const otherThreads = (prev.assistantThreads || []).filter((th) => th.ownerId !== canonicalUser.id);
      const localThreads = (prev.assistantThreads || []).filter((th) => th.ownerId === canonicalUser.id);
      const threadMap = new Map();
      for (const th of localThreads) {
        threadMap.set(th.id, th);
      }
      for (const rth of remoteAssistantThreads) {
        const mapped = { ...rth, ownerId: canonicalUser.id, _synced: true };
        const cur = threadMap.get(rth.id);
        if (
          !cur ||
          (mapped.messages?.length || 0) > (cur.messages?.length || 0) ||
          ((mapped.messages?.length || 0) === (cur.messages?.length || 0) &&
            String(mapped.updatedAt || '') >= String(cur.updatedAt || ''))
        ) {
          threadMap.set(rth.id, mapped);
        }
      }
      const mergedAssistantThreads = [...otherThreads, ...Array.from(threadMap.values())];
      const nextActiveThread =
        prev.activeAssistantThreadId && mergedAssistantThreads.some((tItem) => tItem.id === prev.activeAssistantThreadId)
          ? prev.activeAssistantThreadId
          : (Array.from(threadMap.values()).sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))[0]?.id || null);

      return {
        ...prev,
        ...extraStatePatch,
        currentUser: canonicalUser,
        farms: mergedFarms,
        activeFarmId: nextActiveFarm,
        assistantThreads: mergedAssistantThreads,
        activeAssistantThreadId: nextActiveThread,
        reminders: chosenReminders
          ? [
              ...prev.reminders.filter((r) => r.ownerId !== canonicalUser.id),
              ...chosenReminders.map((tItem) => ({ ...tItem, ownerId: canonicalUser.id })),
            ]
          : prev.reminders,
        communityPosts: chosenPosts || prev.communityPosts,
        sync: {
          ...prev.sync,
          backendConnected: remotePull?.confirmed === true || prev.sync?.backendConnected || false,
          firebaseUid: fbMeta.uid || prev.sync?.firebaseUid || canonicalUser.firebaseUid || '',
          firebaseEmail: fbMeta.email || prev.sync?.firebaseEmail || '',
          cloudStatus: fbMeta.cloudStatus || prev.sync?.cloudStatus || '',
        },
      };
    });
  };

  // Auth Actions (Firebase Auth + Backend Argon2id/PyJWT verification, with offline fallback)
  const registerUser = async ({ fullName, username, age, mobile, stateName, district, taluka, village, latitude, longitude, password, preferredLanguage }) => {
    const cleanUsername = username.trim();
    const location = {
      state: (stateName || '').trim(),
      district: (district || '').trim(),
      taluka: (taluka || '').trim(),
      village: (village || '').trim(),
      latitude: latitude ?? null,
      longitude: longitude ?? null,
    };
    const formattedVillage = formatLocationString(location);

    let fbMeta = null;
    if (isFirebaseConfigured()) {
      try {
        fbMeta = await firebaseSignUp(cleanUsername, password, fullName.trim());
      } catch (fbErr) {
        const code = String(fbErr?.code || '');
        if (code.includes('email-already-in-use')) {
          return { ok: false, error: 'Username already registered in Firebase. Please login.' };
        }
      }
    }

    try {
      const data = fbMeta?.idToken
        ? await apiRequest('/api/v1/auth/firebase-session', {
            method: 'POST',
            body: JSON.stringify({
              idToken: fbMeta.idToken,
              fullName: fullName.trim(),
              username: cleanUsername,
              age: String(age || ''),
              mobile: (mobile || '').trim(),
              password,
              preferredLanguage: preferredLanguage || state.language || 'en',
              stateName: location.state,
              district: location.district,
              taluka: location.taluka,
              village: location.village,
              latitude: location.latitude,
              longitude: location.longitude,
              isRegister: true,
            }),
          })
        : await apiRequest('/api/v1/auth/register', {
            method: 'POST',
            body: JSON.stringify({
              fullName: fullName.trim(),
              username: cleanUsername,
              age: String(age || ''),
              mobile: (mobile || '').trim(),
              password,
              preferredLanguage: preferredLanguage || state.language || 'en',
              stateName: location.state,
              district: location.district,
              taluka: location.taluka,
              village: location.village,
              latitude: location.latitude,
              longitude: location.longitude,
            }),
          });
      if (data?.token) setStoredToken(data.token);
      const serverUser = { ...data.user, passwordHash: hashSecret(password) };
      if (fbMeta?.uid) {
        pushStateToFirestore(fbMeta.uid, { user: serverUser, farms: [], reminders: [] }, fbMeta.idToken).catch(() => {});
      }
      setState((prev) => ({
        ...prev,
        authToken: data?.token || prev.authToken || '',
        language: preferredLanguage || prev.language,
        users: [...prev.users.filter((u) => u.username.toLowerCase() !== cleanUsername.toLowerCase()), serverUser],
        sync: {
          ...prev.sync,
          backendConnected: true,
          firebaseUid: fbMeta?.uid || serverUser.firebaseUid || '',
          firebaseEmail: fbMeta?.email || '',
        },
      }));
      return { ok: true };
    } catch (err) {
      if (err?.status === 409) {
        return { ok: false, error: err.message || 'Username already exists.' };
      }
      const exists = state.users.some((u) => u.username.toLowerCase() === cleanUsername.toLowerCase());
      if (exists) return { ok: false, error: 'Username already exists.' };
      const newUser = {
        id: fbMeta?.uid ? `fb-${fbMeta.uid.slice(0, 20)}` : `user-${Date.now()}`,
        username: cleanUsername,
        firebaseUid: fbMeta?.uid || '',
        fullName: fullName.trim(),
        age,
        mobile,
        village: formattedVillage,
        location,
        passwordHash: hashSecret(password),
      };
      setState((prev) => ({
        ...prev,
        language: preferredLanguage || prev.language,
        users: [...prev.users, newUser],
        syncQueue: enqueueSyncOp(prev, 'REGISTER_USER', newUser.id, `Register user: ${newUser.username}`, { village: formattedVillage }),
      }));
      return { ok: true };
    }
  };



  const loginUser = async (username, password) => {
    const cleanUsername = username.trim();
    const digest = hashSecret(password);

    let fbMeta = null;
    let fbInvalidCreds = false;
    if (isFirebaseConfigured()) {
      try {
        fbMeta = await firebaseSignIn(cleanUsername, password);
      } catch (fbErr) {
        const code = String(fbErr?.code || '');
        if (code.includes('invalid-credential') || code.includes('user-not-found') || code.includes('wrong-password')) {
          fbInvalidCreds = true;
        }
      }
    }

    try {
      let data = null;
      if (fbMeta?.idToken) {
        data = await apiRequest('/api/v1/auth/firebase-session', {
          method: 'POST',
          body: JSON.stringify({
            idToken: fbMeta.idToken,
            username: cleanUsername,
            password,
            isRegister: false,
          }),
        });
      } else {
        data = await apiRequest('/api/v1/auth/login', {
          method: 'POST',
          body: JSON.stringify({ username: cleanUsername, password }),
        });
        // Auto-link existing backend account into Firebase Auth transparently
        if (isFirebaseConfigured() && fbInvalidCreds) {
          try {
            fbMeta = await firebaseSignUp(cleanUsername, password, data.user?.fullName || cleanUsername);
            if (fbMeta?.idToken) {
              const linked = await apiRequest('/api/v1/auth/firebase-session', {
                method: 'POST',
                body: JSON.stringify({
                  idToken: fbMeta.idToken,
                  username: cleanUsername,
                  password,
                  isRegister: false,
                }),
              });
              if (linked?.token) data = linked;
            }
          } catch {
            // Proceed cleanly with backend login even if auto-provision fails
          }
        }
      }

      if (data?.token) setStoredToken(data.token);
      const safeUser = data.user;

      const [pullRes, cloudRes] = await Promise.all([
        apiRequest('/api/v1/sync/pull').catch(() => null),
        fbMeta?.uid ? pullStateFromFirestore(fbMeta.uid, fbMeta.idToken).catch(() => null) : Promise.resolve(null),
      ]);

      applyRemoteSnapshot(
        pullRes,
        cloudRes,
        safeUser,
        {
          uid: fbMeta?.uid || safeUser.firebaseUid || '',
          email: fbMeta?.email || '',
          cloudStatus: cloudRes ? 'Firestore Synced' : (fbMeta?.uid ? 'Firebase Auth + Server Sync' : ''),
        },
        { authToken: data?.token || '' }
      );
      return { ok: true };
    } catch (err) {
      // Cloud-only Firestore recovery if Firebase Auth succeeded while local backend is offline
      if (fbMeta?.uid) {
        const cloudRes = await pullStateFromFirestore(fbMeta.uid, fbMeta.idToken).catch(() => null);
        if (cloudRes?.user) {
          applyRemoteSnapshot(null, cloudRes, cloudRes.user, {
            uid: fbMeta.uid,
            email: fbMeta.email || '',
            cloudStatus: 'Firestore Cloud Mode',
          });
          return { ok: true };
        }
      }

      const localMatch = state.users.find(
        (u) => u.username.toLowerCase() === cleanUsername.toLowerCase() && (u.passwordHash === digest || u.password === password)
      );
      if ((err?.status === 401 || fbInvalidCreds) && !localMatch) {
        return { ok: false, error: err?.message || 'Invalid username or password.' };
      }
      if (!localMatch) return { ok: false, error: 'Invalid username or password.' };

      const safeUser = {
        id: localMatch.id,
        username: localMatch.username,
        firebaseUid: fbMeta?.uid || localMatch.firebaseUid || '',
        fullName: localMatch.fullName,
        age: localMatch.age,
        mobile: localMatch.mobile,
        village: localMatch.village,
        location: localMatch.location || { state: '', district: '', taluka: '', village: localMatch.village || '' },
      };
      setState((prev) => {
        const ownedFarms = prev.farms.filter((f) => f.ownerId === localMatch.id);
        return {
          ...prev,
          currentUser: safeUser,
          activeFarmId: ownedFarms[0]?.id || null,
        };
      });
      return { ok: true };
    }
  };



  const logoutUser = () => {
    setStoredToken('');
    firebaseSignOut();
    apiRequest('/api/v1/auth/logout', { method: 'POST' }).catch(() => {});
    setState((prev) => ({
      ...prev,
      currentUser: null,
      authToken: '',
      activeFarmId: null,
      sync: { ...prev.sync, firebaseUid: '', firebaseEmail: '', cloudStatus: '' },
    }));
  };

  // Per-user isolated farms & reminders
  const userFarms = state.currentUser ? state.farms.filter((f) => f.ownerId === state.currentUser.id) : [];
  const activeFarm = userFarms.find((f) => f.id === state.activeFarmId) || userFarms[0] || null;
  const activeCrop = activeFarm?.crops?.[0] || {
    id: 'none',
    name: 'Cotton',
    variety: '',
    sowingDate: null,
    area: '',
    healthScore: null,
    scans: [],
    treatments: [],
    chatHistory: [],
  };
  const userReminders = state.currentUser
    ? state.reminders.filter((r) => r.ownerId === state.currentUser.id)
    : [];

  const setActiveFarm = (farmId) => {
    if (!userFarms.some((f) => f.id === farmId)) return;
    setState((prev) => ({ ...prev, activeFarmId: farmId }));
  };

  const updateUserLocation = (locationPatch) => {
    if (!state.currentUser) return;
    const nextLocation = {
      state: (locationPatch.state || '').trim(),
      district: (locationPatch.district || '').trim(),
      taluka: (locationPatch.taluka || '').trim(),
      village: (locationPatch.village || '').trim(),
      latitude: locationPatch.latitude ?? null,
      longitude: locationPatch.longitude ?? null,
    };
    const formatted = formatLocationString(nextLocation);
    setState((prev) => ({
      ...prev,
      currentUser: { ...prev.currentUser, village: formatted, location: nextLocation },
      users: prev.users.map((u) =>
        u.id === prev.currentUser.id ? { ...u, village: formatted, location: nextLocation } : u
      ),
      farms: prev.farms.map((f) =>
        f.id === (activeFarm?.id || prev.activeFarmId) && f.ownerId === prev.currentUser.id
          ? { ...f, village: formatted, location: nextLocation }
          : f
      ),
      syncQueue: enqueueSyncOp(prev, 'UPDATE_LOCATION', prev.currentUser.id, `Update location: ${formatted}`, nextLocation),
    }));
  };

  const addFarm = ({ name, area, soilType, soilPH = 6.8, village, location }) => {
    if (!state.currentUser) return null;
    const resolvedLocation = location || state.currentUser.location || { state: '', district: '', taluka: '', village: village || '' };
    const formattedVillage = village || formatLocationString(resolvedLocation) || '';
    const newFarm = {
      id: `farm-${Date.now()}`,
      ownerId: state.currentUser.id,
      name: name.trim(),
      area,
      soilType,
      soilPH: Number(soilPH) || 6.8,
      village: formattedVillage,
      location: resolvedLocation,
      nitrogen: 'Not tested',
      phosphorus: 'Not tested',
      potassium: 'Not tested',
      crops: [],
    };
    setState((prev) => ({
      ...prev,
      farms: [...prev.farms, newFarm],
      activeFarmId: newFarm.id,
      syncQueue: enqueueSyncOp(prev, 'CREATE_FARM', newFarm.id, `Create farm: ${newFarm.name}`, newFarm),
    }));
    return newFarm;
  };

  const updateProfile = (patch) =>
    setState((prev) => {
      const targetId = activeFarm?.id || prev.activeFarmId;
      return {
        ...prev,
        farms: prev.farms.map((f) =>
          f.id === targetId && f.ownerId === prev.currentUser?.id ? { ...f, ...patch } : f
        ),
        syncQueue: enqueueSyncOp(prev, 'UPDATE_FARM', targetId, 'Update farm details', patch),
      };
    });

  const addCropToFarm = ({ name, variety, sowingDate, area }) => {
    if (!activeFarm) return null;
    const newCrop = {
      ...createEmptyCrop(`crop-${Date.now()}`, name, variety, sowingDate, area),
      farmId: activeFarm.id,
      _synced: false,
    };
    setState((prev) => ({
      ...prev,
      farms: prev.farms.map((f) =>
        f.id === activeFarm.id && f.ownerId === prev.currentUser?.id
          ? { ...f, crops: [...f.crops, newCrop] }
          : f
      ),
      syncQueue: enqueueSyncOp(prev, 'CREATE_CROP', newCrop.id, `Add crop: ${newCrop.name}`, newCrop),
    }));
    return newCrop;
  };

  const updateCrop = (cropId, patch) => {
    if (!state.currentUser) return false;
    setState((prev) => ({
      ...prev,
      farms: prev.farms.map((f) =>
        f.ownerId !== prev.currentUser?.id
          ? f
          : {
              ...f,
              crops: f.crops.map((c) => (c.id === cropId ? { ...c, ...patch } : c)),
            }
      ),
      syncQueue: enqueueSyncOp(prev, 'UPDATE_CROP', cropId, `Update crop: ${patch.name || cropId}`, patch),
    }));
    return true;
  };

  const deleteCrop = (cropId) => {
    if (!state.currentUser) return false;
    setState((prev) => ({
      ...prev,
      farms: prev.farms.map((f) =>
        f.ownerId !== prev.currentUser?.id
          ? f
          : {
              ...f,
              crops: f.crops.filter((c) => c.id !== cropId),
            }
      ),
      syncQueue: enqueueSyncOp(prev, 'DELETE_CROP', cropId, `Delete crop: ${cropId}`, { cropId }),
    }));
    return true;
  };

  const getCropById = (cropId) => {
    for (const farm of userFarms) {
      const found = farm.crops.find((c) => c.id === cropId);
      if (found) return { farm, crop: found };
    }
    return { farm: activeFarm, crop: activeCrop };
  };

  const addCropScanAndTreatment = (cropId, scan, treatment) =>
    setState((prev) => {
      const resolvedCropId = cropId || activeCrop.id;
      const scanId = `scan-${Date.now()}`;
      const nextHealth = Math.max(25, Math.min(98, 100 - Math.round(scan.severity * 0.85)));
      return {
        ...prev,
        farms: prev.farms.map((farm) =>
          farm.ownerId !== prev.currentUser?.id
            ? farm
            : {
                ...farm,
                crops: farm.crops.map((c) =>
                  c.id === cropId || (!cropId && c.id === activeCrop.id)
                    ? {
                        ...c,
                        healthScore: nextHealth,
                        scans: [{ ...scan, id: scanId, healthScore: nextHealth }, ...c.scans],
                        treatments: treatment ? [{ ...treatment, id: `tr-${Date.now()}` }, ...c.treatments] : c.treatments,
                      }
                    : c
                ),
              }
        ),
        syncQueue: enqueueSyncOp(prev, 'LOG_SCAN', scanId, `Scan ${scan.crop}: ${scan.disease}`, {
          ...scan,
          id: scanId,
          cropId: resolvedCropId,
        }),
      };
    });

  const addCropChatMessage = (cropId, msg) =>
    setState((prev) => ({
      ...prev,
      farms: prev.farms.map((farm) =>
        farm.ownerId !== prev.currentUser?.id
          ? farm
          : {
              ...farm,
              crops: farm.crops.map((c) =>
                c.id === cropId ? { ...c, chatHistory: [...(c.chatHistory || []), msg] } : c
              ),
            }
      ),
    }));

  const resetCropChat = (cropId, cropName, variety) =>
    setState((prev) => ({
      ...prev,
      farms: prev.farms.map((farm) =>
        farm.ownerId !== prev.currentUser?.id
          ? farm
          : {
              ...farm,
              crops: farm.crops.map((c) =>
                c.id === cropId
                  ? {
                      ...c,
                      chatHistory: [
                        {
                          sender: 'ai',
                          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                          text: `New session started for ${cropName}${variety ? ` (${variety})` : ''}. Ask about growth, irrigation, fertilizer, weather side-effects, or diseases.`,
                          tag: `${cropName} Context`,
                        },
                      ],
                    }
                  : c
              ),
            }
      ),
    }));

  const logCropActivity = (cropId, kind, product, target = 'Routine Care') =>
    setState((prev) => {
      const actId = `tr-${Date.now()}`;
      return {
        ...prev,
        farms: prev.farms.map((farm) =>
          farm.ownerId !== prev.currentUser?.id
            ? farm
            : {
                ...farm,
                crops: farm.crops.map((c) =>
                  c.id === cropId
                    ? {
                        ...c,
                        treatments: [
                          {
                            id: actId,
                            date: new Date().toISOString().slice(0, 10),
                            crop: c.name,
                            target,
                            product,
                            kind,
                            status: 'Applied',
                          },
                          ...(c.treatments || []),
                        ],
                      }
                    : c
                ),
              }
        ),
        syncQueue: enqueueSyncOp(prev, 'LOG_ACTIVITY', actId, `${kind}: ${product}`, { cropId, kind, product, target }),
      };
    });

  const toggleReminder = (id) =>
    setState((prev) => ({
      ...prev,
      reminders: prev.reminders.map((r) => (r.id === id ? { ...r, done: !r.done } : r)),
      syncQueue: enqueueSyncOp(prev, 'TOGGLE_REMINDER', id, `Toggle reminder ${id}`, { id }),
    }));

  const addReminder = (title, category = 'Monitoring', due = 'Tomorrow') => {
    if (!state.currentUser) return;
    const remId = `rem-${Date.now()}`;
    const rem = { id: remId, ownerId: state.currentUser.id, title, category, due, done: false };
    setState((prev) => ({
      ...prev,
      reminders: [rem, ...prev.reminders],
      syncQueue: enqueueSyncOp(prev, 'ADD_REMINDER', remId, `Add task: ${title}`, rem),
    }));
  };

  const addCommunityPost = (text, crop) => {
    const post = {
      id: `p-${Date.now()}`,
      author: `${state.currentUser?.fullName || 'Farmer'} (${state.currentUser?.village || 'India'})`,
      crop,
      text,
      time: 'Just now',
      replies: 0,
    };
    setState((prev) => ({
      ...prev,
      communityPosts: [post, ...prev.communityPosts],
      syncQueue: enqueueSyncOp(prev, 'CREATE_POST', post.id, `Community post (${crop})`, post),
    }));
  };

  const userSyncQueue = state.currentUser
    ? (state.syncQueue || []).filter((op) => op.ownerId === state.currentUser.id)
    : [];

  const syncSummary = {
    pendingCount: userSyncQueue.filter((op) => op.status === 'pending').length,
    failedCount: userSyncQueue.filter((op) => op.status === 'failed').length,
    syncedCount: userSyncQueue.filter((op) => op.status === 'synced').length,
    backendConnected: state.sync?.backendConnected || false,
    lastSynced: state.sync?.lastSynced || null,
    lastAttempted: state.sync?.lastAttempted || null,
    isSyncing: state.sync?.isSyncing || false,
    firebaseUid: state.sync?.firebaseUid || state.currentUser?.firebaseUid || '',
    firebaseEmail: state.sync?.firebaseEmail || '',
    cloudStatus: state.sync?.cloudStatus || '',
  };

  const syncNow = async () => {
    if (!state.currentUser) return;
    const queuedOps = userSyncQueue.filter((op) => op.status === 'pending' || op.status === 'failed');
    const existingKeys = new Set(queuedOps.map((op) => `${op.type}:${op.recordId}`));
    const autoRescueOps = [];
    for (const f of userFarms) {
      if (!f._synced && !existingKeys.has(`CREATE_FARM:${f.id}`)) {
        autoRescueOps.push({
          id: `rescue-farm-${f.id}`,
          type: 'CREATE_FARM',
          recordId: f.id,
          summary: `Sync farm: ${f.name}`,
          payload: f,
        });
      }
      for (const c of f.crops || []) {
        if (!c._synced && !existingKeys.has(`CREATE_CROP:${c.id}`)) {
          autoRescueOps.push({
            id: `rescue-crop-${c.id}`,
            type: 'CREATE_CROP',
            recordId: c.id,
            summary: `Sync crop: ${c.name}`,
            payload: { ...c, farmId: f.id },
          });
        }
      }
    }
    for (const th of (state.assistantThreads || []).filter((tItem) => tItem.ownerId === state.currentUser.id && !tItem._synced)) {
      if (!existingKeys.has(`SAVE_ASSISTANT_THREAD:${th.id}`)) {
        autoRescueOps.push({
          id: `rescue-chat-${th.id}`,
          type: 'SAVE_ASSISTANT_THREAD',
          recordId: th.id,
          summary: `Sync chat: ${th.title}`,
          payload: th,
        });
      }
    }
    const toPush = [...queuedOps, ...autoRescueOps];
    const attemptTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setState((prev) => ({ ...prev, sync: { ...prev.sync, isSyncing: true, lastAttempted: attemptTime } }));

    try {
      // Recover backend JWT seamlessly if user is signed into Firebase Auth
      const fbSession = await getActiveFirebaseIdToken().catch(() => null);
      if (fbSession?.idToken && !getStoredToken()) {
        try {
          const exchanged = await apiRequest('/api/v1/auth/firebase-session', {
            method: 'POST',
            body: JSON.stringify({ idToken: fbSession.idToken, username: state.currentUser.username }),
            timeoutMs: 4500,
          });
          if (exchanged?.token) setStoredToken(exchanged.token);
        } catch {
          // Continue with push/pull attempt
        }
      }

      const data = await apiRequest('/api/v1/sync/push', {
        method: 'POST',
        body: JSON.stringify({ userId: state.currentUser.id, operations: toPush }),
        timeoutMs: 4500,
      });
      if (!data || data.confirmed !== true) {
        throw new Error('Sync confirmation missing from backend');
      }

      const pullRes = await apiRequest('/api/v1/sync/pull', { timeoutMs: 6000 }).catch(() => null);
      const activeUid = fbSession?.uid || state.sync?.firebaseUid || state.currentUser?.firebaseUid || '';
      let cloudStatus = fbSession ? 'Firebase Auth + Server Sync' : '';
      if (activeUid) {
        const pushCloud = await pushStateToFirestore(
          activeUid,
          {
            user: pullRes?.user || state.currentUser,
            farms: pullRes?.farms || state.farms.filter((f) => f.ownerId === state.currentUser.id),
            reminders: pullRes?.reminders || state.reminders.filter((r) => r.ownerId === state.currentUser.id),
            assistantThreads: pullRes?.assistantThreads || (state.assistantThreads || []).filter((th) => th.ownerId === state.currentUser.id),
          },
          fbSession?.idToken || ''
        );
        if (pushCloud?.ok) cloudStatus = 'Firestore + Server Synced';
        else if (pushCloud?.status === 'firestore_not_initialized') cloudStatus = 'Firebase Auth + Server Sync';
      }

      const pushedIds = new Set(toPush.map((o) => o.id));
      if (pullRes?.confirmed) {
        applyRemoteSnapshot(
          pullRes,
          null,
          state.currentUser,
          { uid: activeUid, email: fbSession?.email || state.sync?.firebaseEmail || '', cloudStatus },
          {
            syncQueue: (state.syncQueue || []).map((op) =>
              pushedIds.has(op.id) ? { ...op, status: 'synced', error: null } : op
            ),
          }
        );
      }

      setState((prev) => ({
        ...prev,
        syncQueue: (prev.syncQueue || []).map((op) =>
          pushedIds.has(op.id) ? { ...op, status: 'synced', error: null } : op
        ),
        sync: {
          ...prev.sync,
          lastSynced: `Today ${attemptTime}`,
          lastAttempted: attemptTime,
          backendConnected: true,
          isSyncing: false,
          firebaseUid: activeUid,
          firebaseEmail: fbSession?.email || prev.sync?.firebaseEmail || '',
          cloudStatus: cloudStatus || prev.sync?.cloudStatus || '',
        },
      }));
    } catch {
      const failedIds = new Set(toPush.map((o) => o.id));
      setState((prev) => ({
        ...prev,
        syncQueue: (prev.syncQueue || []).map((op) =>
          failedIds.has(op.id)
            ? { ...op, status: 'failed', retryCount: (op.retryCount || 0) + 1, error: 'Backend sync endpoint not connected' }
            : op
        ),
        sync: { ...prev.sync, lastAttempted: attemptTime, backendConnected: false, isSyncing: false },
      }));
    }
  };

  // --- Persistent Saved FarmMind AI Assistant Multi-Thread Chat Actions ---
  const assistantOwnerKey = state.currentUser?.id || 'guest';
  const userAssistantThreads = (state.assistantThreads || [])
    .filter((th) => th.ownerId === assistantOwnerKey || (state.currentUser && th.ownerId === 'guest'))
    .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));

  const activeAssistantThread =
    userAssistantThreads.find((th) => th.id === state.activeAssistantThreadId) ||
    userAssistantThreads[0] ||
    null;

  const createAssistantThread = (cropName = activeCrop?.name || 'Cotton') => {
    const nowIso = new Date().toISOString();
    const newThread = {
      id: `assist-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      ownerId: assistantOwnerKey,
      cropName,
      title: 'New Chat',
      createdAt: nowIso,
      updatedAt: nowIso,
      _synced: false,
      messages: [],
    };
    setState((prev) => ({
      ...prev,
      assistantThreads: [newThread, ...(prev.assistantThreads || [])],
      activeAssistantThreadId: newThread.id,
    }));
    if (state.currentUser && isOnline) {
      apiRequest('/api/v1/chatbot/assistant/threads', {
        method: 'POST',
        body: JSON.stringify({ id: newThread.id, cropName, title: 'New Chat' }),
      }).catch(() => {});
    }
    return newThread;
  };

  const selectAssistantThread = (threadId) => {
    setState((prev) => ({ ...prev, activeAssistantThreadId: threadId }));
  };

  const deleteAssistantThread = (threadId) => {
    setState((prev) => {
      const remaining = (prev.assistantThreads || []).filter((th) => th.id !== threadId);
      const ownerRemaining = remaining
        .filter((th) => th.ownerId === assistantOwnerKey)
        .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
      return {
        ...prev,
        assistantThreads: remaining,
        activeAssistantThreadId:
          prev.activeAssistantThreadId === threadId ? (ownerRemaining[0]?.id || null) : prev.activeAssistantThreadId,
        syncQueue: prev.currentUser
          ? enqueueSyncOp(prev, 'DELETE_ASSISTANT_THREAD', threadId, 'Delete assistant chat', { threadId })
          : prev.syncQueue,
      };
    });
    if (state.currentUser && isOnline) {
      apiRequest(`/api/v1/chatbot/assistant/threads/${encodeURIComponent(threadId)}`, {
        method: 'DELETE',
      }).catch(() => {});
    }
  };

  const sendAssistantMessage = async ({ text, crop = null, weatherSummary = null, threadId = null }) => {
    const clean = String(text || '').trim();
    if (!clean) return null;

    const targetCropName = crop || activeCrop?.name || 'Cotton';
    const matchedCropObj = activeFarm?.crops?.find((c) => c.name === targetCropName) || activeCrop;
    const harvestInfo = matchedCropObj?.sowingDate ? getHarvestInfo(matchedCropObj) : null;
    const locStr = activeFarm?.village || state.currentUser?.village || '';
    const soilPH = activeFarm?.soilPH ?? null;

    const targetThreadObj =
      (threadId && userAssistantThreads.find((th) => th.id === threadId)) ||
      activeAssistantThread ||
      createAssistantThread(targetCropName);
    const resolvedThreadId = targetThreadObj.id;
    const nowIso = new Date().toISOString();
    const userMsg = {
      id: `amsg-u-${Date.now()}`,
      sender: 'user',
      text: clean,
      tag: '',
      createdAt: nowIso,
    };

    const nextTitle =
      !targetThreadObj.title || targetThreadObj.title === 'New Chat'
        ? (clean.replace(/\s+/g, ' ').slice(0, 56) + (clean.length > 56 ? '...' : ''))
        : targetThreadObj.title;

    // 1. Optimistically persist user question immediately so swipe-close never loses it
    setState((prev) => {
      const exists = (prev.assistantThreads || []).some((th) => th.id === resolvedThreadId);
      const baseList = exists
        ? prev.assistantThreads
        : [
            {
              id: resolvedThreadId,
              ownerId: assistantOwnerKey,
              cropName: targetCropName,
              title: nextTitle,
              createdAt: nowIso,
              updatedAt: nowIso,
              _synced: false,
              messages: [],
            },
            ...(prev.assistantThreads || []),
          ];
      return {
        ...prev,
        activeAssistantThreadId: resolvedThreadId,
        assistantThreads: baseList.map((th) =>
          th.id === resolvedThreadId
            ? {
                ...th,
                ownerId: th.ownerId === 'guest' && prev.currentUser ? prev.currentUser.id : th.ownerId,
                cropName: targetCropName,
                title: nextTitle,
                updatedAt: nowIso,
                _synced: false,
                messages: [...(th.messages || []), userMsg],
              }
            : th
        ),
      };
    });

    const cropContext = matchedCropObj?.name
      ? {
          name: matchedCropObj.name,
          variety: matchedCropObj.variety || '',
          area: matchedCropObj.area || '',
          sowingDate: matchedCropObj.sowingDate || '',
          healthScore: matchedCropObj.healthScore ?? null,
          stage: harvestInfo?.stage || null,
          elapsedDays: harvestInfo?.elapsed ?? null,
          daysLeft: harvestInfo?.daysLeft ?? null,
          totalDays: harvestInfo?.totalDays ?? CROP_DURATIONS_DAYS[matchedCropObj.name] ?? null,
          expectedHarvest: harvestInfo?.expectedHarvest || null,
        }
      : null;
    const recentHistory = (targetThreadObj.messages || []).slice(-4);

    let aiReply = null;
    if (state.currentUser && isOnline) {
      try {
        const res = await apiRequest(`/api/v1/chatbot/assistant/threads/${encodeURIComponent(resolvedThreadId)}/ask`, {
          method: 'POST',
          body: JSON.stringify({
            query: clean,
            crop: targetCropName,
            location: locStr || null,
            soilPH,
            weatherSummary,
            lang: state.language || 'en',
            cropContext,
            history: recentHistory,
          }),
          timeoutMs: 12000,
        });
        aiReply = {
          text: res.answer,
          tag: res.tag || 'FarmMind AI',
          sources: res.sources || [],
          serverThread: res.thread || null,
        };
      } catch {
        aiReply = null;
      }
    }

    if (!aiReply) {
      aiReply = await askChatbotRag({
        query: clean,
        crop: targetCropName,
        weatherSummary,
        history: recentHistory,
      });
    }

    const replyIso = new Date().toISOString();
    const aiMsg = {
      id: `amsg-a-${Date.now()}`,
      sender: 'ai',
      text: aiReply.text,
      tag: aiReply.tag || 'FarmMind AI',
      createdAt: replyIso,
    };

    setState((prev) => {
      const updatedThreads = (prev.assistantThreads || []).map((th) => {
        if (th.id !== resolvedThreadId) return th;
        if (aiReply.serverThread?.messages?.length) {
          return {
            ...aiReply.serverThread,
            ownerId: prev.currentUser?.id || th.ownerId,
            _synced: true,
          };
        }
        return {
          ...th,
          updatedAt: replyIso,
          _synced: false,
          messages: [...(th.messages || []), aiMsg],
        };
      });
      const updatedThread = updatedThreads.find((th) => th.id === resolvedThreadId);
      return {
        ...prev,
        assistantThreads: updatedThreads,
        syncQueue:
          prev.currentUser && !aiReply.serverThread && updatedThread
            ? enqueueSyncOp(prev, 'SAVE_ASSISTANT_THREAD', resolvedThreadId, `Save chat: ${nextTitle}`, updatedThread)
            : prev.syncQueue,
      };
    });

    return aiReply;
  };

  // Automatically sync on login/app open, network reconnect, or when pending operations exist
  useEffect(() => {
    if (!state.currentUser) return undefined;
    const runSyncIfOnline = () => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      syncNow();
    };
    const timer = setTimeout(runSyncIfOnline, 400);
    window.addEventListener('online', runSyncIfOnline);
    const onVis = () => {
      if (document.visibilityState === 'visible') runSyncIfOnline();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('online', runSyncIfOnline);
      document.removeEventListener('visibilitychange', onVis);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.currentUser?.id]);

  // Automatically sync pending queued operations to the ACID SQLite/PostgreSQL backend when online
  useEffect(() => {
    if (!state.currentUser || state.sync?.isSyncing) return;
    const pendingOps = (state.syncQueue || []).filter(
      (op) => op.ownerId === state.currentUser.id && op.status === 'pending'
    );
    if (pendingOps.length === 0) return;

    const timer = setTimeout(() => {
      syncNow();
    }, 350);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.currentUser?.id, state.syncQueue]);

  const askChatbotRag = async ({ query, crop = null, weatherSummary = null, history = [] }) => {
    const targetCropName = crop || activeCrop?.name || null;
    const matchedCropObj =
      activeFarm?.crops?.find((c) => c.name === targetCropName) || activeCrop;
    const harvestInfo = matchedCropObj?.sowingDate ? getHarvestInfo(matchedCropObj) : null;
    const locStr = activeFarm?.village || state.currentUser?.village || '';
    const soilPH = activeFarm?.soilPH ?? null;

    const cropContext = matchedCropObj?.name
      ? {
          name: matchedCropObj.name,
          variety: matchedCropObj.variety || '',
          area: matchedCropObj.area || '',
          sowingDate: matchedCropObj.sowingDate || '',
          healthScore: matchedCropObj.healthScore ?? null,
          stage: harvestInfo?.stage || null,
          elapsedDays: harvestInfo?.elapsed ?? null,
          daysLeft: harvestInfo?.daysLeft ?? null,
          totalDays: harvestInfo?.totalDays ?? CROP_DURATIONS_DAYS[matchedCropObj.name] ?? null,
          expectedHarvest: harvestInfo?.expectedHarvest || null,
        }
      : null;

    try {
      const data = await apiRequest('/api/v1/chatbot/ask', {
        method: 'POST',
        body: JSON.stringify({
          query,
          crop: targetCropName,
          location: locStr || null,
          soilPH,
          weatherSummary,
          lang: state.language || 'en',
          cropContext,
          history: Array.isArray(history) ? history.slice(-4) : [],
        }),
      });
      return {
        text: data.answer,
        tag: data.tag || 'FarmMind RAG',
        sources: data.sources || [],
      };
    } catch {
      const q = query.toLowerCase().trim();

      // Detect explicit crop or fallback to selected/active crop
      let effectiveCrop = targetCropName || 'Cotton';
      if (q.includes('cotton') || q.includes('kapus') || q.includes('kapas')) effectiveCrop = 'Cotton';
      else if (q.includes('maize') || q.includes('corn') || q.includes('maka') || q.includes('makka')) effectiveCrop = 'Maize';
      else if (q.includes('rice') || q.includes('paddy') || q.includes('bhat') || q.includes('dhan') || q.includes('tandoor')) effectiveCrop = 'Rice';

      const userLang = state.language || 'en';

      // 1. Smalltalk / Greeting check
      if (/^(hi|hello|hey|hlo|namaste|namaskar|thanks|thank you|ok|okay|good morning|good evening)(\s+(hi|hello|hey|hlo|namaste|namaskar|ji|sir|friend))*[!.?]*$/i.test(q)) {
        let greetText = `Namaste! I am your FarmMind assistant for ${effectiveCrop}. Ask me in simple words about sowing season, harvest time, leaf spots, pests, or organic sprays.`;
        if (userLang === 'hi') greetText = `नमस्ते! मैं आपके ${effectiveCrop} फसल के लिए FarmMind सहायक हूँ। बुवाई, कटाई, पत्तियों के दाग, कीड़े या जैविक स्प्रे के बारे में पूछें।`;
        if (userLang === 'mr') greetText = `नमस्कार! मी तुमच्या ${effectiveCrop} पिकासाठी FarmMind मदतनीस आहे. पेरणी, काढणी, पानांवरील डाग, कीड किंवा सेंद्रिय फवारणीबद्दल विचारा.`;
        return { text: greetText, tag: 'FarmMind Friend', sources: [] };
      }

      // Intent classification flags
      const isSowing = /\b(sow|sowing|plant|planting|perni|buwai|time|season|month)\b/.test(q) &&
                       /\b(sow|sowing|plant|planting|perni|buwai|time|season|month|when|best|right|correct)\b/.test(q) &&
                       (q.includes('sow') || q.includes('sowing') || q.includes('plant') || q.includes('perni') || q.includes('buwai') || q.includes('when'));
      const isHarvest = /\b(harvest|harvesting|pick|picking|ready|maturity|kapni|katai|duration)\b/.test(q);
      const isIrrigation = /\b(water|irrigation|paani|sinchai|sinchan|rain|rainy|spray)\b/.test(q);
      const isFertilizer = /\b(fertilizer|urea|potash|dap|npk|soil|ph|khat|khata)\b/.test(q);
      const isBioKhaat = /\b(neemastra|agniastra|jeevamrut|dashparni|bijamrut|organic|bio-khaat|bio)\b/.test(q);

      // 2. Sowing Intent
      if (isSowing) {
        const sowingKb = KNOWLEDGE_BASE.find((k) => k.category === 'Sowing Season' && (k.crop === effectiveCrop || k.crop === 'All'));
        if (sowingKb) {
          let text = sowingKb.body;
          if (userLang === 'hi') {
            if (effectiveCrop === 'Cotton') text = 'कपास एक खरीफ फसल है। भारत में कपास की बुवाई का सबसे सही समय पहली मानसूनी बारिश के बाद जून से जुलाई की शुरुआत का होता है। दिसंबर जैसे ठंडे महीनों में बुवाई की सिफारिश नहीं की जाती क्योंकि बीज ठंडी मिट्टी में सही अंकुरित नहीं होते।';
            else if (effectiveCrop === 'Maize') text = 'मक्का तीन मुख्य मौसमों में बोया जा सकता है: खरीफ (जून-जुलाई मानसूनी बारिश के साथ), रबी (अक्टूबर-नवंबर), और ग्रीष्मकालीन (जनवरी-फरवरी जहाँ सिंचाई उपलब्ध है)।';
            else text = 'धान (चावल) की नर्सरी की बुवाई मई के अंत से जून में शुरू होती है, और मानसूनी बारिश आने पर जून-जुलाई में रोपाई की जाती है।';
          } else if (userLang === 'mr') {
            if (effectiveCrop === 'Cotton') text = 'कापूस हे खरीप हंगामातील पीक आहे. भारतात कापसाची पेरणी करण्याचा योग्य काळ म्हणजे पहिल्या पावसाच्या आगमनानंतर जून ते जुलैचा पहिला आठवडा. डिसेंबरसारख्या हिवाळ्यात पेरणी करू नये कारण थंड मातीत बी उगवत नाही.';
            else if (effectiveCrop === 'Maize') text = 'मका तीन हंगामांत घेता येतो: खरीप (जून-जुलै पावसासोबत), रब्बी (ऑक्टोबर-नोव्हेंबर), आणि उन्हाळी (जानेवारी-फेब्रुवारी जिथे पाण्याची सोय आहे).';
            else text = 'भाताच्या रोपांची गादी वाफ्यावर पेरणी मे अखेर ते जूनमध्ये करतात आणि मान्सून सुरू झाल्यावर जून-जुलैमध्ये पुनर्लागवड करतात.';
          }
          return { text, tag: `${effectiveCrop} Sowing Guide (Offline)`, sources: [] };
        }
      }

      // 3. Harvest Intent
      if (isHarvest) {
        const harvestKb = KNOWLEDGE_BASE.find((k) => k.category === 'Crop Harvest' && (k.crop === effectiveCrop || k.crop === 'All'));
        let text = harvestKb ? harvestKb.body : `Harvest timing for ${effectiveCrop}.`;
        if (harvestInfo && harvestInfo.expectedHarvest && harvestInfo.daysLeft !== null) {
          text += ` (Your recorded ${effectiveCrop} crop is projected to be ready around ${harvestInfo.expectedHarvest}, in about ${harvestInfo.daysLeft} days).`;
        }
        if (userLang === 'hi') {
          if (effectiveCrop === 'Cotton') text = 'कपास पकने में 5 से 5.5 महीने (150-160 दिन) लेता है। जब कम से कम 50% घेंटे (बोल्स) पूरी तरह खिलकर सूखे और सफेद दिखें तब पहली चुनाई करें।';
          else if (effectiveCrop === 'Maize') text = 'मक्का 3 से 4 महीने (100-110 दिन) में तैयार हो जाता है। भुट्टे की बाहरी पत्तियाँ सूखकर पीली-भूरी हो जाती हैं और दानों के निचले हिस्से पर काला बिंदु बन जाता है।';
          else text = 'धान लगभग 4 महीने (120-125 दिन) में पकता है। बालियाँ सुनहरी पीली होने पर और कटाई से 10-12 दिन पहले खेत का पानी निकाल दें।';
        } else if (userLang === 'mr') {
          if (effectiveCrop === 'Cotton') text = 'कापूस पक्व होण्यासाठी ५ ते ५.५ महिने (१५०-१६० दिवस) लागतात. जेव्हा ५०% बोंडे फुटून पांढरीशुभ्र दिसू लागतात तेव्हा सुक्या सकाळी पहिली वेचणी करावी.';
          else if (effectiveCrop === 'Maize') text = 'मका पेरणीनंतर ३ ते ४ महिन्यांत (१००-११० दिवस) तयार होतो. कणसाचे कव्हर पिवळे-तपकिरी वाळल्यावर आणि दाण्याला काळा ठिपका आल्यावर काढणी करावी.';
          else text = 'भात पीक सुमारे ४ महिन्यांत (१२०-१२५ दिवस) तयार होते. लंब्या सोनेरी पिवळ्या झाल्यावर कापणीच्या १०-१२ दिवस आधी शेतातील पाणी काढून टाकावे.';
        }
        return { text, tag: `${effectiveCrop} Harvest Guide (Offline)`, sources: [] };
      }

      // 4. Disease Library check
      const diseaseHit = DISEASE_LIBRARY.find((d) =>
        d.crop === effectiveCrop &&
        (q.includes(d.name.toLowerCase()) ||
          (d.symptoms && q.split(/\s+/).some((w) => w.length > 3 && d.symptoms.toLowerCase().includes(w))) ||
          q.includes('blight') || q.includes('rust') || q.includes('aphid') || q.includes('blast') || q.includes('pest') || q.includes('virus') || q.includes('wilt') || q.includes('mildew'))
      );
      if (diseaseHit) {
        return {
          text: `For ${diseaseHit.name} in ${diseaseHit.crop}: ${diseaseHit.chemical} Organic remedy: ${diseaseHit.organic}`,
          tag: `${diseaseHit.crop} Offline Tip`,
          sources: [],
        };
      }

      // 5. Knowledge Base keyword match
      const qWords = q.split(/\s+/).filter((w) => w.length > 3);
      let bestKb = null;
      let maxScore = 0;
      for (const k of KNOWLEDGE_BASE) {
        const textToMatch = `${k.title} ${k.category} ${k.body}`.toLowerCase();
        let score = 0;
        for (const w of qWords) {
          if (textToMatch.includes(w)) score += 1;
        }
        if (k.crop === effectiveCrop) score += 1.5;
        if (score > maxScore) {
          maxScore = score;
          bestKb = k;
        }
      }
      if (bestKb && maxScore >= 1) {
        return { text: bestKb.body, tag: `${bestKb.category} (Offline)`, sources: [] };
      }

      // 6. Smart Crop-Aware Fallback (No generic "Please tell me which crop..." when crop context exists!)
      let fallbackText = `For your ${effectiveCrop} crop, ask me about sowing season (June-July), picking bolls, leaf spots, pests, or organic Neemastra spray.`;
      if (effectiveCrop === 'Maize') {
        fallbackText = `For your Maize crop, ask me about Kharif/Rabi sowing time, harvest readiness, Fall Armyworm, or organic Agniastra spray.`;
      } else if (effectiveCrop === 'Rice') {
        fallbackText = `For your Paddy (Rice) crop, ask me about nursery sowing (May-June), transplanting, Rice Blast, stem borer, or water management.`;
      }

      if (userLang === 'hi') {
        fallbackText = `आपके ${effectiveCrop} की फसल के लिए, आप बुवाई के समय, कटाई, पत्तियों के धब्बे, कीड़े या जैविक स्प्रे के बारे में पूछ सकते हैं।`;
      } else if (userLang === 'mr') {
        fallbackText = `तुमच्या ${effectiveCrop} पिकासाठी, पेरणीचा काळ, काढणी, पानांवरील डाग, कीड किंवा सेंद्रिय फवारणीबद्दल विचारा.`;
      }

      return {
        text: fallbackText,
        tag: `${effectiveCrop} Assistant (Offline)`,
        sources: [],
      };
    }
  };



  const speak = async (text) => {
    let spokenText = String(text || '');
    if (!spokenText) return;
    const isAlreadyDevanagari = /[\u0900-\u097F]/.test(spokenText);

    if (state.language !== 'en' && !isAlreadyDevanagari) {
      const staticTranslated = translateStaticPhrase(spokenText, state.language);
      if (staticTranslated) {
        spokenText = staticTranslated;
      } else if (isSarvamConfigured()) {
        try {
          const res = await translateWithSarvam(spokenText, 'en', state.language);
          if (res?.text) spokenText = res.text;
        } catch {
          // Fallback to original text if translate fails
        }
      }
    }
    await speakWithSarvamOrFallback(spokenText, state.language);
  };

  const startVoiceInput = (onResult, onError) => {
    startSpeechRecognition(state.language, onResult, onError);
  };

  const getHarvestInfo = (crop = activeCrop) => {
    if (!crop?.sowingDate) {
      return { elapsed: 0, totalDays: 0, daysLeft: null, progressPct: 0, stage: 'Not recorded', expectedHarvest: 'Not available' };
    }
    const start = new Date(crop.sowingDate);
    const totalDays = CROP_DURATIONS_DAYS[crop?.name] || 130;
    const harvestDate = new Date(start.getTime() + totalDays * 86400000);
    const elapsed = Math.max(0, Math.round((Date.now() - start.getTime()) / 86400000));
    const progressPct = Math.min(100, Math.round((elapsed / totalDays) * 100));
    const daysLeft = Math.max(0, totalDays - elapsed);
    const stage = progressPct < 25 ? 'Seedling' : progressPct < 60 ? 'Vegetative' : progressPct < 85 ? 'Flowering / Boll' : 'Maturity / Harvest';
    return {
      elapsed,
      totalDays,
      daysLeft,
      progressPct,
      stage,
      expectedHarvest: harvestDate.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
    };
  };

  const profile = {
    name: state.currentUser?.fullName || '',
    village: activeFarm?.village || state.currentUser?.village || '',
    farmSize: activeFarm?.area || '',
    soilType: activeFarm?.soilType || '',
    soilPH: activeFarm?.soilPH ?? null,
    nitrogen: activeFarm?.nitrogen || 'Not tested',
    phosphorus: activeFarm?.phosphorus || 'Not tested',
    potassium: activeFarm?.potassium || 'Not tested',
  };

  return (
    <FarmMindContext.Provider
      value={{
        ...state,
        isOnline,
        farms: userFarms,
        reminders: userReminders,
        profile,
        activeFarm,
        activeCrop,
        scans: activeCrop.scans || [],
        treatments: activeCrop.treatments || [],
        t,
        setLanguage,
        registerUser,
        loginUser,
        logoutUser,
        updateUserLocation,
        setActiveFarm,
        addFarm,
        updateProfile,
        addCropToFarm,
        updateCrop,
        deleteCrop,
        getCropById,
        syncQueue: userSyncQueue,
        sync: syncSummary,
        addScanAndTreatment: (scan, treatment, cropId) => addCropScanAndTreatment(cropId || activeCrop.id, scan, treatment),
        addCropScanAndTreatment,
        addCropChatMessage,
        resetCropChat,
        logCropActivity,
        toggleReminder,
        addReminder,
        addCommunityPost,
        syncNow,
        askChatbotRag,
        assistantThreads: userAssistantThreads,
        activeAssistantThread,
        createAssistantThread,
        selectAssistantThread,
        deleteAssistantThread,
        sendAssistantMessage,
        speak,
        startVoiceInput,
        getHarvestInfo,
      }}
    >
      {children}
    </FarmMindContext.Provider>
  );
};

export const useFarmMind = () => {
  const ctx = useContext(FarmMindContext);
  if (!ctx) throw new Error('useFarmMind must be used inside FarmMindProvider');
  return ctx;
};
