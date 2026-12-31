const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'your', 'you', 'our', 'are', 'was',
  'were', 'will', 'can', 'has', 'have', 'had', 'not', 'but', 'all', 'any', 'one', 'two',
  'more', 'most', 'out', 'about', 'into', 'over', 'after', 'just', 'get', 'got', 'how',
  'why', 'what', 'when', 'where', 'who', 'their', 'they', 'them', 'there', 'here', 'been',
  'also', 'very', 'some', 'such', 'only', 'than', 'then', 'its', 'like', 'make', 'made',
  'help', 'helps', 'home', 'page', 'site', 'website', 'shop', 'store', 'buy', 'now', 'free',
  'best', 'new', 'read', 'learn', 'sign', 'login', 'menu', 'cart', 'search', 'close', 'open',
  'privacy', 'terms', 'policy', 'copyright', 'reserved', 'rights', 'skip', 'content', 'click',
  'contact', 'email', 'follow', 'subscribe', 'newsletter', 'cookies', 'accept', 'hello', 'hey',
  'we', 'us', 'my', 'me', 'on', 'in', 'at', 'to', 'of', 'by', 'as', 'is', 'it', 'an', 'or', 'no'
]);

const CATEGORY_RULES = [
  {
    id: 'coffee_beverage',
    label: 'Specialty drink & food',
    terms: ['coffee', 'espresso', 'matcha', 'tea', 'roast', 'roaster', 'latte', 'cold brew', 'kombucha', 'soda', 'tonic', 'drink', 'beverage', 'juice', 'smoothie', 'cacao', 'chocolate', 'snack', 'granola', 'bar', 'bakery', 'pastry', 'bread', 'sauce', 'hot sauce', 'olive oil', 'honey', 'jam', 'spice', 'cookie', 'protein bar'],
    stockTags: ['cafe', 'coffee', 'bakery', 'deli', 'health_food', 'farm', 'greengrocer', 'convenience', 'supermarket', 'wine', 'cheese', 'chocolate', 'tea'],
    referTags: ['fitness_centre', 'yoga', 'coworking_space', 'hairdresser', 'gift', 'bookshop']
  },
  {
    id: 'beauty_skincare',
    label: 'Skincare & personal care',
    terms: ['skincare', 'skin', 'serum', 'cream', 'balm', 'lotion', 'soap', 'shampoo', 'conditioner', 'haircare', 'cosmetic', 'makeup', 'beauty', 'lip', 'deodorant', 'fragrance', 'perfume', 'essential oil', 'bath', 'body wash', 'spf', 'sunscreen', 'moisturizer', 'cleanse', 'cleanser', 'botanical'],
    stockTags: ['cosmetics', 'beauty', 'chemist', 'health_food', 'gift', 'boutique', 'clothes', 'department_store', 'hairdresser'],
    referTags: ['spa', 'massage', 'fitness_centre', 'yoga', 'clinic']
  },
  {
    id: 'wellness_fitness',
    label: 'Wellness & fitness',
    terms: ['supplement', 'vitamin', 'wellness', 'fitness', 'workout', 'gym', 'yoga', 'pilates', 'run', 'running', 'recovery', 'electrolyte', 'hydration', 'sleep', 'adaptogen', 'mushroom', 'nutrition', 'protein', 'creatine', 'mobility', 'massage', 'meditation', 'health', 'posture'],
    stockTags: ['health_food', 'sports', 'nutrition_supplements', 'chemist', 'bicycle', 'outdoor'],
    referTags: ['fitness_centre', 'yoga', 'sports_centre', 'physiotherapist', 'massage', 'cafe', 'spa']
  },
  {
    id: 'apparel_accessories',
    label: 'Apparel & accessories',
    terms: ['shirt', 'hoodie', 'jacket', 'sock', 'hat', 'cap', 'bag', 'tote', 'backpack', 'wallet', 'jewelry', 'ring', 'necklace', 'bracelet', 'earring', 'watch', 'sunglasses', 'eyewear', 'shoe', 'sneaker', 'boot', 'apparel', 'wear', 'clothing', 'garment', 'linen', 'cotton', 'leather', 'scarf'],
    stockTags: ['clothes', 'boutique', 'fashion_accessories', 'jewelry', 'shoes', 'bag', 'gift', 'sports', 'outdoor', 'optician'],
    referTags: ['hairdresser', 'cafe', 'barber', 'tailor', 'dry_cleaning']
  },
  {
    id: 'home_goods',
    label: 'Home & lifestyle goods',
    terms: ['candle', 'incense', 'ceramic', 'mug', 'plate', 'bowl', 'kitchen', 'cookware', 'blanket', 'pillow', 'bedding', 'towel', 'furniture', 'lamp', 'decor', 'vase', 'plant', 'planter', 'pot', 'home', 'cleaning', 'detergent', 'stationery', 'notebook', 'journal', 'pen', 'paper', 'card', 'art', 'print', 'poster'],
    stockTags: ['gift', 'interior_decoration', 'houseware', 'florist', 'garden_centre', 'bookshop', 'stationery', 'art', 'craft', 'furniture', 'hardware'],
    referTags: ['cafe', 'estate_agent', 'architect', 'interior_decoration', 'coworking_space']
  },
  {
    id: 'pets',
    label: 'Pet products & care',
    terms: ['dog', 'cat', 'pet', 'puppy', 'kitten', 'treat', 'collar', 'leash', 'kibble', 'grooming', 'litter', 'toy', 'chew', 'paw', 'vet'],
    stockTags: ['pet', 'pet_grooming', 'gift', 'hardware', 'garden_centre'],
    referTags: ['veterinary', 'cafe', 'dog_park', 'park']
  },
  {
    id: 'kids_family',
    label: 'Kids & family',
    terms: ['kid', 'kids', 'baby', 'toddler', 'child', 'children', 'parent', 'toy', 'game', 'puzzle', 'diaper', 'stroller', 'nursery', 'school', 'family', 'craft'],
    stockTags: ['toys', 'baby_goods', 'bookshop', 'gift', 'clothes', 'craft', 'stationery'],
    referTags: ['kindergarten', 'cafe', 'library', 'dentist', 'bakery']
  },
  {
    id: 'software_service',
    label: 'Local service / software',
    terms: ['software', 'app', 'platform', 'booking', 'scheduling', 'invoice', 'pos', 'payroll', 'loyalty', 'website', 'marketing', 'seo', 'menu', 'qr', 'automation', 'ai', 'dashboard', 'analytics', 'accounting', 'crm', 'consulting', 'agency', 'design', 'repair', 'cleaning service'],
    stockTags: [],
    referTags: ['cafe', 'restaurant', 'hairdresser', 'barber', 'bakery', 'boutique', 'clothes', 'fitness_centre', 'dentist', 'estate_agent', 'coworking_space', 'bookshop', 'florist']
  }
];

const SKIP_CHAINS = /\b(starbucks|dunkin|blue bottle|peet'?s|philz|blank street|pret a manger|tim hortons|kung fu tea|mcdonald|subway|walmart|target|cvs|walgreens|7-eleven|dollar tree|dollar general|chipotle|panera|amazon|chase|bank of america|wells fargo|t-mobile|verizon|at&t|ups store|fedex)\b/i;

function cleanText(text) {
  return String(text || '').replace(/\s+/g, ' ').trim();
}

export function newId(prefix = '') {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return prefix + [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function normalizeUrl(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return null;
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const u = new URL(withScheme);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    if (!u.hostname || !u.hostname.includes('.')) return null;
    return u.toString();
  } catch {
    return null;
  }
}

function getCategoryRule(categoryId) {
  return CATEGORY_RULES.find((r) => r.id === categoryId) || {
    id: 'general',
    label: 'Consumer product',
    terms: [],
    stockTags: ['gift', 'boutique', 'convenience', 'cafe', 'bookshop', 'clothes'],
    referTags: ['cafe', 'hairdresser', 'fitness_centre', 'coworking_space', 'bakery']
  };
}

function detectCategory(haystack) {
  const lower = haystack.toLowerCase();
  let best = { ...getCategoryRule('general'), score: 0 };
  for (const rule of CATEGORY_RULES) {
    let score = 0;
    for (const term of rule.terms) {
      const re = new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}s?\\b`, 'gi');
      const matches = lower.match(re);
      if (matches) score += Math.min(matches.length, 4) * (term.includes(' ') ? 2 : 1);
    }
    if (score > best.score) best = { ...rule, score };
  }
  return best;
}

function extractKeywords(text, limit = 6) {
  const counts = new Map();
  const tokens = text.toLowerCase().replace(/[^a-z0-9\s-]/g, ' ').split(/\s+/);
  for (const tok of tokens) {
    if (tok.length < 4 || STOP_WORDS.has(tok) || /^\d+$/.test(tok)) continue;
    counts.set(tok, (counts.get(tok) || 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([w]) => w);
}

// Fetches website text directly in-browser via CORS-open r.jina.ai reader (zero backend!)
export async function analyzeWebsite(rawUrl) {
  const url = normalizeUrl(rawUrl);
  if (!url) throw new Error('Enter a valid website URL, like example.com.');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 11000);
  let text = '';
  try {
    const res = await fetch(`https://r.jina.ai/${url}`, {
      signal: controller.signal,
      headers: { Accept: 'text/plain' }
    });
    if (!res.ok) throw new Error(`Reader returned ${res.status}`);
    text = (await res.text()).slice(0, 12000);
  } catch {
    throw new Error('Could not read that site from the browser. Fill in the short brief below (or tap an example).');
  } finally {
    clearTimeout(timer);
  }

  const titleMatch = text.match(/^Title:\s*(.+)$/m);
  const bodyAfter = text.includes('Markdown Content:') ? text.split('Markdown Content:')[1] : text;
  const plainLines = bodyAfter
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[#*_>`~]+/g, ' ')
    .split('\n')
    .map((l) => cleanText(l))
    .filter((l) => l.length > 28 && l.length < 300 && !/^https?:\/\//i.test(l));

  const hostname = new URL(url).hostname.replace(/^www\./, '');
  const fallbackName = hostname.split('.')[0].replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  const rawTitle = cleanText((titleMatch?.[1] || '').split(/[|\-–—:]/)[0]) || fallbackName;
  const name = rawTitle.slice(0, 60) || fallbackName;
  const summary = (plainLines[0] || '').slice(0, 220);
  const sample = [name, titleMatch?.[1] || '', ...plainLines.slice(0, 8)].join(' ');
  const category = detectCategory(sample);
  const priceMatch = sample.match(/\$[0-9]{1,4}(?:\.[0-9]{2})?/)?.[0] || '';
  const isB2B = category.id === 'software_service' || /\b(businesses|teams|restaurants|cafes|salons|studios|clinics|retailers|shops)\b/i.test(sample);

  return {
    url,
    name,
    summary: summary || `${name} sells products from ${hostname}. Add one sentence on what you sell.`,
    categoryId: category.id,
    categoryLabel: category.label,
    keywords: extractKeywords(sample, 6),
    targetCustomer: isB2B ? 'Independent shop owners and local managers' : 'Local shoppers who buy similar everyday goods',
    priceHint: priceMatch || (isB2B ? 'Monthly plan' : ''),
    offerHint: isB2B ? 'Quick 10-minute demo or free first-month trial' : 'Low-risk starter pack (first 6 units on consignment or wholesale)',
    founderName: '',
    contact: '',
    mode: isB2B ? 'refer' : 'both',
    weakScrape: summary.length < 25
  };
}

export async function geocodeLocation(query) {
  const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(query)}`);
  if (!res.ok) throw new Error(`Geocoder error (${res.status}).`);
  const rows = await res.json();
  if (!Array.isArray(rows) || !rows.length) {
    throw new Error(`Could not find "${query}". Try adding a city or state.`);
  }
  return {
    lat: Number(rows[0].lat),
    lon: Number(rows[0].lon),
    label: rows[0].display_name.split(',').slice(0, 3).join(',').trim()
  };
}

export async function reverseGeocode(lat, lon) {
  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&zoom=15&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}`);
    if (!res.ok) return 'Current location';
    const data = await res.json();
    return data.display_name?.split(',').slice(0, 3).join(',').trim() || 'Current location';
  } catch {
    return 'Current location';
  }
}

export function haversineMeters(aLat, aLon, bLat, bLon) {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLon = toRad(bLon - aLon);
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

function humanizeTag(tag) {
  const map = {
    cafe: 'coffee shop', coffee: 'coffee roaster', bakery: 'bakery', deli: 'deli & specialty grocer',
    health_food: 'health food store', greengrocer: 'produce market', convenience: 'neighborhood market',
    supermarket: 'grocery store', wine: 'wine shop', cheese: 'cheese shop', chocolate: 'chocolate shop',
    tea: 'tea shop', cosmetics: 'beauty supply shop', beauty: 'beauty & skincare shop', chemist: 'pharmacy',
    gift: 'gift shop', boutique: 'boutique', clothes: 'clothing shop', hairdresser: 'hair salon',
    barber: 'barbershop', spa: 'day spa', massage: 'massage studio', fitness_centre: 'gym & fitness studio',
    yoga: 'yoga studio', sports_centre: 'fitness club', sports: 'sporting goods shop',
    nutrition_supplements: 'supplement shop', bicycle: 'bike shop', outdoor: 'outdoor gear shop',
    physiotherapist: 'physical therapy clinic', fashion_accessories: 'accessories shop', jewelry: 'jewelry shop',
    shoes: 'shoe store', bag: 'bag shop', optician: 'optical shop', interior_decoration: 'home goods shop',
    houseware: 'kitchenware shop', florist: 'flower shop', garden_centre: 'plant shop',
    bookshop: 'independent bookstore', stationery: 'stationery shop', art: 'art gallery & shop',
    craft: 'craft shop', furniture: 'furniture store', hardware: 'hardware store', pet: 'pet supply store',
    pet_grooming: 'pet groomer', veterinary: 'vet clinic', toys: 'toy store',
    baby_goods: 'baby & kids boutique', coworking_space: 'coworking space', restaurant: 'restaurant',
    estate_agent: 'real estate office', dentist: 'dental office', library: 'library',
    tailor: 'tailor', dry_cleaning: 'dry cleaner', farm: 'farm stand'
  };
  return map[tag] || String(tag || 'local shop').replace(/_/g, ' ');
}

function classifyAndScorePoi(poi, brief, origin) {
  const tags = poi.tags || {};
  const name = cleanText(tags.name);
  if (!name || name.length < 2 || SKIP_CHAINS.test(name)) return null;
  const shopTag = tags.shop || tags.amenity || tags.leisure || tags.healthcare || tags.office || '';
  if (!shopTag) return null;

  const rule = getCategoryRule(brief.categoryId);
  const isStock = rule.stockTags.includes(shopTag);
  const isRefer = rule.referTags.includes(shopTag);
  if (!isStock && !isRefer) return null;

  let fitType = 'refer';
  if (brief.mode === 'stock') {
    if (!isStock) return null;
    fitType = 'stock';
  } else if (brief.mode === 'refer') {
    if (!isRefer && !isStock) return null;
    fitType = isRefer ? 'refer' : 'stock';
  } else {
    fitType = isStock ? 'stock' : 'refer';
  }

  const distM = haversineMeters(origin.lat, origin.lon, poi.lat, poi.lon);
  const typeLabel = humanizeTag(shopTag);
  let score = isStock ? 72 : 62;
  if (tags.opening_hours) score += 6;
  if (tags.website || tags['contact:website']) score += 6;
  if (tags.organic === 'yes' || tags.organic === 'only') score += 10;
  if (tags.description || tags.cuisine) score += 4;
  score -= Math.min(distM / 120, 18);

  const extraBits = [];
  if (tags.organic === 'yes' || tags.organic === 'only') extraBits.push('organic-focused');
  if (tags.cuisine && ['cafe', 'coffee', 'bakery', 'deli', 'restaurant'].includes(shopTag)) {
    const c = tags.cuisine.replace(/_/g, ' ').split(';')[0].trim();
    if (c && c !== 'coffee shop' && c !== 'coffee') extraBits.push(`${c} focus`);
  }
  if (tags.local === 'yes') extraBits.push('stocks local makers');
  const extra = extraBits.length ? ` (${extraBits.join(', ')})` : '';
  const reason = fitType === 'stock'
    ? `Independent ${typeLabel}${extra}: shelf fit for ${brief.name}, serving shoppers who already buy ${brief.categoryLabel.toLowerCase()}.`
    : `Neighborhood ${typeLabel}${extra}: referral fit since ${brief.targetCustomer.toLowerCase()} already trust their counter.`;

  const addressParts = [tags['addr:housenumber'], tags['addr:street']].filter(Boolean);
  return {
    osmId: `${poi.type}/${poi.id}`,
    name,
    lat: poi.lat,
    lon: poi.lon,
    shopTag,
    typeLabel,
    address: addressParts.length ? addressParts.join(' ') : (tags['addr:full'] || ''),
    distanceMeters: Math.round(distM),
    fitType,
    score: Math.round(score),
    reason
  };
}

export async function findNearbyShops(lat, lon, radiusMeters, brief) {
  const rule = getCategoryRule(brief.categoryId);
  const allTags = [...new Set([...rule.stockTags, ...rule.referTags])];
  const pattern = allTags.map((t) => t.replace(/[^a-z_]/g, '')).filter(Boolean).join('|');
  const r = Math.min(Math.max(Math.round(radiusMeters || 1400), 500), 3000);
  const query = `[out:json][timeout:18];(node["name"]["shop"~"^(${pattern})$"](around:${r},${lat},${lon});way["name"]["shop"~"^(${pattern})$"](around:${r},${lat},${lon});node["name"]["amenity"~"^(${pattern})$"](around:${r},${lat},${lon});way["name"]["amenity"~"^(${pattern})$"](around:${r},${lat},${lon});node["name"]["leisure"~"^(${pattern})$"](around:${r},${lat},${lon});way["name"]["leisure"~"^(${pattern})$"](around:${r},${lat},${lon});node["name"]["healthcare"~"^(${pattern})$"](around:${r},${lat},${lon});node["name"]["office"~"^(${pattern})$"](around:${r},${lat},${lon}););out center 120;`;

  const mirrors = [
    'https://overpass-api.de/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter'
  ];

  let elements = null;
  let lastErr = null;
  for (const mirror of mirrors) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 16000);
    try {
      const res = await fetch(`${mirror}?data=${encodeURIComponent(query)}`, {
        signal: controller.signal,
        headers: { Accept: 'application/json' }
      });
      if (!res.ok) {
        lastErr = new Error(`Map directory returned ${res.status}`);
        continue;
      }
      const json = await res.json();
      elements = Array.isArray(json?.elements) ? json.elements : [];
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

  const origin = { lat, lon };
  const seen = new Set();
  const scored = [];
  for (const el of elements) {
    const pLat = el.lat ?? el.center?.lat;
    const pLon = el.lon ?? el.center?.lon;
    if (typeof pLat !== 'number' || typeof pLon !== 'number') continue;
    const item = classifyAndScorePoi({ ...el, lat: pLat, lon: pLon }, brief, origin);
    if (!item) continue;
    const key = item.name.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (seen.has(key)) continue;
    seen.add(key);
    scored.push(item);
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, 18);
}

export function planWalkingRoute(stops, origin) {
  if (!stops.length) return { orderedIds: [], totalMeters: 0, estMinutes: 0 };
  const remaining = [...stops];
  const ordered = [];
  let curLat = origin?.lat ?? remaining[0].lat;
  let curLon = origin?.lon ?? remaining[0].lon;
  while (remaining.length) {
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const d = haversineMeters(curLat, curLon, remaining[i].lat, remaining[i].lon);
      if (d < bestDist) { bestDist = d; bestIdx = i; }
    }
    const [next] = remaining.splice(bestIdx, 1);
    ordered.push(next);
    curLat = next.lat;
    curLon = next.lon;
  }
  if (ordered.length >= 4) {
    const leg = (a, b) => haversineMeters(a.lat, a.lon, b.lat, b.lon);
    let improved = true;
    while (improved) {
      improved = false;
      for (let i = 0; i < ordered.length - 2; i++) {
        for (let k = i + 2; k < ordered.length; k++) {
          const prev = i === 0 && origin ? origin : ordered[i - 1];
          const next = ordered[k + 1];
          if (!prev || !next) continue;
          if (leg(prev, ordered[k]) + leg(ordered[i], next) + 15 < leg(prev, ordered[i]) + leg(ordered[k], next)) {
            ordered.splice(i, k - i + 1, ...ordered.slice(i, k + 1).reverse());
            improved = true;
          }
        }
      }
    }
  }
  let total = 0;
  let prev = origin || ordered[0];
  for (const s of ordered) { total += haversineMeters(prev.lat, prev.lon, s.lat, s.lon); prev = s; }
  const walkedMeters = Math.round(total * 1.25);
  return { orderedIds: ordered.map((s) => s.id), totalMeters: walkedMeters, estMinutes: Math.max(2, Math.round(walkedMeters / 78)) };
}

export async function fetchWalkingGeometry(orderedStops, origin) {
  const pts = origin?.lat && origin?.lon ? [{ lat: origin.lat, lon: origin.lon }, ...orderedStops] : orderedStops;
  if (pts.length < 2) return null;
  const coordStr = pts.map((p) => `${p.lon.toFixed(6)},${p.lat.toFixed(6)}`).join(';');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetch(`https://routing.openstreetmap.de/routed-foot/route/v1/foot/${coordStr}?overview=full&geometries=geojson`, { signal: controller.signal });
    if (!res.ok) return null;
    const json = await res.json();
    const route = json?.routes?.[0];
    if (!route?.geometry?.coordinates?.length) return null;
    const distanceMeters = Math.round(route.distance || 0);
    return {
      latLngs: route.geometry.coordinates.map(([lon, lat]) => [lat, lon]),
      distanceMeters,
      durationMinutes: Math.max(2, Math.round(distanceMeters / 78)),
      source: 'osrm'
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export function buildGoogleMapsUrl(orderedStops, origin) {
  if (!orderedStops.length) return '';
  const dest = orderedStops[orderedStops.length - 1];
  const waypoints = orderedStops.slice(0, -1).map((s) => `${s.lat},${s.lon}`).join('|');
  const params = new URLSearchParams({ api: '1', travelmode: 'walking', destination: `${dest.lat},${dest.lon}` });
  if (origin?.lat && origin?.lon) params.set('origin', `${origin.lat},${origin.lon}`);
  if (waypoints) params.set('waypoints', waypoints);
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

export function buildOpener(shop, brief) {
  const brand = brief.name || 'my brand';
  const pitch = (brief.summary || '').split(/[.!?]/)[0].trim();
  const concise = pitch && pitch.length < 70 ? pitch.charAt(0).toLowerCase() + pitch.slice(1) : `a local ${brief.categoryLabel.toLowerCase()} line`;
  const who = brief.founderName ? `I'm ${brief.founderName} from ${brand}` : `I run ${brand} nearby`;
  return shop.fitType === 'stock'
    ? `Hi, ${who}. We make ${concise}, and ${shop.name}'s regulars look like a good fit. Mind if I leave this one-pager for the buyer? There's a QR code for a small starter pack.`
    : `Hi, ${who}. We built ${concise} for shoppers like ${shop.name}'s regulars. Could I leave this one-pager for the owner? The QR code opens details and a referral perk.`;
}

export function countWords(text) {
  return String(text || '').trim().split(/\s+/).filter(Boolean).length;
}

const OBJECTION_PATTERNS = [
  { key: 'owner_missing', label: 'Owner or buyer not in', re: /\b(not in|not here|away|absent|out today|come back|manager|buyer|owner (wasn't|is out|works|comes))\b/i },
  { key: 'price_margin', label: 'Price or margin pushback', re: /\b(price|expensive|cost|margin|wholesale|markup|too much|budget|cheap|afford)\b/i },
  { key: 'already_stocked', label: 'Already carries similar', re: /\b(already (carry|have|stock|use|sell)|competitor|exclusiv|contract|full shelf|no shelf|no space)\b/i },
  { key: 'timing_busy', label: 'Too busy right now', re: /\b(busy|rush|line|bad time|later|next week|next month|swamped|short-staffed|stressed)\b/i },
  { key: 'wants_sample', label: 'Asked for sample / demo', re: /\b(sample|try|taste|test|demo|see it|drop one off|bring one)\b/i },
  { key: 'wants_info', label: 'Asked for email / info', re: /\b(email|send|info|sheet|flyer|card|look at it|website|instagram|text me|call me)\b/i },
  { key: 'positive', label: 'Warm interest', re: /\b(love|loved|great|interested|cool|yes|sounds good|excited|awesome|perfect|sign up|stock it)\b/i }
];

export function analyzeVisitNote(transcript, explicitOutcome) {
  const text = cleanText(transcript);
  const objections = OBJECTION_PATTERNS.filter((p) => p.re.test(text)).map((p) => ({ key: p.key, label: p.label }));
  let outcome = explicitOutcome || '';
  if (!outcome) {
    if (objections.some((o) => o.key === 'positive' || o.key === 'wants_sample')) outcome = 'interested';
    else if (objections.some((o) => o.key === 'owner_missing')) outcome = 'no_decision_maker';
    else if (objections.some((o) => o.key === 'timing_busy')) outcome = 'revisit';
    else if (objections.some((o) => o.key === 'already_stocked')) outcome = 'not_a_fit';
    else outcome = 'took_sheet';
  }
  let followUp = 'Wait 3 days for a response, then stop by once to check in.';
  if (outcome === 'interested') followUp = 'Send a short follow-up today with starter terms and drop off a sample.';
  else if (outcome === 'no_decision_maker') followUp = 'Go back during the owner/buyer window and ask for them by name.';
  else if (outcome === 'revisit') followUp = 'Revisit during a quieter mid-afternoon hour (2 to 4 PM).';
  else if (outcome === 'not_a_fit') followUp = 'Skip for now. Save walking energy for higher-fit shops.';
  return { outcome, objections, followUp };
}

export function buildPulseInsights(campaign) {
  const shops = campaign.shops || [];
  const selected = shops.filter((s) => s.selected);
  const allVisits = [];
  const scannedShops = [];
  const objectionCounts = new Map();

  for (const shop of shops) {
    const scans = shop.scans || [];
    const clicks = shop.clicks || [];
    if (scans.length > 0) {
      scannedShops.push({
        shopId: shop.id,
        name: shop.name,
        typeLabel: shop.typeLabel,
        scanCount: scans.length,
        clickCount: clicks.length,
        hasTestOnly: scans.every((s) => s.isTest),
        lastScanAt: scans[scans.length - 1].at
      });
    }
    for (const v of shop.visits || []) {
      allVisits.push({ shop, visit: v });
      for (const obj of v.objections || []) {
        if (obj.key !== 'positive') {
          objectionCounts.set(obj.key, { key: obj.key, label: obj.label, count: (objectionCounts.get(obj.key)?.count || 0) + 1 });
        }
      }
    }
  }
  scannedShops.sort((a, b) => new Date(b.lastScanAt) - new Date(a.lastScanAt));

  const revisitList = [];
  for (const shop of shops) {
    const scans = shop.scans || [];
    const lastVisit = shop.visits?.length ? shop.visits[shop.visits.length - 1] : null;
    if (lastVisit?.outcome === 'not_a_fit') continue;
    let priority = 0; let why = ''; let nextStep = '';
    if (scans.length > 0 && lastVisit?.outcome !== 'interested') {
      priority = 95 + Math.min(scans.length * 2, 10);
      why = `Scanned your sheet ${scans.length}x`;
      nextStep = 'High intent. Walk back in with a sample and ask what caught their eye.';
    } else if (lastVisit?.outcome === 'interested') {
      priority = 90; why = 'Showed warm interest on your visit'; nextStep = lastVisit.followUp;
    } else if (lastVisit?.outcome === 'no_decision_maker') {
      priority = 75; why = 'Owner or buyer wasn’t in'; nextStep = 'Return at a quieter hour and ask for the decision-maker by name.';
    } else if (lastVisit?.outcome === 'revisit') {
      priority = 70; why = 'Asked you to come back later'; nextStep = 'Try mid-afternoon (2 to 4 PM) and keep the ask under 15 seconds.';
    } else if (lastVisit?.outcome === 'took_sheet' && scans.length === 0) {
      priority = 45; why = 'Took your leave-behind'; nextStep = 'Give it 3 to 4 days, then drop by once to answer any quick question.';
    }
    if (priority > 0) revisitList.push({ shopId: shop.id, name: shop.name, typeLabel: shop.typeLabel, priority, why, nextStep });
  }
  revisitList.sort((a, b) => b.priority - a.priority);

  const pitchChanges = [];
  const visitedCount = new Set(allVisits.map((x) => x.shop.id)).size;
  const sortedObjections = [...objectionCounts.values()].sort((a, b) => b.count - a.count);
  if (visitedCount === 0) {
    pitchChanges.push({ title: 'Log your first walk-in', detail: 'After each shop, tap Log and record a 10-second voice note. Patterns on what to tweak show up right after your first 2 to 3 stops.' });
  } else {
    if (objectionCounts.get('owner_missing')?.count >= 1) pitchChanges.push({ title: `Ask for buyer hours first (${objectionCounts.get('owner_missing').count}x hit)`, detail: 'Before pitching staff, ask: "When is the buyer usually here?" Write their name and return day straight onto your leave-behind corner.' });
    if (objectionCounts.get('price_margin')?.count >= 1) pitchChanges.push({ title: `Lead with the low-risk trial (${objectionCounts.get('price_margin').count}x hit)`, detail: 'Price pushback means the risk feels too high upfront. Open with a small consignment or first-order guarantee so saying yes costs them nothing.' });
    if (objectionCounts.get('already_stocked')?.count >= 1) pitchChanges.push({ title: `Sharpen your one-line contrast (${objectionCounts.get('already_stocked').count}x hit)`, detail: 'When shops already carry a similar item, add the single difference (local, smaller pack, cleaner ingredients, or faster margin) in sentence one.' });
    if (objectionCounts.get('timing_busy')?.count >= 1) pitchChanges.push({ title: `Shift your walk to 2 to 4 PM (${objectionCounts.get('timing_busy').count}x hit)`, detail: 'Keep the counter opener under 10 seconds and hand over the sheet without asking for a decision on the spot.' });
    if (objectionCounts.get('wants_sample')?.count >= 1) pitchChanges.push({ title: 'Carry 2 to 3 pocket samples', detail: 'People are asking to try it in person. Bringing a physical sample turns a polite "come back" into an instant conversation.' });
    if (!pitchChanges.length) pitchChanges.push({ title: 'Keep the opener short and repeat', detail: 'No repeating objections yet. Keep logging voice notes on your next few stops to spot patterns.' });
  }

  let suggestedOpener = null;
  const topObj = sortedObjections[0]?.key;
  if (topObj === 'price_margin') suggestedOpener = `Hi, I started ${campaign.brief.name} locally. Instead of a big order, we let shops test a tiny starter pack risk-free. Mind if I leave the one-pager with the numbers for the buyer?`;
  else if (topObj === 'owner_missing') suggestedOpener = `Hi, quick question: what's the best day to catch the buyer for a 20-second hello? I'll leave this one-pager for them with my name and QR link.`;
  else if (topObj === 'already_stocked') suggestedOpener = `Hi, I know you already stock a good option. I'm local with ${campaign.brief.name} for shoppers looking for something different. Mind if I leave this sheet for comparison?`;
  else if (topObj === 'timing_busy') suggestedOpener = `Hi, looks busy, I won't keep you. I'm local with ${campaign.brief.name}. Can I leave this one-pager for later? Everything's on the QR code.`;

  return {
    stats: { routeStops: selected.length, visitedCount, scannedCount: scannedShops.length },
    scannedShops,
    revisitList,
    pitchChanges,
    suggestedOpener
  };
}

// Self-contained compact QR payload (works with zero backend on GitHub Pages!)
export function encodeSheetPayload(campaign, shop) {
  const b = campaign.brief;
  const arr = [
    b.name.slice(0, 36),
    b.summary.slice(0, 76),
    (b.url || '').slice(0, 80),
    b.offerHint.slice(0, 56),
    (b.contact || '').slice(0, 48),
    shop.name.slice(0, 36),
    shop.fitType === 'stock' ? 1 : 0
  ];
  const bytes = new TextEncoder().encode(JSON.stringify(arr));
  let bin = '';
  for (const byte of bytes) bin += String.fromCharCode(byte);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeSheetPayload(b64) {
  try {
    const pad = b64.replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(pad + '='.repeat((4 - (pad.length % 4)) % 4));
    const bytes = Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
    const d = JSON.parse(new TextDecoder().decode(bytes));
    if (Array.isArray(d)) {
      return {
        b: d[0] || '', s: d[1] || '', u: d[2] || '', o: d[3] || '',
        c: d[4] || '', n: d[5] || '', t: d[6] === 1 ? 'stock' : 'refer'
      };
    }
    return { ...d, t: d.t === 's' || d.t === 'stock' ? 'stock' : 'refer' };
  } catch {
    return null;
  }
}

export function buildSheetUrl(campaign, shop) {
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}#sheet=${encodeSheetPayload(campaign, shop)}`;
}

export function makeQrSvgDataUrl(text) {
  const qr = window.qrcode(0, 'L');
  qr.addData(text);
  qr.make();
  const svg = qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function buildUtmUrl(rawUrl, shopName) {
  if (!rawUrl) return '';
  try {
    const u = new URL(rawUrl);
    u.searchParams.set('utm_source', 'walk-in');
    u.searchParams.set('utm_medium', 'qr');
    u.searchParams.set('utm_campaign', shopName.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40));
    return u.toString();
  } catch {
    return rawUrl;
  }
}

// Local campaign store (localStorage) + voice audio blobs (IndexedDB)
const STORAGE_KEY = 'walkin_static_campaigns_v1';

export function loadCampaigns() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = JSON.parse(raw || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCampaigns(list) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err?.message || 'Storage full' };
  }
}

function openAudioDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('walkin_audio_v1', 1);
    req.onupgradeneeded = () => { req.result.createObjectStore('clips'); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveAudioBlob(id, blob) {
  const db = await openAudioDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('clips', 'readwrite');
    tx.objectStore('clips').put(blob, id);
    tx.oncomplete = () => resolve(id);
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadAudioBlob(id) {
  try {
    const db = await openAudioDb();
    return new Promise((resolve) => {
      const tx = db.transaction('clips', 'readonly');
      const req = tx.objectStore('clips').get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}
