// Google Maps Platform Integration (Maps JavaScript API + Places API (New) with Legacy Fallback)
// Reads VITE_GOOGLE_MAPS_API_KEY from environment.

let mapsLoadPromise = null;

export function isMapsConfigured() {
  return Boolean(import.meta.env.VITE_GOOGLE_MAPS_API_KEY);
}

export function loadGoogleMapsScript() {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
  if (!apiKey) {
    return Promise.reject(new Error('Google Maps API key (VITE_GOOGLE_MAPS_API_KEY) is not configured.'));
  }
  if (window.google?.maps) {
    return Promise.resolve(window.google.maps);
  }
  if (mapsLoadPromise) return mapsLoadPromise;

  mapsLoadPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&libraries=places`;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve(window.google.maps);
    script.onerror = () => reject(new Error('Failed to load Google Maps script. Verify your API key and billing.'));
    document.head.appendChild(script);
  });
  return mapsLoadPromise;
}

export async function findNearbyAgroShops(mapElement, { latitude = 18.1517, longitude = 74.5777, keyword = 'fertilizer pesticide agriculture shop' }) {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
  const maps = await loadGoogleMapsScript();
  const center = new maps.LatLng(latitude, longitude);
  const map = new maps.Map(mapElement, { center, zoom: 13 });

  // 1. Try Places API (New) REST endpoint first (enabled on modern Google Cloud projects)
  try {
    const res = await fetch('https://places.googleapis.com/v1/places:searchText', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask': 'places.id,places.displayName,places.formattedAddress,places.location,places.rating,places.nationalPhoneNumber',
      },
      body: JSON.stringify({
        textQuery: keyword,
        maxResultCount: 8,
        locationBias: {
          circle: {
            center: { latitude, longitude },
            radius: 15000.0,
          },
        },
      }),
    });

    if (res.ok) {
      const data = await res.json();
      const places = data.places || [];
      places.forEach((p) => {
        if (p.location) {
          new maps.Marker({
            map,
            position: { lat: p.location.latitude, lng: p.location.longitude },
            title: p.displayName?.text || 'Agro Shop',
          });
        }
      });
      return places.map((p) => ({
        id: p.id,
        name: p.displayName?.text || 'Agro Shop',
        village: p.formattedAddress || 'Nearby',
        rating: p.rating ? `${p.rating} ★` : 'Not rated',
        phone: p.nationalPhoneNumber || '',
        lat: p.location?.latitude,
        lng: p.location?.longitude,
        open: 'Google Places (New)',
      }));
    }
  } catch {
    // Fall through to legacy PlacesService
  }

  // 2. Fallback to legacy PlacesService if enabled
  if (maps.places?.PlacesService) {
    return new Promise((resolve, reject) => {
      const service = new maps.places.PlacesService(map);
      service.nearbySearch({ location: center, radius: 10000, keyword }, (results, status) => {
        if (status === maps.places.PlacesServiceStatus.OK && results) {
          results.forEach((place) => {
            if (place.geometry?.location) {
              new maps.Marker({ map, position: place.geometry.location, title: place.name });
            }
          });
          resolve(
            results.slice(0, 8).map((p) => ({
              id: p.place_id,
              name: p.name,
              village: p.vicinity || 'Nearby',
              rating: p.rating ? `${p.rating} ★` : 'Not rated',
              lat: p.geometry?.location?.lat(),
              lng: p.geometry?.location?.lng(),
              open: p.opening_hours?.open_now ? 'Open now' : 'Check hours',
            }))
          );
        } else if (status === maps.places.PlacesServiceStatus.ZERO_RESULTS) {
          resolve([]);
        } else {
          reject(
            new Error(
              `Google Places returned ${status}. In Google Cloud Console, enable "Places API (New)" (and check API Key restrictions) for this key.`
            )
          );
        }
      });
    });
  }

  throw new Error('Enable "Places API (New)" in Google Cloud Console for your API key.');
}

export function getGoogleMapsDirectionsUrl(destinationNameOrCoords) {
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destinationNameOrCoords)}`;
}
