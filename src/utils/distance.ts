import { Platform } from 'react-native';
import { requestForegroundLocationWithDisclosure } from './locationDisclosure';

/**
 * Calculates the geodetic distance between two points on the Earth's surface
 * using the Haversine formula. Returns the distance in kilometers.
 */
export function calculateDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371; // Earth's radius in kilometers
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
      
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Hard cap on how far a trainer may travel from their operating base.
 * Mirrors AssignmentConfig.serviceRadiusKm and the admin/profile UI cap.
 */
export const SERVICE_AREA_MAX_KM = 5;

/** Effective straight-line service radius for one trainer, always capped at SERVICE_AREA_MAX_KM. */
export function trainerServiceRadiusKm(radiusKm?: number | null): number {
  const value =
    typeof radiusKm === 'number' && Number.isFinite(radiusKm) && radiusKm > 0
      ? radiusKm
      : SERVICE_AREA_MAX_KM;
  return Math.min(value, SERVICE_AREA_MAX_KM);
}

const INDIA_BOUNDS = { minLat: 6, maxLat: 38, minLng: 68, maxLng: 98 };

/**
 * Guard for coordinates that reach the DB. A stale/hardcoded city centre or a
 * failed geocode must never be stored, because the 5 km service-area check and
 * trainer matching silently break on wrong coordinates.
 */
export function isValidServiceCoord(lat: unknown, lng: unknown): boolean {
  if (typeof lat !== 'number' || typeof lng !== 'number') return false;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  if (lat === 0 && lng === 0) return false;
  return (
    lat >= INDIA_BOUNDS.minLat &&
    lat <= INDIA_BOUNDS.maxLat &&
    lng >= INDIA_BOUNDS.minLng &&
    lng <= INDIA_BOUNDS.maxLng
  );
}

export interface AutocompleteSuggestion {
  placeId: string;
  description: string;
  mainText?: string;
  secondaryText?: string;
}

/**
 * Searches for real addresses using the Google Places API (New).
 * Restricted to region IN (India) for Virla.
 */
export async function fetchGooglePlacesAutocomplete(
  input: string,
  sessionToken: string,
  signal?: AbortSignal
): Promise<AutocompleteSuggestion[]> {
  const cacheKey = input.trim().toLowerCase();
  const cached = AUTOCOMPLETE_CACHE.get(cacheKey);
  if (cached && Date.now() - cached.at < AUTOCOMPLETE_CACHE_TTL_MS) {
    return cached.data;
  }
  const data = await fetchAutocompleteUncached(input, sessionToken, signal);
  if (!signal?.aborted && data.length > 0) {
    if (AUTOCOMPLETE_CACHE.size >= 60) {
      const oldest = AUTOCOMPLETE_CACHE.keys().next().value;
      if (oldest !== undefined) AUTOCOMPLETE_CACHE.delete(oldest);
    }
    AUTOCOMPLETE_CACHE.set(cacheKey, { at: Date.now(), data });
  }
  return data;
}

const AUTOCOMPLETE_CACHE_TTL_MS = 2 * 60 * 1000;
const AUTOCOMPLETE_CACHE = new Map<string, { at: number; data: AutocompleteSuggestion[] }>();

async function fetchAutocompleteUncached(
  input: string,
  sessionToken: string,
  signal?: AbortSignal
): Promise<AutocompleteSuggestion[]> {
  const apiKey = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY;
  if (!apiKey || apiKey.includes('YOUR_KEY')) {
    if (typeof __DEV__ !== 'undefined' && __DEV__) {
      return getMockSuggestions(input);
    }
    throw new Error('Google Maps API Key is not configured.');
  }

  const url = 'https://places.googleapis.com/v1/places:autocomplete';
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
      },
      body: JSON.stringify({
        input,
        includedRegionCodes: ['IN'],
        sessionToken
      }),
      signal,
    });

    if (!res.ok) {
      const errText = await res.text();
      console.warn(`Autocomplete HTTP ${res.status}: ${errText}`);
      // Fallback to OSM Nominatim Search for places suggestions
      return fetchOsmPlacesAutocomplete(input);
    }

    const data = await res.json();
    if (data && data.suggestions && data.suggestions.length > 0) {
      return data.suggestions.map((s: any) => {
        const pred = s.placePrediction;
        return {
          placeId: pred.placeId || pred.place.replace('places/', ''),
          description: pred.text.text,
          mainText: pred.structuredFormat?.mainText?.text || pred.text.text,
          secondaryText: pred.structuredFormat?.secondaryText?.text || ''
        };
      });
    }
    
    // If Google returned no suggestions, try OSM
    return fetchOsmPlacesAutocomplete(input);
  } catch (error: any) {
    if (error?.name === 'AbortError') throw error;
    console.error('Autocomplete error, falling back to OSM:', error);
    return fetchOsmPlacesAutocomplete(input, signal);
  }
}

/**
 * Query variants for Nominatim: exact first, then progressively simpler variants because OSM
 * often has the place but fails when a user appends a locality, city or generic POI suffix.
 */
function buildOsmQueryCandidates(input: string): string[] {
  const candidates: string[] = [];
  const add = (query: string) => {
    const clean = query.trim();
    if (clean.length >= 2 && !candidates.includes(clean)) candidates.push(clean);
  };

  add(input);

  const poiSuffix = /\s+(?:metro\s+station|metro|railway\s+station|railway|bus\s+station|bus\s+depot|bus\s+stop|station)$/i;
  const localitySuffix = /\s+(?:andheri(?:\s+west)?|mumbai|maharashtra|india)$/i;

  let reduced = input.trim().replace(poiSuffix, '');
  add(reduced);
  reduced = reduced.replace(localitySuffix, '');
  add(reduced);
  add(reduced.replace(localitySuffix, ''));

  const words = input.trim().split(/\s+/);
  for (let drop = 1; drop <= 2 && words.length - drop >= 2; drop++) {
    add(words.slice(0, words.length - drop).join(' '));
  }

  return candidates;
}

/**
 * Free OSM (OpenStreetMap / Nominatim) Autocomplete Search Fallback
 */
async function fetchOsmPlacesAutocomplete(input: string, signal?: AbortSignal): Promise<AutocompleteSuggestion[]> {
  const trimmed = input.trim();
  if (trimmed.length < 2) return [];

  let items: any[] = [];
  for (const candidate of buildOsmQueryCandidates(trimmed)) {
    // Mumbai viewbox prioritises local matches while still allowing other Indian cities.
    const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(candidate)}&countrycodes=in&limit=6&addressdetails=1&viewbox=72.75,19.25,72.95,18.85&bounded=0`;
    try {
      const res = await fetch(url, {
        headers: {
          'User-Agent': 'VirlaFitnessApp/1.0',
          'Accept-Language': 'en',
        },
        signal,
      });

      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data) && data.length > 0) {
          items = data;
          break;
        }
      }
    } catch (e: any) {
      if (e?.name === 'AbortError') throw e;
      console.warn('[OSM Autocomplete] search failed:', e);
    }
  }

  if (items.length > 0) {
    return items.map((item: any) => {
      const addr = item.address || {};
      const mainTitle = addr.building || addr.amenity || addr.road || addr.suburb || addr.neighbourhood || item.name || trimmed;
      const secondary = [
        addr.suburb || addr.neighbourhood,
        addr.city || addr.town || addr.city_district || 'Mumbai',
        addr.state || 'Maharashtra',
      ].filter(Boolean).join(', ');

      // Encode coordinates directly into placeId for 0-latency resolution: "osm_<lat>_<lng>_<name>"
      const encodedPlaceId = `osm_${item.lat}_${item.lon}_${encodeURIComponent(item.display_name || mainTitle)}`;

      return {
        placeId: encodedPlaceId,
        description: item.display_name || `${mainTitle}, ${secondary}`,
        mainText: mainTitle,
        secondaryText: secondary || 'Mumbai, India',
      };
    });
  }

  if (typeof __DEV__ !== 'undefined' && __DEV__) {
    return getMockSuggestions(input);
  }
  return [];
}

export async function fetchGooglePlaceDetails(placeId: string): Promise<{
  address: string;
  latitude: number;
  longitude: number;
  placeName?: string;
  types?: string[];
  addressComponents?: any[];
}> {
  // 1. Check if place was generated via OSM Nominatim fallback: "osm_<lat>_<lng>_<name>"
  if (placeId.startsWith('osm_')) {
    const parts = placeId.split('_');
    const lat = parseFloat(parts[1]);
    const lng = parseFloat(parts[2]);
    if (isNaN(lat) || isNaN(lng)) {
      throw new Error('Is address ke exact coordinates nahi mile. Current location ya map se pin karein.');
    }
    const decodedName = parts[3] ? decodeURIComponent(parts[3]) : 'Selected Location';
    return {
      address: decodedName,
      latitude: lat,
      longitude: lng,
      placeName: decodedName.split(',')[0],
      types: ['sublocality', 'point_of_interest'],
      addressComponents: []
    };
  }

  if (placeId.startsWith('mock-')) {
    if (!__DEV__) {
      throw new Error('Is address ke exact coordinates nahi mile. Current location ya map se pin karein.');
    }
    const mock = getMockPlaceDetails(placeId);
    let placeName = 'Selected Location';
    if (placeId === 'mock-juhu') placeName = 'Juhu Beach';
    if (placeId === 'mock-bandra') placeName = 'Bandra West';
    if (placeId === 'mock-colaba') placeName = 'Colaba';
    if (placeId === 'mock-andheri') placeName = 'Andheri East';
    if (placeId === 'mock-powai') placeName = 'Powai';
    return {
      address: mock.address,
      latitude: mock.latitude,
      longitude: mock.longitude,
      placeName: placeName,
      types: ['establishment', 'point_of_interest'],
      addressComponents: []
    };
  }

  const apiKey = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY;
  if (!apiKey) {
    throw new Error('Google Maps API Key is not configured.');
  }

  const url = `https://places.googleapis.com/v1/places/${placeId}`;
  const res = await fetch(url, {
    headers: {
      'X-Goog-Api-Key': apiKey,
      'X-Goog-FieldMask': 'id,formattedAddress,location,displayName,types,addressComponents'
    }
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Google Place Details failed: HTTP ${res.status} - ${errText}`);
  }

  const data = await res.json();
  if (data && data.location) {
    return {
      address: data.formattedAddress || '',
      latitude: data.location.latitude,
      longitude: data.location.longitude,
      placeName: data.displayName?.text || '',
      types: data.types || [],
      addressComponents: data.addressComponents || []
    };
  }
  throw new Error('No coordinates resolved for the selected place.');
}

/**
 * Performs reverse geocoding using Google Geocoding API with a native expo-location fallback.
 */
export async function reverseGeocodeCoords(
  latitude: number,
  longitude: number
): Promise<{ address: string; name?: string; placeId?: string; results?: any[] }> {
  const apiKey = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY;
  
  if (apiKey) {
    try {
      const url = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${latitude},${longitude}&key=${apiKey}`;
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        if (data && data.results && data.results.length > 0) {
          const result = data.results[0];
          return {
            address: result.formatted_address,
            placeId: result.place_id,
            results: data.results
          };
        }
      }
    } catch (e) {
      console.warn('Google reverse geocode failed, falling back to native geocoder:', e);
    }
  }

  // Native Expo Location fallback
  try {
    const Location = require('expo-location');
    const { status } = await Location.getForegroundPermissionsAsync();
    if (status === 'granted') {
      const addressList = await Location.reverseGeocodeAsync({ latitude, longitude });
      if (addressList && addressList.length > 0) {
        const addr = addressList[0];
        const parts = [
          addr.name,
          addr.street,
          addr.district,
          addr.subregion,
          addr.city,
          addr.region,
          addr.postalCode,
          addr.country
        ].filter(p => !!p);
        const resolved = parts.join(', ');
        if (resolved) {
          return { address: resolved, name: addr.name || undefined };
        }
      }
    }
  } catch (error: any) {
    console.warn('Native reverse geocode unavailable:', error.message || error);
  }

  // Resilient Web/HTTP reverse geocode fallback (OSM Nominatim)
  try {
    const osmUrl = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}&zoom=18&addressdetails=1`;
    const osmRes = await fetch(osmUrl, {
      headers: {
        'User-Agent': 'VirlaFitnessApp/1.0',
        'Accept-Language': 'en',
      },
    });
    if (osmRes.ok) {
      const osmData = await osmRes.json();
      if (osmData && osmData.display_name) {
        const addrObj = osmData.address || {};
        const shortParts = [
          addrObj.building || addrObj.amenity || addrObj.neighbourhood || addrObj.suburb || osmData.name,
          addrObj.road,
          addrObj.suburb || addrObj.neighbourhood,
          addrObj.city || addrObj.town || addrObj.city_district || 'Mumbai',
          addrObj.postcode,
        ].filter(Boolean);

        const shortAddress = shortParts.length > 0 
          ? Array.from(new Set(shortParts)).join(', ')
          : osmData.display_name;

        return {
          address: shortAddress,
          placeId: osmData.place_id ? String(osmData.place_id) : undefined,
        };
      }
    }
  } catch (osmErr) {
    console.warn('OSM reverse geocode fallback error:', osmErr);
  }

  return {
    address: `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`
  };
}

/**
 * Robustly retrieves current location coordinates using navigator.geolocation on Web
 * and expo-location on Native.
 */
export async function getCurrentLocationCoords(): Promise<{ latitude: number; longitude: number }> {
  if (Platform.OS === 'web') {
    return new Promise((resolve, reject) => {
      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        reject(new Error('Geolocation is not supported by your browser.'));
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (position) => {
          resolve({
            latitude: position.coords.latitude,
            longitude: position.coords.longitude
          });
        },
        (error) => {
          let msg = 'Failed to retrieve current location.';
          if (error.code === error.PERMISSION_DENIED) {
            msg = 'Location permission was denied. Please allow location access in settings or enter your address manually.';
          } else if (error.code === error.POSITION_UNAVAILABLE) {
            msg = 'Location services are unavailable.';
          } else if (error.code === error.TIMEOUT) {
            msg = 'Location retrieval timed out.';
          }
          reject(new Error(msg));
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
      );
    });
  } else {
    const Location = require('expo-location');
    const { status } = await requestForegroundLocationWithDisclosure(
      'VIRLA uses your location while the app is in use to calculate distance and match you with nearby trainers.'
    );
    if (status !== 'granted') {
      throw new Error('Location permission was denied. Please allow location access in settings or enter your address manually.');
    }
    const loc = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced
    });
    return {
      latitude: loc.coords.latitude,
      longitude: loc.coords.longitude
    };
  }
}

/**
 * Geocodes an address string using the Google Geocoding API.
 */
export async function geocodeAddress(address: string): Promise<{
  address: string;
  latitude: number;
  longitude: number;
  placeId?: string;
}> {
  const apiKey = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY;
  if (!apiKey) {
    throw new Error('Google Maps API Key is not configured.');
  }

  const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(address)}&key=${apiKey}`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Google Geocoding failed: HTTP ${res.status}`);
  }

  const data = await res.json();
  if (data && data.results && data.results.length > 0) {
    const result = data.results[0];
    return {
      address: result.formatted_address,
      latitude: result.geometry.location.lat,
      longitude: result.geometry.location.lng,
      placeId: result.place_id
    };
  }
  throw new Error('Could not geocode the address.');
}

function getMockSuggestions(input: string): AutocompleteSuggestion[] {
  const mockPlaces = [
    { id: 'mock-juhu', name: 'Juhu Beach', address: 'Mumbai, Maharashtra, India' },
    { id: 'mock-bandra', name: 'Bandra West', address: 'Mumbai, Maharashtra, India' },
    { id: 'mock-colaba', name: 'Colaba', address: 'Mumbai, Maharashtra, India' },
    { id: 'mock-andheri', name: 'Andheri East', address: 'Mumbai, Maharashtra, India' },
    { id: 'mock-powai', name: 'Powai', address: 'Mumbai, Maharashtra, India' }
  ];

  const filtered = mockPlaces.filter(p => p.name.toLowerCase().includes(input.toLowerCase()) || p.address.toLowerCase().includes(input.toLowerCase()));
  if (filtered.length > 0) {
    return filtered.map(p => ({
      placeId: p.id,
      description: `${p.name}, ${p.address}`,
      mainText: p.name,
      secondaryText: p.address
    }));
  }

  return [];
}

function getMockPlaceDetails(placeId: string): { address: string; latitude: number; longitude: number } {
  if (placeId === 'mock-juhu') {
    return { address: 'Juhu Beach, Mumbai, Maharashtra, India', latitude: 19.1013, longitude: 72.8258 };
  }
  if (placeId === 'mock-bandra') {
    return { address: 'Bandra West, Mumbai, Maharashtra, India', latitude: 19.0596, longitude: 72.8295 };
  }
  if (placeId === 'mock-colaba') {
    return { address: 'Colaba, Mumbai, Maharashtra, India', latitude: 18.9067, longitude: 72.8147 };
  }
  if (placeId === 'mock-andheri') {
    return { address: 'Andheri East, Mumbai, Maharashtra, India', latitude: 19.1176, longitude: 72.8631 };
  }
  if (placeId === 'mock-powai') {
    return { address: 'Powai, Mumbai, Maharashtra, India', latitude: 19.1176, longitude: 72.9060 };
  }
  
  // A typed address has no known coordinates in dev; refuse instead of inventing Mumbai centre.
  throw new Error('Is address ke exact coordinates nahi mile. Current location ya map se pin karein.');
}

/**
 * Searches for nearby places in a circular area around the coordinates using Google Places API searchNearby.
 */
export async function searchNearbyPlaces(
  latitude: number,
  longitude: number
): Promise<any[]> {
  const apiKey = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY;
  if (!apiKey) {
    return [];
  }

  try {
    const url = 'https://places.googleapis.com/v1/places:searchNearby';
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask': 'places.id,places.displayName,places.types,places.formattedAddress,places.location'
      },
      body: JSON.stringify({
        maxResultCount: 15,
        locationRestriction: {
          circle: {
            center: { latitude, longitude },
            radius: 80.0
          }
        }
      })
    });

    if (res.ok) {
      const data = await res.json();
      return data.places || [];
    }
  } catch (e) {
    console.warn('Nearby places search failed:', e);
  }
  return [];
}


