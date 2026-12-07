import React, { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft, Sprout, Stethoscope, Droplets, CloudRain, Bot,
  Calendar, Send, Mic, Volume2, AlertTriangle, CheckCircle2
} from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { useFarmMind } from '../../context/FarmMindContext';
import { DISEASE_LIBRARY, KNOWLEDGE_BASE } from '../../data/farmData';
import DiseaseDetection from '../../features/diagnosis/DiseaseDetection';

const WEATHER_EFFECTS = {
  Cotton: 'High humidity (>75%) + 25–30°C elevates Cotton Bacterial Blight and Aphid flare-up risk. Avoid spraying before forecast rain.',
  Maize: 'Cool humid nights (16–23°C) trigger Maize Common Rust & Gray Leaf Spot. Inspect lower leaves every 3 days.',
  Rice: 'Continuous cloud cover + >80% RH favors Rice Blast and Brown Spot. Maintain shallow water and split Nitrogen doses.',
};

const CropProfilePage = () => {
  const { cropId } = useParams();
  const navigate = useNavigate();
  const {
    getCropById, getHarvestInfo, addCropChatMessage, speak, startVoiceInput
  } = useFarmMind();

  const { farm, crop } = getCropById(cropId);
  const harvest = getHarvestInfo(crop);

  const [tab, setTab] = useState('growth');
  const [chatInput, setChatInput] = useState('');
  const [listening, setListening] = useState(false);

  const growthData = [...(crop.scans || [])]
    .reverse()
    .map((s, idx) => ({ name: s.date || `Scan ${idx + 1}`, health: s.healthScore, severity: s.severity }));

  const handleCropChat = (text) => {
    if (!text.trim()) return;
    addCropChatMessage(crop.id, { sender: 'user', text });
    setChatInput('');

    const q = text.toLowerCase();
    const disease = DISEASE_LIBRARY.find((d) => d.crop === crop.name && (q.includes(d.name.toLowerCase()) || q.includes('disease') || q.includes('pest') || q.includes('treat')));
    const kb = KNOWLEDGE_BASE.find((k) => q.split(/\s+/).some((w) => w.length > 3 && k.body.toLowerCase().includes(w)));

    let reply = `${crop.name} (${crop.variety}) is in ${harvest.stage} stage on ${farm?.soilType || 'your soil'}. Next irrigation: ${crop.nextIrrigation}, next fertilizer: ${crop.nextFertilizer}.`;
    if (q.includes('weather') || q.includes('rain')) {
      reply = WEATHER_EFFECTS[crop.name] || WEATHER_EFFECTS.Cotton;
    } else if (disease) {
      reply = `${crop.name} • ${disease.name}: Chemical: ${disease.chemical}. Organic: ${disease.organic}`;
    } else if (kb) {
      reply = `${kb.title}: ${kb.body}`;
    }

    setTimeout(() => {
      addCropChatMessage(crop.id, { sender: 'ai', text: reply, tag: `${crop.name} AI` });
    }, 150);
  };

  const handleVoice = () => {
    setListening(true);
    startVoiceInput(
      (txt) => { setListening(false); handleCropChat(txt); },
      () => setListening(false)
    );
  };

  return (
    <div className="p-4 md:p-6 max-w-6xl mx-auto space-y-5 pb-24">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate('/dashboard')}
            className="p-2 rounded-xl bg-white border border-gray-200 hover:bg-gray-50"
          >
            <ArrowLeft size={18} />
          </button>
          <div>
            <p className="text-xs text-gray-500 font-semibold">{farm?.name} • {crop.area} • {farm?.soilType}</p>
            <h1 className="font-display text-2xl font-bold text-light-on-surface">
              {crop.name} ({crop.variety})
            </h1>
          </div>
        </div>

        <button
          onClick={() => speak(`${crop.name} health score is ${crop.healthScore} percent. Stage is ${harvest.stage}. Expected harvest ${harvest.expectedHarvest}.`)}
          className="inline-flex items-center gap-1.5 bg-white border border-light-primary text-light-primary text-xs font-bold px-3.5 py-2 rounded-xl"
        >
          <Volume2 size={14} /> Read Crop Status
        </button>
      </div>

      {/* Sub-Tabs for this Crop Profile */}
      <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
        {[
          { id: 'growth', label: 'Growth & Health', icon: <Sprout size={15} /> },
          { id: 'scan', label: 'AI Disease Scan', icon: <Stethoscope size={15} /> },
          { id: 'schedule', label: 'Irrigation & Fertilizer', icon: <Droplets size={15} /> },
          { id: 'weather', label: 'Weather Side-Effects', icon: <CloudRain size={15} /> },
          { id: 'chat', label: `${crop.name} AI Chatbot`, icon: <Bot size={15} /> },
        ].map((tItem) => (
          <button
            key={tItem.id}
            onClick={() => setTab(tItem.id)}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-colors ${
              tab === tItem.id ? 'bg-light-primary text-white' : 'bg-white border border-gray-200 text-gray-700'
            }`}
          >
            {tItem.icon} {tItem.label}
          </button>
        ))}
      </div>

      {tab === 'growth' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 bg-white p-5 rounded-3xl border border-gray-100 shadow-sm space-y-3">
            <h2 className="font-bold text-gray-900">Growth & Health Score History</h2>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={growthData}>
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Line type="monotone" dataKey="health" name="Health Score" stroke="#012D1D" strokeWidth={3} />
                  <Line type="monotone" dataKey="severity" name="Severity %" stroke="#EA580C" strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white p-5 rounded-3xl border border-gray-100 shadow-sm space-y-3 text-xs">
            <h2 className="font-bold text-sm text-gray-900 flex items-center gap-2"><Calendar size={16} /> Harvest Prediction</h2>
            <div className="p-3 bg-light-secondary-container/50 rounded-2xl space-y-1">
              <span className="text-gray-600 block">Expected Harvest Date</span>
              <strong className="text-base text-light-primary">{harvest.expectedHarvest} ({harvest.daysLeft} days left)</strong>
            </div>
            <div className="p-3 bg-gray-50 rounded-2xl flex justify-between"><span>Sowing Date</span><strong>{crop.sowingDate}</strong></div>
            <div className="p-3 bg-gray-50 rounded-2xl flex justify-between"><span>Growth Stage</span><strong>{harvest.stage}</strong></div>
            <div className="p-3 bg-gray-50 rounded-2xl flex justify-between"><span>Health Score</span><strong className="text-light-primary">{crop.healthScore}/100</strong></div>
          </div>
        </div>
      )}

      {tab === 'scan' && <DiseaseDetection cropId={crop.id} defaultCrop={crop.name} />}

      {tab === 'schedule' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-white p-5 rounded-3xl border border-gray-100 shadow-sm space-y-3">
            <h3 className="font-bold text-gray-900 flex items-center gap-2"><Droplets size={18} className="text-sky-600" /> Irrigation Schedule</h3>
            <p className="text-sm text-gray-700">Next Scheduled Irrigation: <strong className="text-light-primary">{crop.nextIrrigation}</strong></p>
            <p className="text-xs text-gray-500">Smart Advisory: Skip irrigation if rainfall &gt;10 mm occurs within 24 hours.</p>
          </div>
          <div className="bg-white p-5 rounded-3xl border border-gray-100 shadow-sm space-y-3">
            <h3 className="font-bold text-gray-900 flex items-center gap-2"><CheckCircle2 size={18} className="text-light-primary" /> Fertilizer & Bio-Khaat Dates</h3>
            <p className="text-sm text-gray-700">Next Fertilizer / Jeevamrut Date: <strong className="text-light-primary">{crop.nextFertilizer}</strong></p>
            <p className="text-xs text-gray-500">Soil: {farm?.soilType} (pH {farm?.soilPH}) • {farm?.nitrogen}</p>
          </div>
        </div>
      )}

      {tab === 'weather' && (
        <div className="bg-white p-5 rounded-3xl border border-gray-100 shadow-sm space-y-4">
          <div className="flex items-center gap-2 text-amber-900 font-bold">
            <AlertTriangle size={18} className="text-amber-600" /> Weather Prediction & Side-Effects on {crop.name}
          </div>
          <p className="text-sm text-gray-700">{WEATHER_EFFECTS[crop.name] || WEATHER_EFFECTS.Cotton}</p>
          <div className="bg-sky-50 border border-sky-200 rounded-2xl p-4 text-xs text-sky-900">
            <strong>48-Hr Forecast ({farm?.village}):</strong> 29°C • 65% Rain Probability • 14 km/h Wind → <strong>Postpone foliar spray today</strong>.
          </div>
        </div>
      )}

      {tab === 'chat' && (
        <div className="bg-white rounded-3xl border border-gray-100 shadow-sm overflow-hidden flex flex-col h-[420px]">
          <div className="bg-light-primary text-white px-5 py-3 flex items-center justify-between">
            <span className="font-bold text-sm">{crop.name} ({crop.variety}) — Scoped AI Advisor</span>
            <span className="text-[11px] bg-white/15 px-2.5 py-0.5 rounded-full">Offline Context Active</span>
          </div>
          <div className="flex-1 p-4 overflow-y-auto space-y-2.5 bg-gray-50">
            {(crop.chatHistory || []).map((m, i) => (
              <div key={i} className={`max-w-[85%] p-3 rounded-2xl text-sm ${m.sender === 'ai' ? 'bg-white border border-gray-100 text-gray-800 self-start' : 'bg-light-primary text-white ml-auto'}`}>
                {m.text}
              </div>
            ))}
          </div>
          <div className="p-3 bg-white border-t border-gray-100 flex items-center gap-2">
            <button onClick={handleVoice} className={`p-2 rounded-full border ${listening ? 'bg-red-500 text-white' : 'bg-gray-50 text-light-primary'}`}>
              <Mic size={16} />
            </button>
            <input
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleCropChat(chatInput)}
              placeholder={`Ask about ${crop.name} growth, weather risk, or treatment...`}
              className="flex-1 bg-gray-50 border border-gray-200 rounded-full px-4 py-2 text-sm outline-none"
            />
            <button onClick={() => handleCropChat(chatInput)} className="bg-light-primary text-white p-2.5 rounded-full">
              <Send size={16} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default CropProfilePage;
