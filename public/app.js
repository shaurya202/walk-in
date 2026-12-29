const state = {
  view: 'setup', // 'setup' | 'app'
  tab: 'route', // 'route' | 'sheets' | 'log' | 'pulse'
  savedCampaigns: [],
  campaign: null,
  draftBrief: null,
  draftUrl: '',
  draftLocation: '',
  draftOrigin: null,
  draftRadius: 1400,
  setupError: '',
  busyLabel: '',
  activeSheetShopId: null,
  activeLogShopId: null,
  expandedOpenerShopId: null,
  editingOpenerShopId: null,
  showExtras: false,
  map: null,
  recording: false,
  recordSeconds: 0,
  recordTimer: null,
  mediaRecorder: null,
  audioChunks: [],
  recordedBlob: null,
  recordedMime: 'audio/webm',
  speechRec: null,
  logTranscript: '',
  logOutcome: '',
  lastLogFeedback: null
};

const OUTCOME_LABELS = {
  interested: 'Interested',
  took_sheet: 'Took sheet',
  no_decision_maker: 'Owner not in',
  revisit: 'Revisit later',
  not_a_fit: 'Not a fit'
};

const EXAMPLE_SITES = [
  {
    label: 'Cold brew',
    name: 'Morning Drift',
    url: 'https://example.com',
    summary: 'Small-batch nitro oat cold brew canned for grab-and-go counters.',
    categoryId: 'coffee_beverage',
    categoryLabel: 'Specialty drink & food',
    targetCustomer: 'Busy morning commuters and cafe regulars',
    priceHint: '$4.50 retail',
    offerHint: 'First 12-pack on consignment — pay only for cans that sell.',
    mode: 'both'
  },
  {
    label: 'Skincare balm',
    name: 'Cedar & Calm',
    url: 'https://example.com',
    summary: 'Refillable botanical hand balm made locally for dry skin.',
    categoryId: 'beauty_skincare',
    categoryLabel: 'Skincare & personal care',
    targetCustomer: 'Design-minded shoppers who prefer refillable goods',
    priceHint: '$18 retail',
    offerHint: 'Counter tester jar + 6 starter units at 50% wholesale margin.',
    mode: 'stock'
  },
  {
    label: 'Loyalty app',
    name: 'StampBack',
    url: 'https://example.com',
    summary: 'Simple QR punch-card loyalty app that replaces paper cards for local shops.',
    categoryId: 'software_service',
    categoryLabel: 'Local service / software',
    targetCustomer: 'Independent cafes, salons, and neighborhood shops',
    priceHint: '$29/mo',
    offerHint: 'Free setup in 10 minutes + first 30 days free.',
    mode: 'refer'
  }
];

const mainEl = document.getElementById('main-content');
const bottomNavEl = document.getElementById('bottom-nav');
const topbarContextEl = document.getElementById('topbar-context');
const editBriefBtn = document.getElementById('edit-brief-btn');
const newPlanBtn = document.getElementById('new-plan-btn');
const modalRoot = document.getElementById('modal-root');
const printRoot = document.getElementById('print-root');
const toastEl = document.getElementById('toast');
const pulseDotEl = document.getElementById('pulse-dot');

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fmtMiles(meters) {
  const mi = (Number(meters) || 0) / 1609.344;
  return mi < 0.1 ? `${Math.round(meters)} m` : `${mi.toFixed(1)} mi`;
}

function fmtTimeAgo(iso) {
  const sec = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (sec < 60) return 'just now';
  if (sec < 3600) return `${Math.floor(sec / 60)}m ago`;
  if (sec < 86400) return `${Math.floor(sec / 3600)}h ago`;
  return `${Math.floor(sec / 86400)}d ago`;
}

function fmtDuration(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

let toastTimer;
function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.hidden = true;
  }, 2600);
}

async function api(url, opts = {}) {
  const res = await fetch(url, {
    headers: opts.body instanceof ArrayBuffer || opts.body instanceof Blob
      ? opts.headers
      : { 'Content-Type': 'application/json', ...(opts.headers || {}) },
    ...opts
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

function getOrderedStops() {
  if (!state.campaign) return [];
  const ids = state.campaign.route?.orderedIds || [];
  const ordered = ids
    .map((id) => state.campaign.shops.find((s) => s.id === id && s.selected))
    .filter(Boolean);
  for (const s of state.campaign.shops) {
    if (s.selected && !ordered.some((x) => x.id === s.id)) ordered.push(s);
  }
  return ordered;
}

function getExtraShops() {
  if (!state.campaign) return [];
  return state.campaign.shops.filter((s) => !s.selected);
}

function destroyMap() {
  if (state.map) {
    state.map.remove();
    state.map = null;
  }
}

function updateChrome() {
  const inApp = state.view === 'app' && !!state.campaign;
  bottomNavEl.hidden = !inApp;
  editBriefBtn.hidden = !inApp;
  newPlanBtn.hidden = !inApp;
  topbarContextEl.hidden = !inApp;

  if (inApp) {
    topbarContextEl.textContent = state.campaign.brief.name;
    document.querySelectorAll('.nav-tab').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.tab === state.tab);
    });
    const pulse = state.campaign.pulse;
    const hasAction = pulse && (pulse.scannedShops.length > 0 || pulse.revisitList.length > 0);
    pulseDotEl.hidden = !hasAction;
  }
}

async function loadSavedList() {
  try {
    const data = await api('/api/campaigns');
    state.savedCampaigns = data.campaigns || [];
  } catch {
    state.savedCampaigns = [];
  }
}

async function openCampaign(id, nextTab = 'route') {
  try {
    const data = await api(`/api/campaigns/${id}`);
    state.campaign = data.campaign;
    state.view = 'app';
    state.tab = nextTab;
    const stops = getOrderedStops();
    state.activeSheetShopId = state.activeSheetShopId && stops.some((s) => s.id === state.activeSheetShopId)
      ? state.activeSheetShopId
      : stops[0]?.id || state.campaign.shops[0]?.id || null;
    const firstUnvisited = stops.find((s) => !(s.visits?.length));
    state.activeLogShopId = firstUnvisited?.id || stops[0]?.id || state.campaign.shops[0]?.id || null;
    localStorage.setItem('walkin_last_campaign', id);
    render();
  } catch (err) {
    showToast(err.message);
    state.view = 'setup';
    render();
  }
}

function render() {
  destroyMap();
  updateChrome();
  if (state.view === 'setup') {
    renderSetup();
  } else if (state.tab === 'route') {
    renderRoute();
  } else if (state.tab === 'sheets') {
    renderSheets();
  } else if (state.tab === 'log') {
    renderLog();
  } else if (state.tab === 'pulse') {
    renderPulse();
  }
}

// ---------- SETUP VIEW ----------
function renderSetup() {
  const b = state.draftBrief;
  const savedHtml = state.savedCampaigns.length
    ? `
      <div class="panel">
        <p class="panel-title">Recent walk-in plans</p>
        <div class="saved-list">
          ${state.savedCampaigns.map((c) => `
            <button type="button" class="saved-item" data-open-campaign="${esc(c.id)}">
              <div>
                <div class="saved-name">${esc(c.name)}</div>
                <div class="saved-meta">${esc(c.locationLabel)}</div>
              </div>
              <div class="saved-meta" style="text-align:right;white-space:nowrap;">${c.stopCount} stops<br/>${c.totalScans} scans</div>
            </button>
          `).join('')}
        </div>
      </div>
    `
    : '';

  mainEl.innerHTML = `
    <h1 class="hero-title">Get your first in-person customers</h1>
    <p class="hero-sub">Paste your website. Walk-in finds real nearby shops to stock or refer you, maps the route, builds QR leave-behinds, and turns voice notes into pitch tweaks.</p>

    <div class="panel">
      <div class="field-group">
        <label class="field-label" for="site-url">Your website</label>
        <div class="row">
          <input id="site-url" class="input" type="url" inputmode="url" placeholder="yourbrand.com" value="${esc(state.draftUrl)}" />
          <button id="analyze-btn" class="btn btn-secondary" type="button" ${state.busyLabel ? 'disabled' : ''}>
            ${state.busyLabel === 'analyze' ? 'Reading…' : 'Read site'}
          </button>
        </div>
        <div class="row-wrap" style="margin-top:9px;">
          ${EXAMPLE_SITES.map((ex, i) => `
            <button type="button" class="chip" data-example="${i}">Try: ${esc(ex.label)}</button>
          `).join('')}
        </div>
      </div>

      ${b ? `
        <div class="field-group" style="padding-top:12px;border-top:1px solid var(--line);">
          <label class="field-label" for="brief-name">Business name</label>
          <input id="brief-name" class="input" value="${esc(b.name)}" />
        </div>
        <div class="field-group">
          <label class="field-label" for="brief-summary">What you sell</label>
          <textarea id="brief-summary" class="textarea" rows="2">${esc(b.summary)}</textarea>
          ${b.weakScrape ? `<p class="hint">This site had limited text — tweak that line so shop reasons stay sharp.</p>` : ''}
        </div>
        <div class="field-group">
          <label class="field-label" for="brief-offer">First-step offer on your leave-behind</label>
          <input id="brief-offer" class="input" value="${esc(b.offerHint)}" />
        </div>
        <div class="field-group">
          <span class="field-label">Looking for shops to</span>
          <div class="row-wrap">
            ${['both', 'stock', 'refer'].map((m) => `
              <button type="button" class="chip ${b.mode === m ? 'is-selected' : ''}" data-mode="${m}">
                ${m === 'both' ? 'Stock or refer' : m === 'stock' ? 'Stock it' : 'Refer customers'}
              </button>
            `).join('')}
          </div>
        </div>
      ` : ''}

      <div class="field-group" style="padding-top:12px;border-top:1px solid var(--line);">
        <label class="field-label" for="location-input">Where are you walking?</label>
        <div class="row">
          <input id="location-input" class="input" placeholder="Neighborhood, address, or ZIP" value="${esc(state.draftLocation)}" />
          <button id="gps-btn" class="btn btn-secondary" type="button" ${state.busyLabel ? 'disabled' : ''}>GPS</button>
        </div>
        <div class="row-wrap" style="margin-top:9px;">
          ${[[900, '0.5 mi'], [1400, '0.9 mi'], [2400, '1.5 mi']].map(([r, lbl]) => `
            <button type="button" class="chip ${state.draftRadius === r ? 'is-selected' : ''}" data-radius="${r}">${lbl}</button>
          `).join('')}
        </div>
      </div>

      <button id="build-route-btn" class="btn btn-primary btn-block" type="button" ${state.busyLabel ? 'disabled' : ''}>
        ${state.busyLabel === 'build' ? 'Finding real shops & route…' : 'Find nearby shops'}
      </button>

      ${state.setupError ? `<div class="error-box">${esc(state.setupError)}</div>` : ''}
    </div>

    ${savedHtml}
  `;

  document.getElementById('site-url').addEventListener('input', (e) => {
    state.draftUrl = e.target.value;
  });
  document.getElementById('location-input').addEventListener('input', (e) => {
    state.draftLocation = e.target.value;
    state.draftOrigin = null;
  });
  if (b) {
    document.getElementById('brief-name').addEventListener('input', (e) => { state.draftBrief.name = e.target.value; });
    document.getElementById('brief-summary').addEventListener('input', (e) => { state.draftBrief.summary = e.target.value; });
    document.getElementById('brief-offer').addEventListener('input', (e) => { state.draftBrief.offerHint = e.target.value; });
  }

  document.querySelectorAll('[data-example]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const ex = EXAMPLE_SITES[Number(btn.dataset.example)];
      state.draftUrl = ex.url;
      state.draftBrief = { ...ex, founderName: '', contact: '' };
      state.setupError = '';
      render();
      showToast(`Loaded "${ex.name}" example`);
    });
  });

  document.querySelectorAll('[data-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.draftBrief.mode = btn.dataset.mode;
      render();
    });
  });

  document.querySelectorAll('[data-radius]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.draftRadius = Number(btn.dataset.radius);
      render();
    });
  });

  document.getElementById('analyze-btn').addEventListener('click', async () => {
    const raw = document.getElementById('site-url').value.trim();
    if (!raw) {
      state.setupError = 'Paste your website URL first, or tap an example below.';
      render();
      return;
    }
    state.draftUrl = raw;
    state.setupError = '';
    state.busyLabel = 'analyze';
    render();
    try {
      const { brief } = await api('/api/analyze-site', {
        method: 'POST',
        body: JSON.stringify({ url: raw })
      });
      state.draftBrief = brief;
      showToast(`Read ${brief.name}`);
    } catch (err) {
      state.setupError = err.message;
      // Still reveal manual brief inputs so user is never stuck
      state.draftBrief = state.draftBrief || {
        url: raw,
        name: '',
        summary: '',
        categoryId: 'general',
        categoryLabel: 'Consumer product',
        targetCustomer: 'Local shoppers',
        offerHint: 'Low-risk starter pack',
        founderName: '',
        contact: '',
        mode: 'both',
        weakScrape: true
      };
    } finally {
      state.busyLabel = '';
      render();
    }
  });

  document.getElementById('gps-btn').addEventListener('click', () => {
    if (!navigator.geolocation) {
      state.setupError = 'Location is not available in this browser. Type a neighborhood or ZIP.';
      render();
      return;
    }
    state.busyLabel = 'gps';
    render();
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const lat = pos.coords.latitude;
          const lon = pos.coords.longitude;
          const geo = await api(`/api/geocode?lat=${lat}&lon=${lon}`);
          state.draftOrigin = { lat, lon, label: geo.label };
          state.draftLocation = geo.label;
          state.setupError = '';
          showToast('Location found');
        } catch {
          state.draftOrigin = { lat: pos.coords.latitude, lon: pos.coords.longitude, label: 'Current location' };
          state.draftLocation = 'Current location';
        } finally {
          state.busyLabel = '';
          render();
        }
      },
      () => {
        state.busyLabel = '';
        state.setupError = 'Could not access GPS. Type a neighborhood, address, or ZIP instead.';
        render();
      },
      { timeout: 8000 }
    );
  });

  document.getElementById('build-route-btn').addEventListener('click', async () => {
    state.setupError = '';
    if (!state.draftBrief && state.draftUrl.trim()) {
      state.busyLabel = 'build';
      render();
      try {
        const { brief } = await api('/api/analyze-site', {
          method: 'POST',
          body: JSON.stringify({ url: state.draftUrl.trim() })
        });
        state.draftBrief = brief;
      } catch (err) {
        state.busyLabel = '';
        state.setupError = err.message;
        render();
        return;
      }
    }
    if (!state.draftBrief?.name || !state.draftBrief?.summary) {
      state.busyLabel = '';
      state.setupError = 'Read your website (or pick an example) so we know what you sell.';
      render();
      return;
    }
    if (!state.draftOrigin && !state.draftLocation.trim()) {
      state.busyLabel = '';
      state.setupError = 'Enter a neighborhood, address, or ZIP — or tap GPS.';
      render();
      return;
    }

    state.busyLabel = 'build';
    render();
    try {
      const { campaign } = await api('/api/campaigns', {
        method: 'POST',
        body: JSON.stringify({
          brief: state.draftBrief,
          origin: state.draftOrigin,
          locationQuery: state.draftLocation.trim(),
          radiusMeters: state.draftRadius
        })
      });
      state.campaign = campaign;
      state.view = 'app';
      state.tab = 'route';
      const stops = getOrderedStops();
      state.activeSheetShopId = stops[0]?.id || null;
      state.activeLogShopId = stops[0]?.id || null;
      localStorage.setItem('walkin_last_campaign', campaign.id);
      await loadSavedList();
      showToast(`Mapped ${stops.length} nearby shops`);
    } catch (err) {
      state.setupError = err.message;
    } finally {
      state.busyLabel = '';
      render();
    }
  });

  document.querySelectorAll('[data-open-campaign]').forEach((btn) => {
    btn.addEventListener('click', () => openCampaign(btn.dataset.openCampaign));
  });
}

// ---------- ROUTE TAB ----------
function renderRoute() {
  const c = state.campaign;
  const stops = getOrderedStops();
  const extras = getExtraShops();

  mainEl.innerHTML = `
    <div id="route-map" class="map-frame" aria-label="Walking route map"></div>

    <div class="route-summary">
      <div class="route-metrics">
        <div>
          <div class="metric-val">${stops.length}</div>
          <div class="metric-lbl">stops</div>
        </div>
        <div>
          <div class="metric-val">${fmtMiles(c.route?.totalMeters)}</div>
          <div class="metric-lbl">walk${c.route?.source === 'estimate' ? ' est.' : ''}</div>
        </div>
        <div>
          <div class="metric-val">${c.route?.estMinutes || 0}m</div>
          <div class="metric-lbl">total</div>
        </div>
      </div>
      <div class="row">
        ${c.mapsUrl ? `<a class="btn btn-secondary btn-sm" href="${esc(c.mapsUrl)}" target="_blank" rel="noopener">Maps</a>` : ''}
        <button id="print-all-top" class="btn btn-primary btn-sm" type="button">Print all</button>
      </div>
    </div>

    <div class="stop-list">
      ${stops.map((shop, idx) => {
        const lastVisit = shop.visits?.length ? shop.visits[shop.visits.length - 1] : null;
        const scanned = shop.scans?.length || 0;
        const isOpen = state.expandedOpenerShopId === shop.id;
        const isEditing = state.editingOpenerShopId === shop.id;
        const estSec = Math.max(8, Math.round((shop.openerWords || 32) / 2.6));

        return `
          <article class="stop-row">
            <div class="stop-head">
              <div class="stop-num">${idx + 1}</div>
              <div class="stop-body">
                <div class="stop-name-line">
                  <span class="stop-name">${esc(shop.name)}</span>
                  <span class="stop-dist">${fmtMiles(shop.distanceMeters)}</span>
                </div>
                <div class="stop-sub">
                  <span class="pill ${shop.fitType === 'stock' ? 'pill-stock' : 'pill-refer'}">${shop.fitType === 'stock' ? 'Stock' : 'Refer'}</span>
                  <span class="pill">${esc(shop.typeLabel)}</span>
                  ${scanned ? `<span class="pill pill-scan">Scanned ${scanned}x</span>` : ''}
                  ${lastVisit ? `<span class="pill pill-revisit">${esc(OUTCOME_LABELS[lastVisit.outcome] || lastVisit.outcome)}</span>` : ''}
                </div>
                <p class="stop-reason">${esc(shop.reason)}</p>
                ${shop.address ? `<p class="hint" style="margin-top:4px;">${esc(shop.address)}</p>` : ''}
              </div>
            </div>

            ${isOpen ? `
              <div class="opener-box">
                ${isEditing ? `
                  <textarea id="opener-edit-${esc(shop.id)}" class="textarea" rows="4">${esc(shop.opener)}</textarea>
                  <div class="row" style="margin-top:8px;">
                    <button class="btn btn-primary btn-sm" type="button" data-save-opener="${esc(shop.id)}">Save</button>
                    <button class="btn btn-secondary btn-sm" type="button" data-cancel-opener>Cancel</button>
                  </div>
                ` : `
                  <p class="opener-text">“${esc(shop.opener)}”</p>
                  <div class="opener-meta">
                    <span>~${estSec} sec (${shop.openerWords || 0} words)</span>
                    <div class="row">
                      <button class="btn btn-ghost btn-sm" type="button" data-edit-opener="${esc(shop.id)}">Edit</button>
                      <button class="btn btn-ghost btn-sm" type="button" data-copy-opener="${esc(shop.id)}">Copy</button>
                    </div>
                  </div>
                `}
              </div>
            ` : ''}

            <div class="stop-actions">
              <button class="btn btn-secondary btn-sm" type="button" data-toggle-opener="${esc(shop.id)}">
                ${isOpen ? 'Hide opener' : '15s opener'}
              </button>
              <button class="btn btn-secondary btn-sm" type="button" data-go-sheet="${esc(shop.id)}">Sheet</button>
              <button class="btn btn-primary btn-sm" type="button" data-go-log="${esc(shop.id)}">Log visit</button>
              <button class="btn btn-ghost btn-sm" style="margin-left:auto;" type="button" data-toggle-stop="${esc(shop.id)}" title="Remove from route">Remove</button>
            </div>
          </article>
        `;
      }).join('')}
    </div>

    ${extras.length ? `
      <div class="panel" style="margin-top:14px;">
        <button id="toggle-extras-btn" type="button" class="btn btn-ghost btn-block" style="justify-content:space-between;padding:2px 0;color:var(--ink);">
          <span>More nearby shops (${extras.length})</span>
          <span>${state.showExtras ? 'Hide' : 'Show'}</span>
        </button>
        ${state.showExtras ? `
          <div style="margin-top:8px;">
            ${extras.map((s) => `
              <div class="extra-shop-row">
                <div style="min-width:0;">
                  <div style="font-weight:600;font-size:14px;">${esc(s.name)}</div>
                  <div class="hint" style="margin-top:2px;">${esc(s.typeLabel)} · ${fmtMiles(s.distanceMeters)} · ${s.fitType}</div>
                </div>
                <button class="btn btn-secondary btn-sm" type="button" data-toggle-stop="${esc(s.id)}">Add</button>
              </div>
            `).join('')}
          </div>
        ` : ''}
      </div>
    ` : ''}
  `;

  initRouteMap(c, stops);

  document.getElementById('print-all-top').addEventListener('click', () => printSheets(stops));
  const extrasBtn = document.getElementById('toggle-extras-btn');
  if (extrasBtn) {
    extrasBtn.addEventListener('click', () => {
      state.showExtras = !state.showExtras;
      renderRoute();
    });
  }

  document.querySelectorAll('[data-toggle-opener]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.toggleOpener;
      state.expandedOpenerShopId = state.expandedOpenerShopId === id ? null : id;
      state.editingOpenerShopId = null;
      renderRoute();
    });
  });

  document.querySelectorAll('[data-edit-opener]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.editingOpenerShopId = btn.dataset.editOpener;
      renderRoute();
    });
  });

  document.querySelectorAll('[data-cancel-opener]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.editingOpenerShopId = null;
      renderRoute();
    });
  });

  document.querySelectorAll('[data-save-opener]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.saveOpener;
      const val = document.getElementById(`opener-edit-${id}`).value.trim();
      try {
        const { campaign } = await api(`/api/campaigns/${c.id}/shops/${id}`, {
          method: 'PATCH',
          body: JSON.stringify({ opener: val })
        });
        state.campaign = campaign;
        state.editingOpenerShopId = null;
        showToast('Opener saved');
        renderRoute();
      } catch (err) {
        showToast(err.message);
      }
    });
  });

  document.querySelectorAll('[data-copy-opener]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const shop = c.shops.find((s) => s.id === btn.dataset.copyOpener);
      await navigator.clipboard?.writeText(shop.opener);
      showToast('Opener copied');
    });
  });

  document.querySelectorAll('[data-go-sheet]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeSheetShopId = btn.dataset.goSheet;
      state.tab = 'sheets';
      render();
    });
  });

  document.querySelectorAll('[data-go-log]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeLogShopId = btn.dataset.goLog;
      state.tab = 'log';
      state.lastLogFeedback = null;
      render();
    });
  });

  document.querySelectorAll('[data-toggle-stop]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.toggleStop;
      const current = new Set(c.shops.filter((s) => s.selected).map((s) => s.id));
      if (current.has(id)) {
        if (current.size <= 1) {
          showToast('Keep at least one stop on the route.');
          return;
        }
        current.delete(id);
      } else {
        current.add(id);
      }
      try {
        const { campaign } = await api(`/api/campaigns/${c.id}/route`, {
          method: 'POST',
          body: JSON.stringify({ selectedIds: [...current], optimize: true })
        });
        state.campaign = campaign;
        showToast('Route updated');
        renderRoute();
      } catch (err) {
        showToast(err.message);
      }
    });
  });
}

function initRouteMap(campaign, stops) {
  if (typeof window.L === 'undefined') return;
  const el = document.getElementById('route-map');
  if (!el) return;

  const map = window.L.map(el, { zoomControl: true, attributionControl: false });
  state.map = map;

  window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19
  }).addTo(map);

  const bounds = [];
  if (campaign.origin?.lat && campaign.origin?.lon) {
    const o = [campaign.origin.lat, campaign.origin.lon];
    bounds.push(o);
    window.L.marker(o, {
      icon: window.L.divIcon({ className: '', html: '<div class="origin-marker"></div>', iconSize: [14, 14], iconAnchor: [7, 7] })
    }).bindPopup('Start').addTo(map);
  }

  const fallbackPts = [];
  if (campaign.origin?.lat && campaign.origin?.lon) {
    fallbackPts.push([campaign.origin.lat, campaign.origin.lon]);
  }

  stops.forEach((s, idx) => {
    const pt = [s.lat, s.lon];
    bounds.push(pt);
    fallbackPts.push(pt);
    const cls = s.scans?.length ? 'is-scanned' : (s.visits?.length ? 'is-visited' : '');
    window.L.marker(pt, {
      icon: window.L.divIcon({
        className: '',
        html: `<div class="pin-marker ${cls}">${idx + 1}</div>`,
        iconSize: [26, 26],
        iconAnchor: [13, 13]
      })
    }).bindPopup(`<strong>${esc(s.name)}</strong><br/>${esc(s.typeLabel)}`).addTo(map);
  });

  if (campaign.route?.latLngs?.length) {
    window.L.polyline(campaign.route.latLngs, { color: '#14533C', weight: 4, opacity: 0.85 }).addTo(map);
  } else if (fallbackPts.length >= 2) {
    window.L.polyline(fallbackPts, { color: '#14533C', weight: 3, opacity: 0.65, dashArray: '6, 6' }).addTo(map);
  }

  if (bounds.length) {
    map.fitBounds(bounds, { padding: [28, 28], maxZoom: 16 });
  }
}

// ---------- SHEETS TAB ----------
function buildSheetMarkup(campaign, shop, qrBase) {
  const b = campaign.brief;
  const qrSrc = `/api/campaigns/${campaign.id}/shops/${shop.id}/qr.svg${qrBase ? `?base=${encodeURIComponent(qrBase)}` : ''}`;
  return `
    <div class="sheet-card">
      <div class="sheet-kicker">
        <span>${shop.fitType === 'stock' ? 'Stockist leave-behind' : 'Referral leave-behind'}</span>
        <span>${esc(b.categoryLabel)}</span>
      </div>
      <h2 class="sheet-brand">${esc(b.name)}</h2>
      <p class="sheet-for">Prepared for ${esc(shop.name)}</p>
      <p class="sheet-summary">${esc(b.summary)}</p>

      <div class="sheet-block">
        <p class="sheet-block-title">Why it fits ${esc(shop.name)}</p>
        <div>${esc(shop.reason)}</div>
      </div>

      <div class="sheet-block">
        <p class="sheet-block-title">Easy first step</p>
        <div>${esc(b.offerHint)}${b.priceHint ? ` (${esc(b.priceHint)})` : ''}</div>
      </div>

      ${(b.founderName || b.contact) ? `
        <div class="sheet-block">
          <p class="sheet-block-title">Founder contact</p>
          <div>${esc([b.founderName, b.contact].filter(Boolean).join(' · '))}</div>
        </div>
      ` : ''}

      <div class="sheet-qr-band">
        <div class="qr-frame">
          <img src="${qrSrc}" alt="QR code for ${esc(shop.name)}" />
        </div>
        <div class="qr-copy">
          <strong>Scan to see details</strong>
          Unique code tracked for ${esc(shop.name)}. Opens our quick sheet and website link.
        </div>
      </div>
    </div>
  `;
}

function printSheets(shops) {
  const c = state.campaign;
  const qrBase = c.lanHint || c.qrBaseUrl || window.location.origin;
  printRoot.innerHTML = shops.map((s) => `<div class="print-page">${buildSheetMarkup(c, s, qrBase)}</div>`).join('');
  // Wait briefly for SVG QR images to load before printing
  setTimeout(() => window.print(), 250);
}

function renderSheets() {
  const c = state.campaign;
  const stops = getOrderedStops();
  const active = stops.find((s) => s.id === state.activeSheetShopId) || stops[0];
  if (!active) {
    mainEl.innerHTML = '<div class="panel"><p class="empty-state">Add at least one shop on the Route tab to generate a leave-behind.</p></div>';
    return;
  }
  const qrBase = c.lanHint || c.qrBaseUrl || window.location.origin;
  const trackedUrl = `${qrBase}/s/${active.qrToken}`;

  mainEl.innerHTML = `
    <div class="shop-strip" role="tablist" aria-label="Choose shop leave-behind">
      ${stops.map((s, i) => `
        <button type="button" class="chip ${s.id === active.id ? 'is-selected' : ''}" data-pick-sheet="${esc(s.id)}">
          ${i + 1}. ${esc(s.name)}
        </button>
      `).join('')}
    </div>

    ${c.lanHint ? `
      <div class="info-box">
        Printing for a real phone scan? QR codes point to <strong>${esc(c.lanHint)}</strong> so any phone on your Wi-Fi can open them.
      </div>
    ` : ''}

    ${buildSheetMarkup(c, active, qrBase)}

    <div class="panel">
      <div class="row" style="margin-bottom:8px;">
        <button id="print-one-btn" class="btn btn-primary" style="flex:1;" type="button">Print this sheet</button>
        <button id="print-all-btn" class="btn btn-secondary" style="flex:1;" type="button">Print all (${stops.length})</button>
      </div>
      <div class="row">
        <button id="copy-qr-url" class="btn btn-secondary btn-sm" style="flex:1;" type="button">Copy QR link</button>
        <a class="btn btn-secondary btn-sm" style="flex:1;" href="/s/${esc(active.qrToken)}" target="_blank" rel="noopener">Open QR page</a>
        <button id="test-scan-btn" class="btn btn-secondary btn-sm" type="button">Test scan</button>
      </div>
      <p class="hint" style="margin-top:8px;">Link: ${esc(trackedUrl)}</p>
    </div>
  `;

  document.querySelectorAll('[data-pick-sheet]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeSheetShopId = btn.dataset.pickSheet;
      renderSheets();
    });
  });

  document.getElementById('print-one-btn').addEventListener('click', () => printSheets([active]));
  document.getElementById('print-all-btn').addEventListener('click', () => printSheets(stops));
  document.getElementById('copy-qr-url').addEventListener('click', async () => {
    await navigator.clipboard?.writeText(trackedUrl);
    showToast('QR link copied');
  });
  document.getElementById('test-scan-btn').addEventListener('click', async () => {
    try {
      const { campaign } = await api(`/api/campaigns/${c.id}/shops/${active.id}/test-scan`, { method: 'POST' });
      state.campaign = campaign;
      updateChrome();
      showToast(`Test scan logged for ${active.name}`);
    } catch (err) {
      showToast(err.message);
    }
  });
}

// ---------- LOG TAB (VOICE NOTE) ----------
function startRecording() {
  if (!navigator.mediaDevices?.getUserMedia) {
    showToast('Microphone unavailable — type your quick note below.');
    return;
  }
  navigator.mediaDevices.getUserMedia({ audio: true }).then((stream) => {
    const chunks = [];
    const mime = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : '';
    const mr = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
    state.mediaRecorder = mr;
    state.recordedMime = mr.mimeType || 'audio/webm';
    state.audioChunks = chunks;
    state.recordedBlob = null;
    state.recording = true;
    state.recordSeconds = 0;

    mr.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };
    mr.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      state.recordedBlob = new Blob(chunks, { type: state.recordedMime });
      state.recording = false;
      clearInterval(state.recordTimer);
      if (state.tab === 'log') renderLog();
    };
    mr.start();

    state.recordTimer = setInterval(() => {
      state.recordSeconds += 1;
      const el = document.getElementById('rec-timer');
      if (el) el.textContent = `Recording ${fmtDuration(state.recordSeconds)} — tap to stop`;
    }, 1000);

    // Also try live SpeechRecognition transcript when browser supports it
    const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (Speech) {
      const rec = new Speech();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = 'en-US';
      const base = state.logTranscript ? `${state.logTranscript.trim()} ` : '';
      rec.onresult = (event) => {
        let finalText = '';
        let interim = '';
        for (let i = 0; i < event.results.length; i++) {
          if (event.results[i].isFinal) finalText += event.results[i][0].transcript;
          else interim += event.results[i][0].transcript;
        }
        state.logTranscript = `${base}${finalText}${interim}`.trim();
        const ta = document.getElementById('log-transcript');
        if (ta) ta.value = state.logTranscript;
      };
      rec.onerror = () => {};
      try {
        rec.start();
        state.speechRec = rec;
      } catch {
        state.speechRec = null;
      }
    }

    renderLog();
  }).catch(() => {
    showToast('Microphone permission denied — type your note instead.');
  });
}

function stopRecording() {
  if (state.speechRec) {
    try { state.speechRec.stop(); } catch {}
    state.speechRec = null;
  }
  if (state.mediaRecorder && state.mediaRecorder.state !== 'inactive') {
    state.mediaRecorder.stop();
  }
}

function renderLog() {
  const c = state.campaign;
  const allShops = [...getOrderedStops(), ...getExtraShops()];
  const activeId = state.activeLogShopId || allShops[0]?.id;
  const SpeechSupported = !!(window.SpeechRecognition || window.webkitSpeechRecognition);

  const recentVisits = [];
  for (const s of c.shops) {
    for (const v of s.visits || []) {
      recentVisits.push({ shop: s, visit: v });
    }
  }
  recentVisits.sort((a, b) => new Date(b.visit.at) - new Date(a.visit.at));

  mainEl.innerHTML = `
    <div class="recorder-card">
      <label class="field-label" for="log-shop-select" style="text-align:left;">Which shop did you visit?</label>
      <select id="log-shop-select" class="select">
        ${allShops.map((s) => `<option value="${esc(s.id)}" ${s.id === activeId ? 'selected' : ''}>${esc(s.name)} (${esc(s.typeLabel)})</option>`).join('')}
      </select>

      <div>
        <button id="mic-toggle-btn" type="button" class="mic-btn ${state.recording ? 'is-recording' : ''}" aria-label="${state.recording ? 'Stop recording' : 'Start voice note'}">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            ${state.recording
              ? '<rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor" stroke="none"/>'
              : '<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2M12 19v3"/>'}
          </svg>
        </button>
      </div>
      <p id="rec-timer" class="record-status ${state.recording ? 'is-live' : ''}">
        ${state.recording
          ? `Recording ${fmtDuration(state.recordSeconds)} — tap to stop`
          : state.recordedBlob
            ? `Voice note ready (${fmtDuration(state.recordSeconds)}). Save below or re-record.`
            : 'Tap to record a quick 10-second debrief'}
      </p>
      ${!SpeechSupported ? '<p class="hint" style="margin-bottom:8px;">Audio still records here. Live transcript works best in Chrome/Safari — or jot a line below.</p>' : ''}

      <textarea id="log-transcript" class="textarea" rows="3" placeholder="Transcript appears here as you speak (or type: “Owner wasn’t in, barista said Tuesday morning…”)">${esc(state.logTranscript)}</textarea>

      <div class="row-wrap" style="margin:11px 0 12px;justify-content:center;">
        ${Object.entries(OUTCOME_LABELS).map(([k, lbl]) => `
          <button type="button" class="chip ${state.logOutcome === k ? 'is-selected' : ''}" data-outcome="${k}">${esc(lbl)}</button>
        `).join('')}
      </div>

      <button id="save-visit-btn" class="btn btn-primary btn-block" type="button" ${state.recording ? 'disabled' : ''}>
        Save visit log
      </button>

      ${state.lastLogFeedback ? `
        <div class="info-box" style="margin:12px 0 0;text-align:left;">
          <strong>${esc(OUTCOME_LABELS[state.lastLogFeedback.outcome] || 'Saved')}</strong> — ${esc(state.lastLogFeedback.followUp)}
        </div>
      ` : ''}
    </div>

    <div class="panel">
      <p class="panel-title">Recent visits (${recentVisits.length})</p>
      ${recentVisits.length ? recentVisits.map(({ shop, visit }) => `
        <div class="visit-item">
          <div class="visit-head">
            <strong style="font-size:14px;">${esc(shop.name)}</strong>
            <span class="pill ${visit.outcome === 'interested' ? 'pill-stock' : visit.outcome === 'revisit' || visit.outcome === 'no_decision_maker' ? 'pill-revisit' : ''}">
              ${esc(OUTCOME_LABELS[visit.outcome] || visit.outcome)}
            </span>
          </div>
          ${visit.transcript ? `<div style="font-size:14px;">${esc(visit.transcript)}</div>` : '<div class="hint">No transcript text</div>'}
          <div class="hint" style="margin-top:4px;">${fmtTimeAgo(visit.at)}</div>
          ${visit.audioFile ? `<audio class="visit-audio" controls preload="none" src="/api/audio/${esc(visit.audioFile)}"></audio>` : ''}
        </div>
      `).join('') : '<p class="empty-state">No visits logged yet. After your first walk-in, tap the mic for a quick 10-second recap.</p>'}
    </div>
  `;

  document.getElementById('log-shop-select').addEventListener('change', (e) => {
    state.activeLogShopId = e.target.value;
  });
  document.getElementById('log-transcript').addEventListener('input', (e) => {
    state.logTranscript = e.target.value;
  });
  document.getElementById('mic-toggle-btn').addEventListener('click', () => {
    if (state.recording) stopRecording();
    else startRecording();
  });
  document.querySelectorAll('[data-outcome]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const k = btn.dataset.outcome;
      state.logOutcome = state.logOutcome === k ? '' : k;
      renderLog();
    });
  });

  document.getElementById('save-visit-btn').addEventListener('click', async () => {
    const shopId = document.getElementById('log-shop-select').value;
    const transcript = document.getElementById('log-transcript').value.trim();
    if (!transcript && !state.logOutcome && !state.recordedBlob) {
      showToast('Record a voice note, type a line, or pick an outcome.');
      return;
    }
    try {
      let audioFile = null;
      if (state.recordedBlob) {
        const up = await api(`/api/campaigns/${c.id}/shops/${shopId}/audio`, {
          method: 'POST',
          headers: { 'Content-Type': state.recordedMime || 'audio/webm' },
          body: state.recordedBlob
        });
        audioFile = up.audioFile;
      }
      const { visit, campaign } = await api(`/api/campaigns/${c.id}/shops/${shopId}/visit`, {
        method: 'POST',
        body: JSON.stringify({ transcript, outcome: state.logOutcome, audioFile })
      });
      state.campaign = campaign;
      state.logTranscript = '';
      state.logOutcome = '';
      state.recordedBlob = null;
      state.recordSeconds = 0;
      state.lastLogFeedback = visit;
      // Advance picker to next unvisited stop
      const nextUnvisited = getOrderedStops().find((s) => !(s.visits?.length));
      if (nextUnvisited) state.activeLogShopId = nextUnvisited.id;
      showToast('Visit saved');
      renderLog();
      updateChrome();
    } catch (err) {
      showToast(err.message);
    }
  });
}

// ---------- PULSE TAB ----------
function renderPulse() {
  const c = state.campaign;
  const p = c.pulse;

  mainEl.innerHTML = `
    <div class="row" style="justify-content:space-between;margin-bottom:10px;">
      <strong style="font-size:16px;">Field debrief</strong>
      <button id="refresh-pulse-btn" class="btn btn-secondary btn-sm" type="button">Refresh</button>
    </div>

    <div class="stat-row">
      <div class="stat-cell">
        <div class="stat-num">${p.stats.visitedCount}/${p.stats.routeStops}</div>
        <div class="stat-lbl">Visited</div>
      </div>
      <div class="stat-cell">
        <div class="stat-num">${p.stats.scannedCount}</div>
        <div class="stat-lbl">Shops scanned</div>
      </div>
      <div class="stat-cell">
        <div class="stat-num">${p.revisitList.length}</div>
        <div class="stat-lbl">To revisit</div>
      </div>
    </div>

    <div class="panel">
      <p class="panel-title">Which shops scanned</p>
      ${p.scannedShops.length ? p.scannedShops.map((s) => `
        <div class="list-row">
          <div class="list-row-head">
            <strong style="font-size:14px;">${esc(s.name)}</strong>
            <span class="pill pill-scan">${s.scanCount}x${s.hasTestOnly ? ' test' : ''}</span>
          </div>
          <div class="hint" style="margin-top:2px;">
            ${esc(s.typeLabel)}, ${s.clickCount ? `${s.clickCount} site click${s.clickCount > 1 ? 's' : ''}` : 'viewed sheet'}, ${fmtTimeAgo(s.lastScanAt)}
          </div>
        </div>
      `).join('') : '<p class="empty-state">No scans yet. When a shop scans its unique QR code, it shows up here right away. Use “Test scan” in Sheets to verify.</p>'}
    </div>

    <div class="panel">
      <p class="panel-title">Who to revisit</p>
      ${p.revisitList.length ? p.revisitList.map((r) => `
        <div class="list-row">
          <div class="list-row-head">
            <strong style="font-size:14px;">${esc(r.name)}</strong>
            <button type="button" class="btn btn-secondary btn-sm" data-revisit-log="${esc(r.shopId)}">Log</button>
          </div>
          <div style="font-size:13px;color:var(--signal);font-weight:500;margin-top:2px;">${esc(r.why)}</div>
          <div class="hint" style="margin-top:2px;">${esc(r.nextStep)}</div>
        </div>
      `).join('') : '<p class="empty-state">Once you log visits or get QR scans, high-signal follow-ups are ranked here.</p>'}
    </div>

    <div class="panel">
      <p class="panel-title">What to change in the pitch</p>
      ${p.pitchChanges.map((item) => `
        <div class="list-row">
          <strong style="font-size:14px;">${esc(item.title)}</strong>
          <p class="hint" style="margin-top:3px;">${esc(item.detail)}</p>
        </div>
      `).join('')}

      ${p.suggestedOpener ? `
        <div class="opener-box" style="margin-top:12px;">
          <div class="sheet-block-title" style="margin-bottom:5px;">Suggested revised opener</div>
          <p class="opener-text">“${esc(p.suggestedOpener)}”</p>
          <button id="apply-opener-btn" class="btn btn-primary btn-sm" type="button">Apply to all unvisited stops</button>
        </div>
      ` : ''}
    </div>
  `;

  document.getElementById('refresh-pulse-btn').addEventListener('click', async () => {
    try {
      const { campaign } = await api(`/api/campaigns/${c.id}`);
      state.campaign = campaign;
      renderPulse();
      updateChrome();
      showToast('Updated');
    } catch (err) {
      showToast(err.message);
    }
  });

  document.querySelectorAll('[data-revisit-log]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeLogShopId = btn.dataset.revisitLog;
      state.tab = 'log';
      state.lastLogFeedback = null;
      render();
    });
  });

  const applyBtn = document.getElementById('apply-opener-btn');
  if (applyBtn) {
    applyBtn.addEventListener('click', async () => {
      const targets = c.shops.filter((s) => s.selected && !(s.visits?.length));
      if (!targets.length) {
        showToast('No unvisited stops left to update.');
        return;
      }
      try {
        for (const t of targets) {
          const { campaign } = await api(`/api/campaigns/${c.id}/shops/${t.id}`, {
            method: 'PATCH',
            body: JSON.stringify({ opener: p.suggestedOpener })
          });
          state.campaign = campaign;
        }
        showToast(`Updated opener for ${targets.length} stops`);
        renderPulse();
      } catch (err) {
        showToast(err.message);
      }
    });
  }
}

// ---------- EDIT BRIEF MODAL ----------
function openEditBriefModal() {
  const b = state.campaign.brief;
  modalRoot.hidden = false;
  modalRoot.innerHTML = `
    <div class="modal-sheet" role="dialog" aria-modal="true" aria-label="Edit business brief">
      <div class="modal-head">
        <h2>Edit pitch & contact</h2>
        <button id="close-modal-btn" class="btn btn-ghost btn-sm" type="button">Close</button>
      </div>
      <div class="field-group">
        <label class="field-label" for="m-name">Business name</label>
        <input id="m-name" class="input" value="${esc(b.name)}" />
      </div>
      <div class="field-group">
        <label class="field-label" for="m-summary">What you sell</label>
        <textarea id="m-summary" class="textarea" rows="2">${esc(b.summary)}</textarea>
      </div>
      <div class="field-group">
        <label class="field-label" for="m-offer">First-step offer</label>
        <input id="m-offer" class="input" value="${esc(b.offerHint)}" />
      </div>
      <div class="field-group">
        <label class="field-label" for="m-founder">Your name (for opener & sheet)</label>
        <input id="m-founder" class="input" placeholder="e.g. Maya" value="${esc(b.founderName || '')}" />
      </div>
      <div class="field-group">
        <label class="field-label" for="m-contact">Phone or email on leave-behind</label>
        <input id="m-contact" class="input" placeholder="e.g. maya@brand.com" value="${esc(b.contact || '')}" />
      </div>
      <button id="save-brief-btn" class="btn btn-primary btn-block" type="button">Save & refresh openers</button>
    </div>
  `;

  document.getElementById('close-modal-btn').addEventListener('click', () => { modalRoot.hidden = true; });
  modalRoot.addEventListener('click', (e) => {
    if (e.target === modalRoot) modalRoot.hidden = true;
  }, { once: true });

  document.getElementById('save-brief-btn').addEventListener('click', async () => {
    try {
      const { campaign } = await api(`/api/campaigns/${state.campaign.id}/brief`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: document.getElementById('m-name').value,
          summary: document.getElementById('m-summary').value,
          offerHint: document.getElementById('m-offer').value,
          founderName: document.getElementById('m-founder').value,
          contact: document.getElementById('m-contact').value
        })
      });
      state.campaign = campaign;
      modalRoot.hidden = true;
      showToast('Updated brief & openers');
      render();
    } catch (err) {
      showToast(err.message);
    }
  });
}

// ---------- GLOBAL EVENTS ----------
document.getElementById('brand-btn').addEventListener('click', async () => {
  await loadSavedList();
  state.view = 'setup';
  render();
});

newPlanBtn.addEventListener('click', async () => {
  await loadSavedList();
  state.draftBrief = null;
  state.draftUrl = '';
  state.setupError = '';
  state.view = 'setup';
  render();
});

editBriefBtn.addEventListener('click', openEditBriefModal);

document.querySelectorAll('.nav-tab').forEach((btn) => {
  btn.addEventListener('click', async () => {
    const next = btn.dataset.tab;
    if (state.recording) stopRecording();
    state.tab = next;
    if (next === 'pulse' && state.campaign) {
      try {
        const { campaign } = await api(`/api/campaigns/${state.campaign.id}`);
        state.campaign = campaign;
      } catch {}
    }
    render();
  });
});

// Boot
(async function init() {
  await loadSavedList();
  const lastId = localStorage.getItem('walkin_last_campaign');
  if (lastId && state.savedCampaigns.some((c) => c.id === lastId)) {
    await openCampaign(lastId);
  } else {
    render();
  }
})();
