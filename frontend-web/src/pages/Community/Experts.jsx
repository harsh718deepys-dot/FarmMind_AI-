import React, { useEffect, useState } from 'react';
import { Phone, Video, MapPin, MessageSquare, Send, Users } from 'lucide-react';
import { AGRO_SHOPS, EXPERTS_LIST } from '../../data/farmData';
import { useFarmMind } from '../../context/FarmMindContext';

const Experts = ({ initialTab = 'experts' }) => {
  const { communityPosts, addCommunityPost, activeCrop } = useFarmMind();
  const [tab, setTab] = useState(initialTab);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);
  const [postText, setPostText] = useState('');
  const [callBanner, setCallBanner] = useState('');

  const handlePost = (e) => {
    e.preventDefault();
    if (!postText.trim()) return;
    addCommunityPost(postText.trim(), activeCrop.name);
    setPostText('');
  };

  return (
    <div className="p-4 md:p-6 max-w-5xl mx-auto space-y-5 pb-24">
      <div>
        <h1 className="text-2xl md:text-3xl font-extrabold text-gray-900">Experts, Community & Agro-Shops</h1>
        <p className="text-sm text-gray-500">Live mentor calls, farmer community chat, and nearby agro-input stores</p>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-gray-200 pb-2 overflow-x-auto">
        {[
          { id: 'experts', label: 'Expert Call & Live Meet', icon: <Video size={15} /> },
          { id: 'community', label: 'Community Chat', icon: <MessageSquare size={15} /> },
          { id: 'shops', label: 'Agro-Shop Finder', icon: <MapPin size={15} /> },
        ].map((item) => (
          <button
            key={item.id}
            onClick={() => setTab(item.id)}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-colors ${
              tab === item.id ? 'bg-krishi-green text-white' : 'bg-white text-gray-600 border border-gray-200'
            }`}
          >
            {item.icon} {item.label}
          </button>
        ))}
      </div>

      {callBanner && (
        <div className="bg-krishi-green-light border border-krishi-green text-krishi-green-dark px-4 py-3 rounded-2xl text-xs font-bold">
          {callBanner}
        </div>
      )}

      {tab === 'experts' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {EXPERTS_LIST.map((ex) => (
            <div key={ex.id} className="bg-white p-5 rounded-3xl border border-gray-100 shadow-sm flex flex-col justify-between space-y-4">
              <div>
                <span className="text-[11px] font-bold bg-krishi-green-light text-krishi-green-dark px-2.5 py-0.5 rounded-full">{ex.status}</span>
                <h3 className="font-bold text-gray-900 text-lg mt-2">{ex.name}</h3>
                <p className="text-xs text-gray-500">{ex.role}</p>
                <p className="text-xs text-gray-700 mt-2"><strong>Focus:</strong> {ex.crops}</p>
                <p className="text-xs text-gray-700"><strong>Languages:</strong> {ex.lang}</p>
              </div>
              <div className="flex gap-2">
                <a
                  href={`tel:${ex.phone}`}
                  onClick={() => setCallBanner(`Dialing ${ex.name} (${ex.phone})...`)}
                  className="flex-1 bg-krishi-green text-white text-xs font-bold py-2.5 rounded-xl flex items-center justify-center gap-1.5"
                >
                  <Phone size={14} /> Call
                </a>
                <button
                  onClick={() => setCallBanner(`Live Mentor Meet room queued with ${ex.name}. Check your SMS/notification when online.`)}
                  className="flex-1 bg-krishi-cream border border-krishi-green text-krishi-green-dark text-xs font-bold py-2.5 rounded-xl flex items-center justify-center gap-1.5"
                >
                  <Video size={14} /> Live Meet
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'community' && (
        <div className="space-y-4">
          <form onSubmit={handlePost} className="bg-white p-4 rounded-2xl border border-gray-100 shadow-sm flex gap-2">
            <input
              value={postText}
              onChange={(e) => setPostText(e.target.value)}
              placeholder={`Share a tip or question about ${activeCrop.name}...`}
              className="flex-1 bg-gray-50 border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-krishi-green"
            />
            <button type="submit" className="bg-krishi-green text-white px-4 py-2.5 rounded-xl font-bold text-xs flex items-center gap-1.5">
              <Send size={14} /> Post
            </button>
          </form>

          <div className="space-y-3">
            {communityPosts.map((p) => (
              <div key={p.id} className="bg-white p-4 rounded-2xl border border-gray-100 shadow-sm space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-gray-900 flex items-center gap-1.5"><Users size={14} className="text-krishi-green" /> {p.author}</span>
                  <span className="bg-krishi-green-light text-krishi-green-dark font-bold px-2 py-0.5 rounded-full">{p.crop} • {p.time}</span>
                </div>
                <p className="text-sm text-gray-700">{p.text}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'shops' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {AGRO_SHOPS.map((shop) => (
            <div key={shop.id} className="bg-white p-5 rounded-3xl border border-gray-100 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-krishi-green-dark bg-krishi-green-light px-2.5 py-0.5 rounded-full">{shop.distance}</span>
                <span className="text-[11px] text-gray-500">{shop.open}</span>
              </div>
              <div>
                <h3 className="font-bold text-gray-900">{shop.name}</h3>
                <p className="text-xs text-gray-500">{shop.village}</p>
              </div>
              <div className="flex flex-wrap gap-1">
                {shop.stock.map((item) => (
                  <span key={item} className="text-[11px] bg-gray-100 text-gray-700 px-2 py-0.5 rounded-md">{item}</span>
                ))}
              </div>
              <a href={`tel:${shop.phone}`} className="w-full bg-krishi-green text-white text-xs font-bold py-2.5 rounded-xl flex items-center justify-center gap-1.5">
                <Phone size={14} /> Call Shop ({shop.phone})
              </a>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default Experts;
