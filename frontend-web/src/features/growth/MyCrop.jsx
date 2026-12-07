import React, { useState } from 'react';
import { Sprout, Calendar, FlaskConical, RefreshCw, CheckCircle2, Volume2 } from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { useFarmMind } from '../../context/FarmMindContext';

const ROTATION_SUGGESTIONS = {
  Cotton: [
    { crop: 'Chickpea (Gram)', benefit: 'Fixes 30–40 kg/ha Nitrogen & breaks Cotton Bacterial Blight cycle.' },
    { crop: 'Soybean', benefit: 'Improves black soil organic matter and reduces sucking pest carryover.' },
  ],
  Maize: [
    { crop: 'Groundnut', benefit: 'Restores soil nitrogen after heavy-feeding Maize and suppresses Rust.' },
    { crop: 'Mustard / Moong', benefit: 'Short-duration Rabi crop that breaks Gray Leaf Spot residue cycle.' },
  ],
  Rice: [
    { crop: 'Black Gram (Urad)', benefit: 'Utilizes residual paddy moisture and enriches soil nitrogen naturally.' },
    { crop: 'Lentil / Chickpea', benefit: 'Breaks Rice Blast & Stem Borer lifecycle while boosting farmer income.' },
  ],
};

const MyCrop = () => {
  const { activeCrop, profile, updateProfile, scans, getHarvestInfo, speak } = useFarmMind();
  const harvest = getHarvestInfo();

  const [soilEdit, setSoilEdit] = useState(false);
  const [soilForm, setSoilForm] = useState({
    soilType: profile.soilType,
    soilPH: profile.soilPH,
    nitrogen: profile.nitrogen,
    phosphorus: profile.phosphorus,
    potassium: profile.potassium,
  });

  const growthData = [...scans]
    .reverse()
    .map((s, idx) => ({ name: s.date || `Scan ${idx + 1}`, health: s.healthScore, severity: s.severity }));

  const calendarMilestones = [
    { stage: 'Sowing & Basal Dose', window: 'Day 1 – 15', status: harvest.elapsed > 15 ? 'Done' : 'Active', task: 'Seed treatment + Vermicompost 500 kg/acre' },
    { stage: 'Vegetative Growth', window: 'Day 16 – 55', status: harvest.elapsed > 55 ? 'Done' : harvest.elapsed >= 16 ? 'Active' : 'Upcoming', task: 'Jeevamrut 200 L/acre + weekly leaf scan' },
    { stage: 'Flowering / Boll / Panicle', window: 'Day 56 – 95', status: harvest.elapsed > 95 ? 'Done' : harvest.elapsed >= 56 ? 'Active' : 'Upcoming', task: 'Potash + Boron foliar & pest monitoring' },
    { stage: 'Maturity & Harvest', window: `Day 96 – ${harvest.totalDays}`, status: harvest.elapsed >= 96 ? 'Active' : 'Upcoming', task: `Expected Harvest: ${harvest.expectedHarvest}` },
  ];

  const handleSoilSave = (e) => {
    e.preventDefault();
    updateProfile(soilForm);
    setSoilEdit(false);
  };

  return (
    <div className="p-4 md:p-6 max-w-6xl mx-auto space-y-6 pb-24">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-extrabold text-gray-900">
            {activeCrop.name} • Crop Growth & Lifecycle
          </h1>
          <p className="text-sm text-gray-500">
            Sown on {activeCrop.sowingDate} • Stage: {harvest.stage} • Expected Harvest: {harvest.expectedHarvest}
          </p>
        </div>
        <button
          onClick={() => speak(`${activeCrop.name} is in ${harvest.stage} stage. Health score is ${activeCrop.healthScore}. Expected harvest is ${harvest.expectedHarvest}.`)}
          className="inline-flex items-center gap-1.5 bg-white border border-krishi-green text-krishi-green-dark text-xs font-bold px-3.5 py-2 rounded-xl self-start"
        >
          <Volume2 size={15} /> Read Summary
        </button>
      </div>

      {/* Growth Graph & Harvest Prediction */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 bg-white p-5 rounded-3xl border border-gray-100 shadow-sm">
          <h2 className="font-bold text-gray-900 mb-3 flex items-center gap-2">
            <Sprout size={18} className="text-krishi-green" /> Crop Health & Severity Trend
          </h2>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={growthData}>
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Line type="monotone" dataKey="health" name="Health Score" stroke="#2E7D32" strokeWidth={3} dot={{ r: 4 }} />
                <Line type="monotone" dataKey="severity" name="Severity %" stroke="#EA580C" strokeWidth={2} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Soil Health Card */}
        <div className="bg-white p-5 rounded-3xl border border-gray-100 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-gray-900 flex items-center gap-2">
              <FlaskConical size={18} className="text-amber-600" /> Soil Health
            </h2>
            <button onClick={() => setSoilEdit((v) => !v)} className="text-xs font-bold text-krishi-green hover:underline">
              {soilEdit ? 'Cancel' : 'Edit'}
            </button>
          </div>

          {soilEdit ? (
            <form onSubmit={handleSoilSave} className="space-y-2 text-xs">
              <input value={soilForm.soilType} onChange={(e) => setSoilForm({ ...soilForm, soilType: e.target.value })} placeholder="Soil Type" className="w-full border rounded-lg p-2" />
              <input type="number" step="0.1" value={soilForm.soilPH} onChange={(e) => setSoilForm({ ...soilForm, soilPH: Number(e.target.value) })} placeholder="Soil pH" className="w-full border rounded-lg p-2" />
              <input value={soilForm.nitrogen} onChange={(e) => setSoilForm({ ...soilForm, nitrogen: e.target.value })} placeholder="Nitrogen" className="w-full border rounded-lg p-2" />
              <button type="submit" className="w-full bg-krishi-green text-white font-bold py-2 rounded-lg">Save Soil Data</button>
            </form>
          ) : (
            <div className="space-y-2 text-xs">
              <div className="flex justify-between p-2.5 bg-gray-50 rounded-xl"><span className="text-gray-500">Soil Type</span><strong>{profile.soilType}</strong></div>
              <div className="flex justify-between p-2.5 bg-gray-50 rounded-xl"><span className="text-gray-500">Soil pH</span><strong className="text-krishi-green-dark">{profile.soilPH}</strong></div>
              <div className="flex justify-between p-2.5 bg-gray-50 rounded-xl"><span className="text-gray-500">Nitrogen (N)</span><strong>{profile.nitrogen}</strong></div>
              <div className="flex justify-between p-2.5 bg-gray-50 rounded-xl"><span className="text-gray-500">Phosphorus (P)</span><strong>{profile.phosphorus}</strong></div>
              <div className="flex justify-between p-2.5 bg-gray-50 rounded-xl"><span className="text-gray-500">Potassium (K)</span><strong>{profile.potassium}</strong></div>
            </div>
          )}
        </div>
      </div>

      {/* Crop Calendar & Crop Rotation Suggestions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white p-5 rounded-3xl border border-gray-100 shadow-sm space-y-3">
          <h2 className="font-bold text-gray-900 flex items-center gap-2">
            <Calendar size={18} className="text-krishi-green" /> Crop Calendar & Harvest Prediction
          </h2>
          <div className="space-y-2.5">
            {calendarMilestones.map((m) => (
              <div key={m.stage} className="p-3 rounded-2xl bg-gray-50 border border-gray-100 flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-bold text-gray-900">{m.stage} <span className="text-xs font-normal text-gray-500">({m.window})</span></p>
                  <p className="text-xs text-gray-600 mt-0.5">{m.task}</p>
                </div>
                <span className={`text-[11px] font-bold px-2.5 py-1 rounded-full ${m.status === 'Done' ? 'bg-green-100 text-green-800' : m.status === 'Active' ? 'bg-krishi-green text-white' : 'bg-gray-200 text-gray-700'}`}>
                  {m.status}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white p-5 rounded-3xl border border-gray-100 shadow-sm space-y-3">
          <h2 className="font-bold text-gray-900 flex items-center gap-2">
            <RefreshCw size={18} className="text-krishi-green" /> Next-Season Crop Rotation Suggestions
          </h2>
          <div className="space-y-3">
            {(ROTATION_SUGGESTIONS[activeCrop.name] || ROTATION_SUGGESTIONS.Cotton).map((r) => (
              <div key={r.crop} className="p-4 rounded-2xl bg-krishi-green-light/40 border border-krishi-green-light">
                <p className="font-bold text-krishi-green-dark flex items-center gap-1.5 text-sm">
                  <CheckCircle2 size={15} /> Rotate with: {r.crop}
                </p>
                <p className="text-xs text-gray-700 mt-1">{r.benefit}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default MyCrop;
