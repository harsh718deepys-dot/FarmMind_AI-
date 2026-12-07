import React, { useState } from 'react';
import { Bot, X, Send, Mic, Volume2, Leaf } from 'lucide-react';
import { DISEASE_LIBRARY, KNOWLEDGE_BASE } from '../../data/farmData';
import { useFarmMind } from '../../context/FarmMindContext';

const ChatbotFAB = () => {
  const { speak, startVoiceInput, t } = useFarmMind();
  const [isOpen, setIsOpen] = useState(false);
  const [listening, setListening] = useState(false);
  const [messages, setMessages] = useState([
    { text: 'Namaste! Ask me offline about Cotton, Maize, or Rice diseases, Bio-Khaat, irrigation, or fertilizer.', sender: 'ai', tag: 'Offline KB' }
  ]);
  const [input, setInput] = useState('');

  const quickPrompts = ['Rice Blast treatment', 'Jeevamrut recipe', 'Irrigation rain rule', 'Cotton Aphids'];

  const findOfflineAnswer = (query) => {
    const q = query.toLowerCase();
    const diseaseHit = DISEASE_LIBRARY.find((d) =>
      q.includes(d.name.toLowerCase()) ||
      (q.includes(d.crop.toLowerCase()) && (q.includes('blight') || q.includes('rust') || q.includes('aphid') || q.includes('blast') || q.includes('pest')))
    );
    if (diseaseHit) {
      return {
        text: `${diseaseHit.crop} • ${diseaseHit.name}\n• Chemical: ${diseaseHit.chemical}\n• Organic: ${diseaseHit.organic}\n• Precaution: ${diseaseHit.precautions}`,
        tag: `${diseaseHit.crop} ${diseaseHit.type}`,
      };
    }
    const kbHit = KNOWLEDGE_BASE.find((k) =>
      q.split(/\s+/).some((w) => w.length > 3 && (k.title.toLowerCase().includes(w) || k.body.toLowerCase().includes(w) || k.category.toLowerCase().includes(w)))
    );
    if (kbHit) {
      return { text: `${kbHit.title}\n${kbHit.body}`, tag: kbHit.category };
    }
    return {
      text: 'Try asking about Rice Blast, Cotton Aphids, Maize Common Rust, Jeevamrut, Neemastra, or Irrigation & Rain rules.',
      tag: 'Tip',
    };
  };

  const handleSend = (text) => {
    if (!text.trim()) return;
    setMessages((prev) => [...prev, { text, sender: 'user' }]);
    setInput('');
    const res = findOfflineAnswer(text);
    setTimeout(() => {
      setMessages((prev) => [...prev, { text: res.text, sender: 'ai', tag: res.tag }]);
    }, 150);
  };

  const handleVoice = () => {
    setListening(true);
    startVoiceInput(
      (transcript) => {
        setListening(false);
        handleSend(transcript);
      },
      () => setListening(false)
    );
  };

  return (
    <div className="fixed bottom-24 right-4 md:bottom-8 md:right-8 z-50">
      {isOpen ? (
        <div className="bg-white rounded-2xl shadow-2xl w-80 md:w-96 flex flex-col overflow-hidden border border-krishi-green-light">
          <div className="bg-krishi-green text-white p-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Bot size={22} />
              <div>
                <h3 className="font-bold text-sm">{t('appTitle')} Assistant</h3>
                <p className="text-[11px] text-krishi-green-light">{t('offlineReady')} • Voice + KB</p>
              </div>
            </div>
            <button onClick={() => setIsOpen(false)} className="hover:bg-krishi-green-dark p-1 rounded-full">
              <X size={18} />
            </button>
          </div>

          <div className="h-72 p-3 overflow-y-auto bg-gray-50 flex flex-col gap-2.5">
            {messages.map((msg, idx) => (
              <div
                key={idx}
                className={`max-w-[88%] p-3 rounded-2xl text-xs sm:text-sm whitespace-pre-line ${msg.sender === 'ai'
                  ? 'bg-white border border-gray-100 text-gray-700 self-start rounded-tl-none'
                  : 'bg-krishi-green text-white self-end rounded-tr-none'
                  }`}
              >
                {msg.text}
                {msg.sender === 'ai' && (
                  <div className="mt-2 pt-1.5 border-t border-gray-100 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 text-[10px] bg-krishi-cream text-krishi-green-dark px-2 py-0.5 rounded-full">
                      <Leaf size={10} /> {msg.tag}
                    </span>
                    <button
                      onClick={() => speak(msg.text)}
                      className="inline-flex items-center gap-1 text-[10px] text-krishi-green-dark font-semibold hover:underline"
                    >
                      <Volume2 size={12} /> {t('readAloud')}
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="px-3 py-2 bg-white flex overflow-x-auto gap-1.5 no-scrollbar border-t border-gray-50">
            {quickPrompts.map((prompt, idx) => (
              <button
                key={idx}
                onClick={() => handleSend(prompt)}
                className="whitespace-nowrap text-[11px] bg-krishi-cream border border-krishi-green-light text-krishi-green-dark px-2.5 py-1 rounded-full hover:bg-krishi-green-light"
              >
                {prompt}
              </button>
            ))}
          </div>

          <div className="p-2.5 bg-white border-t border-gray-100 flex items-center gap-1.5">
            <button
              onClick={handleVoice}
              title={t('voiceAsk')}
              className={`p-2 rounded-full border transition-colors ${listening ? 'bg-red-500 text-white border-red-500 animate-pulse' : 'bg-krishi-cream text-krishi-green-dark border-krishi-green-light hover:bg-krishi-green-light'
                }`}
            >
              <Mic size={16} />
            </button>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSend(input)}
              placeholder={listening ? 'Listening...' : 'Ask offline...'}
              className="flex-1 bg-gray-50 border border-gray-200 rounded-full px-3.5 py-1.5 text-sm focus:outline-none focus:border-krishi-green"
            />
            <button
              onClick={() => handleSend(input)}
              className="bg-krishi-green text-white p-2 rounded-full hover:bg-krishi-green-dark flex-shrink-0"
            >
              <Send size={16} />
            </button>
          </div>
        </div>
      ) : (
        <button
          onClick={() => setIsOpen(true)}
          className="bg-krishi-green text-white p-4 rounded-full shadow-xl hover:shadow-2xl hover:scale-105 transition-all flex items-center justify-center"
        >
          <Bot size={26} />
        </button>
      )}
    </div>
  );
};

export default ChatbotFAB;
