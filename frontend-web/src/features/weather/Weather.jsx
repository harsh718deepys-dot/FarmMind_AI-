import React from 'react';
import { CloudRain, Wind, Droplets, Sun, AlertTriangle, CheckCircle2, Volume2 } from 'lucide-react';
import { useFarmMind } from '../../context/FarmMindContext';

const FORECAST = [
  { day: 'Today', temp: '29°C', rain: '65%', wind: '14 km/h', spray: 'Avoid' },
  { day: 'Tomorrow', temp: '28°C', rain: '45%', wind: '12 km/h', spray: 'Caution' },
  { day: 'Day 3', temp: '31°C', rain: '10%', wind: '8 km/h', spray: 'Ideal' },
  { day: 'Day 4', temp: '32°C', rain: '5%', wind: '7 km/h', spray: 'Ideal' },
  { day: 'Day 5', temp: '30°C', rain: '20%', wind: '10 km/h', spray: 'Good' },
];

const Weather = () => {
  const { activeCrop, profile, speak, t } = useFarmMind();

  return (
    <div className="p-4 md:p-6 max-w-5xl mx-auto space-y-6 pb-24">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-extrabold text-gray-900">Weather, Rainfall & Smart Irrigation</h1>
          <p className="text-sm text-gray-500">{profile.village} • Cached offline for rural low-connectivity use</p>
        </div>
        <button
          onClick={() => speak(`Weather advisory for ${profile.village}: 65 percent rain expected today. Postpone pesticide spray and skip irrigation for ${activeCrop.name}.`)}
          className="inline-flex items-center gap-1.5 bg-white border border-krishi-green text-krishi-green-dark text-xs font-bold px-3.5 py-2 rounded-xl self-start"
        >
          <Volume2 size={15} /> {t('readAloud')}
        </button>
      </div>

      {/* Rainfall Warning & Smart Irrigation Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-amber-50 border border-amber-200 rounded-3xl p-5 space-y-2">
          <div className="flex items-center gap-2 text-amber-900 font-bold">
            <AlertTriangle size={20} className="text-amber-600" /> {t('rainfall')}
          </div>
          <p className="text-sm text-amber-900">
            <strong>65% Rain Probability today.</strong> Avoid chemical or Bio-Khaat foliar sprays for the next 24 hours to prevent wash-off. Clear bund drainage in low-lying plots.
          </p>
        </div>

        <div className="bg-sky-50 border border-sky-200 rounded-3xl p-5 space-y-2">
          <div className="flex items-center gap-2 text-sky-900 font-bold">
            <Droplets size={20} className="text-sky-600" /> {t('irrigation')}
          </div>
          <p className="text-sm text-sky-900">
            <strong>Irrigation Not Needed Today.</strong> Expected rainfall + 72% humidity meets {activeCrop.name} water demand. Next drip/furrow irrigation suggested on Day 3.
          </p>
        </div>
      </div>

      {/* 5-Day Forecast & Spray Feasibility */}
      <div className="bg-white rounded-3xl p-5 border border-gray-100 shadow-sm">
        <h2 className="font-bold text-gray-900 mb-4">5-Day Outlook & Spray Feasibility Index</h2>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {FORECAST.map((f) => (
            <div key={f.day} className="p-4 rounded-2xl bg-gray-50 border border-gray-100 text-center space-y-1.5">
              <p className="text-xs font-bold text-gray-500">{f.day}</p>
              <div className="flex justify-center">
                {parseInt(f.rain, 10) > 40 ? <CloudRain className="text-sky-600" size={24} /> : <Sun className="text-amber-500" size={24} />}
              </div>
              <p className="text-lg font-extrabold text-gray-900">{f.temp}</p>
              <p className="text-[11px] text-gray-600">Rain: {f.rain}</p>
              <p className="text-[11px] text-gray-600 flex items-center justify-center gap-1"><Wind size={11} /> {f.wind}</p>
              <span className={`inline-block text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                f.spray === 'Ideal' || f.spray === 'Good' ? 'bg-green-100 text-green-800' : f.spray === 'Caution' ? 'bg-amber-100 text-amber-800' : 'bg-red-100 text-red-700'
              }`}>
                Spray: {f.spray}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-krishi-green-light/40 border border-krishi-green-light rounded-2xl p-4 flex items-center gap-3 text-xs text-krishi-green-dark font-medium">
        <CheckCircle2 size={18} className="flex-shrink-0" />
        Best spray window: Early morning (6:00–9:30 AM) or late evening (4:30–6:30 PM) when wind speed is below 15 km/h.
      </div>
    </div>
  );
};

export default Weather;
