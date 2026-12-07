import React, { useState } from 'react';
import { CheckCircle2, Plus, Bell } from 'lucide-react';
import { useFarmMind } from '../context/FarmMindContext';

const Tasks = () => {
  const { reminders, toggleReminder, addReminder } = useFarmMind();
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Irrigation');
  const [due, setDue] = useState('Tomorrow, 7:00 AM');

  const handleAdd = (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    addReminder(title.trim(), category, due);
    setTitle('');
  };

  return (
    <div className="p-4 md:p-6 max-w-4xl mx-auto space-y-5 pb-24">
      <div>
        <h1 className="text-2xl md:text-3xl font-extrabold text-gray-900 flex items-center gap-2">
          <Bell className="text-krishi-green" /> Farming Reminders
        </h1>
        <p className="text-sm text-gray-500">Irrigation, leaf monitoring, and spray schedules saved offline</p>
      </div>

      <form onSubmit={handleAdd} className="bg-white p-4 rounded-2xl border border-gray-100 shadow-sm grid grid-cols-1 sm:grid-cols-4 gap-2.5">
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Add reminder (e.g. Check Cotton leaves)..."
          className="sm:col-span-2 bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-sm"
        />
        <select value={category} onChange={(e) => setCategory(e.target.value)} className="bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-sm">
          <option value="Irrigation">Irrigation</option>
          <option value="Monitoring">Monitoring</option>
          <option value="Spray">Spray</option>
          <option value="Fertilizer">Fertilizer</option>
        </select>
        <button type="submit" className="bg-krishi-green text-white font-bold rounded-xl py-2 px-4 text-sm flex items-center justify-center gap-1.5">
          <Plus size={16} /> Add
        </button>
      </form>

      <div className="space-y-2.5">
        {reminders.map((r) => (
          <div
            key={r.id}
            onClick={() => toggleReminder(r.id)}
            className={`p-4 rounded-2xl border flex items-center justify-between cursor-pointer transition-colors ${
              r.done ? 'bg-gray-50 border-gray-100 opacity-60' : 'bg-white border-krishi-green-light shadow-sm'
            }`}
          >
            <div className="flex items-center gap-3">
              <CheckCircle2 size={20} className={r.done ? 'text-krishi-green' : 'text-gray-300'} />
              <div>
                <p className={`font-bold text-sm ${r.done ? 'line-through text-gray-500' : 'text-gray-900'}`}>{r.title}</p>
                <p className="text-xs text-gray-500">{r.category} • {r.due}</p>
              </div>
            </div>
            <span className="text-xs font-bold text-krishi-green-dark">{r.done ? 'Done' : 'Pending'}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

export default Tasks;
