import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import QRCode from 'qrcode';
import { loadDb, saveDb, newId, newQrToken, findCampaign, findShopByToken, AUDIO_DIR } from './store.js';
import {
  normalizeUrl,
  planWalkingRoute,
  buildGoogleMapsUrl,
  buildOpener,
  countWords,
  analyzeVisitNote,
  buildPulseInsights
} from './lib.js';
import {
  analyzeWebsite,
  geocodeLocation,
  reverseGeocode,
  findNearbyShops,
  fetchWalkingGeometry
} from './services.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const LEAFLET_DIR = path.join(__dirname, '..', 'node_modules', 'leaflet', 'dist');
const PORT = Number(process.env.PORT || 3000);

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getLanIp() {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) return net.address;
    }
  }
  return null;
}

function getQrBaseUrl(req) {
  const host = req.get('host') || `localhost:${PORT}`;
  const fwd = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  const proto = fwd || req.protocol || 'http';
  return `${proto}://${host}`;
}

function serializeCampaign(campaign, req) {
  const pulse = buildPulseInsights(campaign);
  const selectedStops = (campaign.route?.orderedIds || [])
    .map((id) => campaign.shops.find((s) => s.id === id && s.selected))
    .filter(Boolean);
  const mapsUrl = buildGoogleMapsUrl(selectedStops, campaign.origin);
  const lanIp = getLanIp();
  const host = req?.get('host') || '';
  const isLocalhost = /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host);

  return {
    ...campaign,
    mapsUrl,
    pulse,
    qrBaseUrl: req ? getQrBaseUrl(req) : '',
    lanHint: isLocalhost && lanIp ? `http://${lanIp}:${PORT}` : null
  };
}

// 1. Analyze founder website
app.post('/api/analyze-site', async (req, res) => {
  try {
    const brief = await analyzeWebsite(req.body?.url);
    res.json({ brief });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Could not analyze that website.' });
  }
});

// 2. Geocode / reverse geocode
app.get('/api/geocode', async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    const lat = req.query.lat;
    const lon = req.query.lon;
    if (lat !== undefined && lon !== undefined) {
      const label = await reverseGeocode(Number(lat), Number(lon));
      return res.json({ lat: Number(lat), lon: Number(lon), label });
    }
    const geo = await geocodeLocation(q);
    res.json(geo);
  } catch (err) {
    res.status(400).json({ error: err.message || 'Could not locate that area.' });
  }
});

// 3. Create campaign with real nearby shops + planned walking route
app.post('/api/campaigns', async (req, res) => {
  try {
    const rawBrief = req.body?.brief || {};
    const name = String(rawBrief.name || '').trim();
    const summary = String(rawBrief.summary || '').trim();
    if (!name) return res.status(400).json({ error: 'Add your business or product name.' });
    if (!summary) return res.status(400).json({ error: 'Add a short sentence on what you sell.' });

    const safeUrl = normalizeUrl(rawBrief.url) || '';
    const brief = {
      url: safeUrl,
      name: name.slice(0, 80),
      summary: summary.slice(0, 260),
      categoryId: String(rawBrief.categoryId || 'general'),
      categoryLabel: String(rawBrief.categoryLabel || 'Consumer product').slice(0, 60),
      keywords: Array.isArray(rawBrief.keywords) ? rawBrief.keywords.slice(0, 8) : [],
      targetCustomer: String(rawBrief.targetCustomer || 'Local shoppers').slice(0, 140),
      priceHint: String(rawBrief.priceHint || '').slice(0, 40),
      offerHint: String(rawBrief.offerHint || 'Low-risk starter pack').slice(0, 160),
      founderName: String(rawBrief.founderName || '').slice(0, 60),
      contact: String(rawBrief.contact || '').slice(0, 100),
      mode: ['stock', 'refer', 'both'].includes(rawBrief.mode) ? rawBrief.mode : 'both'
    };

    let origin = req.body?.origin;
    if (origin && Number.isFinite(Number(origin.lat)) && Number.isFinite(Number(origin.lon))) {
      origin = {
        lat: Number(origin.lat),
        lon: Number(origin.lon),
        label: String(origin.label || 'Current location').slice(0, 120)
      };
    } else if (req.body?.locationQuery) {
      origin = await geocodeLocation(String(req.body.locationQuery));
    } else {
      return res.status(400).json({ error: 'Enter a neighborhood, address, or use your location.' });
    }

    const radiusMeters = Math.min(Math.max(Number(req.body?.radiusMeters || 1400), 600), 3000);
    const candidates = await findNearbyShops(origin.lat, origin.lon, radiusMeters, brief);
    if (!candidates.length) {
      return res.status(404).json({
        error: 'No matching independent shops were found right there. Try widening the radius or picking a busier neighborhood.'
      });
    }

    const shops = candidates.map((c, idx) => {
      const shop = {
        id: newId('sh_'),
        qrToken: newQrToken(),
        ...c,
        selected: idx < 7,
        visits: [],
        scans: [],
        clicks: []
      };
      shop.opener = buildOpener(shop, brief);
      shop.openerWords = countWords(shop.opener);
      return shop;
    });

    const selected = shops.filter((s) => s.selected);
    const plan = planWalkingRoute(selected, origin);
    const orderedStops = plan.orderedIds.map((id) => shops.find((s) => s.id === id)).filter(Boolean);
    const geoRoute = await fetchWalkingGeometry(orderedStops, origin);

    const campaign = {
      id: newId('cmp_'),
      createdAt: new Date().toISOString(),
      brief,
      origin,
      radiusMeters,
      shops,
      route: {
        orderedIds: plan.orderedIds,
        totalMeters: geoRoute?.distanceMeters || plan.totalMeters,
        estMinutes: geoRoute?.durationMinutes || plan.estMinutes,
        latLngs: geoRoute?.latLngs || null,
        source: geoRoute ? 'osrm' : 'estimate'
      }
    };

    const db = loadDb();
    db.campaigns.unshift(campaign);
    saveDb(db);

    res.status(201).json({ campaign: serializeCampaign(campaign, req) });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Could not build walking route.' });
  }
});

// 4. List campaigns
app.get('/api/campaigns', (req, res) => {
  const db = loadDb();
  const list = db.campaigns.map((c) => ({
    id: c.id,
    createdAt: c.createdAt,
    name: c.brief.name,
    locationLabel: c.origin.label,
    stopCount: c.shops.filter((s) => s.selected).length,
    totalScans: c.shops.reduce((acc, s) => acc + (s.scans?.length || 0), 0),
    visitedCount: c.shops.filter((s) => s.visits?.length > 0).length
  }));
  res.json({ campaigns: list });
});

// 5. Get single campaign
app.get('/api/campaigns/:id', (req, res) => {
  const db = loadDb();
  const campaign = findCampaign(db, req.params.id);
  if (!campaign) return res.status(404).json({ error: 'Walk-in plan not found.' });
  res.json({ campaign: serializeCampaign(campaign, req) });
});

// 6. Delete campaign
app.delete('/api/campaigns/:id', (req, res) => {
  const db = loadDb();
  const idx = db.campaigns.findIndex((c) => c.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Not found.' });
  db.campaigns.splice(idx, 1);
  saveDb(db);
  res.json({ ok: true });
});

// 7. Update brief / founder contact / terms and refresh openers
app.patch('/api/campaigns/:id/brief', (req, res) => {
  const db = loadDb();
  const campaign = findCampaign(db, req.params.id);
  if (!campaign) return res.status(404).json({ error: 'Not found.' });

  const patch = req.body || {};
  const allowed = ['name', 'summary', 'offerHint', 'founderName', 'contact', 'priceHint', 'targetCustomer'];
  for (const k of allowed) {
    if (typeof patch[k] === 'string') {
      campaign.brief[k] = patch[k].trim().slice(0, 260);
    }
  }
  if (typeof patch.url === 'string') {
    campaign.brief.url = normalizeUrl(patch.url) || '';
  }

  for (const shop of campaign.shops) {
    shop.opener = buildOpener(shop, campaign.brief);
    shop.openerWords = countWords(shop.opener);
  }
  saveDb(db);
  res.json({ campaign: serializeCampaign(campaign, req) });
});

// 8. Update selected stops / reorder / recalculate walking route
app.post('/api/campaigns/:id/route', async (req, res) => {
  try {
    const db = loadDb();
    const campaign = findCampaign(db, req.params.id);
    if (!campaign) return res.status(404).json({ error: 'Not found.' });

    const { selectedIds, orderedIds, optimize } = req.body || {};
    if (Array.isArray(selectedIds)) {
      const set = new Set(selectedIds);
      for (const s of campaign.shops) {
        s.selected = set.has(s.id);
      }
    }

    const selected = campaign.shops.filter((s) => s.selected);
    let finalOrder = [];

    if (Array.isArray(orderedIds) && !optimize) {
      finalOrder = orderedIds
        .map((id) => selected.find((s) => s.id === id))
        .filter(Boolean);
      for (const s of selected) {
        if (!finalOrder.some((x) => x.id === s.id)) finalOrder.push(s);
      }
      const plan = planWalkingRoute(finalOrder, campaign.origin);
      const geoRoute = await fetchWalkingGeometry(finalOrder, campaign.origin);
      campaign.route = {
        orderedIds: finalOrder.map((s) => s.id),
        totalMeters: geoRoute?.distanceMeters || plan.totalMeters,
        estMinutes: geoRoute?.durationMinutes || plan.estMinutes,
        latLngs: geoRoute?.latLngs || null,
        source: geoRoute ? 'osrm' : 'estimate'
      };
    } else {
      const plan = planWalkingRoute(selected, campaign.origin);
      finalOrder = plan.orderedIds.map((id) => selected.find((s) => s.id === id)).filter(Boolean);
      const geoRoute = await fetchWalkingGeometry(finalOrder, campaign.origin);
      campaign.route = {
        orderedIds: plan.orderedIds,
        totalMeters: geoRoute?.distanceMeters || plan.totalMeters,
        estMinutes: geoRoute?.durationMinutes || plan.estMinutes,
        latLngs: geoRoute?.latLngs || null,
        source: geoRoute ? 'osrm' : 'estimate'
      };
    }

    saveDb(db);
    res.json({ campaign: serializeCampaign(campaign, req) });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Could not update route.' });
  }
});

// 9. Update single shop's opener
app.patch('/api/campaigns/:id/shops/:shopId', (req, res) => {
  const db = loadDb();
  const campaign = findCampaign(db, req.params.id);
  const shop = campaign?.shops.find((s) => s.id === req.params.shopId);
  if (!shop) return res.status(404).json({ error: 'Shop not found.' });
  if (typeof req.body?.opener === 'string') {
    shop.opener = req.body.opener.trim().slice(0, 420);
    shop.openerWords = countWords(shop.opener);
  }
  saveDb(db);
  res.json({ campaign: serializeCampaign(campaign, req) });
});

// 10. Save voice note visit log
app.post('/api/campaigns/:id/shops/:shopId/visit', (req, res) => {
  const db = loadDb();
  const campaign = findCampaign(db, req.params.id);
  const shop = campaign?.shops.find((s) => s.id === req.params.shopId);
  if (!shop) return res.status(404).json({ error: 'Shop not found.' });

  const transcript = String(req.body?.transcript || '').trim().slice(0, 2000);
  const explicitOutcome = String(req.body?.outcome || '').trim();
  const audioFile = req.body?.audioFile ? path.basename(String(req.body.audioFile)) : null;

  if (!transcript && !explicitOutcome && !audioFile) {
    return res.status(400).json({ error: 'Record a voice note, type a note, or pick an outcome.' });
  }

  const analysis = analyzeVisitNote(transcript, explicitOutcome);
  const visit = {
    id: newId('vs_'),
    at: new Date().toISOString(),
    transcript,
    outcome: analysis.outcome,
    objections: analysis.objections,
    followUp: analysis.followUp,
    audioFile
  };

  shop.visits = shop.visits || [];
  shop.visits.push(visit);
  saveDb(db);

  res.status(201).json({ visit, campaign: serializeCampaign(campaign, req) });
});

// 11. Upload raw audio recording for a voice note
app.post(
  '/api/campaigns/:id/shops/:shopId/audio',
  express.raw({ type: ['audio/*', 'application/octet-stream'], limit: '15mb' }),
  (req, res) => {
    const db = loadDb();
    const campaign = findCampaign(db, req.params.id);
    const shop = campaign?.shops.find((s) => s.id === req.params.shopId);
    if (!shop) return res.status(404).json({ error: 'Shop not found.' });
    if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
      return res.status(400).json({ error: 'Empty audio upload.' });
    }
    const contentType = String(req.headers['content-type'] || '').toLowerCase();
    let ext = '.webm';
    if (contentType.includes('mp4') || contentType.includes('m4a')) ext = '.m4a';
    else if (contentType.includes('ogg')) ext = '.ogg';
    else if (contentType.includes('wav')) ext = '.wav';

    const filename = `${newId('vn_')}${ext}`;
    fs.mkdirSync(AUDIO_DIR, { recursive: true });
    fs.writeFileSync(path.join(AUDIO_DIR, filename), req.body);
    res.status(201).json({ audioFile: filename });
  }
);

// 12. Stream saved voice note audio safely
app.get('/api/audio/:filename', (req, res) => {
  const safeName = path.basename(req.params.filename);
  if (!/^vn_[a-f0-9]+\.(webm|m4a|ogg|wav)$/i.test(safeName)) {
    return res.status(400).send('Invalid file');
  }
  const fullPath = path.join(AUDIO_DIR, safeName);
  if (!fs.existsSync(fullPath)) return res.status(404).send('Not found');
  res.sendFile(fullPath);
});

// 13. Generate crisp QR code SVG for a specific shop's leave-behind
app.get('/api/campaigns/:id/shops/:shopId/qr.svg', async (req, res) => {
  try {
    const db = loadDb();
    const campaign = findCampaign(db, req.params.id);
    const shop = campaign?.shops.find((s) => s.id === req.params.shopId);
    if (!shop) return res.status(404).send('Not found');

    const base = req.query.base ? String(req.query.base).replace(/\/+$/, '') : getQrBaseUrl(req);
    const target = `${base}/s/${shop.qrToken}`;
    const svg = await QRCode.toString(target, {
      type: 'svg',
      margin: 2,
      width: 280,
      color: { dark: '#111315', light: '#FFFFFF' }
    });
    res.type('image/svg+xml').send(svg);
  } catch {
    res.status(500).send('QR error');
  }
});

// 14. Explicit test scan so founders can verify live tracking on localhost
app.post('/api/campaigns/:id/shops/:shopId/test-scan', (req, res) => {
  const db = loadDb();
  const campaign = findCampaign(db, req.params.id);
  const shop = campaign?.shops.find((s) => s.id === req.params.shopId);
  if (!shop) return res.status(404).json({ error: 'Shop not found.' });
  shop.scans = shop.scans || [];
  shop.scans.push({ at: new Date().toISOString(), ua: 'test-scan', isTest: true });
  saveDb(db);
  res.json({ campaign: serializeCampaign(campaign, req) });
});

// 15. Tracked QR scan landing page (real scan!)
app.get('/s/:token', (req, res) => {
  const db = loadDb();
  const match = findShopByToken(db, req.params.token);
  if (!match) {
    return res.status(404).send('<!doctype html><html><body style="font-family:sans-serif;padding:2rem;">This walk-in sheet link is no longer active.</body></html>');
  }
  const { campaign, shop } = match;
  shop.scans = shop.scans || [];
  shop.scans.push({
    at: new Date().toISOString(),
    ua: String(req.get('user-agent') || '').slice(0, 120),
    isTest: false
  });
  saveDb(db);

  const b = campaign.brief;
  const ctaHtml = b.url
    ? `<a class="btn" href="/s/${escapeHtml(shop.qrToken)}/go">Visit ${escapeHtml(b.name)}</a>`
    : '';
  const contactLine = b.contact
    ? `<p class="contact">Direct line: ${escapeHtml(b.contact)}</p>`
    : '';

  res.type('html').send(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escapeHtml(b.name)} for ${escapeHtml(shop.name)}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Atkinson+Hyperlegible:wght@400;700&family=Big+Shoulders+Display:wght@800;900&display=swap" rel="stylesheet" />
  <style>
    body{margin:0;font-family:'Atkinson Hyperlegible',system-ui,sans-serif;background:#F1F2F4;color:#111315;padding:20px 14px;line-height:1.45;}
    .sheet{max-width:440px;margin:0 auto;background:#FFFFFF;border:2px solid #111315;box-shadow:5px 5px 0 #111315;padding:22px 20px;}
    .tag{display:inline-block;font-family:ui-monospace,monospace;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:#FFFFFF;background:${shop.fitType === 'stock' ? '#111315' : '#0052CC'};padding:3px 8px;margin-bottom:12px;}
    h1{margin:0 0 8px;font-family:'Big Shoulders Display',Impact,sans-serif;font-size:48px;font-weight:900;line-height:.9;text-transform:uppercase;}
    .for{display:inline-block;background:#F5C400;color:#111315;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.04em;padding:3px 8px;margin:0 0 14px;}
    .box{border-top:1px solid #D4D8DD;padding:12px 0 2px;margin:12px 0;font-size:14px;}
    .lbl{font-family:ui-monospace,monospace;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:#525860;margin-bottom:4px;}
    .btn{display:block;text-align:center;background:#111315;color:#FFFFFF;border:2px solid #111315;text-decoration:none;font-size:13px;font-weight:700;text-transform:uppercase;letter-spacing:.05em;padding:14px 16px;margin-top:18px;}
    .contact{font-family:ui-monospace,monospace;font-size:12px;color:#525860;margin:12px 0 0;text-align:center;}
  </style>
</head>
<body>
  <div class="sheet">
    <div class="tag">${shop.fitType === 'stock' ? 'Local stockist sheet' : 'Referral partner sheet'}</div>
    <h1>${escapeHtml(b.name)}</h1>
    <p class="for">Prepared for ${escapeHtml(shop.name)}</p>
    <p>${escapeHtml(b.summary)}</p>
    <div class="box">
      <div class="lbl">Why we stopped by</div>
      ${escapeHtml(shop.reason)}
    </div>
    <div class="box">
      <div class="lbl">Easy first step</div>
      ${escapeHtml(b.offerHint)}
    </div>
    ${ctaHtml}
    ${contactLine}
  </div>
</body>
</html>`);
});

app.get('/s/:token/go', (req, res) => {
  const db = loadDb();
  const match = findShopByToken(db, req.params.token);
  if (!match || !match.campaign.brief.url) return res.redirect('/');
  const { campaign, shop } = match;
  shop.clicks = shop.clicks || [];
  shop.clicks.push({ at: new Date().toISOString() });
  saveDb(db);

  try {
    const dest = new URL(campaign.brief.url);
    dest.searchParams.set('utm_source', 'walk-in');
    dest.searchParams.set('utm_medium', 'qr');
    dest.searchParams.set('utm_campaign', shop.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40));
    res.redirect(dest.toString());
  } catch {
    res.redirect(campaign.brief.url);
  }
});

// Static assets
app.use('/vendor/leaflet', express.static(LEAFLET_DIR));
app.use(express.static(PUBLIC_DIR));

app.get('/{*splat}', (req, res) => {
  if (req.path.startsWith('/api/')) return res.status(404).json({ error: 'Not found' });
  res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  app.listen(PORT, '0.0.0.0', () => {
    const lan = getLanIp();
    console.log(`walk-in running at http://localhost:${PORT}`);
    if (lan) console.log(`Phone on same Wi-Fi: http://${lan}:${PORT}`);
  });
}

export default app;
