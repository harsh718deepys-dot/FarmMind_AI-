import React, { createContext, useContext, useEffect, useState } from 'react';
import { CROP_DURATIONS_DAYS, TRANSLATIONS } from '../data/farmData';

const FarmMindContext = createContext(null);
const STORAGE_KEY = 'farmmind_modular_state_v2';

const buildDefaultCrop = (id, name, variety, sowingDate, area) => {
  const start = new Date(sowingDate);
  const nextIrr = new Date(start.getTime() + 18 * 86400000).toISOString().slice(0, 10);
  const nextFert = new Date(start.getTime() + 25 * 86400000).toISOString().slice(0, 10);
  return {
    id,
    name,
    variety,
    sowingDate,
    area,
    healthScore: 86,
    nextIrrigation: nextIrr,
    nextFertilizer: nextFert,
    scans: [
      {
        id: `scan-${id}-1`,
        date: sowingDate,
        crop: name,
        disease: 'Healthy Baseline',
        type: 'Healthy',
        confidence: 96,
        severity: 0,
        healthScore: 92,
        treatmentLogged: 'Basal Vermicompost 500 kg/acre',
      },
    ],
    treatments: [
      {
        id: `tr-${id}-1`,
        date: sowingDate,
        crop: name,
        target: 'Soil & Root Vitality',
        product: 'Vermicompost 500 kg/acre + Jeevamrut',
        kind: 'Organic',
        status: 'Applied',
      },
    ],
    chatHistory: [
      {
        sender: 'ai',
        text: `Hello! I am your ${name} (${variety}) advisor. Ask me about growth, irrigation, fertilizer, weather side-effects, or diseases for this crop.`,
        tag: `${name} Context`,
      },
    ],
  };
};

const DEFAULT_STATE = {
  language: 'en',
  users: [
    {
      id: 'user-demo',
      username: 'ramesh',
      fullName: 'Ramesh Patil',
      age: '42',
      mobile: '9822011223',
      village: 'Baramati, Pune',
      password: '123',
    },
  ],
  currentUser: {
    id: 'user-demo',
    username: 'ramesh',
    fullName: 'Ramesh Patil',
    age: '42',
    mobile: '9822011223',
    village: 'Baramati, Pune',
  },
  farms: [
    {
      id: 'farm-1',
      name: 'Shivar Plot 1',
      area: '3.5 Acres',
      soilType: 'Black Cotton Soil',
      soilPH: 6.8,
      village: 'Baramati, Pune',
      nitrogen: 'Medium (240 kg/ha)',
      phosphorus: 'Optimal (22 kg/ha)',
      potassium: 'High (290 kg/ha)',
      crops: [
        buildDefaultCrop('crop-1', 'Cotton', 'BG-II Hybrid', '2026-09-15', '2.0 Acres'),
        buildDefaultCrop('crop-2', 'Maize', 'Bio-9544', '2026-10-05', '1.5 Acres'),
      ],
    },
  ],
  activeFarmId: 'farm-1',
  reminders: [
    { id: 'rem-1', title: 'Morning Leaf Scan (Day 10 Check)', category: 'Monitoring', due: 'Today, 7:30 AM', done: false },
    { id: 'rem-2', title: 'Skip Irrigation (Rain Forecast 65%)', category: 'Irrigation', due: 'Today', done: false },
    { id: 'rem-3', title: 'Apply Jeevamrut Bio-Khaat Drench', category: 'Fertilizer', due: 'In 2 Days', done: true },
  ],
  communityPosts: [
    { id: 'p1', author: 'Suresh Jadhav (Satara)', crop: 'Cotton', text: 'Used Neemastra @ 30 ml/L early morning — aphids reduced within 3 days without chemical spray.', time: '2h ago', replies: 4 },
    { id: 'p2', author: 'Anita Shinde (Kolhapur)', crop: 'Rice', text: 'Heavy humidity this week. Checking lower paddy leaves for Rice Blast spindle spots.', time: '5h ago', replies: 7 },
  ],
  sync: {
    lastSynced: 'Today 18:30',
    pendingCount: 0,
    isSyncing: false,
  },
};

export const FarmMindProvider = ({ children }) => {
  const [state, setState] = useState(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? { ...DEFAULT_STATE, ...JSON.parse(raw) } : DEFAULT_STATE;
    } catch {
      return DEFAULT_STATE;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors
    }
  }, [state]);

  const t = (key) => TRANSLATIONS[state.language]?.[key] || TRANSLATIONS.en[key] || key;
  const setLanguage = (language) => setState((prev) => ({ ...prev, language }));

  // Auth Actions
  const registerUser = ({ fullName, username, age, mobile, village, password }) => {
    const exists = state.users.some((u) => u.username.toLowerCase() === username.toLowerCase());
    if (exists) return { ok: false, error: 'Username already exists.' };
    const newUser = {
      id: `user-${Date.now()}`,
      username: username.trim(),
      fullName: fullName.trim(),
      age,
      mobile,
      village: village.trim(),
      password,
    };
    setState((prev) => ({
      ...prev,
      users: [...prev.users, newUser],
      currentUser: newUser,
      // New registered farmer starts with 0 farms so they see First-Time Farm Setup
      farms: [],
      activeFarmId: null,
      sync: { ...prev.sync, pendingCount: prev.sync.pendingCount + 1 },
    }));
    return { ok: true };
  };

  const loginUser = (username, password) => {
    const found = state.users.find(
      (u) => u.username.toLowerCase() === username.trim().toLowerCase() && u.password === password
    );
    if (!found) return { ok: false, error: 'Invalid username or password.' };
    setState((prev) => ({
      ...prev,
      currentUser: found,
      activeFarmId: prev.farms[0]?.id || null,
    }));
    return { ok: true };
  };

  const logoutUser = () => setState((prev) => ({ ...prev, currentUser: null }));

  // Farm & Crop Actions
  const activeFarm = state.farms.find((f) => f.id === state.activeFarmId) || state.farms[0] || null;
  const activeCrop = activeFarm?.crops?.[0] || {
    id: 'none',
    name: 'Cotton',
    variety: 'Default',
    sowingDate: '2026-09-15',
    area: '1.0 Acre',
    healthScore: 85,
    scans: [],
    treatments: [],
    chatHistory: [],
  };

  const setActiveFarm = (farmId) => setState((prev) => ({ ...prev, activeFarmId: farmId }));

  const addFarm = ({ name, area, soilType, soilPH = 6.8, village }) => {
    const newFarm = {
      id: `farm-${Date.now()}`,
      name: name.trim(),
      area,
      soilType,
      soilPH: Number(soilPH) || 6.8,
      village: village || state.currentUser?.village || 'Maharashtra',
      nitrogen: 'Medium (240 kg/ha)',
      phosphorus: 'Optimal (22 kg/ha)',
      potassium: 'High (290 kg/ha)',
      crops: [],
    };
    setState((prev) => ({
      ...prev,
      farms: [...prev.farms, newFarm],
      activeFarmId: newFarm.id,
      sync: { ...prev.sync, pendingCount: prev.sync.pendingCount + 1 },
    }));
    return newFarm;
  };

  const updateProfile = (patch) =>
    setState((prev) => ({
      ...prev,
      farms: prev.farms.map((f) => (f.id === prev.activeFarmId ? { ...f, ...patch } : f)),
      sync: { ...prev.sync, pendingCount: prev.sync.pendingCount + 1 },
    }));

  const addCropToFarm = ({ name, variety, sowingDate, area }) => {
    const newCrop = buildDefaultCrop(`crop-${Date.now()}`, name, variety || 'Standard', sowingDate, area);
    setState((prev) => ({
      ...prev,
      farms: prev.farms.map((f) =>
        f.id === (prev.activeFarmId || prev.farms[0]?.id)
          ? { ...f, crops: [...f.crops, newCrop] }
          : f
      ),
      sync: { ...prev.sync, pendingCount: prev.sync.pendingCount + 1 },
    }));
    return newCrop;
  };

  const getCropById = (cropId) => {
    for (const farm of state.farms) {
      const found = farm.crops.find((c) => c.id === cropId);
      if (found) return { farm, crop: found };
    }
    return { farm: activeFarm, crop: activeCrop };
  };

  const addCropScanAndTreatment = (cropId, scan, treatment) =>
    setState((prev) => {
      const nextHealth = Math.max(25, Math.min(98, 100 - Math.round(scan.severity * 0.85)));
      return {
        ...prev,
        farms: prev.farms.map((farm) => ({
          ...farm,
          crops: farm.crops.map((c) =>
            c.id === cropId || (!cropId && c.id === activeCrop.id)
              ? {
                  ...c,
                  healthScore: nextHealth,
                  scans: [{ ...scan, id: `scan-${Date.now()}`, healthScore: nextHealth }, ...c.scans],
                  treatments: treatment ? [{ ...treatment, id: `tr-${Date.now()}` }, ...c.treatments] : c.treatments,
                }
              : c
          ),
        })),
        sync: { ...prev.sync, pendingCount: prev.sync.pendingCount + 1 },
      };
    });

  const addCropChatMessage = (cropId, msg) =>
    setState((prev) => ({
      ...prev,
      farms: prev.farms.map((farm) => ({
        ...farm,
        crops: farm.crops.map((c) =>
          c.id === cropId ? { ...c, chatHistory: [...(c.chatHistory || []), msg] } : c
        ),
      })),
    }));

  const toggleReminder = (id) =>
    setState((prev) => ({
      ...prev,
      reminders: prev.reminders.map((r) => (r.id === id ? { ...r, done: !r.done } : r)),
    }));

  const addReminder = (title, category = 'Monitoring', due = 'Tomorrow') =>
    setState((prev) => ({
      ...prev,
      reminders: [{ id: `rem-${Date.now()}`, title, category, due, done: false }, ...prev.reminders],
      sync: { ...prev.sync, pendingCount: prev.sync.pendingCount + 1 },
    }));

  const addCommunityPost = (text, crop) =>
    setState((prev) => ({
      ...prev,
      communityPosts: [
        {
          id: `p-${Date.now()}`,
          author: `${prev.currentUser?.fullName || 'Farmer'} (${prev.currentUser?.village || 'India'})`,
          crop,
          text,
          time: 'Just now',
          replies: 0,
        },
        ...prev.communityPosts,
      ],
      sync: { ...prev.sync, pendingCount: prev.sync.pendingCount + 1 },
    }));

  const syncNow = () => {
    setState((prev) => ({ ...prev, sync: { ...prev.sync, isSyncing: true } }));
    setTimeout(() => {
      const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      setState((prev) => ({
        ...prev,
        sync: { lastSynced: `Today ${now}`, pendingCount: 0, isSyncing: false },
      }));
    }, 600);
  };

  const speak = (text) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = state.language === 'hi' ? 'hi-IN' : state.language === 'mr' ? 'mr-IN' : 'en-IN';
    utter.rate = 0.95;
    window.speechSynthesis.speak(utter);
  };

  const startVoiceInput = (onResult, onError) => {
    const SR = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
    if (!SR) {
      onError?.('Voice recognition is not supported on this browser.');
      return;
    }
    const recognition = new SR();
    recognition.lang = state.language === 'hi' ? 'hi-IN' : state.language === 'mr' ? 'mr-IN' : 'en-IN';
    recognition.interimResults = false;
    recognition.onresult = (e) => {
      const transcript = e.results?.[0]?.[0]?.transcript || '';
      if (transcript) onResult(transcript);
    };
    recognition.onerror = () => onError?.('Could not capture voice.');
    recognition.start();
  };

  const getHarvestInfo = (crop = activeCrop) => {
    const start = new Date(crop?.sowingDate || '2026-09-15');
    const totalDays = CROP_DURATIONS_DAYS[crop?.name] || 130;
    const harvestDate = new Date(start.getTime() + totalDays * 86400000);
    const elapsed = Math.max(1, Math.round((Date.now() - start.getTime()) / 86400000));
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
    name: state.currentUser?.fullName || 'Ramesh Patil',
    village: activeFarm?.village || state.currentUser?.village || 'Baramati, Pune',
    farmSize: activeFarm?.area || '3.5 Acres',
    soilType: activeFarm?.soilType || 'Black Cotton Soil',
    soilPH: activeFarm?.soilPH || 6.8,
    nitrogen: activeFarm?.nitrogen || 'Medium',
    phosphorus: activeFarm?.phosphorus || 'Optimal',
    potassium: activeFarm?.potassium || 'High',
  };

  return (
    <FarmMindContext.Provider
      value={{
        ...state,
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
        setActiveFarm,
        addFarm,
        updateProfile,
        addCropToFarm,
        getCropById,
        addScanAndTreatment: (scan, treatment, cropId) => addCropScanAndTreatment(cropId || activeCrop.id, scan, treatment),
        addCropScanAndTreatment,
        addCropChatMessage,
        toggleReminder,
        addReminder,
        addCommunityPost,
        syncNow,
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
