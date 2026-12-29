import dns from 'node:dns/promises';
import net from 'node:net';
import {
  normalizeUrl,
  isPrivateIp,
  extractBusinessBrief,
  getCategoryRule,
  classifyAndScorePoi
} from './lib.js';

const USER_AGENT = 'walk-in-local-founder-app/1.0 (+https://localhost)';
const geoCache = new Map();
const overpassCache = new Map();

async function assertPublicHost(urlStr) {
  const u = new URL(urlStr);
  const host = u.hostname;
  if (net.isIP(host)) {
    if (isPrivateIp(host)) throw new Error('That address points to a private network.');
    return;
  }
  const records = await dns.lookup(host, { all: true });
  if (!records.length) throw new Error('Could not resolve that website domain.');
  for (const r of records) {
    if (isPrivateIp(r.address)) {
      throw new Error('That website resolves to a private network address.');
    }
  }
}

export async function analyzeWebsite(rawUrl) {
  let current = normalizeUrl(rawUrl);
  if (!current) {
    throw new Error('Enter a valid public website URL, like example.com.');
  }

  let html = '';
  let finalUrl = current;

  for (let hop = 0; hop < 4; hop++) {
    await assertPublicHost(current);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    let res;
    try {
      res = await fetch(current, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; walk-in/1.0)',
          Accept: 'text/html,application/xhtml+xml'
        }
      });
    } catch (err) {
      if (err.name === 'AbortError') {
        throw new Error('That website took too long to respond.');
      }
      throw new Error('Could not reach that website. Check the URL or type what you sell below.');
    } finally {
      clearTimeout(timer);
    }

    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get('location');
      if (!loc) throw new Error('Redirect missing target URL.');
      const next = normalizeUrl(new URL(loc, current).toString());
      if (!next) throw new Error('Redirect points to an unsupported address.');
      current = next;
      continue;
    }

    if (!res.ok) {
      throw new Error(`Website responded with status ${res.status}. You can fill in your pitch manually.`);
    }

    finalUrl = current;
    const reader = res.body?.getReader();
    if (!reader) {
      html = await res.text();
      break;
    }
    const chunks = [];
    let bytes = 0;
    const maxBytes = 1.2 * 1024 * 1024;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      chunks.push(value);
      bytes += value.byteLength;
      if (bytes >= maxBytes) {
        reader.cancel().catch(() => {});
        break;
      }
    }
    html = Buffer.concat(chunks).toString('utf8');
    break;
  }

  return extractBusinessBrief(html, finalUrl);
}

export async function geocodeLocation(query) {
  const key = String(query || '').trim().toLowerCase();
  if (!key) throw new Error('Enter a neighborhood, city, address, or ZIP code.');
  const cached = geoCache.get(key);
  if (cached && Date.now() - cached.at < 10 * 60 * 1000) return cached.data;

  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(query)}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' }
    });
    if (!res.ok) throw new Error(`Geocoder error (${res.status}).`);
    const rows = await res.json();
    if (!Array.isArray(rows) || !rows.length) {
      throw new Error(`Could not find "${query}". Try adding a city or state.`);
    }
    const data = {
      lat: Number(rows[0].lat),
      lon: Number(rows[0].lon),
      label: rows[0].display_name.split(',').slice(0, 3).join(',').trim()
    };
    geoCache.set(key, { at: Date.now(), data });
    return data;
  } finally {
    clearTimeout(timer);
  }
}

export async function reverseGeocode(lat, lon) {
  const url = `https://nominatim.openstreetmap.org/reverse?format=json&zoom=15&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' }
    });
    if (!res.ok) return 'Current location';
    const data = await res.json();
    return data.display_name?.split(',').slice(0, 3).join(',').trim() || 'Current location';
  } catch {
    return 'Current location';
  } finally {
    clearTimeout(timer);
  }
}

function buildOverpassQuery(lat, lon, radiusMeters, brief) {
  const rule = getCategoryRule(brief.categoryId);
  const allTags = [...new Set([...rule.stockTags, ...rule.referTags])];
  const pattern = allTags.map((t) => t.replace(/[^a-z_]/g, '')).filter(Boolean).join('|');
  const r = Math.min(Math.max(Math.round(radiusMeters || 1400), 500), 3000);

  // Query named shops, amenities, and leisure venues matching our category
  return `
[out:json][timeout:18];
(
  node["name"]["shop"~"^(${pattern})$"](around:${r},${lat},${lon});
  way["name"]["shop"~"^(${pattern})$"](around:${r},${lat},${lon});
  node["name"]["amenity"~"^(${pattern})$"](around:${r},${lat},${lon});
  way["name"]["amenity"~"^(${pattern})$"](around:${r},${lat},${lon});
  node["name"]["leisure"~"^(${pattern})$"](around:${r},${lat},${lon});
  way["name"]["leisure"~"^(${pattern})$"](around:${r},${lat},${lon});
  node["name"]["healthcare"~"^(${pattern})$"](around:${r},${lat},${lon});
  node["name"]["office"~"^(${pattern})$"](around:${r},${lat},${lon});
);
out center 120;
`.trim();
}

const OVERPASS_MIRRORS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter'
];

export async function findNearbyShops(lat, lon, radiusMeters, brief) {
  const cacheKey = `${lat.toFixed(3)},${lon.toFixed(3)}:${radiusMeters}:${brief.categoryId}:${brief.mode}`;
  const cached = overpassCache.get(cacheKey);
  let elements = null;

  if (cached && Date.now() - cached.at < 10 * 60 * 1000) {
    elements = cached.elements;
  } else {
    const query = buildOverpassQuery(lat, lon, radiusMeters, brief);
    let lastErr = null;
    for (const mirror of OVERPASS_MIRRORS) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 16000);
      try {
        const res = await fetch(mirror, {
          method: 'POST',
          signal: controller.signal,
          headers: {
            'User-Agent': USER_AGENT,
            'Content-Type': 'application/x-www-form-urlencoded'
          },
          body: `data=${encodeURIComponent(query)}`
        });
        if (!res.ok) {
          lastErr = new Error(`Map directory returned ${res.status}`);
          continue;
        }
        const json = await res.json();
        elements = Array.isArray(json?.elements) ? json.elements : [];
        overpassCache.set(cacheKey, { at: Date.now(), elements });
        break;
      } catch (err) {
        lastErr = err;
      } finally {
        clearTimeout(timer);
      }
    }
    if (!elements) {
      throw new Error(`Could not load nearby shops from OpenStreetMap (${lastErr?.message || 'timeout'}). Try again in a moment.`);
    }
  }

  const origin = { lat, lon };
  const seenNames = new Set();
  const scored = [];

  for (const el of elements) {
    const pLat = el.lat ?? el.center?.lat;
    const pLon = el.lon ?? el.center?.lon;
    if (typeof pLat !== 'number' || typeof pLon !== 'number') continue;
    const item = classifyAndScorePoi({ ...el, lat: pLat, lon: pLon }, brief, origin);
    if (!item) continue;
    const normName = item.name.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (seenNames.has(normName)) continue;
    seenNames.add(normName);
    scored.push(item);
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, 18);
}

export async function fetchWalkingGeometry(orderedStops, origin) {
  if (orderedStops.length < 1) return null;
  const pts = origin?.lat && origin?.lon
    ? [{ lat: origin.lat, lon: origin.lon }, ...orderedStops]
    : orderedStops;
  if (pts.length < 2) return null;

  const coordStr = pts.map((p) => `${p.lon.toFixed(6)},${p.lat.toFixed(6)}`).join(';');
  const url = `https://routing.openstreetmap.de/routed-foot/route/v1/foot/${coordStr}?overview=full&geometries=geojson`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': USER_AGENT }
    });
    if (!res.ok) return null;
    const json = await res.json();
    const route = json?.routes?.[0];
    if (!route?.geometry?.coordinates?.length) return null;
    const distanceMeters = Math.round(route.distance || 0);
    return {
      // GeoJSON is [lon, lat]; Leaflet expects [lat, lon]
      latLngs: route.geometry.coordinates.map(([lon, lat]) => [lat, lon]),
      distanceMeters,
      // Estimate walking pace (~78 m/min ≈ 2.9 mph) for consistent real-world walk times
      durationMinutes: Math.max(2, Math.round(distanceMeters / 78)),
      source: 'osrm'
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
