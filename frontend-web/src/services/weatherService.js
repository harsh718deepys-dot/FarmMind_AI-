// Open-Meteo Live Weather & Geocoding Service (Free, No API Key Required)
// Caches last successful fetch per location in localStorage for offline-first rural resilience.

const WEATHER_CACHE_KEY = 'farmmind_open_meteo_cache_v1';

function readCache(locationKey) {
  try {
    const raw = localStorage.getItem(WEATHER_CACHE_KEY);
    if (!raw) return null;
    const all = JSON.parse(raw);
    return all[locationKey] || null;
  } catch {
    return null;
  }
}

function writeCache(locationKey, payload) {
  try {
    const raw = localStorage.getItem(WEATHER_CACHE_KEY);
    const all = raw ? JSON.parse(raw) : {};
    all[locationKey] = payload;
    localStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify(all));
  } catch {
    // Ignore quota issues
  }
}

export function computeSprayStatus(rainProb, windKmh) {
  if ((rainProb ?? 0) > 40 || (windKmh ?? 0) > 15) return 'Avoid';
  if ((rainProb ?? 0) >= 25 || (windKmh ?? 0) >= 12) return 'Caution';
  return 'Ideal';
}

export function computeCropWeatherAdvisory(cropName, current, today) {
  const humidity = current?.humidity ?? 0;
  const temp = current?.temp ?? 0;
  const rainProb = today?.rainProb ?? 0;
  const rainMm = today?.rainMm ?? 0;
  const wind = current?.wind ?? 0;

  const advisories = [];

  if (rainProb > 40 || rainMm >= 5) {
    advisories.push({
      level: 'warning',
      title: 'Rainfall & Wash-Off Risk',
      detail: `${rainProb}% rain probability (${rainMm} mm expected). Postpone foliar sprays and skip irrigation today.`,
    });
  } else {
    advisories.push({
      level: 'info',
      title: 'Irrigation Guidance',
      detail: `Low rainfall expected (${rainProb}%, ${rainMm} mm). Follow regular stage-wise irrigation for ${cropName}.`,
    });
  }

  if (wind > 15) {
    advisories.push({
      level: 'warning',
      title: 'High Wind Drift Risk',
      detail: `Wind speed is ${wind} km/h (>15 km/h). Avoid spraying to prevent chemical drift.`,
    });
  }

  if (cropName === 'Rice' && humidity >= 78) {
    advisories.push({
      level: 'warning',
      title: 'Rice Blast / Brown Spot Humidity Alert',
      detail: `Humidity is ${humidity}% (>=78%). High fungal risk for Rice Blast — inspect lower leaves and avoid excess Nitrogen.`,
    });
  } else if (cropName === 'Maize' && humidity >= 75 && temp >= 16 && temp <= 26) {
    advisories.push({
      level: 'warning',
      title: 'Maize Common Rust / Gray Leaf Spot Alert',
      detail: `${temp}°C with ${humidity}% humidity favors Rust and Gray Leaf Spot. Monitor lower canopy closely.`,
    });
  } else if (cropName === 'Cotton' && humidity >= 75) {
    advisories.push({
      level: 'warning',
      title: 'Cotton Bacterial Blight & Aphid Risk',
      detail: `Humid conditions (${humidity}% RH) can trigger Bacterial Blight and sucking pests. Check leaf undersides.`,
    });
  }

  return advisories;
}

const GEOCODE_CACHE_KEY = 'farmmind_geocode_cache_v1';

function readGeocodeCache(key) {
  try {
    const raw = localStorage.getItem(GEOCODE_CACHE_KEY);
    return raw ? JSON.parse(raw)[key] || null : null;
  } catch {
    return null;
  }
}

function writeGeocodeCache(key, value) {
  try {
    const raw = localStorage.getItem(GEOCODE_CACHE_KEY);
    const all = raw ? JSON.parse(raw) : {};
    all[key] = value;
    localStorage.setItem(GEOCODE_CACHE_KEY, JSON.stringify(all));
  } catch {
    // Ignore storage issues
  }
}

function extractLocationParts(locationInput) {
  if (!locationInput) return [];
  if (Array.isArray(locationInput)) {
    return locationInput.map((s) => String(s || '').trim()).filter(Boolean);
  }
  if (typeof locationInput === 'object') {
    return [
      locationInput.village,
      locationInput.taluka,
      locationInput.district,
      locationInput.state,
    ].map((s) => String(s || '').trim()).filter(Boolean);
  }
  return String(locationInput)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

async function queryOpenMeteoGeo(name, stateHint = '', districtHint = '') {
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=6&language=en&format=json`;
  const res = await fetch(url);
  if (!res.ok) return null;
  const data = await res.json();
  const results = Array.isArray(data?.results) ? data.results : [];
  if (results.length === 0) return null;

  const inResults = results.filter((r) => (r.country_code || '').toUpperCase() === 'IN');
  const pool = inResults.length > 0 ? inResults : results;

  const stateLow = stateHint.toLowerCase();
  const distLow = districtHint.toLowerCase();
  const best =
    pool.find(
      (r) =>
        (!stateLow || (r.admin1 || '').toLowerCase().includes(stateLow)) &&
        (!distLow || (r.admin2 || '').toLowerCase().includes(distLow))
    ) ||
    pool.find((r) => !stateLow || (r.admin1 || '').toLowerCase().includes(stateLow)) ||
    pool[0];

  if (!best || best.latitude == null || best.longitude == null) return null;
  return {
    name: `${best.name}${best.admin1 ? `, ${best.admin1}` : ''}`,
    latitude: best.latitude,
    longitude: best.longitude,
  };
}

async function queryNominatimGeo(query) {
  try {
    const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&countrycodes=in&format=jsonv2&limit=1`;
    const res = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!res.ok) return null;
    const rows = await res.json();
    const hit = Array.isArray(rows) ? rows[0] : null;
    if (!hit || hit.lat == null || hit.lon == null) return null;
    const shortName = (hit.display_name || query).split(',').slice(0, 2).map((s) => s.trim()).join(', ');
    return {
      name: shortName || query,
      latitude: Number(hit.lat),
      longitude: Number(hit.lon),
    };
  } catch {
    return null;
  }
}

export async function geocodeLocation(locationInput) {
  const parts = Array.from(new Set(extractLocationParts(locationInput)));
  if (parts.length === 0) throw new Error('No location specified');

  const cacheKey = parts.join('|').toLowerCase();
  const cached = readGeocodeCache(cacheKey);
  if (cached) return cached;

  const stateHint = parts.length >= 2 ? parts[parts.length - 1] : '';
  const districtHint = parts.length >= 3 ? parts[parts.length - 2] : '';

  // 1. Try primary query in Open-Meteo (fastest, no strict rate limit)
  const primaryHit = await queryOpenMeteoGeo(parts[0], stateHint, districtHint);
  if (primaryHit) {
    writeGeocodeCache(cacheKey, primaryHit);
    return primaryHit;
  }

  // 2. Try OpenStreetMap Nominatim for rural villages (e.g. "Waghali, Chalisgaon, Jalgaon, Maharashtra")
  const nominatimQueries = parts.length >= 2
    ? [parts.join(', '), `${parts[0]}, ${stateHint}`, parts[0]]
    : [parts[0]];
  for (const nq of Array.from(new Set(nominatimQueries))) {
    const nomHit = await queryNominatimGeo(nq);
    if (nomHit) {
      const resolved = {
        ...nomHit,
        name: parts.length > 1 ? `${parts[0]} (${nomHit.name})` : nomHit.name,
      };
      writeGeocodeCache(cacheKey, resolved);
      return resolved;
    }
  }

  // 3. Fall back progressively to Taluka -> District -> State in Open-Meteo
  for (let i = 1; i < parts.length; i += 1) {
    const broadHit = await queryOpenMeteoGeo(parts[i], stateHint, districtHint);
    if (broadHit) {
      const resolved = {
        ...broadHit,
        name: `${parts[0]} (via ${broadHit.name})`,
      };
      writeGeocodeCache(cacheKey, resolved);
      return resolved;
    }
  }

  throw new Error(`Could not find coordinates for "${parts.join(', ')}"`);
}

/**
 * Reverse-geocode GPS coordinates into { state, district, taluka, village } using OpenStreetMap Nominatim.
 */
export async function reverseGeocodeCoords(latitude, longitude) {
  const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}&addressdetails=1`;
  const res = await fetch(url, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) throw new Error(`Reverse geocoding failed (HTTP ${res.status})`);
  const data = await res.json();
  const addr = data?.address || {};
  return {
    state: addr.state || '',
    district: (addr.state_district || addr.county || '').replace(/\s+District$/i, ''),
    taluka: addr.subdistrict || (addr.state_district && addr.county ? addr.county.replace(/\s+Subdistrict$/i, '') : '') || addr.town || addr.municipality || '',
    village: addr.village || addr.suburb || addr.hamlet || addr.city || '',
    latitude,
    longitude,
  };
}

export function formatLocationString(loc) {
  if (!loc) return '';
  if (typeof loc === 'string') return loc;
  return [loc.village, loc.taluka, loc.district, loc.state].filter(Boolean).join(', ');
}

const POSTAL_CACHE_KEY = 'farmmind_india_post_cache_v1';

/**
 * Fetch verified Talukas (Blocks) and Villages/Towns in India via India Post API,
 * cached in localStorage so previously fetched districts/PINs work offline.
 */
export async function fetchIndiaPostHierarchy({ state, district, pincode, townQuery }) {
  const cacheKey = pincode
    ? `pin:${pincode}`
    : townQuery
    ? `town:${townQuery.toLowerCase()}`
    : `dist:${(state || '').toLowerCase()}:${(district || '').toLowerCase()}`;

  let cache = {};
  try {
    const raw = localStorage.getItem(POSTAL_CACHE_KEY);
    if (raw) cache = JSON.parse(raw);
    if (cache[cacheKey]) return cache[cacheKey];
  } catch {
    // Ignore storage issues
  }

  const endpoint = pincode
    ? `https://api.postalpincode.in/pincode/${encodeURIComponent(pincode)}`
    : `https://api.postalpincode.in/postoffice/${encodeURIComponent(townQuery || district)}`;

  const res = await fetch(endpoint);
  if (!res.ok) throw new Error(`India Post lookup failed (HTTP ${res.status})`);
  const data = await res.json();
  const list = data?.[0]?.PostOffice || [];

  const filtered = district && !pincode && !townQuery
    ? list.filter((po) => !state || po.State?.toLowerCase() === state.toLowerCase())
    : list;

  const talukaMap = {};
  let resolvedState = state || '';
  let resolvedDistrict = district || '';

  for (const po of filtered) {
    if (!resolvedState && po.State) resolvedState = po.State;
    if (!resolvedDistrict && po.District) resolvedDistrict = po.District;
    const taluka = (po.Block && po.Block !== 'NA' ? po.Block : po.Taluk || po.District || 'Main').trim();
    const village = (po.Name || '').trim();
    if (!village) continue;
    if (!talukaMap[taluka]) talukaMap[taluka] = new Set();
    talukaMap[taluka].add(village);
  }

  const result = {
    state: resolvedState,
    district: resolvedDistrict,
    talukas: Object.fromEntries(
      Object.entries(talukaMap).map(([k, v]) => [k, Array.from(v).sort()])
    ),
  };

  try {
    cache[cacheKey] = result;
    localStorage.setItem(POSTAL_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // Ignore quota errors
  }

  return result;
}

export async function fetchOpenMeteoWeather({ locationName, latitude, longitude, locationObj }) {
  const effectiveLat = latitude ?? locationObj?.latitude ?? null;
  const effectiveLon = longitude ?? locationObj?.longitude ?? null;
  const objParts = extractLocationParts(locationObj);
  const strParts = extractLocationParts(locationName);
  const mergedParts = Array.from(new Set([...strParts, ...objParts]));
  const displayLabel = mergedParts.slice(0, 2).join(', ') || locationName || 'Baramati';

  const cacheKey = effectiveLat != null && effectiveLon != null
    ? `coords:${Number(effectiveLat).toFixed(2)},${Number(effectiveLon).toFixed(2)}`
    : `loc:${(mergedParts.join('|') || 'baramati').toLowerCase()}`;

  try {
    let resolved = {
      name: displayLabel || 'Selected Location',
      latitude: effectiveLat != null ? Number(effectiveLat) : null,
      longitude: effectiveLon != null ? Number(effectiveLon) : null,
    };
    if (resolved.latitude == null || resolved.longitude == null) {
      resolved = await geocodeLocation(mergedParts.length > 0 ? mergedParts : 'Baramati');
    }

    const forecastUrl =
      `https://api.open-meteo.com/v1/forecast?latitude=${resolved.latitude}&longitude=${resolved.longitude}` +
      `&current=temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m` +
      `&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max` +
      `&timezone=auto&forecast_days=5`;

    const res = await fetch(forecastUrl);
    if (!res.ok) throw new Error(`Forecast failed (HTTP ${res.status})`);
    const json = await res.json();

    const current = {
      temp: Math.round(json.current?.temperature_2m ?? 0),
      humidity: Math.round(json.current?.relative_humidity_2m ?? 0),
      precipitation: Number((json.current?.precipitation ?? 0).toFixed(1)),
      wind: Math.round(json.current?.wind_speed_10m ?? 0),
    };

    const dailyTimes = json.daily?.time || [];
    const daily = dailyTimes.map((dateStr, i) => {
      const rainProb = Math.round(json.daily?.precipitation_probability_max?.[i] ?? 0);
      const rainMm = Number((json.daily?.precipitation_sum?.[i] ?? 0).toFixed(1));
      const windMax = Math.round(json.daily?.wind_speed_10m_max?.[i] ?? 0);
      const tempMax = Math.round(json.daily?.temperature_2m_max?.[i] ?? 0);
      const tempMin = Math.round(json.daily?.temperature_2m_min?.[i] ?? 0);
      return {
        date: dateStr,
        label: i === 0 ? 'Today' : new Date(dateStr).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric' }),
        tempMax,
        tempMin,
        rainProb,
        rainMm,
        windMax,
        spray: computeSprayStatus(rainProb, windMax),
      };
    });

    const payload = {
      location: resolved.name,
      latitude: resolved.latitude,
      longitude: resolved.longitude,
      current,
      daily,
      fetchedAt: new Date().toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }),
      source: 'Open-Meteo API (Live)',
      isCached: false,
    };

    writeCache(cacheKey, payload);
    return payload;
  } catch (err) {
    const cached = readCache(cacheKey);
    if (cached) {
      return {
        ...cached,
        source: `Open-Meteo (Cached from ${cached.fetchedAt})`,
        isCached: true,
        error: err.message,
      };
    }
    throw err;
  }
}

const STATE_FILE_MAP = {
  'Andaman and Nicobar Islands': 'Andaman & Nicobar Islands',
  'Dadra and Nagar Haveli': 'Dadra & Nagar Haveli',
  'Dadra and Nagar Haveli and Daman and Diu': 'Dadra & Nagar Haveli',
  'Daman and Diu': 'Daman & Diu',
  'Delhi (NCT)': 'Delhi',
  'Delhi': 'Delhi',
  'Jammu and Kashmir': 'Jammu & Kashmir',
  'Ladakh': 'Jammu & Kashmir',
};

const stateHierarchyMemoryCache = new Map();
const stateHierarchyInflight = new Map();
const STATE_CACHE_NAME = 'farmmind-india-locations-v1';

/**
 * Fetches and normalizes all districts, talukas/sub-districts, and villages for an Indian state.
 * Uses in-memory cache + Cache Storage API so 600k+ Indian villages work without inflating app bundle size.
 * @param {string} stateName
 * @returns {Promise<Record<string, Record<string, string[]>>>} Map of district -> taluka -> villages[]
 */
export async function fetchStateVillagesHierarchy(stateName) {
  const cleanState = String(stateName || '').trim();
  if (!cleanState) return {};

  if (stateHierarchyMemoryCache.has(cleanState)) {
    return stateHierarchyMemoryCache.get(cleanState);
  }
  if (stateHierarchyInflight.has(cleanState)) {
    return stateHierarchyInflight.get(cleanState);
  }

  const task = (async () => {
    const fileBase = STATE_FILE_MAP[cleanState] || cleanState.replace(/\band\b/gi, '&');
    const url = `https://raw.githubusercontent.com/pranshumaheshwari/indian-cities-and-villages/master/By%20States/${encodeURIComponent(fileBase)}.json`;

    let rawJson = null;

    // 1. Check Cache Storage API first (no 5MB localStorage limit for large states like UP/Maharashtra)
    if (typeof caches !== 'undefined') {
      try {
        const cache = await caches.open(STATE_CACHE_NAME);
        const cachedRes = await cache.match(url);
        if (cachedRes && cachedRes.ok) {
          rawJson = await cachedRes.json();
        }
      } catch {
        // Ignore Cache API errors (e.g., private browsing)
      }
    }

    // 2. Fetch live JSON from GitHub raw CDN and store in Cache Storage
    if (!rawJson) {
      const res = await fetch(url);
      if (!res.ok) {
        throw new Error(`Unable to fetch full villages for ${cleanState} (HTTP ${res.status})`);
      }
      rawJson = await res.json();
      if (typeof caches !== 'undefined') {
        try {
          const cache = await caches.open(STATE_CACHE_NAME);
          await cache.put(
            url,
            new Response(JSON.stringify(rawJson), {
              headers: { 'Content-Type': 'application/json' },
            }),
          );
        } catch {
          // Ignore quota errors
        }
      }
    }

    const districtList = Array.isArray(rawJson?.districts) ? rawJson.districts : [];
    const normalized = {};

    for (const distObj of districtList) {
      const distName = String(distObj?.district || '').trim();
      if (!distName) continue;

      // Ladakh split from J&K after 2011 census dataset; keep only Ladakh districts when Ladakh is chosen
      if (cleanState === 'Ladakh' && !/leh|kargil/i.test(distName)) continue;

      const talukaMap = {};
      const subs = Array.isArray(distObj?.subDistricts) ? distObj.subDistricts : [];
      for (const subObj of subs) {
        const subName = String(subObj?.subDistrict || '').trim();
        if (!subName) continue;
        const rawVillages = Array.isArray(subObj?.villages) ? subObj.villages : [];
        const uniqueVillages = Array.from(
          new Set(rawVillages.map((v) => String(v || '').trim()).filter(Boolean)),
        ).sort((a, b) => a.localeCompare(b));
        talukaMap[subName] = uniqueVillages.length > 0 ? uniqueVillages : [subName];
      }
      normalized[distName] = talukaMap;
    }

    stateHierarchyMemoryCache.set(cleanState, normalized);
    return normalized;
  })();

  stateHierarchyInflight.set(cleanState, task);
  try {
    return await task;
  } finally {
    stateHierarchyInflight.delete(cleanState);
  }
}
