import React, { useEffect, useRef, useState } from 'react';
import { Card, Badge, Row, Col, Form, Button, Alert } from 'react-bootstrap';
import { MapPin, Crosshair, Search, AlertCircle } from 'lucide-react';
import { INDIA_LOCATIONS, INDIA_STATES_DISTRICTS } from '../../data/farmData';
import {
  fetchIndiaPostHierarchy,
  fetchStateVillagesHierarchy,
} from '../../services/weatherService';
import { loadGoogleMapsScript } from '../../services/mapsService';

export const SectionHeader = ({ title, subtitle, action }) => (
  <div className="d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-3 mb-4">
    <div>
      <h1 className="fm-display fw-bold h3 mb-1" style={{ color: 'var(--fm-primary)' }}>
        {title}
      </h1>
      {subtitle && (
        <p className="mb-0 small" style={{ color: 'var(--fm-text-muted)' }}>
          {subtitle}
        </p>
      )}
    </div>
    {action && <div className="d-flex flex-wrap gap-2">{action}</div>}
  </div>
);

export const StatCard = ({ icon, label, value, hint, tone = 'fresh' }) => {
  const toneClass =
    tone === 'gold' ? 'fm-badge-gold' : tone === 'danger' ? 'fm-badge-danger' : 'fm-badge-fresh';
  return (
    <Card className="fm-card h-100 border-0">
      <Card.Body className="d-flex align-items-start justify-content-between gap-3 p-3 p-md-4">
        <div>
          <span className="d-block small fw-semibold mb-1" style={{ color: 'var(--fm-text-muted)' }}>
            {label}
          </span>
          <div className="h4 fw-bold mb-1" style={{ color: 'var(--fm-text)' }}>
            {value}
          </div>
          {hint && <span className={`badge rounded-pill ${toneClass}`}>{hint}</span>}
        </div>
        {icon && (
          <div
            className="rounded-3 d-flex align-items-center justify-content-center flex-shrink-0"
            style={{ width: 44, height: 44, backgroundColor: '#EAF2DB', color: 'var(--fm-primary)' }}
          >
            {icon}
          </div>
        )}
      </Card.Body>
    </Card>
  );
};

export const StatusBadge = ({ children, variant = 'fresh' }) => {
  const cls =
    variant === 'gold' ? 'fm-badge-gold' : variant === 'danger' ? 'fm-badge-danger' : 'fm-badge-fresh';
  return <Badge pill className={`${cls} px-3 py-2`}>{children}</Badge>;
};

export const EmptyState = ({ icon, title, description, action }) => (
  <Card className="fm-card text-center p-4 p-md-5 border-2" style={{ borderStyle: 'dashed' }}>
    <Card.Body className="d-flex flex-column align-items-center gap-3">
      {icon && (
        <div
          className="rounded-circle d-flex align-items-center justify-content-center"
          style={{ width: 64, height: 64, backgroundColor: '#EAF2DB', color: 'var(--fm-primary)' }}
        >
          {icon}
        </div>
      )}
      <div>
        <h3 className="h5 fw-bold mb-1">{title}</h3>
        {description && (
          <p className="small mb-0" style={{ color: 'var(--fm-text-muted)', maxWidth: 440 }}>
            {description}
          </p>
        )}
      </div>
      {action}
    </Card.Body>
  </Card>
);

const DISTRICT_ALIASES = {
  ahmadnagar: 'ahmednagar',
  ahilyanagar: 'ahmednagar',
  chhatrapatisambhajinagar: 'aurangabad',
  sambhajinagar: 'aurangabad',
  dharashiv: 'osmanabad',
  bid: 'beed',
  buldana: 'buldhana',
  gondiya: 'gondia',
  raigarh: 'raigad',
  prayagraj: 'allahabad',
  kalaburagi: 'gulbarga',
  belagavi: 'belgaum',
  bengalururural: 'bangalorerural',
  bengaluruurban: 'bangalore',
  mysuru: 'mysore',
  gurugram: 'gurgaon',
  nuh: 'mewat',
};

function normalizeName(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/\b(district|taluka|tehsil|sub-district|subdistrict|city|urban|rural)\b/g, '')
    .trim();
}

function normalizeFuzzyKey(name) {
  const base = normalizeName(name)
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]/g, '');
  return DISTRICT_ALIASES[base] || base.replace(/w/g, 'v');
}

function findMatchingKey(keys, rawName) {
  if (!rawName || !Array.isArray(keys) || keys.length === 0) return '';
  if (keys.includes(rawName)) return rawName;
  const target = normalizeFuzzyKey(rawName);
  return keys.find((k) => normalizeFuzzyKey(k) === target) || '';
}

function findBestMatch(items, rawName) {
  if (!rawName || !Array.isArray(items) || items.length === 0) return rawName || '';
  const target = normalizeName(rawName);
  const exact = items.find((item) => normalizeName(item) === target);
  if (exact) return exact;
  const partial = items.find((item) => {
    const candidate = normalizeName(item);
    return candidate.includes(target) || target.includes(candidate);
  });
  return partial || rawName;
}

function extractAddressParts(components = []) {
  const get = (types) => {
    const match = components.find((c) => types.some((t) => c.types.includes(t)));
    return match ? (match.longText || match.long_name || '') : '';
  };
  return {
    state: get(['administrative_area_level_1']),
    district: get(['administrative_area_level_2']),
    taluka: get(['administrative_area_level_3']),
    village: get(['sublocality_level_2', 'sublocality_level_1', 'locality', 'administrative_area_level_4']),
  };
}

/**
 * Cascading Indian administrative location dropdowns:
 * State -> District -> Taluka -> Village
 * Backed offline by all 36 States/UTs & all Talukas + India Post villages + manual fallback.
 */
export function IndianLocationSelector({
  state = '',
  district = '',
  taluka = '',
  village = '',
  onChange,
  showTaluka = true,
  showVillage = true,
  size,
  optionalLabels = false,
}) {
  const [manualMode, setManualMode] = useState(false);
  const [loadedState, setLoadedState] = useState({ state: '', data: {} });
  const [remoteTalukas, setRemoteTalukas] = useState({});

  const states = Object.keys(INDIA_STATES_DISTRICTS);
  const selectedState = INDIA_STATES_DISTRICTS[state] ? state : '';
  const stateHierarchy = selectedState && loadedState.state === selectedState ? loadedState.data : {};
  const loadingVillages = Boolean(showVillage && selectedState && loadedState.state !== selectedState);
  const baseDistrictMap = selectedState ? INDIA_STATES_DISTRICTS[selectedState] || {} : {};

  // Merge offline districts with any districts present in the full per-state village dataset
  const districtSet = new Set(Object.keys(baseDistrictMap));
  for (const rDist of Object.keys(stateHierarchy)) {
    if (!findMatchingKey(Array.from(districtSet), rDist)) {
      districtSet.add(rDist);
    }
  }
  const districts = Array.from(districtSet).sort((a, b) => a.localeCompare(b));

  const offlineTalukas = district && baseDistrictMap[district] ? baseDistrictMap[district] : [];
  const matchedRemoteDist = district ? findMatchingKey(Object.keys(stateHierarchy), district) : '';
  const remoteDistTalukas = matchedRemoteDist ? stateHierarchy[matchedRemoteDist] || {} : {};
  const curated = INDIA_LOCATIONS[selectedState]?.[district] || {};

  const mergedTalukas = {};
  const addTalukaVillages = (talKey, vills) => {
    const clean = (Array.isArray(vills) ? vills : []).map((v) => String(v || '').trim()).filter(Boolean);
    mergedTalukas[talKey] = Array.from(new Set([...(mergedTalukas[talKey] || []), ...clean, talKey])).sort((a, b) =>
      a.localeCompare(b),
    );
  };

  for (const tal of offlineTalukas) {
    addTalukaVillages(tal, curated[tal] || []);
  }
  for (const [tal, vills] of Object.entries(curated)) {
    const existing = findMatchingKey(Object.keys(mergedTalukas), tal) || tal;
    addTalukaVillages(existing, vills);
  }
  for (const [rTal, vills] of Object.entries(remoteDistTalukas)) {
    const existing = findMatchingKey(Object.keys(mergedTalukas), rTal) || rTal;
    addTalukaVillages(existing, vills);
  }
  for (const [rTal, vills] of Object.entries(remoteTalukas)) {
    const existing = findMatchingKey(Object.keys(mergedTalukas), rTal);
    if (existing) {
      addTalukaVillages(existing, vills);
    }
  }

  // Load full State -> District -> Taluka -> ALL Villages JSON once per selected state (cached in Cache Storage)
  useEffect(() => {
    if (!showVillage || !selectedState) return;
    let active = true;
    fetchStateVillagesHierarchy(selectedState)
      .then((data) => {
        if (active) setLoadedState({ state: selectedState, data: data || {} });
      })
      .catch(() => {
        if (active) setLoadedState({ state: selectedState, data: {} });
      });
    return () => {
      active = false;
    };
  }, [showVillage, selectedState]);

  useEffect(() => {
    if (!showTaluka || !selectedState || !district) return;
    let active = true;
    fetchIndiaPostHierarchy({ state: selectedState, district })
      .then((res) => {
        if (active && res?.talukas) setRemoteTalukas(res.talukas);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [showTaluka, selectedState, district]);

  const withFallbackOption = (names, currentValue) => {
    if (currentValue && !names.includes(currentValue)) {
      return [currentValue, ...names];
    }
    return names;
  };

  const stateOptions = withFallbackOption(states, state);
  const districtOptions = withFallbackOption(districts, district);
  const talukaOptions = withFallbackOption(Object.keys(mergedTalukas).sort(), taluka);
  const villageOptions = withFallbackOption(taluka ? mergedTalukas[taluka] || [] : [], village);

  const handleStateChange = (nextState) => {
    setRemoteTalukas({});
    onChange({
      state: nextState,
      district: '',
      ...(showTaluka ? { taluka: '' } : {}),
      ...(showVillage ? { village: '' } : {}),
    });
  };

  const handleDistrictChange = (nextDistrict) => {
    setRemoteTalukas({});
    onChange({
      district: nextDistrict,
      ...(showTaluka ? { taluka: '' } : {}),
      ...(showVillage ? { village: '' } : {}),
    });
  };

  const handleTalukaChange = (nextTaluka) => {
    onChange({
      taluka: nextTaluka,
      ...(showVillage ? { village: '' } : {}),
    });
  };

  return (
    <div>
      <Row className="g-2">
        <Col sm={6}>
          <Form.Label className="small fw-semibold">State{optionalLabels ? ' (Optional)' : ' *'}</Form.Label>
          <Form.Select size={size} required={!optionalLabels} value={state} onChange={(e) => handleStateChange(e.target.value)}>
            <option value="">{optionalLabels ? 'All States' : 'Select State'}</option>
            {stateOptions.map((name) => (
              <option key={name} value={name} data-no-translate="true">{name}</option>
            ))}
          </Form.Select>
        </Col>

        <Col sm={6}>
          <Form.Label className="small fw-semibold">District{optionalLabels ? ' (Optional)' : ' *'}</Form.Label>
          <Form.Select size={size} required={!optionalLabels} value={district} onChange={(e) => handleDistrictChange(e.target.value)} disabled={!state}>
            <option value="">{!state ? 'Select State first' : optionalLabels ? 'All Districts' : 'Select District'}</option>
            {districtOptions.map((name) => (
              <option key={name} value={name} data-no-translate="true">{name}</option>
            ))}
          </Form.Select>
        </Col>

        {showTaluka && (
          <Col sm={6}>
            <Form.Label className="small fw-semibold">Taluka / Tehsil *</Form.Label>
            {manualMode ? (
              <Form.Control size={size} required value={taluka} onChange={(e) => onChange({ taluka: e.target.value })} placeholder="Enter taluka" />
            ) : (
              <Form.Select size={size} required value={taluka} onChange={(e) => handleTalukaChange(e.target.value)} disabled={!district}>
                <option value="">{district ? 'Select Taluka' : 'Select District first'}</option>
                {talukaOptions.map((name) => (
                  <option key={name} value={name} data-no-translate="true">{name}</option>
                ))}
              </Form.Select>
            )}
          </Col>
        )}

        {showVillage && (
          <Col sm={6}>
            <Form.Label className="small fw-semibold">Village / Town *</Form.Label>
            {manualMode ? (
              <Form.Control size={size} required value={village} onChange={(e) => onChange({ village: e.target.value })} placeholder="Enter village" />
            ) : (
              <Form.Select size={size} required value={village} onChange={(e) => onChange({ village: e.target.value })} disabled={!taluka}>
                <option value="">{taluka ? 'Select Village' : 'Select Taluka first'}</option>
                {villageOptions.map((name) => (
                  <option key={name} value={name} data-no-translate="true">{name}</option>
                ))}
              </Form.Select>
            )}
          </Col>
        )}
      </Row>

      {(showTaluka || showVillage) && (
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mt-1">
          <span className="small" style={{ color: 'var(--fm-text-muted)', fontSize: '0.75rem' }}>
            {loadingVillages && selectedState
              ? `Loading all villages in ${selectedState}...`
              : taluka && villageOptions.length > 0
                ? `${villageOptions.length} villages / towns in ${taluka}`
                : ''}
          </span>
          <Button type="button" variant="link" size="sm" onClick={() => setManualMode((prev) => !prev)} className="p-0 small fw-semibold text-decoration-none" style={{ color: 'var(--fm-primary)' }}>
            {manualMode ? 'Use dropdown lists' : 'Village/Taluka not listed? Type manually'}
          </Button>
        </div>
      )}
    </div>
  );
}

/**
 * Google Maps location picker with Places search, click/drag pin, GPS locate,
 * and reverse geocoding synced with Indian State/District/Taluka/Village dropdowns.
 */
export function GoogleMapPicker({
  latitude,
  longitude,
  state,
  district,
  taluka,
  village,
  onLocationPick,
  height = 220,
}) {
  const apiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
  const isConfigured = Boolean(apiKey && apiKey !== 'your_google_maps_api_key_here');

  const mapContainerRef = useRef(null);
  const autocompleteContainerRef = useRef(null);
  const searchInputRef = useRef(null);
  const [useLegacyInput, setUseLegacyInput] = useState(false);
  const mapRef = useRef(null);
  const markerRef = useRef(null);
  const geocoderRef = useRef(null);
  const skipNextGeocodeRef = useRef(false);
  const onLocationPickRef = useRef(onLocationPick);
  useEffect(() => {
    onLocationPickRef.current = onLocationPick;
  }, [onLocationPick]);

  const [mapError, setMapError] = useState('');
  const [locating, setLocating] = useState(false);

  const resolveAndEmit = async (lat, lng, addressComponents) => {
    skipNextGeocodeRef.current = true;
    const roundedLat = Number(lat.toFixed(6));
    const roundedLng = Number(lng.toFixed(6));
    const parsed = extractAddressParts(addressComponents);

    const matchedState = parsed.state ? findBestMatch(Object.keys(INDIA_STATES_DISTRICTS), parsed.state) : '';
    const distList = matchedState && INDIA_STATES_DISTRICTS[matchedState] ? Object.keys(INDIA_STATES_DISTRICTS[matchedState]) : [];
    const matchedDistrict = parsed.district ? findBestMatch(distList, parsed.district) : '';
    const talList = matchedState && matchedDistrict ? INDIA_STATES_DISTRICTS[matchedState]?.[matchedDistrict] || [] : [];

    let fullStateData = {};
    if (matchedState) {
      try {
        fullStateData = await fetchStateVillagesHierarchy(matchedState);
      } catch {
        fullStateData = {};
      }
    }
    const remoteDistKey = matchedDistrict ? findMatchingKey(Object.keys(fullStateData), matchedDistrict) : '';
    const remoteTalMap = remoteDistKey ? fullStateData[remoteDistKey] || {} : {};
    const combinedTalList = Array.from(new Set([...talList, ...Object.keys(remoteTalMap)]));

    const matchedTaluka = parsed.taluka ? findBestMatch(combinedTalList, parsed.taluka) : '';
    const remoteTalKey = matchedTaluka ? findMatchingKey(Object.keys(remoteTalMap), matchedTaluka) : '';
    const villList = Array.from(
      new Set([
        ...(INDIA_LOCATIONS[matchedState]?.[matchedDistrict]?.[matchedTaluka] || []),
        ...(remoteTalKey ? remoteTalMap[remoteTalKey] || [] : []),
      ]),
    );
    const matchedVillage = parsed.village ? findBestMatch(villList, parsed.village) : '';

    const patch = { latitude: roundedLat, longitude: roundedLng };
    if (matchedState) patch.state = matchedState;
    if (matchedDistrict) patch.district = matchedDistrict;
    if (matchedTaluka) patch.taluka = matchedTaluka;
    if (matchedVillage) patch.village = matchedVillage;
    onLocationPickRef.current(patch);
  };

  useEffect(() => {
    if (!isConfigured || !mapContainerRef.current) return;
    let cancelled = false;

    loadGoogleMapsScript()
      .then(async (maps) => {
        if (cancelled || !mapContainerRef.current) return;
        const hasCoords = latitude !== '' && latitude !== null && latitude !== undefined && longitude !== '' && longitude !== null && longitude !== undefined;
        const initialCenter = hasCoords ? { lat: Number(latitude), lng: Number(longitude) } : { lat: 20.5937, lng: 78.9629 };

        const map = new maps.Map(mapContainerRef.current, {
          center: initialCenter,
          zoom: hasCoords ? 13 : 5,
          mapTypeControl: false,
          streetViewControl: false,
        });
        const marker = new maps.Marker({ map, position: hasCoords ? initialCenter : null, draggable: true });
        const geocoder = new maps.Geocoder();

        mapRef.current = map;
        markerRef.current = marker;
        geocoderRef.current = geocoder;

        const handlePinMove = (latLng) => {
          marker.setPosition(latLng);
          geocoder.geocode({ location: latLng }, (results, status) => {
            if (status === 'OK' && results?.[0]) {
              resolveAndEmit(latLng.lat(), latLng.lng(), results[0].address_components);
            } else {
              onLocationPickRef.current({ latitude: Number(latLng.lat().toFixed(6)), longitude: Number(latLng.lng().toFixed(6)) });
            }
          });
        };

        map.addListener('click', (e) => handlePinMove(e.latLng));
        marker.addListener('dragend', (e) => handlePinMove(e.latLng));

        if (maps.importLibrary) {
          try {
            const { PlaceAutocompleteElement } = await maps.importLibrary('places');
            if (!cancelled && PlaceAutocompleteElement && autocompleteContainerRef.current) {
              autocompleteContainerRef.current.innerHTML = '';
              const placeAutocomplete = new PlaceAutocompleteElement({ includedRegionCodes: ['in'] });
              placeAutocomplete.className = 'w-100 d-block';
              autocompleteContainerRef.current.appendChild(placeAutocomplete);
              placeAutocomplete.addEventListener('gmp-select', async ({ placePrediction }) => {
                try {
                  const place = placePrediction.toPlace();
                  await place.fetchFields({ fields: ['location', 'addressComponents'] });
                  if (!place.location) return;
                  map.setCenter(place.location);
                  map.setZoom(13);
                  marker.setPosition(place.location);
                  resolveAndEmit(place.location.lat(), place.location.lng(), place.addressComponents || []);
                } catch {
                  // Ignore failed fetch
                }
              });
              return;
            }
          } catch {
            // Fall through to legacy Autocomplete
          }
        }

        if (!cancelled) {
          setUseLegacyInput(true);
          if (searchInputRef.current && maps.places?.Autocomplete) {
            const autocomplete = new maps.places.Autocomplete(searchInputRef.current, {
              componentRestrictions: { country: 'in' },
              fields: ['geometry', 'address_components'],
            });
            autocomplete.addListener('place_changed', () => {
              const place = autocomplete.getPlace();
              if (!place.geometry?.location) return;
              const loc = place.geometry.location;
              map.setCenter(loc);
              map.setZoom(13);
              marker.setPosition(loc);
              resolveAndEmit(loc.lat(), loc.lng(), place.address_components || []);
            });
          }
        }
      })
      .catch((err) => {
        if (!cancelled) setMapError(err.message);
      });

    return () => { cancelled = true; };
  }, [isConfigured]);

  useEffect(() => {
    if (skipNextGeocodeRef.current) {
      skipNextGeocodeRef.current = false;
      return;
    }
    if (!isConfigured || !geocoderRef.current || !mapRef.current || !markerRef.current || !state) return;
    const queryParts = [village, taluka, district, state, 'India'].filter(Boolean);
    if (queryParts.length < 2) return;

    const timer = setTimeout(() => {
      geocoderRef.current.geocode({ address: queryParts.join(', ') }, (results, status) => {
        if (status === 'OK' && results?.[0]?.geometry?.location) {
          const loc = results[0].geometry.location;
          mapRef.current.setCenter(loc);
          mapRef.current.setZoom(village ? 13 : taluka ? 11 : district ? 9 : 7);
          markerRef.current.setPosition(loc);
          onLocationPickRef.current({ latitude: Number(loc.lat().toFixed(6)), longitude: Number(loc.lng().toFixed(6)) });
        }
      });
    }, 350);

    return () => clearTimeout(timer);
  }, [state, district, taluka, village, isConfigured]);

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      setMapError('Geolocation is not supported by your browser.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        if (mapRef.current && markerRef.current && window.google?.maps) {
          const latLng = new window.google.maps.LatLng(lat, lng);
          mapRef.current.setCenter(latLng);
          mapRef.current.setZoom(14);
          markerRef.current.setPosition(latLng);
          if (geocoderRef.current) {
            geocoderRef.current.geocode({ location: latLng }, (results, status) => {
              setLocating(false);
              if (status === 'OK' && results?.[0]) {
                resolveAndEmit(lat, lng, results[0].address_components);
              } else {
                onLocationPickRef.current({ latitude: Number(lat.toFixed(6)), longitude: Number(lng.toFixed(6)) });
              }
            });
            return;
          }
        }
        setLocating(false);
        skipNextGeocodeRef.current = true;
        onLocationPickRef.current({ latitude: Number(lat.toFixed(6)), longitude: Number(lng.toFixed(6)) });
      },
      () => {
        setLocating(false);
        setMapError('Unable to retrieve your GPS location. Please allow location access.');
      }
    );
  };

  return (
    <div className="rounded-3 border p-3 d-flex flex-column gap-2" style={{ backgroundColor: 'var(--fm-bg)' }}>
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
        <span className="small fw-bold d-inline-flex align-items-center gap-1">
          <MapPin size={14} style={{ color: 'var(--fm-primary)' }} /> Google Maps Location Pin
        </span>
        <Button type="button" size="sm" variant="outline-success" onClick={handleUseCurrentLocation} disabled={locating} className="d-inline-flex align-items-center gap-1">
          <Crosshair size={13} /> {locating ? 'Locating...' : 'Use Current GPS'}
        </Button>
      </div>

      {isConfigured ? (
        <>
          <div ref={autocompleteContainerRef} className={useLegacyInput ? 'd-none' : 'w-100'} />
          {useLegacyInput && (
            <div className="position-relative">
              <Search size={14} className="position-absolute top-50 translate-middle-y ms-3 text-muted" />
              <Form.Control
                ref={searchInputRef}
                size="sm"
                placeholder="Search village, taluka, or landmark on Google Maps..."
                className="ps-5"
                onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }}
              />
            </div>
          )}
          <div ref={mapContainerRef} className="w-100 rounded-3 border bg-light" style={{ height }} />
        </>
      ) : (
        <Alert variant="warning" className="py-2 small mb-0 d-flex align-items-start gap-2">
          <AlertCircle size={16} className="mt-1 flex-shrink-0" />
          <span>Add <code>VITE_GOOGLE_MAPS_API_KEY</code> in <code>.env</code> to show the interactive Google Map.</span>
        </Alert>
      )}

      {mapError && <div className="small text-danger">{mapError}</div>}

      <Row className="g-2">
        <Col xs={6}>
          <Form.Label className="mb-0" style={{ fontSize: 11 }}>Latitude</Form.Label>
          <Form.Control size="sm" type="number" step="any" value={latitude ?? ''} onChange={(e) => onLocationPickRef.current({ latitude: e.target.value })} placeholder="e.g., 18.6298" />
        </Col>
        <Col xs={6}>
          <Form.Label className="mb-0" style={{ fontSize: 11 }}>Longitude</Form.Label>
          <Form.Control size="sm" type="number" step="any" value={longitude ?? ''} onChange={(e) => onLocationPickRef.current({ longitude: e.target.value })} placeholder="e.g., 73.7997" />
        </Col>
      </Row>
    </div>
  );
}

export const LocationSelector = ({ value, onChange, size }) => (
  <div className="d-flex flex-column gap-3">
    <IndianLocationSelector
      state={value?.state || ''}
      district={value?.district || ''}
      taluka={value?.taluka || ''}
      village={value?.village || ''}
      size={size}
      onChange={(patch) => onChange({ ...value, ...patch })}
    />
    <GoogleMapPicker
      latitude={value?.latitude ?? ''}
      longitude={value?.longitude ?? ''}
      state={value?.state || ''}
      district={value?.district || ''}
      taluka={value?.taluka || ''}
      village={value?.village || ''}
      onLocationPick={(patch) => onChange({ ...value, ...patch })}
    />
  </div>
);
