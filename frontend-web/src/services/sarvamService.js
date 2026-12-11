// Sarvam AI Integration (Translation & Text-to-Speech for English, Hindi, Marathi)
// Uses VITE_API_BASE_URL (/api/v1/sarvam/*) or VITE_SARVAM_API_KEY from .env,
// falling back transparently to browser Web Speech API when key is not configured.

const SARVAM_BASE = 'https://api.sarvam.ai';
const CACHE_KEY = 'farmmind_sarvam_tr_cache_v1';

const LANG_MAP = {
  en: 'en-IN',
  hi: 'hi-IN',
  mr: 'mr-IN',
};

let activeAudio = null;
let activeAudioUrl = null;

export function isSarvamConfigured() {
  return Boolean(import.meta.env.VITE_API_BASE_URL || import.meta.env.VITE_SARVAM_API_KEY);
}

function readTrCache() {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) || '{}');
  } catch {
    return {};
  }
}

function writeTrCache(cache) {
  try {
    const keys = Object.keys(cache);
    if (keys.length > 600) {
      for (const k of keys.slice(0, keys.length - 500)) delete cache[k];
    }
    localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch {
    // Ignore storage quota errors
  }
}

export function getCachedSarvamTranslation(text, targetLang) {
  if (!text || targetLang === 'en') return null;
  const cache = readTrCache();
  return cache[`${targetLang}:${text}`] || null;
}

/**
 * Translate text via Sarvam AI (POST https://api.sarvam.ai/translate) with local cache.
 */
export async function translateWithSarvam(text, sourceLang = 'en', targetLang = 'mr') {
  if (!text || sourceLang === targetLang) return { text, provider: 'none' };

  const cached = getCachedSarvamTranslation(text, targetLang);
  if (cached) return { text: cached, provider: 'Sarvam Cache' };

  const src = LANG_MAP[sourceLang] || 'en-IN';
  const tgt = LANG_MAP[targetLang] || 'mr-IN';
  const backendBase = import.meta.env.VITE_API_BASE_URL || '';

  let resultText = null;
  let provider = 'Sarvam AI';

  if (backendBase) {
    const res = await fetch(`${backendBase}/api/v1/sarvam/translate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, sourceLang: src, targetLang: tgt }),
    });
    if (!res.ok) throw new Error(`Sarvam proxy error HTTP ${res.status}`);
    const data = await res.json();
    resultText = data.translatedText || text;
    provider = 'Sarvam AI (Backend)';
  } else {
    const apiKey = import.meta.env.VITE_SARVAM_API_KEY;
    if (!apiKey) throw new Error('VITE_SARVAM_API_KEY is not configured');

    const res = await fetch(`${SARVAM_BASE}/translate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'api-subscription-key': apiKey,
      },
      body: JSON.stringify({
        input: text.slice(0, 1800),
        source_language_code: src,
        target_language_code: tgt,
        model: 'sarvam-translate:v1',
      }),
    });
    if (!res.ok) throw new Error(`Sarvam translate HTTP ${res.status}`);
    const data = await res.json();
    resultText = data.translated_text || text;
  }

  const cache = readTrCache();
  cache[`${targetLang}:${text}`] = resultText;
  writeTrCache(cache);
  return { text: resultText, provider };
}

function cleanSpeechText(raw, lang = 'en') {
  const rangeWord = lang === 'hi' ? ' से ' : lang === 'mr' ? ' ते ' : ' to ';
  const percentWord = lang === 'hi' ? ' प्रतिशत' : lang === 'mr' ? ' टक्के' : ' percent';
  const degWord = lang === 'hi' ? ' डिग्री सेल्सियस' : lang === 'mr' ? ' अंश सेल्सिअस' : ' degrees';
  const perLiter = lang === 'hi' ? ' प्रति लीटर' : lang === 'mr' ? ' प्रति लिटर' : ' per liter';
  const perAcre = lang === 'hi' ? ' प्रति एकड़' : lang === 'mr' ? ' प्रति एकर' : ' per acre';
  const perHa = lang === 'hi' ? ' प्रति हेक्टेयर' : lang === 'mr' ? ' प्रति हेक्टर' : ' per hectare';

  let out = String(raw || '')
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/\*\*/g, '')
    .replace(/[#_`]/g, '')
    .replace(/[•|]/g, ', ')
    .replace(/\s*[→>-]+\s*(?=\w)/g, ', then ')
    .replace(/(\d+)\s*[×xX]\s*(\d+)/g, '$1 by $2')
    .replace(/(\d+)\s*[–-]\s*(\d+)/g, `$1${rangeWord}$2`)
    .replace(/ml\s*\/\s*l\b/gi, `ml${perLiter}`)
    .replace(/gms?\s*\/\s*l\b/gi, `grams${perLiter}`)
    .replace(/\bg\s*\/\s*l\b/gi, `grams${perLiter}`)
    .replace(/kg\s*\/\s*acre\b/gi, `kilograms${perAcre}`)
    .replace(/kg\s*\/\s*ha\b/gi, `kilograms${perHa}`)
    .replace(/\bl\s*\/\s*acre\b/gi, `liters${perAcre}`)
    .replace(/km\s*\/\s*h\b/gi, 'kilometers per hour')
    .replace(/\bpH\b/g, 'P H')
    .replace(/@\s*/g, 'at ')
    .replace(/°\s*C\b/gi, degWord)
    .replace(/%/g, percentWord)
    .replace(/&/g, lang === 'en' ? ' and ' : ' ')
    .replace(/([A-Za-z\u0900-\u097F])\s*\/\s*([A-Za-z\u0900-\u097F])/g, '$1, $2')
    .replace(/\(([^)]+)\)/g, ', $1, ')
    .replace(/:\s*/g, '. ')
    .replace(/\n+/g, '. ')
    .replace(/,\s*,+/g, ',')
    .replace(/\.\s*\.+/g, '.')
    .replace(/\s+/g, ' ')
    .trim();

  // Read common NPK ratios smoothly instead of sounding like timestamps
  out = out.replace(/\b(\d{2}):(\d{2}):(\d{2})\b/g, '$1 $2 $3');
  return out;
}

function base64WavToObjectUrl(b64) {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: 'audio/wav' });
  return URL.createObjectURL(blob);
}

function splitSpeechChunks(text, maxLen = 420) {
  if (text.length <= maxLen) return [text];
  const sentences = text.split(/(?<=[.!?।])\s+/);
  const chunks = [];
  let current = '';
  for (const s of sentences) {
    if (!s) continue;
    if ((current + ' ' + s).trim().length <= maxLen) {
      current = (current + ' ' + s).trim();
    } else {
      if (current) chunks.push(current);
      current = s.slice(0, maxLen);
    }
  }
  if (current) chunks.push(current);
  return chunks.length ? chunks : [text.slice(0, maxLen)];
}

export function stopActiveSpeech() {
  if (activeAudio) {
    try {
      activeAudio.pause();
      activeAudio.currentTime = 0;
    } catch {
      // ignore
    }
    activeAudio = null;
  }
  if (activeAudioUrl) {
    try {
      URL.revokeObjectURL(activeAudioUrl);
    } catch {
      // ignore
    }
    activeAudioUrl = null;
  }
  if (typeof window !== 'undefined' && typeof window.FarmMindAndroid?.stopSpeaking === 'function') {
    try {
      window.FarmMindAndroid.stopSpeaking();
    } catch {
      // ignore
    }
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

/**
 * Speak text using Sarvam TTS (bulbul:v3) when online & configured,
 * falling back to native Android TextToSpeech or browser Web Speech API.
 */
export async function speakWithSarvamOrFallback(text, lang = 'en') {
  const clean = cleanSpeechText(text, lang);
  if (!clean) return;
  stopActiveSpeech();

  const apiKey = import.meta.env.VITE_SARVAM_API_KEY;
  const langCode = LANG_MAP[lang] || 'en-IN';
  const chunks = splitSpeechChunks(clean, 340);
  const online = typeof navigator === 'undefined' ? true : navigator.onLine !== false;

  if (apiKey && online) {
    try {
      for (const chunk of chunks) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 8000);
        const res = await fetch(`${SARVAM_BASE}/text-to-speech`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'api-subscription-key': apiKey,
          },
          body: JSON.stringify({
            text: chunk,
            target_language_code: langCode,
            speaker: 'priya',
            model: 'bulbul:v3',
            pace: 0.92,
            enable_preprocessing: true,
          }),
          signal: controller.signal,
        }).finally(() => clearTimeout(timer));
        if (!res.ok) throw new Error(`Sarvam TTS HTTP ${res.status}`);
        const data = await res.json();
        const b64 = data?.audios?.[0];
        if (!b64) throw new Error('Empty audio payload');

        await new Promise((resolve, reject) => {
          const objUrl = base64WavToObjectUrl(b64);
          const audio = new Audio(objUrl);
          activeAudio = audio;
          activeAudioUrl = objUrl;
          const cleanupUrl = () => {
            if (activeAudio === audio) activeAudio = null;
            if (activeAudioUrl === objUrl) {
              try {
                URL.revokeObjectURL(objUrl);
              } catch {
                // ignore
              }
              activeAudioUrl = null;
            }
          };
          audio.onended = () => {
            cleanupUrl();
            resolve();
          };
          audio.onerror = () => {
            cleanupUrl();
            reject(new Error('Audio element error'));
          };
          audio.play().catch((playErr) => {
            cleanupUrl();
            reject(playErr || new Error('Audio playback blocked'));
          });
        });
      }
      return;
    } catch {
      // Fall back to Android native TTS / Web Speech below
    }
  }

  if (typeof window !== 'undefined' && typeof window.FarmMindAndroid?.speakText === 'function') {
    try {
      if (window.FarmMindAndroid.speakText(clean, langCode)) return;
    } catch {
      // Fall through to browser Web Speech API
    }
  }

  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const voices = window.speechSynthesis.getVoices() || [];
  const matchingVoice =
    voices.find((v) => v.lang?.toLowerCase() === langCode.toLowerCase()) ||
    voices.find((v) => v.lang?.toLowerCase().startsWith(lang.toLowerCase()));

  const utter = new SpeechSynthesisUtterance(clean);
  utter.lang = langCode;
  if (matchingVoice) utter.voice = matchingVoice;
  utter.rate = 0.95;
  window.speechSynthesis.speak(utter);
}

/**
 * Voice input (Speech-to-Text): uses Android native Google SpeechRecognizer inside APK,
 * or browser Web Speech API (Chrome / Edge).
 */
export function startSpeechRecognition(lang = 'en', onResult, onError) {
  const langCode = LANG_MAP[lang] || 'en-IN';

  if (typeof window !== 'undefined' && typeof window.FarmMindAndroid?.startNativeVoiceInput === 'function') {
    let settled = false;
    let timer = null;
    const cleanup = () => {
      window.removeEventListener('farmmind:voice-result', onNativeResult);
      window.removeEventListener('farmmind:voice-error', onNativeErr);
      if (timer) clearTimeout(timer);
    };
    const onNativeResult = (e) => {
      if (settled) return;
      settled = true;
      cleanup();
      const transcript = String(e?.detail?.text || '').trim();
      if (transcript) {
        onResult?.(transcript);
      } else {
        onError?.('cancelled');
      }
    };
    const onNativeErr = (e) => {
      if (settled) return;
      settled = true;
      cleanup();
      onError?.(e?.detail?.error || 'Could not capture voice.');
    };

    window.addEventListener('farmmind:voice-result', onNativeResult);
    window.addEventListener('farmmind:voice-error', onNativeErr);
    timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        cleanup();
        onError?.('Voice input timed out.');
      }
    }, 35000);

    try {
      const started = window.FarmMindAndroid.startNativeVoiceInput(langCode);
      if (!started) {
        settled = true;
        cleanup();
        onError?.('Native voice recognizer is unavailable on this device.');
      }
    } catch {
      settled = true;
      cleanup();
      onError?.('Failed to start Android voice recognition.');
    }
    return;
  }

  const SR = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
  if (!SR) {
    onError?.('Voice input requires Google Chrome / Edge or the FarmMind Android app.');
    return;
  }
  let finished = false;
  const recognition = new SR();
  recognition.lang = langCode;
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;
  recognition.onresult = (e) => {
    finished = true;
    const transcript = e.results?.[0]?.[0]?.transcript || '';
    if (transcript) onResult?.(transcript);
    else onError?.('No speech detected.');
  };
  recognition.onerror = (ev) => {
    finished = true;
    const code = ev?.error || '';
    if (code === 'not-allowed') {
      onError?.('Microphone permission denied. Please allow microphone access.');
    } else if (code === 'no-speech' || code === 'aborted') {
      onError?.('cancelled');
    } else {
      onError?.('Could not capture voice. Please try again.');
    }
  };
  recognition.onend = () => {
    if (!finished) {
      finished = true;
      onError?.('cancelled');
    }
  };
  try {
    recognition.start();
  } catch {
    onError?.('Microphone could not be started.');
  }
}
