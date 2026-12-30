import { Platform } from 'react-native';
import * as Location from 'expo-location';

export interface GeocodedAddress {
  latitude: number;
  longitude: number;
  road?: string;
  locality: string;
  city: string;
  state: string;
  pincode: string;
  formattedAddress: string;
}

// Pre-mapped hub pincodes for instant response with zero network latency
const KNOWN_PINCODES: Record<string, { lat: number; lng: number; locality: string; city: string; state: string }> = {
  // Chennai Darkstore Hubs & Vicinity (Primary Delivery Zone)
  '600074': { lat: 12.9818, lng: 80.1384, locality: 'Pozhichalur', city: 'Chennai', state: 'Tamil Nadu' },
  '600045': { lat: 12.9249, lng: 80.1000, locality: 'Tambaram', city: 'Chennai', state: 'Tamil Nadu' },
  '600043': { lat: 12.9675, lng: 80.1491, locality: 'Pallavaram', city: 'Chennai', state: 'Tamil Nadu' },
  '600044': { lat: 12.9516, lng: 80.1462, locality: 'Chromepet', city: 'Chennai', state: 'Tamil Nadu' },
  '600075': { lat: 12.9733, lng: 80.1264, locality: 'Pammal', city: 'Chennai', state: 'Tamil Nadu' },
  '600091': { lat: 12.9698, lng: 80.1948, locality: 'Madipakkam', city: 'Chennai', state: 'Tamil Nadu' },
  '600088': { lat: 12.9984, lng: 80.1924, locality: 'Adambakkam', city: 'Chennai', state: 'Tamil Nadu' },
  '600061': { lat: 12.9800, lng: 80.1800, locality: 'Nanganallur', city: 'Chennai', state: 'Tamil Nadu' },
  '600016': { lat: 13.0067, lng: 80.2017, locality: 'Alandur', city: 'Chennai', state: 'Tamil Nadu' },
  '600042': { lat: 12.9833, lng: 80.2167, locality: 'Velachery', city: 'Chennai', state: 'Tamil Nadu' },
  '600096': { lat: 12.9692, lng: 80.2458, locality: 'Perungudi', city: 'Chennai', state: 'Tamil Nadu' },
  '600100': { lat: 12.9216, lng: 80.2045, locality: 'Medavakkam', city: 'Chennai', state: 'Tamil Nadu' },
  '600117': { lat: 12.9430, lng: 80.1764, locality: 'Keelkattalai', city: 'Chennai', state: 'Tamil Nadu' },
  '600126': { lat: 12.9080, lng: 80.1420, locality: 'Camp Road / Selaiyur', city: 'Chennai', state: 'Tamil Nadu' },
  '600047': { lat: 12.9100, lng: 80.0800, locality: 'Tambaram West', city: 'Chennai', state: 'Tamil Nadu' },

  // Bengaluru Secondary Zones
  '560038': { lat: 12.9784, lng: 77.6408, locality: 'Indiranagar', city: 'Bengaluru', state: 'Karnataka' },
  '560095': { lat: 12.9345, lng: 77.6265, locality: 'Koramangala', city: 'Bengaluru', state: 'Karnataka' },
  '560001': { lat: 12.9756, lng: 77.6066, locality: 'MG Road', city: 'Bengaluru', state: 'Karnataka' },
  '560071': { lat: 12.9609, lng: 77.6387, locality: 'Domlur', city: 'Bengaluru', state: 'Karnataka' },
};

/**
 * Sanitize city name (strips bureaucratic suffixes like 'Metropolitan Area', 'Urban Agglomeration')
 */
export function sanitizeCity(cityRaw?: string): string {
  if (!cityRaw) return 'Chennai';
  const c = cityRaw.trim();
  if (/chennai/i.test(c)) return 'Chennai';
  if (/bangalore|bengaluru/i.test(c)) return 'Bengaluru';
  if (/mumbai/i.test(c)) return 'Mumbai';
  if (/delhi/i.test(c)) return 'Delhi';
  if (/hyderabad/i.test(c)) return 'Hyderabad';
  if (/kolkata/i.test(c)) return 'Kolkata';

  return (
    c
      .replace(/\b(Metropolitan Area|Urban Agglomeration|Municipal Corporation|Corporation|District)\b/gi, '')
      .trim() || 'Chennai'
  );
}

/**
 * Format a clean, human-readable Indian doorstep address without duplicates.
 */
export function formatIndianAddress(parts: {
  road?: string;
  locality?: string;
  suburb?: string;
  city?: string;
  state?: string;
  pincode?: string;
}): string {
  const cleanCity = sanitizeCity(parts.city);
  const cleanState = parts.state || 'Tamil Nadu';
  const cleanPin = (parts.pincode || '').replace(/\D/g, '').slice(0, 6);

  const seen = new Set<string>();
  const segments: string[] = [];

  const addUnique = (val?: string) => {
    if (!val) return;
    const cleaned = val
      .replace(/\b(Metropolitan Area|Urban Agglomeration|Municipal Corporation|Corporation|District)\b/gi, '')
      .replace(/[\n\r]+/g, ' ')
      .trim();
    if (!cleaned) return;

    const lower = cleaned.toLowerCase();
    if (seen.has(lower)) return;

    // Check if duplicate or substring of existing
    for (const existing of segments) {
      const exLower = existing.toLowerCase();
      if (exLower === lower || exLower.includes(lower)) {
        return;
      }
    }

    seen.add(lower);
    segments.push(cleaned);
  };

  addUnique(parts.road);
  addUnique(parts.locality);
  addUnique(parts.suburb);
  addUnique(cleanCity);
  if (cleanState && cleanState.toLowerCase() !== cleanCity.toLowerCase()) {
    addUnique(cleanState);
  }

  const baseAddress = segments.join(', ');
  return cleanPin ? `${baseAddress} - ${cleanPin}` : baseAddress;
}

function getGoogleMapsApiKey(): string {
  return (process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY || '').trim();
}

interface GoogleAddressComponent {
  long_name: string;
  short_name: string;
  types: string[];
}

function parseGoogleAddressComponents(components: GoogleAddressComponent[] = []) {
  const find = (...types: string[]) =>
    components.find((c) => types.some((t) => c.types.includes(t)))?.long_name || '';

  const streetNumber = find('street_number');
  const route = find('route');
  const road = [streetNumber, route].filter(Boolean).join(' ');
  const locality =
    find('sublocality_level_1', 'sublocality', 'neighborhood', 'locality') || 'Local Area';
  const suburb = find('sublocality_level_2', 'administrative_area_level_3');
  const city = sanitizeCity(find('locality', 'administrative_area_level_2') || 'Chennai');
  const state = find('administrative_area_level_1') || 'Tamil Nadu';
  const pincode = find('postal_code').replace(/\D/g, '').slice(0, 6);

  return { road, locality, suburb, city, state, pincode };
}

/**
 * Geocode a 6-digit Indian Postal Code to coordinates and locality details.
 */
export async function geocodePincode(pincode: string): Promise<GeocodedAddress | null> {
  const cleanPin = pincode.trim().replace(/\D/g, '');
  if (cleanPin.length !== 6) return null;

  // 1. Check instant in-memory cache
  if (KNOWN_PINCODES[cleanPin]) {
    const known = KNOWN_PINCODES[cleanPin];
    const formatted = formatIndianAddress({
      locality: known.locality,
      city: known.city,
      state: known.state,
      pincode: cleanPin,
    });
    return {
      latitude: known.lat,
      longitude: known.lng,
      locality: known.locality,
      city: known.city,
      state: known.state,
      pincode: cleanPin,
      formattedAddress: formatted,
    };
  }

  // 2. Google Maps Geocoding API (D-021)
  const googleMapsKey = getGoogleMapsApiKey();
  if (googleMapsKey) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 4000);
      const url = `https://maps.googleapis.com/maps/api/geocode/json?components=${encodeURIComponent(
        `postal_code:${cleanPin}|country:IN`,
      )}&key=${encodeURIComponent(googleMapsKey)}`;
      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timeout);

      if (res.ok) {
        const data = await res.json();
        const first = data?.status === 'OK' ? data.results?.[0] : null;
        const loc = first?.geometry?.location;
        if (first && typeof loc?.lat === 'number' && typeof loc?.lng === 'number') {
          const parsed = parseGoogleAddressComponents(first.address_components);
          const formatted = formatIndianAddress({
            locality: parsed.locality,
            suburb: parsed.suburb,
            city: parsed.city,
            state: parsed.state,
            pincode: cleanPin,
          });
          return {
            latitude: loc.lat,
            longitude: loc.lng,
            locality: parsed.locality,
            city: parsed.city,
            state: parsed.state,
            pincode: cleanPin,
            formattedAddress: formatted,
          };
        }
      }
    } catch (googleErr) {
      console.warn('[Geocoding] Google Maps pincode query failed:', googleErr);
    }
  }

  // 3. Fallback to India Post Postal Pincode API
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4000);
    const res = await fetch(`https://api.postalpincode.in/pincode/${cleanPin}`, {
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data) && data[0]?.Status === 'Success' && data[0]?.PostOffice?.length > 0) {
        const po = data[0].PostOffice[0];
        const locality = po.Name || 'Local Area';
        const suburb = po.District || '';
        const city = sanitizeCity(po.Division || po.District || 'Chennai');
        const state = po.State || 'Tamil Nadu';

        const formatted = formatIndianAddress({
          locality,
          suburb,
          city,
          state,
          pincode: cleanPin,
        });

        // Default to Pozhichalur hub coordinates as approximate anchor if external coordinates unavailable
        return {
          latitude: 12.9818,
          longitude: 80.1384,
          locality,
          city,
          state,
          pincode: cleanPin,
          formattedAddress: formatted,
        };
      }
    }
  } catch (postErr) {
    console.warn('[Geocoding] India Post query failed:', postErr);
  }

  return null;
}

export interface LocationSuggestion {
  id: string;
  title: string;
  subtitle: string;
  latitude: number;
  longitude: number;
  locality: string;
  city: string;
  state: string;
  pincode: string;
}

/**
 * Search Indian places / localities / pincodes with autocomplete suggestions.
 */
export async function searchLocations(
  query: string,
  signal?: AbortSignal,
): Promise<LocationSuggestion[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const qLower = trimmed.toLowerCase();
  const localMatches: LocationSuggestion[] = [];
  const seenKeys = new Set<string>();

  for (const [pin, entry] of Object.entries(KNOWN_PINCODES)) {
    if (
      pin.includes(trimmed) ||
      entry.locality.toLowerCase().includes(qLower) ||
      entry.city.toLowerCase().includes(qLower)
    ) {
      const key = `${entry.locality.toLowerCase()}|${pin}`;
      seenKeys.add(key);
      localMatches.push({
        id: `known-${pin}`,
        title: `${entry.locality}, ${entry.city}`,
        subtitle: `${entry.state} - ${pin}`,
        latitude: entry.lat,
        longitude: entry.lng,
        locality: entry.locality,
        city: entry.city,
        state: entry.state,
        pincode: pin,
      });
    }
  }

  // If exact 6-digit pincode, also try geocodePincode
  const cleanDigits = trimmed.replace(/\D/g, '');
  if (cleanDigits.length === 6 && !KNOWN_PINCODES[cleanDigits]) {
    const pinResult = await geocodePincode(cleanDigits);
    if (pinResult) {
      localMatches.unshift({
        id: `pin-${cleanDigits}`,
        title: `${pinResult.locality}, ${pinResult.city}`,
        subtitle: pinResult.formattedAddress,
        latitude: pinResult.latitude,
        longitude: pinResult.longitude,
        locality: pinResult.locality,
        city: pinResult.city,
        state: pinResult.state,
        pincode: pinResult.pincode,
      });
    }
  }

  // Query Google Maps Geocoding API for broader street/area suggestions (D-021)
  const googleMapsKey = getGoogleMapsApiKey();
  if (googleMapsKey) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 4500);
      if (signal) {
        signal.addEventListener('abort', () => controller.abort(), { once: true });
      }
      const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(
        trimmed,
      )}&components=country:IN&key=${encodeURIComponent(googleMapsKey)}`;
      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timeout);

      if (res.ok) {
        const data = await res.json();
        if (data?.status === 'OK' && Array.isArray(data.results)) {
          for (let i = 0; i < Math.min(data.results.length, 6); i++) {
            const item = data.results[i];
            const lat = item?.geometry?.location?.lat;
            const lon = item?.geometry?.location?.lng;
            if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
            const parsed = parseGoogleAddressComponents(item.address_components);
            const key = `${parsed.locality.toLowerCase()}|${parsed.pincode || lat.toFixed(3)}`;
            if (seenKeys.has(key)) continue;
            seenKeys.add(key);

            const title =
              parsed.road && parsed.road.toLowerCase() !== parsed.locality.toLowerCase()
                ? `${parsed.road}, ${parsed.locality}`
                : `${parsed.locality}, ${parsed.city}`;
            const subtitle = formatIndianAddress({
              road: parsed.road || undefined,
              locality: parsed.locality,
              city: parsed.city,
              state: parsed.state,
              pincode: parsed.pincode || undefined,
            });
            localMatches.push({
              id: `gmaps-${item.place_id || i}`,
              title,
              subtitle,
              latitude: lat,
              longitude: lon,
              locality: parsed.locality,
              city: parsed.city,
              state: parsed.state,
              pincode: parsed.pincode,
            });
          }
        }
      }
    } catch (err) {
      if ((err as any)?.name !== 'AbortError') {
        console.warn('[Geocoding] Google Maps autocomplete search failed:', err);
      }
    }
  }

  return localMatches.slice(0, 6);
}

/**
 * Reverse geocode coordinates to street, locality, city, state, and pincode.
 */
export async function reverseGeocodeCoords(
  latitude: number,
  longitude: number,
): Promise<GeocodedAddress> {
  let road = '';
  let locality = 'Pozhichalur';
  let suburb = 'Pallavaram';
  let city = 'Chennai';
  let state = 'Tamil Nadu';
  let pincode = '600074';

  // 1. On Native: use Expo Location (Apple CoreLocation / Android Geocoder)
  if (Platform.OS !== 'web') {
    try {
      const results = await Location.reverseGeocodeAsync({ latitude, longitude });
      if (results && results.length > 0) {
        const rev = results[0];
        const roadParts = [rev.streetNumber, rev.street, rev.name].filter(Boolean);
        if (roadParts.length > 0) road = roadParts.join(', ');
        locality = rev.district || rev.subregion || rev.city || locality;
        suburb = rev.subregion || rev.district || '';
        city = sanitizeCity(rev.city || rev.region || city);
        state = rev.region || state;
        pincode = (rev.postalCode || pincode).replace(/\D/g, '').slice(0, 6);

        const formattedAddress = formatIndianAddress({
          road,
          locality,
          suburb,
          city,
          state,
          pincode,
        });

        return {
          latitude,
          longitude,
          road,
          locality,
          city,
          state,
          pincode,
          formattedAddress,
        };
      }
    } catch (nativeErr) {
      console.warn('[Geocoding] Native reverse geocode fallback:', nativeErr);
    }
  }

  // 2. Google Maps Reverse Geocoding API (D-021)
  const googleMapsKey = getGoogleMapsApiKey();
  if (googleMapsKey) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 4000);
      const url = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${latitude},${longitude}&key=${encodeURIComponent(
        googleMapsKey,
      )}`;
      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timeout);

      if (res.ok) {
        const data = await res.json();
        const first = data?.status === 'OK' ? data.results?.[0] : null;
        if (first) {
          const parsed = parseGoogleAddressComponents(first.address_components);
          road = parsed.road || road;
          locality = parsed.locality || locality;
          suburb = parsed.suburb || suburb;
          city = parsed.city || city;
          state = parsed.state || state;
          pincode = parsed.pincode || pincode;

          const formattedAddress = formatIndianAddress({
            road,
            locality,
            suburb,
            city,
            state,
            pincode,
          });

          return {
            latitude,
            longitude,
            road,
            locality,
            city,
            state,
            pincode,
            formattedAddress,
          };
        }
      }
    } catch (googleErr) {
      console.warn('[Geocoding] Google Maps reverse geocode failed:', googleErr);
    }
  }

  const fallbackFormatted = formatIndianAddress({
    road: road || 'Selected Location',
    locality,
    suburb,
    city,
    state,
    pincode,
  });

  return {
    latitude,
    longitude,
    road: road || 'Selected Location',
    locality,
    city,
    state,
    pincode,
    formattedAddress: fallbackFormatted,
  };
}
