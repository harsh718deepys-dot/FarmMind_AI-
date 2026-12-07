import React from 'react';
import { Pill, ShieldCheck, Calendar } from 'lucide-react';
import { useFarmMind } from '../context/FarmMindContext';

const History = () => {
  const { treatments, scans } = useFarmMind();

  return (
    <div className="p-4 md:p-6 max-w-5xl mx-auto space-y-6 pb-24">
      <div>
        <h1 className="text-2xl md:text-3xl font-extrabold text-gray-900">Treatment & Scan History</h1>
        <p className="text-sm text-gray-500">Offline record of applied treatments and leaf scan progression</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white p-5 rounded-3xl border border-gray-100 shadow-sm space-y-3">
          <h2 className="font-bold text-gray-900 flex items-center gap-2">
            <Pill size={18} className="text-krishi-green" /> Applied Treatments ({treatments.length})
          </h2>
          <div className="space-y-2.5">
            {treatments.map((tr) => (
              <div key={tr.id} className="p-3.5 rounded-2xl bg-gray-50 border border-gray-100 space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-krishi-green-dark">{tr.crop} • {tr.target}</span>
                  <span className="bg-krishi-green-light text-krishi-green-dark font-bold px-2 py-0.5 rounded-full">{tr.kind}</span>
                </div>
                <p className="text-sm font-semibold text-gray-800">{tr.product}</p>
                <p className="text-[11px] text-gray-500 flex items-center gap-1"><Calendar size={11} /> {tr.date} • {tr.status}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white p-5 rounded-3xl border border-gray-100 shadow-sm space-y-3">
          <h2 className="font-bold text-gray-900 flex items-center gap-2">
            <ShieldCheck size={18} className="text-krishi-green" /> Leaf Scan History ({scans.length})
          </h2>
          <div className="space-y-2.5">
            {scans.map((s) => (
              <div key={s.id} className="p-3.5 rounded-2xl bg-gray-50 border border-gray-100 space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-gray-900">{s.crop} — {s.disease}</span>
                  <span className="font-bold text-krishi-green-dark">Score: {s.healthScore}/100</span>
                </div>
                <p className="text-xs text-gray-600">Confidence: {s.confidence}% • Severity: {s.severity}%</p>
                <p className="text-[11px] text-gray-500">{s.date}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default History;
