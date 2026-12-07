import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Sprout, Plus, MapPin, Calendar, Droplets, FlaskConical,
  ArrowRight, RefreshCw, Volume2, Building2
} from 'lucide-react';
import { useFarmMind } from '../../context/FarmMindContext';

const Dashboard = () => {
  const navigate = useNavigate();
  const {
    currentUser, farms, activeFarm, activeFarmId, setActiveFarm,
    addFarm, addCropToFarm, getHarvestInfo, sync, syncNow, speak, t,
  } = useFarmMind();

  const [showNewFarm, setShowNewFarm] = useState(false);
  const [showNewCrop, setShowNewCrop] = useState(false);

  const [farmForm, setFarmForm] = useState({
    name: '',
    area: '',
    soilType: 'Black Cotton Soil',
    soilPH: '6.8',
    village: currentUser?.village || '',
  });

  const [cropForm, setCropForm] = useState({
    name: 'Cotton',
    variety: 'BG-II Hybrid',
    sowingDate: new Date().toISOString().slice(0, 10),
    area: '1.5 Acres',
  });

  const handleCreateFarm = (e) => {
    e.preventDefault();
    if (!farmForm.name.trim() || !farmForm.area.trim()) return;
    addFarm(farmForm);
    setFarmForm({ name: '', area: '', soilType: 'Black Cotton Soil', soilPH: '6.8', village: currentUser?.village || '' });
    setShowNewFarm(false);
  };

  const handleCreateCrop = (e) => {
    e.preventDefault();
    const created = addCropToFarm(cropForm);
    setShowNewCrop(false);
    if (created?.id) navigate(`/crops/${created.id}`);
  };

  // Step 4: First-Time Farm Creation Gate when farmer has 0 farms
  if (!farms || farms.length === 0) {
    return (
      <div className="p-4 md:p-8 max-w-xl mx-auto pb-24">
        <div className="bg-white border border-light-outline-variant/70 rounded-3xl p-6 md:p-8 shadow-sm space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-light-primary text-white flex items-center justify-center">
              <Building2 size={22} />
            </div>
            <div>
              <h1 className="font-display text-2xl font-bold text-light-on-surface">Create Your First Farm</h1>
              <p className="text-xs text-gray-500">Welcome {currentUser?.fullName || 'Farmer'}! Enter your farm details to get started.</p>
            </div>
          </div>

          <form onSubmit={handleCreateFarm} className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Farm Name</label>
              <input
                required
                value={farmForm.name}
                onChange={(e) => setFarmForm({ ...farmForm, name: e.target.value })}
                placeholder="e.g., Shivar Plot 1"
                className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Farm Area</label>
                <input
                  required
                  value={farmForm.area}
                  onChange={(e) => setFarmForm({ ...farmForm, area: e.target.value })}
                  placeholder="e.g., 3.5 Acres"
                  className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Soil pH</label>
                <input
                  type="number"
                  step="0.1"
                  value={farmForm.soilPH}
                  onChange={(e) => setFarmForm({ ...farmForm, soilPH: e.target.value })}
                  className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Soil Type</label>
              <select
                value={farmForm.soilType}
                onChange={(e) => setFarmForm({ ...farmForm, soilType: e.target.value })}
                className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm bg-white"
              >
                <option>Black Cotton Soil</option>
                <option>Red Loam Soil</option>
                <option>Alluvial Soil</option>
                <option>Clay / Paddy Soil</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Village / Location</label>
              <input
                value={farmForm.village}
                onChange={(e) => setFarmForm({ ...farmForm, village: e.target.value })}
                placeholder="Baramati, Pune"
                className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm"
              />
            </div>
            <button type="submit" className="w-full bg-light-primary hover:bg-light-primary-container text-white font-bold py-3 rounded-xl transition-colors">
              Create Farm & Continue
            </button>
          </form>
        </div>
      </div>
    );
  }

  const crops = activeFarm?.crops || [];

  return (
    <div className="p-4 md:p-6 max-w-6xl mx-auto space-y-6 pb-24">
      {/* Step 7: Top Farm Switcher & Farm Summary Header */}
      <div className="bg-gradient-to-r from-light-primary to-light-primary-container text-white rounded-3xl p-5 md:p-6 shadow-sm space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <p className="text-xs text-light-on-primary-container font-semibold uppercase tracking-wider">
              {t('welcome')} • {currentUser?.fullName || 'Farmer'}
            </p>
            <div className="flex flex-wrap items-center gap-2.5 mt-1.5">
              <select
                value={activeFarmId || activeFarm?.id}
                onChange={(e) => setActiveFarm(e.target.value)}
                aria-label="Select Farm"
                className="bg-white text-light-primary font-bold text-sm md:text-base rounded-xl px-3.5 py-2 outline-none"
              >
                {farms.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name} ({f.area})
                  </option>
                ))}
              </select>
              <button
                onClick={() => setShowNewFarm((v) => !v)}
                className="inline-flex items-center gap-1 bg-white/15 hover:bg-white/25 text-white text-xs font-bold px-3 py-2 rounded-xl border border-white/25"
              >
                <Plus size={14} /> Add Farm
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={syncNow}
              className="inline-flex items-center gap-1.5 bg-white/15 hover:bg-white/25 text-white text-xs font-bold px-3 py-2 rounded-xl border border-white/25"
            >
              <RefreshCw size={13} className={sync.isSyncing ? 'animate-spin' : ''} />
              {sync.pendingCount > 0 ? `${t('syncNow')} (${sync.pendingCount})` : t('synced')}
            </button>
            <button
              onClick={() => speak(`Active farm ${activeFarm?.name}, ${activeFarm?.area}, ${activeFarm?.soilType}. You have ${crops.length} crop profiles.`)}
              className="inline-flex items-center gap-1.5 bg-white text-light-primary text-xs font-bold px-3 py-2 rounded-xl"
            >
              <Volume2 size={14} /> {t('readAloud')}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-3 text-xs text-white/90 pt-1">
          <span className="inline-flex items-center gap-1 bg-white/10 px-3 py-1 rounded-full">
            <MapPin size={12} /> {activeFarm?.village}
          </span>
          <span className="inline-flex items-center gap-1 bg-white/10 px-3 py-1 rounded-full">
            <FlaskConical size={12} /> {activeFarm?.soilType} (pH {activeFarm?.soilPH})
          </span>
          <span className="inline-flex items-center gap-1 bg-white/10 px-3 py-1 rounded-full">
            <Sprout size={12} /> {crops.length} Crop Profiles
          </span>
        </div>
      </div>

      {/* Inline Add New Farm Form */}
      {showNewFarm && (
        <form onSubmit={handleCreateFarm} className="bg-white border border-light-outline-variant rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end">
          <div>
            <label className="text-[11px] font-bold text-gray-600">Farm Name</label>
            <input required value={farmForm.name} onChange={(e) => setFarmForm({ ...farmForm, name: e.target.value })} placeholder="North Plot" className="w-full border rounded-xl px-3 py-2 text-xs mt-1" />
          </div>
          <div>
            <label className="text-[11px] font-bold text-gray-600">Area</label>
            <input required value={farmForm.area} onChange={(e) => setFarmForm({ ...farmForm, area: e.target.value })} placeholder="2.0 Acres" className="w-full border rounded-xl px-3 py-2 text-xs mt-1" />
          </div>
          <div>
            <label className="text-[11px] font-bold text-gray-600">Soil Type</label>
            <select value={farmForm.soilType} onChange={(e) => setFarmForm({ ...farmForm, soilType: e.target.value })} className="w-full border rounded-xl px-3 py-2 text-xs mt-1 bg-white">
              <option>Black Cotton Soil</option>
              <option>Red Loam Soil</option>
              <option>Alluvial Soil</option>
              <option>Clay / Paddy Soil</option>
            </select>
          </div>
          <div>
            <label className="text-[11px] font-bold text-gray-600">Village</label>
            <input value={farmForm.village} onChange={(e) => setFarmForm({ ...farmForm, village: e.target.value })} placeholder="Village" className="w-full border rounded-xl px-3 py-2 text-xs mt-1" />
          </div>
          <button type="submit" className="bg-light-primary text-white text-xs font-bold py-2.5 rounded-xl">Save Farm</button>
        </form>
      )}

      {/* Step 5 & 7: Crop Profiles Section */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-display text-xl font-bold text-light-on-surface">
            Crop Profiles in {activeFarm?.name}
          </h2>
          <p className="text-xs text-gray-500">Click any crop profile for growth tracking, AI scan, irrigation, weather side-effects & crop AI chat</p>
        </div>
        <button
          onClick={() => setShowNewCrop((v) => !v)}
          className="bg-light-primary hover:bg-light-primary-container text-white text-xs font-bold px-4 py-2.5 rounded-xl flex items-center gap-1.5"
        >
          <Plus size={15} /> Add Crop
        </button>
      </div>

      {showNewCrop && (
        <form onSubmit={handleCreateCrop} className="bg-white border border-light-outline-variant rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end">
          <div>
            <label className="text-[11px] font-bold text-gray-600">Crop</label>
            <select value={cropForm.name} onChange={(e) => setCropForm({ ...cropForm, name: e.target.value })} className="w-full border rounded-xl px-3 py-2 text-xs mt-1 bg-white">
              <option value="Cotton">Cotton</option>
              <option value="Maize">Maize</option>
              <option value="Rice">Rice (Paddy)</option>
            </select>
          </div>
          <div>
            <label className="text-[11px] font-bold text-gray-600">Variety</label>
            <input value={cropForm.variety} onChange={(e) => setCropForm({ ...cropForm, variety: e.target.value })} placeholder="BG-II Hybrid" className="w-full border rounded-xl px-3 py-2 text-xs mt-1" />
          </div>
          <div>
            <label className="text-[11px] font-bold text-gray-600">Sowing Date</label>
            <input type="date" value={cropForm.sowingDate} onChange={(e) => setCropForm({ ...cropForm, sowingDate: e.target.value })} className="w-full border rounded-xl px-3 py-2 text-xs mt-1" />
          </div>
          <div>
            <label className="text-[11px] font-bold text-gray-600">Plot Area</label>
            <input value={cropForm.area} onChange={(e) => setCropForm({ ...cropForm, area: e.target.value })} placeholder="1.5 Acres" className="w-full border rounded-xl px-3 py-2 text-xs mt-1" />
          </div>
          <button type="submit" className="bg-light-primary text-white text-xs font-bold py-2.5 rounded-xl">Create Crop Profile</button>
        </form>
      )}

      {crops.length === 0 ? (
        <div className="bg-white border-2 border-dashed border-light-outline-variant rounded-3xl p-10 text-center space-y-3">
          <Sprout size={36} className="mx-auto text-light-primary" />
          <h3 className="font-bold text-gray-900">No crops added to {activeFarm?.name} yet</h3>
          <p className="text-xs text-gray-500">Click "Add Crop" above to create a dedicated profile for Cotton, Maize, or Rice.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {crops.map((crop) => {
            const h = getHarvestInfo(crop);
            return (
              <div
                key={crop.id}
                onClick={() => navigate(`/crops/${crop.id}`)}
                className="bg-white border border-light-outline-variant/70 hover:border-light-primary rounded-3xl p-5 shadow-sm cursor-pointer transition-all flex flex-col justify-between space-y-4"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <span className="text-[11px] font-bold bg-light-secondary-container text-light-primary px-2.5 py-0.5 rounded-full">
                      {h.stage}
                    </span>
                    <h3 className="font-display text-xl font-bold text-gray-900 mt-2">{crop.name}</h3>
                    <p className="text-xs text-gray-500">{crop.variety} • {crop.area}</p>
                  </div>
                  <div className="text-right">
                    <span className="text-[11px] text-gray-400 block">Health</span>
                    <span className="text-2xl font-extrabold text-light-primary">{crop.healthScore}%</span>
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-[11px] text-gray-500 mb-1">
                    <span>Day {h.elapsed}/{h.totalDays}</span>
                    <span>{h.progressPct}%</span>
                  </div>
                  <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
                    <div className="h-full bg-light-primary rounded-full" style={{ width: `${h.progressPct}%` }} />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-[11px] bg-light-surface-container-low p-3 rounded-2xl">
                  <div className="flex items-center gap-1.5 text-gray-700">
                    <Droplets size={13} className="text-sky-600" />
                    <span>Irrig: <strong>{crop.nextIrrigation}</strong></span>
                  </div>
                  <div className="flex items-center gap-1.5 text-gray-700">
                    <Calendar size={13} className="text-amber-600" />
                    <span>Harvest: <strong>{h.daysLeft}d</strong></span>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs font-bold text-light-primary pt-1">
                  <span>Open Crop Workspace</span>
                  <ArrowRight size={15} />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default Dashboard;
