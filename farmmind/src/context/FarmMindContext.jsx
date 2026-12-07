import React, { createContext, useContext, useEffect, useState } from 'react';
import { CROP_DURATIONS_DAYS, TRANSLATIONS } from '../data/farmData';

const FarmMindContext = createContext(null);

const STORAGE_KEY = 'farmmind_offline_state_v1';

const DEFAULT_STATE = {
  language: 'en',
  profile: {
    name: 'Ramesh Patil',
    village: 'Baramati, Pune',
    farmSize: '3.5 Acres',
    soilType: 'Black Cotton Soil',
    soilPH: 6.8,
    nitrogen: 'Medium (240 kg/ha)',
    phosphorus: 'Optimal (22 kg/ha)',
    potassium: 'High (290 kg/ha)',
  },
  activeCrop: {
    id: 'crop-1',
    name: 'Cotton',
    variety: 'BG-II Hybrid',
    sowingDate: '2026-09-15',
    area: '2.0 Acres',
    healthScore: 84,
  },
  scans: [
    {
      id: 'scan-1',
      date: '2026-11-28',
      crop: 'Cotton',
      disease: 'Bacterial Blight',
      type: 'Disease',
      confidence: 92,
      severity: 22,
      healthScore: 76,
      treatmentLogged: 'Copper Oxychloride 50% WP @ 2.5 gm/L',
    },
    {
      id: 'scan-2',
      date: '2026-12-04',
      crop: 'Cotton',
      disease: 'Bacterial Blight (Recovering)',
      type: 'Disease',
      confidence: 94,
      severity: 11,
      healthScore: 84,
      treatmentLogged: 'Pseudomonas fluorescens @ 10 gm/L',
    },
  ],
  treatments: [
    { id: 'tr-1', date: '2026-11-28', crop: 'Cotton', target: 'Bacterial Blight', product: 'Copper Oxychloride 50% WP (2.5 gm/L)', kind: 'Chemical', status: 'Applied' },
    { id: 'tr-2', date: '2026-12-02', crop: 'Cotton', target: 'Soil & Immunity', product: 'Jeevamrut (200 L/acre)', kind: 'Organic', status: 'Applied' },
  ],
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
    lastSynced: '2026-12-07 14:20',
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
      // Ignore storage quota issues
    }
  }, [state]);

  const t = (key) => TRANSLATIONS[state.language]?.[key] || TRANSLATIONS.en[key] || key;

  const setLanguage = (lang) => setState((prev) => ({ ...prev, language: lang }));

  const updateProfile = (patch) =>
    setState((prev) => ({
      ...prev,
      profile: { ...prev.profile, ...patch },
      sync: { ...prev.sync, pendingCount: prev.sync.pendingCount + 1 },
    }));

  const registerCrop = (cropData) =>
    setState((prev) => ({
      ...prev,
      activeCrop: { ...prev.activeCrop, ...cropData, id: `crop-${Date.now()}` },
      sync: { ...prev.sync, pendingCount: prev.sync.pendingCount + 1 },
    }));

  const addScanAndTreatment = (scan, treatment) =>
    setState((prev) => {
      const nextHealth = Math.max(25, Math.min(98, 100 - Math.round(scan.severity * 0.85)));
      return {
        ...prev,
        activeCrop: { ...prev.activeCrop, healthScore: nextHealth },
        scans: [{ ...scan, id: `scan-${Date.now()}`, healthScore: nextHealth }, ...prev.scans],
        treatments: treatment ? [{ ...treatment, id: `tr-${Date.now()}` }, ...prev.treatments] : prev.treatments,
        sync: { ...prev.sync, pendingCount: prev.sync.pendingCount + 1 },
      };
    });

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
        { id: `p-${Date.now()}`, author: `${prev.profile.name} (${prev.profile.village})`, crop, text, time: 'Just now', replies: 0 },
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
    }, 700);
  };

  // Text-to-Speech in EN / HI / MR
  const speak = (text) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = state.language === 'hi' ? 'hi-IN' : state.language === 'mr' ? 'mr-IN' : 'en-IN';
    utter.rate = 0.95;
    window.speechSynthesis.speak(utter);
  };

  // Voice Input via Web Speech API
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
    recognition.onerror = () => onError?.('Could not capture voice. Please try again.');
    recognition.start();
  };

  // Crop Calendar & Harvest Prediction helper
  const getHarvestInfo = () => {
    const start = new Date(state.activeCrop.sowingDate || '2026-09-15');
    const totalDays = CROP_DURATIONS_DAYS[state.activeCrop.name] || 130;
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

  return (
    <FarmMindContext.Provider
      value={{
        ...state,
        t,
        setLanguage,
        updateProfile,
        registerCrop,
        addScanAndTreatment,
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
