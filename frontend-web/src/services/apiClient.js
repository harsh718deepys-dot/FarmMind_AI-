// Shared backend API client with HTTP-only cookie + Bearer fallback + Wi-Fi / ADB / Emulator auto-discovery

const TOKEN_STORAGE_KEY = 'farmmind_auth_token';
const CUSTOM_SERVER_KEY = 'farmmind_custom_api_base';
let resolvedAndroidBase = null;

function isAndroidWebViewHost() {
  return (
    typeof window !== 'undefined' &&
    (window.location.hostname === 'appassets.androidplatform.net' ||
      typeof window.FarmMindAndroid !== 'undefined')
  );
}

export function getCustomServerUrl() {
  try {
    return (localStorage.getItem(CUSTOM_SERVER_KEY) || '').trim().replace(/\/+$/, '');
  } catch {
    return '';
  }
}

export function setCustomServerUrl(url) {
  resolvedAndroidBase = null;
  try {
    const clean = String(url || '').trim().replace(/\/+$/, '');
    if (clean) {
      localStorage.setItem(CUSTOM_SERVER_KEY, clean);
    } else {
      localStorage.removeItem(CUSTOM_SERVER_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

function getAndroidCandidateBases() {
  const custom = getCustomServerUrl();
  const lan = (import.meta.env.VITE_LAN_API_BASE || '').trim().replace(/\/+$/, '');
  return Array.from(
    new Set([custom, 'http://127.0.0.1:8000', lan, 'http://10.0.2.2:8000'].filter(Boolean))
  );
}

export function getApiBaseUrl() {
  const configured = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
  if (configured) return configured;
  if (isAndroidWebViewHost()) {
    return resolvedAndroidBase || getAndroidCandidateBases()[0] || 'http://127.0.0.1:8000';
  }
  if (typeof window !== 'undefined' && window.location.protocol.startsWith('http')) {
    // Vite dev server proxies /api -> http://127.0.0.1:8000; same-origin works cleanly in production
    return '';
  }
  return '';
}

export function getStoredToken() {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function setStoredToken(token) {
  try {
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota errors
  }
}

async function fetchWithBase(base, path, options, headers) {
  const controller = new AbortController();
  const timeoutMs = options.timeoutMs || 10000;
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${base}${path}`, {
      ...options,
      headers,
      credentials: 'include',
      signal: options.signal || controller.signal,
    });
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      throw new Error(`Unexpected response type from ${path}`);
    }
    const data = await res.json();
    if (!res.ok) {
      const err = new Error(data?.detail || `HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }
    return data;
  } finally {
    clearTimeout(timer);
  }
}

async function resolveWorkingAndroidBase() {
  const candidates = getAndroidCandidateBases();
  const probes = candidates.map(async (base) => {
    const data = await fetchWithBase(base, '/api/v1/sync/health', { method: 'GET', timeoutMs: 2200 }, new Headers());
    if (!data?.confirmed) throw new Error('Invalid health probe');
    return base;
  });
  return Promise.any(probes);
}

export async function apiRequest(path, options = {}) {
  const token = getStoredToken();
  const headers = new Headers(options.headers || {});
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (!(options.body instanceof FormData) && options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const configured = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
  if (!configured && isAndroidWebViewHost()) {
    if (!resolvedAndroidBase) {
      try {
        resolvedAndroidBase = await resolveWorkingAndroidBase();
      } catch {
        throw new Error('Backend unreachable');
      }
    }
    try {
      return await fetchWithBase(resolvedAndroidBase, path, options, headers);
    } catch (err) {
      if (err.status) throw err;
      // Clear cached base on network loss and re-probe once (e.g., switched from adb reverse to Wi-Fi)
      resolvedAndroidBase = null;
      try {
        resolvedAndroidBase = await resolveWorkingAndroidBase();
        return await fetchWithBase(resolvedAndroidBase, path, options, headers);
      } catch (retryErr) {
        if (retryErr?.status) throw retryErr;
        throw err;
      }
    }
  }

  return fetchWithBase(getApiBaseUrl(), path, options, headers);
}
