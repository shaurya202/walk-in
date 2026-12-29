import net from 'node:net';
import * as cheerio from 'cheerio';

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
    terms: ['candle', 'incense', 'ceramic', 'mug', 'plate', 'bowl', 'kitchen', 'cookware', 'blanket', 'pillow', 'bedding', 'towel', 'furniture', 'lamp', 'decor', 'vase', 'plant', 'planter', 'pot', 'home', 'cleaning', 'detergent', 'stationary', 'stationery', 'notebook', 'journal', 'pen', 'paper', 'card', 'art', 'print', 'poster'],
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

export function isPrivateIp(ip) {
  if (!ip) return true;
  const normalized = ip.toLowerCase().replace(/^\[|\]$/g, '');
  if (normalized === '::1' || normalized === '0.0.0.0' || normalized === '::') return true;
  if (normalized.startsWith('::ffff:')) {
    return isPrivateIp(normalized.slice(7));
  }
  const version = net.isIP(normalized);
  if (version === 4) {
    const parts = normalized.split('.').map(Number);
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }
  if (version === 6) {
    if (normalized.startsWith('fc') || normalized.startsWith('fd') || normalized.startsWith('fe80')) {
      return true;
    }
    return false;
  }
  return false;
}

export function normalizeUrl(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return null;
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const u = new URL(withScheme);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    if (!u.hostname || !u.hostname.includes('.')) return null;
    const lower = u.hostname.toLowerCase();
    if (lower === 'localhost' || lower.endsWith('.local') || lower.endsWith('.internal')) return null;
    if (net.isIP(lower) && isPrivateIp(lower)) return null;
    return u.toString();
  } catch {
    return null;
  }
}

function cleanText(text) {
  return String(text || '').replace(/\s+/g, ' ').trim();
}

function detectCategory(haystack) {
  const lower = haystack.toLowerCase();
  let best = { id: 'general', label: 'Consumer product', score: 0, stockTags: ['gift', 'boutique', 'convenience', 'cafe', 'bookshop'], referTags: ['cafe', 'hairdresser', 'fitness_centre', 'coworking_space'] };
  for (const rule of CATEGORY_RULES) {
    let score = 0;
    for (const term of rule.terms) {
      const re = new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}s?\\b`, 'gi');
      const matches = lower.match(re);
      if (matches) score += Math.min(matches.length, 4) * (term.includes(' ') ? 2 : 1);
    }
    if (score > best.score) {
      best = { ...rule, score };
    }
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
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([w]) => w);
}

export function extractBusinessBrief(html, url) {
  const $ = cheerio.load(html || '');
  $('script:not([type="application/ld+json"]), style, noscript, svg, iframe').remove();

  let jsonLdName = '';
  let jsonLdDesc = '';
  let jsonLdPrice = '';
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      const raw = $(el).text();
      const data = JSON.parse(raw);
      const items = Array.isArray(data) ? data : (data['@graph'] || [data]);
      for (const item of items) {
        if (!item || typeof item !== 'object') continue;
        if (!jsonLdName && typeof item.name === 'string') jsonLdName = cleanText(item.name);
        if (!jsonLdDesc && typeof item.description === 'string') jsonLdDesc = cleanText(item.description);
        if (!jsonLdPrice && item.offers?.price) {
          jsonLdPrice = `${item.offers.priceCurrency || '$'}${item.offers.price}`;
        }
      }
    } catch {
      // ignore malformed ld+json
    }
  });

  const ogSite = cleanText($('meta[property="og:site_name"]').attr('content'));
  const ogTitle = cleanText($('meta[property="og:title"]').attr('content'));
  const ogDesc = cleanText($('meta[property="og:description"]').attr('content'));
  const metaDesc = cleanText($('meta[name="description"]').attr('content'));
  const pageTitle = cleanText($('title').first().text());
  const h1 = cleanText($('h1').first().text());
  const h2s = $('h2').slice(0, 4).map((_, el) => cleanText($(el).text())).get().filter(Boolean);
  const paras = $('main p, article p, section p, p')
    .slice(0, 12)
    .map((_, el) => cleanText($(el).text()))
    .get()
    .filter((p) => p.length > 30 && p.length < 320);

  const hostname = new URL(url).hostname.replace(/^www\./, '');
  const fallbackName = hostname.split('.')[0].replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  const rawTitle = ogSite || jsonLdName || pageTitle.split(/[|\-–—:]/)[0] || h1 || fallbackName;
  const name = cleanText(rawTitle).slice(0, 60) || fallbackName;

  const summary = (ogDesc || metaDesc || jsonLdDesc || paras[0] || h1 || '').slice(0, 220);
  const bodySample = [name, h1, summary, ...h2s, ...paras.slice(0, 5)].join(' ');
  const category = detectCategory(bodySample);

  const priceMatch = jsonLdPrice || (bodySample.match(/\$[0-9]{1,4}(?:\.[0-9]{2})?/)?.[0] || '');
  const isB2B = category.id === 'software_service' || /\b(businesses|teams|restaurants|cafes|salons|studios|clinics|retailers|shops)\b/i.test(bodySample);

  const targetCustomer = isB2B
    ? 'Independent shop owners and local managers'
    : 'Local shoppers who buy similar everyday goods';

  const offerHint = isB2B
    ? 'Quick 10-minute demo or free first-month trial'
    : 'Low-risk starter pack (first 6 units on consignment or wholesale)';

  const keywords = extractKeywords([summary, h1, ...h2s].join(' '), 6);

  return {
    url,
    name,
    summary: summary || `${name} sells products discovered from ${hostname}. Add one sentence describing what you sell.`,
    categoryId: category.id,
    categoryLabel: category.label,
    keywords,
    targetCustomer,
    priceHint: priceMatch || (isB2B ? 'Monthly plan' : ''),
    offerHint,
    founderName: '',
    contact: '',
    mode: isB2B ? 'refer' : 'both',
    sourceTitle: pageTitle || name,
    weakScrape: summary.length < 25
  };
}

export function getCategoryRule(categoryId) {
  return CATEGORY_RULES.find((r) => r.id === categoryId) || {
    id: 'general',
    label: 'Consumer product',
    terms: [],
    stockTags: ['gift', 'boutique', 'convenience', 'cafe', 'bookshop', 'clothes'],
    referTags: ['cafe', 'hairdresser', 'fitness_centre', 'coworking_space', 'bakery']
  };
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
    cafe: 'coffee shop',
    coffee: 'coffee roaster',
    bakery: 'bakery',
    deli: 'deli & specialty grocer',
    health_food: 'health food store',
    greengrocer: 'produce market',
    convenience: 'neighborhood market',
    supermarket: 'grocery store',
    wine: 'wine shop',
    cheese: 'cheese shop',
    chocolate: 'chocolate shop',
    tea: 'tea shop',
    cosmetics: 'beauty supply shop',
    beauty: 'beauty & skincare shop',
    chemist: 'pharmacy',
    gift: 'gift shop',
    boutique: 'boutique',
    clothes: 'clothing shop',
    department_store: 'local department store',
    hairdresser: 'hair salon',
    barber: 'barbershop',
    spa: 'day spa',
    massage: 'massage studio',
    fitness_centre: 'gym & fitness studio',
    yoga: 'yoga studio',
    sports_centre: 'fitness club',
    sports: 'sporting goods shop',
    nutrition_supplements: 'supplement shop',
    bicycle: 'bike shop',
    outdoor: 'outdoor gear shop',
    physiotherapist: 'physical therapy clinic',
    fashion_accessories: 'accessories shop',
    jewelry: 'jewelry shop',
    shoes: 'shoe store',
    bag: 'bag shop',
    optician: 'optical shop',
    interior_decoration: 'home goods shop',
    houseware: 'kitchenware shop',
    florist: 'flower shop',
    garden_centre: 'plant shop',
    bookshop: 'independent bookstore',
    stationery: 'stationery shop',
    art: 'art gallery & shop',
    craft: 'craft shop',
    furniture: 'furniture store',
    hardware: 'hardware store',
    pet: 'pet supply store',
    pet_grooming: 'pet groomer',
    veterinary: 'vet clinic',
    toys: 'toy store',
    baby_goods: 'baby & kids boutique',
    coworking_space: 'coworking space',
    restaurant: 'restaurant',
    estate_agent: 'real estate office',
    dentist: 'dental office',
    library: 'library',
    tailor: 'tailor',
    dry_cleaning: 'dry cleaner',
    farm: 'farm stand'
  };
  return map[tag] || String(tag || 'local shop').replace(/_/g, ' ');
}

const SKIP_CHAINS = /\b(starbucks|dunkin|blue bottle|peet'?s|philz|blank street|pret a manger|tim hortons|kung fu tea|mcdonald|subway|walmart|target|cvs|walgreens|7-eleven|dollar tree|dollar general|chipotle|panera|amazon|chase|bank of america|wells fargo|t-mobile|verizon|at&t|ups store|fedex)\b/i;

export function classifyAndScorePoi(poi, brief, origin) {
  const tags = poi.tags || {};
  const name = cleanText(tags.name);
  if (!name || name.length < 2) return null;
  if (SKIP_CHAINS.test(name)) return null;

  const shopTag = tags.shop || tags.amenity || tags.leisure || tags.healthcare || tags.office || '';
  if (!shopTag) return null;

  const rule = getCategoryRule(brief.categoryId);
  const stockSet = new Set(rule.stockTags);
  const referSet = new Set(rule.referTags);

  const isStock = stockSet.has(shopTag);
  const isRefer = referSet.has(shopTag);
  if (!isStock && !isRefer) return null;

  // Prefer stock when brief supports stocking; otherwise refer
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
  // Slightly prefer closer shops for walking
  score -= Math.min(distM / 120, 18);

  const shortProduct = brief.name || 'your product';
  const extraBits = [];
  if (tags.organic === 'yes' || tags.organic === 'only') extraBits.push('organic-focused');
  if (tags.cuisine && ['cafe', 'coffee', 'bakery', 'deli', 'restaurant'].includes(shopTag)) {
    const c = tags.cuisine.replace(/_/g, ' ').split(';')[0].trim();
    if (c && c !== 'coffee shop' && c !== 'coffee') extraBits.push(`${c} focus`);
  }
  if (tags.local === 'yes') extraBits.push('stocks local makers');

  const extra = extraBits.length ? ` (${extraBits.join(', ')})` : '';
  const reason = fitType === 'stock'
    ? `Independent ${typeLabel}${extra} — strong shelf fit for ${shortProduct}, serving shoppers who already buy ${brief.categoryLabel.toLowerCase()}.`
    : `Neighborhood ${typeLabel}${extra} — great referral partner since ${brief.targetCustomer.toLowerCase()} already trust their counter.`;

  const addressParts = [tags['addr:housenumber'], tags['addr:street']].filter(Boolean);
  const address = addressParts.length
    ? addressParts.join(' ')
    : (tags['addr:full'] || '');

  return {
    osmId: `${poi.type}/${poi.id}`,
    name,
    lat: poi.lat,
    lon: poi.lon,
    shopTag,
    typeLabel,
    address,
    openingHours: tags.opening_hours || '',
    website: tags.website || tags['contact:website'] || '',
    distanceMeters: Math.round(distM),
    fitType,
    score: Math.round(score),
    reason
  };
}

export function planWalkingRoute(stops, origin) {
  if (!stops.length) {
    return { orderedIds: [], totalMeters: 0, estMinutes: 0 };
  }
  const remaining = [...stops];
  const ordered = [];
  let curLat = origin?.lat ?? remaining[0].lat;
  let curLon = origin?.lon ?? remaining[0].lon;

  while (remaining.length) {
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const d = haversineMeters(curLat, curLon, remaining[i].lat, remaining[i].lon);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    const [next] = remaining.splice(bestIdx, 1);
    ordered.push(next);
    curLat = next.lat;
    curLon = next.lon;
  }

  // One quick 2-opt pass to untangle crossing legs
  if (ordered.length >= 4) {
    const legDist = (a, b) => haversineMeters(a.lat, a.lon, b.lat, b.lon);
    let improved = true;
    while (improved) {
      improved = false;
      for (let i = 0; i < ordered.length - 2; i++) {
        for (let k = i + 2; k < ordered.length; k++) {
          const prev = i === 0 && origin ? origin : ordered[i - 1];
          const a = ordered[i];
          const b = ordered[k];
          const next = ordered[k + 1];
          if (!prev || !next) continue;
          const before = legDist(prev, a) + legDist(b, next);
          const after = legDist(prev, b) + legDist(a, next);
          if (after + 15 < before) {
            const reversed = ordered.slice(i, k + 1).reverse();
            ordered.splice(i, k - i + 1, ...reversed);
            improved = true;
          }
        }
      }
    }
  }

  let totalMeters = 0;
  let prev = origin || ordered[0];
  for (const s of ordered) {
    totalMeters += haversineMeters(prev.lat, prev.lon, s.lat, s.lon);
    prev = s;
  }
  // Street grid walking multiplier (~1.25x straight-line) at ~78 m/min
  const walkedMeters = Math.round(totalMeters * 1.25);
  return {
    orderedIds: ordered.map((s) => s.id),
    totalMeters: walkedMeters,
    estMinutes: Math.max(2, Math.round(walkedMeters / 78))
  };
}

export function buildGoogleMapsUrl(orderedStops, origin) {
  if (!orderedStops.length) return '';
  const dest = orderedStops[orderedStops.length - 1];
  const waypoints = orderedStops.slice(0, -1).map((s) => `${s.lat},${s.lon}`).join('|');
  const params = new URLSearchParams({
    api: '1',
    travelmode: 'walking',
    destination: `${dest.lat},${dest.lon}`
  });
  if (origin?.lat && origin?.lon) {
    params.set('origin', `${origin.lat},${origin.lon}`);
  }
  if (waypoints) {
    params.set('waypoints', waypoints);
  }
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

export function buildOpener(shop, brief) {
  const brand = brief.name || 'my brand';
  const pitch = (brief.summary || '').split(/[.!?]/)[0].trim();
  const concisePitch = pitch && pitch.length < 70
    ? pitch.charAt(0).toLowerCase() + pitch.slice(1)
    : `a local ${brief.categoryLabel.toLowerCase()} line`;
  const who = brief.founderName ? `I'm ${brief.founderName} from ${brand}` : `I run ${brand} nearby`;

  if (shop.fitType === 'stock') {
    return `Hi — ${who}. We make ${concisePitch}, and ${shop.name}'s regulars look like a great fit. Mind if I leave this one-pager for the buyer? There's a QR code for a small starter pack.`;
  }
  return `Hi — ${who}. We built ${concisePitch} for folks like ${shop.name}'s regulars. Could I leave this quick one-pager for the owner? The QR code opens details and a referral perk.`;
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
  const objections = [];
  for (const p of OBJECTION_PATTERNS) {
    if (p.re.test(text)) objections.push({ key: p.key, label: p.label });
  }

  let outcome = explicitOutcome || '';
  if (!outcome) {
    if (objections.some((o) => o.key === 'positive' || o.key === 'wants_sample')) outcome = 'interested';
    else if (objections.some((o) => o.key === 'owner_missing')) outcome = 'no_decision_maker';
    else if (objections.some((o) => o.key === 'timing_busy')) outcome = 'revisit';
    else if (objections.some((o) => o.key === 'already_stocked')) outcome = 'not_a_fit';
    else if (objections.some((o) => o.key === 'wants_info')) outcome = 'took_sheet';
    else outcome = 'took_sheet';
  }

  let followUp = 'Wait 3 days for a QR scan, then stop by once to check in.';
  if (outcome === 'interested') followUp = 'Send a short follow-up today with starter terms and drop off a sample.';
  else if (outcome === 'no_decision_maker') followUp = 'Go back during the owner/buyer window and ask for them by name.';
  else if (outcome === 'revisit') followUp = 'Revisit during a quieter mid-afternoon hour (2–4 PM).';
  else if (outcome === 'not_a_fit') followUp = 'Skip for now — save walking energy for higher-fit shops.';

  return {
    outcome,
    objections,
    followUp
  };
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
      const lastScan = scans[scans.length - 1];
      scannedShops.push({
        shopId: shop.id,
        name: shop.name,
        typeLabel: shop.typeLabel,
        scanCount: scans.length,
        clickCount: clicks.length,
        hasTestOnly: scans.every((s) => s.isTest),
        lastScanAt: lastScan.at,
        lastOutcome: shop.visits?.length ? shop.visits[shop.visits.length - 1].outcome : null
      });
    }
    for (const v of shop.visits || []) {
      allVisits.push({ shop, visit: v });
      for (const obj of v.objections || []) {
        if (obj.key !== 'positive') {
          objectionCounts.set(obj.key, {
            key: obj.key,
            label: obj.label,
            count: (objectionCounts.get(obj.key)?.count || 0) + 1
          });
        }
      }
    }
  }

  scannedShops.sort((a, b) => new Date(b.lastScanAt) - new Date(a.lastScanAt));

  // Build prioritized revisit queue
  const revisitList = [];
  for (const shop of shops) {
    const scans = shop.scans || [];
    const lastVisit = shop.visits?.length ? shop.visits[shop.visits.length - 1] : null;
    if (lastVisit?.outcome === 'not_a_fit') continue;

    let priority = 0;
    let why = '';
    let nextStep = '';

    if (scans.length > 0 && lastVisit?.outcome !== 'interested') {
      priority = 95 + Math.min(scans.length * 2, 10);
      why = `Scanned your sheet ${scans.length}x${shop.clicks?.length ? ' and clicked your site' : ''}`;
      nextStep = 'High intent — walk back in with a sample and ask what caught their eye.';
    } else if (lastVisit?.outcome === 'interested') {
      priority = 90;
      why = 'Showed warm interest on your visit';
      nextStep = lastVisit.followUp || 'Follow up today with starter order terms.';
    } else if (lastVisit?.outcome === 'no_decision_maker') {
      priority = 75;
      why = 'Owner or buyer wasn’t in';
      nextStep = 'Return at a quieter hour and ask for the decision-maker by name.';
    } else if (lastVisit?.outcome === 'revisit') {
      priority = 70;
      why = 'Asked you to come back later';
      nextStep = 'Try mid-afternoon (2–4 PM) and keep the ask under 15 seconds.';
    } else if (lastVisit?.outcome === 'took_sheet' && scans.length === 0) {
      priority = 45;
      why = 'Took your leave-behind, no scan yet';
      nextStep = 'Give it 3–4 days, then drop by once to answer any quick question.';
    }

    if (priority > 0) {
      revisitList.push({
        shopId: shop.id,
        name: shop.name,
        typeLabel: shop.typeLabel,
        priority,
        why,
        nextStep,
        scanCount: scans.length
      });
    }
  }
  revisitList.sort((a, b) => b.priority - a.priority);

  // Build concrete pitch changes from observed data
  const pitchChanges = [];
  const visitedShopCount = new Set(allVisits.map((x) => x.shop.id)).size;
  const sheetsLeftCount = allVisits.filter((x) => x.visit.outcome === 'took_sheet').length;
  const realScannedCount = scannedShops.filter((s) => !s.hasTestOnly).length;
  const sortedObjections = [...objectionCounts.values()].sort((a, b) => b.count - a.count);

  if (visitedShopCount === 0) {
    pitchChanges.push({
      title: 'Log your first walk-in',
      detail: 'After each shop, tap Log and record a 10-second voice note. Patterns on what to tweak show up right after your first 2–3 stops.'
    });
  } else {
    if (objectionCounts.get('owner_missing')?.count >= 1) {
      const n = objectionCounts.get('owner_missing').count;
      pitchChanges.push({
        title: `Ask for buyer hours first (${n}x hit)`,
        detail: 'Before pitching staff, ask: "When is the buyer usually here?" Write their name and return day straight onto your leave-behind corner.'
      });
    }
    if (objectionCounts.get('price_margin')?.count >= 1) {
      const n = objectionCounts.get('price_margin').count;
      pitchChanges.push({
        title: `Lead with the low-risk trial (${n}x hit)`,
        detail: 'Price pushback means the risk feels too high upfront. Open with a small consignment or first-order guarantee so saying yes costs them nothing.'
      });
    }
    if (objectionCounts.get('already_stocked')?.count >= 1) {
      const n = objectionCounts.get('already_stocked').count;
      pitchChanges.push({
        title: `Sharpen your one-line contrast (${n}x hit)`,
        detail: 'When shops already carry a similar item, add the single difference (local, smaller pack, cleaner ingredients, or faster margin) in sentence one.'
      });
    }
    if (objectionCounts.get('timing_busy')?.count >= 1) {
      const n = objectionCounts.get('timing_busy').count;
      pitchChanges.push({
        title: `Shift your walk to 2–4 PM (${n}x hit)`,
        detail: 'Shops turned you away during a rush. Keep the counter opener under 10 seconds and hand over the sheet without asking for a decision on the spot.'
      });
    }
    if (objectionCounts.get('wants_sample')?.count >= 1) {
      pitchChanges.push({
        title: 'Carry 2–3 pocket samples',
        detail: 'People are asking to try it in person. Bringing a physical sample turns a polite "come back" into an instant conversation.'
      });
    }
    if (sheetsLeftCount >= 2 && realScannedCount === 0) {
      pitchChanges.push({
        title: 'Make the QR reward explicit',
        detail: `${sheetsLeftCount} shops took a sheet with 0 scans so far. Add one concrete hook beside the QR code ("Scan for free sample drop" or "See 50% margin sheet").`
      });
    }
    if (pitchChanges.length === 0) {
      pitchChanges.push({
        title: 'Keep the opener short and repeat',
        detail: 'No repeating objections yet. Keep logging voice notes on your next few stops so you can compare scan rates across shop types.'
      });
    }
  }

  // Suggested revised opener when there is a top objection
  let suggestedOpener = null;
  const topObj = sortedObjections[0]?.key;
  if (topObj === 'price_margin') {
    suggestedOpener = `Hi — I started ${campaign.brief.name} locally. Instead of a big order, we let shops test a tiny starter pack risk-free. Mind if I leave the one-pager with the numbers for the buyer?`;
  } else if (topObj === 'owner_missing') {
    suggestedOpener = `Hi — quick question, what's the best day to catch the buyer for a 20-second hello? I'll leave this one-pager for them with my name and QR link.`;
  } else if (topObj === 'already_stocked') {
    suggestedOpener = `Hi — I know you already stock a great option, I'm local with ${campaign.brief.name} for shoppers looking for something different. Mind if I leave this quick sheet for comparison?`;
  } else if (topObj === 'timing_busy') {
    suggestedOpener = `Hi — looks busy, I won't keep you! I'm local with ${campaign.brief.name}. Can I leave this one-pager for later? Everything's on the QR code.`;
  }

  return {
    stats: {
      routeStops: selected.length,
      visitedCount: visitedShopCount,
      voiceNotesCount: allVisits.length,
      scannedCount: scannedShops.length,
      realScannedCount,
      totalScans: scannedShops.reduce((acc, s) => acc + s.scanCount, 0),
      totalClicks: scannedShops.reduce((acc, s) => acc + s.clickCount, 0)
    },
    scannedShops,
    revisitList,
    pitchChanges,
    suggestedOpener
  };
}
