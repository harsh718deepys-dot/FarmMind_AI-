import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  setPersistence,
  browserLocalPersistence,
} from 'firebase/auth';
import { getFirestore, doc, getDoc, setDoc } from 'firebase/firestore';

function getFirebaseConfig() {
  return {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || '',
    storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '',
    messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
    appId: import.meta.env.VITE_FIREBASE_APP_ID || '',
  };
}

export function isFirebaseConfigured() {
  const cfg = getFirebaseConfig();
  return Boolean(cfg.apiKey && cfg.authDomain && cfg.projectId);
}

let cachedInstances = null;
let firestoreAvailability = null; // null = unknown, true = ready, false = not created

function withTimeout(promise, ms, label = 'Timeout') {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error(label)), ms)),
  ]);
}

async function ensureFirestoreDatabaseAvailable(idToken = '') {
  if (firestoreAvailability === false) return false;
  if (firestoreAvailability === true) return true;
  const cfg = getFirebaseConfig();
  if (!cfg.projectId) return false;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2200);
  try {
    const headers = idToken ? { Authorization: `Bearer ${idToken}` } : {};
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(cfg.projectId)}/databases/(default)/documents/farmmind_users/__healthcheck__`;
    const res = await fetch(url, { method: 'GET', headers, signal: controller.signal });
    if (res.status === 404) {
      const txt = await res.text().catch(() => '');
      if (txt.includes('does not exist') || txt.includes('NOT_FOUND')) {
        firestoreAvailability = false;
        return false;
      }
    }
    if (res.ok || res.status === 403 || res.status === 401) {
      firestoreAvailability = true;
      return true;
    }
    return false;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

function getFirebaseInstances() {
  if (!isFirebaseConfigured()) return null;
  if (cachedInstances) return cachedInstances;
  const app = getApps().length ? getApps()[0] : initializeApp(getFirebaseConfig());
  const auth = getAuth(app);
  setPersistence(auth, browserLocalPersistence).catch(() => {});
  const db = getFirestore(app);
  cachedInstances = { app, auth, db };
  return cachedInstances;
}

export function toFirebaseEmail(usernameOrEmail) {
  const clean = String(usernameOrEmail || '').trim().toLowerCase();
  if (!clean) return '';
  if (clean.includes('@')) return clean;
  const slug = clean.replace(/[^a-z0-9._-]/g, '_') || 'farmer';
  return `${slug}@farmmind.app`;
}

function toFirebasePassword(password) {
  const raw = String(password || '');
  return raw.length >= 6 ? raw : `${raw}__fm6`;
}

export async function firebaseSignUp(usernameOrEmail, password, displayName = '') {
  const inst = getFirebaseInstances();
  if (!inst) throw new Error('Firebase is not configured');
  const email = toFirebaseEmail(usernameOrEmail);
  const cred = await withTimeout(
    createUserWithEmailAndPassword(inst.auth, email, toFirebasePassword(password)),
    10000,
    'Firebase signup timed out'
  );
  if (displayName && cred.user) {
    await updateProfile(cred.user, { displayName }).catch(() => {});
  }
  const idToken = await withTimeout(cred.user.getIdToken(), 5000, 'Firebase token timed out');
  return { uid: cred.user.uid, email, idToken };
}

export async function firebaseSignIn(usernameOrEmail, password) {
  const inst = getFirebaseInstances();
  if (!inst) throw new Error('Firebase is not configured');
  const email = toFirebaseEmail(usernameOrEmail);
  const cred = await withTimeout(
    signInWithEmailAndPassword(inst.auth, email, toFirebasePassword(password)),
    10000,
    'Firebase signin timed out'
  );
  const idToken = await withTimeout(cred.user.getIdToken(), 5000, 'Firebase token timed out');
  return { uid: cred.user.uid, email, idToken };
}

export async function getActiveFirebaseIdToken() {
  const inst = getFirebaseInstances();
  if (!inst?.auth?.currentUser) return null;
  try {
    const idToken = await inst.auth.currentUser.getIdToken();
    return {
      uid: inst.auth.currentUser.uid,
      email: inst.auth.currentUser.email || '',
      idToken,
    };
  } catch {
    return null;
  }
}

export async function firebaseSignOut() {
  const inst = getFirebaseInstances();
  if (!inst) return;
  await signOut(inst.auth).catch(() => {});
}

export async function pushStateToFirestore(uid, payload, idToken = '') {
  if (!uid) return { ok: false, status: 'no_uid' };
  const inst = getFirebaseInstances();
  if (!inst) return { ok: false, status: 'not_configured' };
  const available = await ensureFirestoreDatabaseAvailable(idToken);
  if (!available) {
    return {
      ok: false,
      status: 'firestore_not_initialized',
      message: 'Cloud Firestore database not yet enabled in Firebase Console (using Firebase Auth + FastAPI Sync).',
    };
  }
  try {
    await withTimeout(
      setDoc(
        doc(inst.db, 'farmmind_users', uid),
        {
          ...payload,
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      ),
      2500,
      'Firestore write timed out'
    );
    return { ok: true, status: 'synced' };
  } catch (err) {
    const msg = String(err?.message || '');
    const code = String(err?.code || '');
    if (code.includes('not-found') || msg.includes('does not exist') || code.includes('unavailable')) {
      firestoreAvailability = false;
      return {
        ok: false,
        status: 'firestore_not_initialized',
        message: 'Cloud Firestore database not yet enabled in Firebase Console (using Firebase Auth + FastAPI Sync).',
      };
    }
    return { ok: false, status: 'error', message: msg };
  }
}

export async function pullStateFromFirestore(uid, idToken = '') {
  if (!uid) return null;
  const inst = getFirebaseInstances();
  if (!inst) return null;
  const available = await ensureFirestoreDatabaseAvailable(idToken);
  if (!available) return null;
  try {
    const snap = await withTimeout(getDoc(doc(inst.db, 'farmmind_users', uid)), 2500, 'Firestore read timed out');
    if (!snap.exists()) return null;
    return snap.data() || null;
  } catch {
    return null;
  }
}
