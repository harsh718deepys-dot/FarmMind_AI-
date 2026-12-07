import React, { useState } from 'react';
import {
  CloudRain, Droplets, AlertTriangle, ShieldCheck, CheckCircle2,
  Sprout, Calendar, Volume2, RefreshCw, Plus, MapPin, FlaskConical, ArrowRight
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useFarmMind } from '../context/FarmMindContext';

const Dashboard = () => {
  const navigate = useNavigate();
  const {
    profile, activeCrop, reminders, toggleReminder, registerCrop,
    sync, syncNow, speak, t, getHarvestInfo, language, setLanguage,
  } = useFarmMind();

  const [showCropForm, setShowCropForm] = useState(false);
  const [cropForm, setCropForm] = useState({
    name: activeCrop.name,
    variety: activeCrop.variety,
    sowingDate: activeCrop.sowingDate,
    area: activeCrop.area,
  });

  const harvest = getHarvestInfo();
  const pendingReminders = reminders.filter((r) => !r.done);

  const handleRegister = (e) => {
    e.preventDefault();
    registerCrop(cropForm);
    setShowCropForm(false);
  };

  return (
    <div className="p-4 md:p-6 max-w-6xl mx-auto space-y-5 pb-24">
      {/* Top Farmer Header + Mobile Language & Sync Bar */}
      <div className="bg-gradient-to-r from-krishi-green-dark to-krishi-green text-white rounded-3xl p-5 md:p-6 shadow-md">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <p className="text-krishi-green-light text-xs font-semibold uppercase tracking-wider">
              {t('welcome')} • {profile.village}
            </p>
            <h1 className="text-2xl md:text-3xl font-extrabold mt-0.5">{profile.name}</h1>
            <p className="text-sm text-white/90 mt-1">
              {profile.farmSize} • {profile.soilType} (pH {profile.soilPH})
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="md:hidden bg-white/15 text-white border border-white/30 text-xs font-semibold rounded-xl px-3 py-2 outline-none"
            >
              <option value="en" className="text-gray-900">English</option>
              <option value="hi" className="text-gray-900">हिंदी</option>
              <option value="mr" className="text-gray-900">मराठी</option>
            </select>

            <button
              onClick={syncNow}
              className="flex items-center gap-1.5 bg-white/15 hover:bg-white/25 text-white text-xs font-bold px-3.5 py-2 rounded-xl border border-white/25 transition-colors"
            >
              <RefreshCw size={14} className={sync.isSyncing ? 'animate-spin' : ''} />
              {sync.pendingCount > 0 ? `${t('syncNow')} (${sync.pendingCount})` : `${t('synced')} • ${sync.lastSynced}`}
            </button>

            <button
              onClick={() =>
                speak(
                  `${profile.name}, your ${activeCrop.name} crop health score is ${activeCrop.healthScore} percent. Expected harvest is ${harvest.expectedHarvest}. Rain alert is active, so skip irrigation today.`
                )
              }
              className="flex items-center gap-1.5 bg-white text-krishi-green-dark text-xs font-bold px-3.5 py-2 rounded-xl shadow-sm hover:bg-krishi-cream"
            >
              <Volume2 size={15} /> {t('readAloud')}
            </button>
          </div>
        </div>
      </div>

      {/* Rainfall & Smart Irrigation Advisory Banner */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-start gap-3">
          <div className="bg-amber-100 text-amber-700 p-2.5 rounded-xl flex-shrink-0">
            <CloudRain size={22} />
          </div>
          <div className="flex-1">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-amber-900 text-sm">{t('rainfall')}</h2>
              <span className="text-[11px] font-bold bg-amber-200 text-amber-900 px-2 py-0.5 rounded-full">65% Rain</span>
            </div>
            <p className="text-xs text-amber-800 mt-1">
              Light–moderate rain expected within 6 hrs. Postpone fungicide/pesticide spray to prevent wash-off and clear field drainage channels.
            </p>
          </div>
        </div>

        <div className="bg-sky-50 border border-sky-200 rounded-2xl p-4 flex items-start gap-3">
          <div className="bg-sky-100 text-sky-700 p-2.5 rounded-xl flex-shrink-0">
            <Droplets size={22} />
          </div>
          <div className="flex-1">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-sky-900 text-sm">{t('irrigation')}</h2>
              <span className="text-[11px] font-bold bg-sky-200 text-sky-900 px-2 py-0.5 rounded-full">Skip Today</span>
            </div>
            <p className="text-xs text-sky-800 mt-1">
              Soil moisture is adequate for {activeCrop.name} ({harvest.stage} stage) and rainfall is forecast. Next irrigation recommended in 3 days.
            </p>
          </div>
        </div>
      </div>

      {/* Main 3-Column Metrics: Crop & Harvest, Health & Scan, Soil Health */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Active Crop Registration & Harvest Prediction */}
        <div className="bg-white rounded-3xl p-5 border border-gray-100 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sprout className="text-krishi-green" size={20} />
              <h3 className="font-bold text-gray-900">{activeCrop.name} ({activeCrop.variety})</h3>
            </div>
            <button
              onClick={() => setShowCropForm((v) => !v)}
              className="text-xs font-bold text-krishi-green-dark bg-krishi-green-light px-2.5 py-1 rounded-lg flex items-center gap-1 hover:bg-krishi-green hover:text-white transition-colors"
            >
              <Plus size={14} /> {showCropForm ? 'Close' : 'Register Crop'}
            </button>
          </div>

          {showCropForm ? (
            <form onSubmit={handleRegister} className="space-y-2.5 bg-gray-50 p-3 rounded-2xl text-xs">
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={cropForm.name}
                  onChange={(e) => setCropForm({ ...cropForm, name: e.target.value })}
                  className="border border-gray-200 rounded-lg p-2 bg-white font-semibold"
                >
                  <option value="Cotton">Cotton</option>
                  <option value="Maize">Maize</option>
                  <option value="Rice">Rice (Paddy)</option>
                </select>
                <input
                  value={cropForm.variety}
                  onChange={(e) => setCropForm({ ...cropForm, variety: e.target.value })}
                  placeholder="Variety"
                  className="border border-gray-200 rounded-lg p-2 bg-white"
                />
                <input
                  type="date"
                  value={cropForm.sowingDate}
                  onChange={(e) => setCropForm({ ...cropForm, sowingDate: e.target.value })}
                  className="border border-gray-200 rounded-lg p-2 bg-white"
                />
                <input
                  value={cropForm.area}
                  onChange={(e) => setCropForm({ ...cropForm, area: e.target.value })}
                  placeholder="Area (Acres)"
                  className="border border-gray-200 rounded-lg p-2 bg-white"
                />
              </div>
              <button type="submit" className="w-full bg-krishi-green text-white font-bold py-2 rounded-lg">
                Save Crop Registration
              </button>
            </form>
          ) : (
            <>
              <div className="flex justify-between text-xs text-gray-600">
                <span>Stage: <strong className="text-gray-900">{harvest.stage}</strong></span>
                <span>Area: <strong className="text-gray-900">{activeCrop.area}</strong></span>
              </div>
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-gray-500">Lifecycle Progress (Day {harvest.elapsed}/{harvest.totalDays})</span>
                  <span className="font-bold text-krishi-green-dark">{harvest.progressPct}%</span>
                </div>
                <div className="w-full h-2.5 bg-gray-100 rounded-full overflow-hidden">
                  <div className="h-full bg-krishi-green rounded-full" style={{ width: `${harvest.progressPct}%` }} />
                </div>
              </div>
              <div className="bg-krishi-cream border border-krishi-green-light rounded-xl p-3 flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5 text-gray-700">
                  <Calendar size={14} className="text-krishi-green-dark" /> Expected Harvest
                </span>
                <span className="font-bold text-krishi-green-dark">{harvest.expectedHarvest} ({harvest.daysLeft}d)</span>
              </div>
            </>
          )}
        </div>

        {/* Crop Health Score & Quick AI Scan */}
        <div className="bg-white rounded-3xl p-5 border border-gray-100 shadow-sm flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-gray-500">{t('healthScore')}</p>
              <div className="text-3xl font-extrabold text-krishi-green-dark mt-1">{activeCrop.healthScore}/100</div>
            </div>
            <div className="bg-krishi-green-light text-krishi-green-dark p-3 rounded-2xl">
              <ShieldCheck size={28} />
            </div>
          </div>
          <p className="text-xs text-gray-600">
            Continuous leaf tracking compares weekly scans to verify recovery and flag early pest/fungal stress.
          </p>
          <button
            onClick={() => navigate('/disease-detection')}
            className="w-full bg-krishi-green text-white font-bold py-3 rounded-xl hover:bg-krishi-green-dark transition-colors flex items-center justify-center gap-2 text-sm shadow-sm"
          >
            {t('scan')} <ArrowRight size={16} />
          </button>
        </div>

        {/* Soil Health Information */}
        <div className="bg-white rounded-3xl p-5 border border-gray-100 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-gray-900 flex items-center gap-2">
              <FlaskConical size={18} className="text-amber-600" /> Soil Health
            </h3>
            <button onClick={() => navigate('/my-crop')} className="text-xs font-bold text-krishi-green hover:underline">
              Edit & Rotate
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="bg-gray-50 p-2.5 rounded-xl">
              <span className="text-gray-500 block">Soil Type</span>
              <span className="font-bold text-gray-800">{profile.soilType}</span>
            </div>
            <div className="bg-gray-50 p-2.5 rounded-xl">
              <span className="text-gray-500 block">Soil pH</span>
              <span className="font-bold text-krishi-green-dark">{profile.soilPH} (Ideal)</span>
            </div>
            <div className="bg-gray-50 p-2.5 rounded-xl">
              <span className="text-gray-500 block">Nitrogen (N)</span>
              <span className="font-bold text-gray-800">{profile.nitrogen}</span>
            </div>
            <div className="bg-gray-50 p-2.5 rounded-xl">
              <span className="text-gray-500 block">K / P Status</span>
              <span className="font-bold text-gray-800">Optimal</span>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Row: Farming Reminders + Quick Action Tiles */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 bg-white rounded-3xl p-5 border border-gray-100 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-bold text-gray-900 flex items-center gap-2">
              <AlertTriangle size={18} className="text-orange-500" /> {t('reminders')} ({pendingReminders.length} pending)
            </h3>
            <button onClick={() => navigate('/tasks')} className="text-xs font-bold text-krishi-green hover:underline">
              Manage All
            </button>
          </div>
          <div className="space-y-2">
            {reminders.slice(0, 4).map((r) => (
              <div
                key={r.id}
                onClick={() => toggleReminder(r.id)}
                className={`p-3 rounded-xl border flex items-center justify-between cursor-pointer transition-colors ${
                  r.done ? 'bg-gray-50 border-gray-100 opacity-60' : 'bg-krishi-cream/70 border-krishi-green-light hover:bg-krishi-green-light/40'
                }`}
              >
                <div className="flex items-center gap-3">
                  <CheckCircle2 size={18} className={r.done ? 'text-krishi-green' : 'text-gray-300'} />
                  <div>
                    <p className={`text-sm font-semibold ${r.done ? 'line-through text-gray-500' : 'text-gray-800'}`}>{r.title}</p>
                    <p className="text-[11px] text-gray-500">{r.category} • {r.due}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Quick Shortcuts: Agro-Shops, Community/Experts, Knowledge Base */}
        <div className="bg-white rounded-3xl p-5 border border-gray-100 shadow-sm flex flex-col justify-between gap-2.5">
          <h3 className="font-bold text-gray-900 mb-1">Quick Farmer Tools</h3>
          <button onClick={() => navigate('/experts')} className="p-3 rounded-xl bg-krishi-green-light/50 hover:bg-krishi-green-light text-left flex items-center justify-between">
            <div>
              <p className="text-sm font-bold text-krishi-green-dark">Agro-Shop Finder & Experts</p>
              <p className="text-[11px] text-gray-600">Nearby shops, live mentor call, community</p>
            </div>
            <MapPin size={18} className="text-krishi-green-dark" />
          </button>
          <button onClick={() => navigate('/bio-khaat')} className="p-3 rounded-xl bg-amber-50 hover:bg-amber-100 text-left flex items-center justify-between">
            <div>
              <p className="text-sm font-bold text-amber-900">Fertilizer & Knowledge Base</p>
              <p className="text-[11px] text-amber-800">Bio-Khaat recipes, NPK & crop guides</p>
            </div>
            <ArrowRight size={18} className="text-amber-800" />
          </button>
          <button onClick={() => navigate('/history')} className="p-3 rounded-xl bg-gray-50 hover:bg-gray-100 text-left flex items-center justify-between">
            <div>
              <p className="text-sm font-bold text-gray-800">Treatment History</p>
              <p className="text-[11px] text-gray-600">Past sprays, recovery & scan timeline</p>
            </div>
            <ArrowRight size={18} className="text-gray-600" />
          </button>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
