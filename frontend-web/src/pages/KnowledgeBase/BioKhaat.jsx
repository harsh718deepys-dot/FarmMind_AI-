import React, { useState } from 'react';
import { CheckCircle, Search, BookOpen, FlaskConical } from 'lucide-react';
import { KNOWLEDGE_BASE } from '../../data/farmData';
import { useFarmMind } from '../../context/FarmMindContext';

const FERTILIZER_SCHEDULE = {
  Cotton: 'Basal: Vermicompost 500 kg + DAP 50 kg/acre | Flowering: Potash (MOP) 25 kg + Boron foliar 1 gm/L',
  Maize: 'Basal: NPK 12:32:16 (50 kg/acre) + Zinc Sulphate 10 kg/acre | Knee-High: Urea 30 kg/acre',
  Rice: 'Basal: DAP 40 kg + MOP 20 kg/acre | Tillering & Panicle: Split Urea 25 kg/acre + Silicon ash',
};

const BioKhaat = () => {
  const { activeCrop } = useFarmMind();
  const [selectedCrop, setSelectedCrop] = useState(activeCrop.name || 'Cotton');
  const [kbQuery, setKbQuery] = useState('');

  const filteredKB = KNOWLEDGE_BASE.filter(
    (k) =>
      k.title.toLowerCase().includes(kbQuery.toLowerCase()) ||
      k.body.toLowerCase().includes(kbQuery.toLowerCase()) ||
      k.category.toLowerCase().includes(kbQuery.toLowerCase())
  );

  return (
    <div className="p-4 md:p-6 max-w-5xl mx-auto space-y-6 pb-24">
      <div>
        <h1 className="text-2xl md:text-3xl font-extrabold text-gray-900">Bio-Khaat, Fertilizer & Knowledge Base</h1>
        <p className="text-sm text-gray-500">Organic formulations, crop-specific fertilizer guidance, and offline farming guides</p>
      </div>

      {/* Fertilizer Recommendation */}
      <div className="bg-white p-5 rounded-3xl border border-gray-100 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-bold text-gray-900 flex items-center gap-2">
            <FlaskConical size={18} className="text-krishi-green" /> Crop-Specific Fertilizer Recommendation
          </h2>
          <select
            value={selectedCrop}
            onChange={(e) => setSelectedCrop(e.target.value)}
            className="border border-gray-200 rounded-xl px-3 py-1.5 text-xs font-bold bg-krishi-cream"
          >
            <option value="Cotton">Cotton</option>
            <option value="Maize">Maize</option>
            <option value="Rice">Rice (Paddy)</option>
          </select>
        </div>
        <div className="bg-krishi-green-light/40 border border-krishi-green-light rounded-2xl p-4 text-sm text-gray-800">
          <strong className="text-krishi-green-dark">{selectedCrop} Schedule:</strong> {FERTILIZER_SCHEDULE[selectedCrop]}
        </div>
      </div>

      {/* Bio-Khaat Top Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-krishi-green-light/30 border border-krishi-green p-5 rounded-3xl space-y-2">
          <h3 className="text-lg font-bold text-krishi-green-dark">Vermicompost • 500 kg/acre</h3>
          <p className="text-xs text-gray-700 flex items-center gap-1.5"><CheckCircle size={14} className="text-krishi-green" /> Improves soil aeration, water retention, and slow nutrient release.</p>
        </div>
        <div className="bg-white border border-gray-200 p-5 rounded-3xl space-y-2">
          <h3 className="text-lg font-bold text-gray-900">Jeevamrut • 200 Litres/acre</h3>
          <p className="text-xs text-gray-700 flex items-center gap-1.5"><CheckCircle size={14} className="text-krishi-green" /> Rapidly boosts beneficial soil microbes and fixes yellowing leaves.</p>
        </div>
      </div>

      {/* Searchable Offline Farming Knowledge Base */}
      <div className="bg-white p-5 rounded-3xl border border-gray-100 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="font-bold text-gray-900 flex items-center gap-2">
            <BookOpen size={18} className="text-krishi-green" /> Offline Farming Knowledge Base
          </h2>
          <div className="relative">
            <Search size={15} className="absolute left-3 top-2.5 text-gray-400" />
            <input
              value={kbQuery}
              onChange={(e) => setKbQuery(e.target.value)}
              placeholder="Search Jeevamrut, irrigation, pH..."
              className="pl-9 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs w-full sm:w-64 focus:outline-none focus:border-krishi-green"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {filteredKB.map((item) => (
            <div key={item.id} className="p-4 rounded-2xl bg-gray-50 border border-gray-100 space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider bg-krishi-green-light text-krishi-green-dark px-2 py-0.5 rounded-full">
                {item.category}
              </span>
              <h3 className="font-bold text-sm text-gray-900 pt-1">{item.title}</h3>
              <p className="text-xs text-gray-600 leading-relaxed">{item.body}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default BioKhaat;
