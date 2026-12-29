import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {
  isPrivateIp,
  normalizeUrl,
  extractBusinessBrief,
  classifyAndScorePoi,
  planWalkingRoute,
  buildGoogleMapsUrl,
  buildOpener,
  countWords,
  analyzeVisitNote,
  buildPulseInsights
} from '../server/lib.js';
import app from '../server/index.js';
import { loadDb, saveDb } from '../server/store.js';

test('URL & SSRF guards reject private/local addresses', () => {
  assert.equal(isPrivateIp('127.0.0.1'), true);
  assert.equal(isPrivateIp('10.0.0.5'), true);
  assert.equal(isPrivateIp('192.168.1.20'), true);
  assert.equal(isPrivateIp('169.254.169.254'), true);
  assert.equal(isPrivateIp('::1'), true);
  assert.equal(isPrivateIp('93.184.216.34'), false);

  assert.equal(normalizeUrl('http://localhost:3000'), null);
  assert.equal(normalizeUrl('http://127.0.0.1/admin'), null);
  assert.equal(normalizeUrl('javascript:alert(1)'), null);
  assert.equal(normalizeUrl('example.com'), 'https://example.com/');
});

test('extractBusinessBrief pulls name, summary, category, and price from HTML', () => {
  const html = `
    <html>
      <head>
        <title>Morning Drift | Oat Cold Brew</title>
        <meta name="description" content="Small-batch nitro oat cold brew cans brewed for neighborhood cafes and commuters." />
        <script type="application/ld+json">
          {"@type":"Product","name":"Morning Drift","offers":{"price":"4.50","priceCurrency":"$"}}
        </script>
      </head>
      <body><h1>Better morning coffee in a can</h1></body>
    </html>
  `;
  const brief = extractBusinessBrief(html, 'https://morningdrift.example/');
  assert.equal(brief.name, 'Morning Drift');
  assert.equal(brief.categoryId, 'coffee_beverage');
  assert.equal(brief.priceHint, '$4.50');
  assert.equal(brief.weakScrape, false);
});

test('classifyAndScorePoi skips chains and explains real independent shops', () => {
  const brief = { name: 'Morning Drift', categoryId: 'coffee_beverage', categoryLabel: 'Specialty drink & food', targetCustomer: 'Cafe regulars', mode: 'both' };
  const origin = { lat: 40.72, lon: -73.99 };

  const chain = classifyAndScorePoi({ type: 'node', id: 1, lat: 40.721, lon: -73.99, tags: { name: 'Starbucks', amenity: 'cafe' } }, brief, origin);
  assert.equal(chain, null);

  const indie = classifyAndScorePoi(
    { type: 'node', id: 2, lat: 40.721, lon: -73.991, tags: { name: 'Roast Corner', amenity: 'cafe', organic: 'yes' } },
    brief,
    origin
  );
  assert.ok(indie);
  assert.equal(indie.fitType, 'stock');
  assert.match(indie.reason, /coffee shop/i);
  assert.match(indie.reason, /organic/i);
});

test('planWalkingRoute orders stops cleanly and builds Google Maps walking link', () => {
  const origin = { lat: 40.72, lon: -73.99 };
  const stops = [
    { id: 'far', lat: 40.73, lon: -73.99 },
    { id: 'near', lat: 40.721, lon: -73.99 },
    { id: 'mid', lat: 40.724, lon: -73.99 }
  ];
  const plan = planWalkingRoute(stops, origin);
  assert.deepEqual(plan.orderedIds, ['near', 'mid', 'far']);
  assert.ok(plan.totalMeters > 500);
  const url = buildGoogleMapsUrl(plan.orderedIds.map((id) => stops.find((s) => s.id === id)), origin);
  assert.match(url, /travelmode=walking/);
  assert.match(url, /waypoints=/);
});

test('buildOpener fits comfortably inside ~15 seconds spoken', () => {
  const opener = buildOpener(
    { name: 'Roast Corner', fitType: 'stock' },
    { name: 'Morning Drift', summary: 'Small-batch nitro oat cold brew.', categoryLabel: 'Specialty drink & food', founderName: 'Sam' }
  );
  const words = countWords(opener);
  assert.ok(words >= 20 && words <= 55, `Expected concise opener, got ${words} words`);
  assert.match(opener, /Roast Corner/);
  assert.match(opener, /Morning Drift/);
});

test('analyzeVisitNote and buildPulseInsights surface revisit queue and pitch tweaks', () => {
  const a1 = analyzeVisitNote('Owner was not in today, barista said come back Thursday');
  assert.equal(a1.outcome, 'no_decision_maker');
  assert.ok(a1.objections.some((o) => o.key === 'owner_missing'));

  const a2 = analyzeVisitNote('Liked it but worried about the price and wholesale margin');
  assert.ok(a2.objections.some((o) => o.key === 'price_margin'));

  const campaign = {
    brief: { name: 'Morning Drift' },
    shops: [
      {
        id: 's1', name: 'Corner Cafe', typeLabel: 'coffee shop', selected: true,
        scans: [{ at: new Date().toISOString(), isTest: false }],
        clicks: [{ at: new Date().toISOString() }],
        visits: [{ outcome: 'took_sheet', objections: [] }]
      },
      {
        id: 's2', name: 'Oak Deli', typeLabel: 'deli', selected: true,
        scans: [], clicks: [],
        visits: [{ outcome: 'no_decision_maker', objections: a1.objections, followUp: a1.followUp }]
      }
    ]
  };

  const pulse = buildPulseInsights(campaign);
  assert.equal(pulse.stats.scannedCount, 1);
  assert.equal(pulse.revisitList[0].shopId, 's1'); // scanned shop ranked first
  assert.equal(pulse.revisitList[1].shopId, 's2');
  assert.ok(pulse.suggestedOpener);
});

test('HTTP endpoints track real QR scans, clicks, SVG output, and block audio traversal', async () => {
  const originalDb = loadDb();
  const testToken = 'tst_qr_99';
  const testCampaignId = 'cmp_test_1';
  const testShopId = 'sh_test_1';

  const seeded = {
    campaigns: [
      ...originalDb.campaigns.filter((c) => c.id !== testCampaignId),
      {
        id: testCampaignId,
        createdAt: new Date().toISOString(),
        brief: { name: 'Test Co', summary: 'Test product', url: 'https://example.com', categoryLabel: 'Goods', offerHint: 'Free sample' },
        origin: { lat: 40.72, lon: -73.99, label: 'Test Area' },
        shops: [{
          id: testShopId, qrToken: testToken, name: 'Demo Cafe', typeLabel: 'coffee shop',
          fitType: 'stock', reason: 'Good fit', selected: true, lat: 40.721, lon: -73.991,
          visits: [], scans: [], clicks: []
        }],
        route: { orderedIds: [testShopId], totalMeters: 200, estMinutes: 3 }
      }
    ]
  };
  saveDb(seeded);

  const server = http.createServer(app);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    const svgRes = await fetch(`${base}/api/campaigns/${testCampaignId}/shops/${testShopId}/qr.svg`);
    assert.equal(svgRes.status, 200);
    const svg = await svgRes.text();
    assert.match(svg, /<svg/);

    const scanRes = await fetch(`${base}/s/${testToken}`);
    assert.equal(scanRes.status, 200);
    assert.match(await scanRes.text(), /Demo Cafe/);

    const goRes = await fetch(`${base}/s/${testToken}/go`, { redirect: 'manual' });
    assert.equal(goRes.status, 302);
    assert.match(goRes.headers.get('location'), /utm_source=walk-in/);

    const cmpRes = await fetch(`${base}/api/campaigns/${testCampaignId}`);
    const { campaign } = await cmpRes.json();
    assert.equal(campaign.pulse.stats.totalScans, 1);
    assert.equal(campaign.pulse.stats.totalClicks, 1);

    const badAudio = await fetch(`${base}/api/audio/..%2Fdb.json`);
    assert.ok(badAudio.status === 400 || badAudio.status === 404);
  } finally {
    server.close();
    saveDb(originalDb);
  }
});
