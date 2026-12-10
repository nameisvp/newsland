'use strict';

// Rich Market Catalysts Ledger Renderer
function renderCatalysts() {
  if (!$('calendar-view')) return;
  const countSpan = $('calendar-health');

  // Filter events
  let filtered = events.filter(e => e.verified === true && Number.isFinite(Date.parse(e.at)));

  // Filter by user selection
  if (activeCatalystFilter === 'high') {
    filtered = filtered.filter(e => e.impact === 'HIGH');
  } else if (activeCatalystFilter === 'india') {
    filtered = filtered.filter(e => e.country === 'India' || e.country_code === 'IN');
  } else if (activeCatalystFilter === 'earnings') {
    filtered = filtered.filter(e => e.category === 'Corporate Earnings');
  } else if (activeCatalystFilter === 'macro') {
    filtered = filtered.filter(e => e.category === 'Macro Data' || e.category === 'Monetary Policy');
  } else if (activeCatalystFilter === 'expiry') {
    filtered = filtered.filter(e => e.category === 'Derivatives Expiry');
  }

  // Sort chronologically ascending
  filtered.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));

  if (countSpan) {
    countSpan.textContent = `${filtered.length} scheduled catalyst${filtered.length === 1 ? '' : 's'}`;
  }

  const container = $('events');
  if (!container) return;

  if (!filtered.length) {
    container.innerHTML = `<div class="empty-feed"><p>No verified catalysts match the selected filter criteria.</p></div>`;
    return;
  }

  const nowKey = dayKey(Date.now());

  container.innerHTML = filtered.map(e => {
    const isToday = dayKey(e.at) === nowKey;
    const isPast = Date.parse(e.at) < Date.now() - 3600000;
    const dateObj = new Date(e.at);
    const dateFormatted = dateObj.toLocaleDateString('en-IN', { ...ist, weekday: 'short', day: 'numeric', month: 'short' });
    const timeFormatted = dateObj.toLocaleTimeString('en-IN', { ...ist, hour: 'numeric', minute: '2-digit' });

    const isHigh = e.impact === 'HIGH';
    const impactClass = isHigh ? 'impact-high' : 'impact-med';
    const impactText = isHigh ? 'HIGH IMPACT' : 'MEDIUM';
    const countryFlag = e.country_code === 'IN' ? 'India 🇮🇳' : e.country_code === 'US' ? 'US 🇺🇸' : 'Global 🌐';

    return `
    <article class="catalyst-card ${isToday ? 'is-today' : ''} ${isPast ? 'is-past' : ''}">
      <div class="catalyst-time-col">
        <span class="catalyst-time">${timeFormatted}</span>
        <span class="catalyst-date">${dateFormatted}</span>
        ${isToday ? '<span class="today-tag">TODAY</span>' : ''}
      </div>
      <div class="catalyst-body">
        <div class="catalyst-meta">
          <span class="catalyst-pill ${impactClass}">${impactText}</span>
          <span class="catalyst-pill cat-type">${esc(e.category || 'Macro')}</span>
          <span class="catalyst-geo">${countryFlag}</span>
        </div>
        <h3 class="catalyst-title">
          <a href="${safeUrl(e.source)}" target="_blank" rel="noopener noreferrer">${esc(e.title)}</a>
        </h3>
        ${e.what_to_watch ? `
          <div class="catalyst-watch">
            <span class="watch-label">What to watch:</span>
            <span class="watch-text">${esc(e.what_to_watch)}</span>
          </div>
        ` : ''}
        <div class="catalyst-footer-row">
          ${e.assets && e.assets.length ? `
            <div class="catalyst-assets">
              <span class="assets-label">Affects:</span>
              ${e.assets.map(a => `<span class="asset-chip">${esc(a)}</span>`).join(' · ')}
            </div>
          ` : '<div></div>'}
          <a class="catalyst-source-link" href="${safeUrl(e.source)}" target="_blank" rel="noopener noreferrer">Official Source ↗</a>
        </div>
      </div>
    </article>`;
  }).join('');
}

// Watchlist Chips in drawer
function renderWatch() {
  $('watch-chips').innerHTML = watchlist.map((term, index) => `
    <span class="chip">
      ${esc(term)}
      <button data-remove="${index}" aria-label="Remove ${esc(term)}">✕</button>
    </span>
  `).join('');
}

// Session Monitor / Pre-Market Brief Collapse State Management
const getTodayISTString = () => {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
};

function setSessionMonitorCollapsed(collapsed) {
  const brief = $('premarket-brief');
  const body = $('premarket-body');
  const toggle = $('premarket-toggle');
  const collapsedSummary = $('premarket-collapsed-summary');
  if (!body || !toggle) return;

  body.hidden = collapsed;
  if (brief) brief.classList.toggle('is-collapsed', collapsed);
  toggle.textContent = collapsed ? 'Expand ▾' : 'Collapse ▴';
  toggle.setAttribute('aria-expanded', String(!collapsed));
  if (collapsedSummary) {
    collapsedSummary.hidden = !collapsed;
  }
}

let isSessionMonitorInitialized = false;

function initSessionMonitorState() {
  if (isSessionMonitorInitialized) return;
  isSessionMonitorInitialized = true;

  const todayIST = getTodayISTString();
  const lastSeenDate = read('newsland.brief_seen_date', null);
  const manualPref = read('newsland.brief_collapsed', null);

  let shouldCollapse = false;
  if (lastSeenDate !== todayIST) {
    // First visit of the day: show expanded!
    shouldCollapse = false;
    save('newsland.brief_seen_date', todayIST);
    save('newsland.brief_collapsed', null);
  } else {
    // Subsequent visits of the day:
    // If the user manually toggled it today, respect that choice; otherwise default to collapsed!
    shouldCollapse = (manualPref !== null) ? Boolean(manualPref) : true;
  }

  setSessionMonitorCollapsed(shouldCollapse);
}

// ── 3-Pillar Post-Market Evening Desk Renderer ─────────────────────────
function renderPostMarketPillars(data) {
  const pillars = data?.postmarket_pillars;

  // Pillar 1: MCX & Commodities Pulse
  const commContainer = $('pm-commodity-grid');
  if (commContainer) {
    const comms = [
      pillars?.commodities?.brent || data?.brent,
      pillars?.commodities?.wti,
      pillars?.commodities?.natgas,
      pillars?.commodities?.gold,
      pillars?.commodities?.silver
    ].filter(Boolean);

    if (comms.length) {
      commContainer.innerHTML = comms.map(c => {
        const isUp = (c.change_pct || 0) >= 0;
        const sign = isUp ? '+' : '';
        const priceStr = c.price || (c.price_raw != null ? c.price_raw.toFixed(2) : '--');
        return `<div class="pm-comm-item">
          <span class="pm-comm-name">${esc(c.label || c.key)}</span>
          <div class="pm-comm-val-group">
            <span class="pm-comm-price">${priceStr}</span>
            <span class="pm-comm-chg ${isUp ? 'up' : 'down'}">${sign}${c.change_pct}%</span>
          </div>
        </div>`;
      }).join('');
    } else {
      commContainer.innerHTML = '<span class="pm-sub">Commodity quotes updating...</span>';
    }
  }

  // Pillar 1 Catalyst
  const commCat = pillars?.commodities?.catalyst;
  if (commCat && $('pm-commodity-lead-box') && $('pm-commodity-lead-link')) {
    $('pm-commodity-lead-box').hidden = false;
    $('pm-commodity-lead-link').textContent = commCat.title;
    $('pm-commodity-lead-link').href = commCat.url && commCat.url !== '#' ? safeUrl(commCat.url) : '#';
  } else if ($('pm-commodity-lead-box')) {
    $('pm-commodity-lead-box').hidden = true;
  }

  // Pillar 2: Corporate Earnings & Board Filings
  const earningsContainer = $('pm-earnings-list');
  if (earningsContainer) {
    const earnings = (pillars?.earnings || []).slice(0, 3);
    if (earnings.length) {
      earningsContainer.innerHTML = earnings.map(e => {
        let comp = (e.companies && e.companies[0]) || '';
        if (!comp) {
          const m = e.title.match(/\b(TCS|INFY|RELIANCE|HDFCBANK|CANARA BANK|BAJAJ|TATA|ITC|WIPRO|ICICIBANK|SBIN|LTIM|TECHM)\b/i);
          comp = m ? m[1].toUpperCase() : 'RESULTS';
        }
        return `<div class="pm-earnings-card">
          <div class="pm-earnings-top">
            <span class="pm-earnings-ticker">${esc(comp)}</span>
            <a href="${e.url && e.url !== '#' ? safeUrl(e.url) : '#'}" class="pm-earnings-title" target="_blank" rel="noopener">${esc(e.title)}</a>
          </div>
        </div>`;
      }).join('');
    } else {
      earningsContainer.innerHTML = `<div class="pm-earnings-card">
        <span class="pm-earnings-sub">Awaiting next scheduled board filing · Check Corporate Calendar</span>
      </div>`;
    }
  }

  // Pillar 3: Global Markets & Overnight Matrix
  const globalContainer = $('pm-global-grid');
  if (globalContainer) {
    const ov = pillars?.global_macro?.overnight || data?.overnight || {};
    const sp = ov.SP500 || { val: '--', pct: 0 };
    const nq = ov.NASDAQ || { val: '--', pct: 0 };
    const u10 = ov.US10Y || { val: '--', pct: 0 };
    const usd = data?.usdinr || { price: '83.95', change_pct: 0 };

    const items = [
      { name: 'S&P 500', val: sp.val, pct: sp.pct },
      { name: 'Nasdaq', val: nq.val, pct: nq.pct },
      { name: 'US 10Y Yield', val: u10.val, pct: u10.pct },
      { name: 'USD / INR', val: `₹${usd.price}`, pct: usd.change_pct }
    ];

    globalContainer.innerHTML = items.map(item => {
      const isUp = (item.pct || 0) >= 0;
      const sign = isUp ? '+' : '';
      const pctStr = item.pct != null ? `${sign}${item.pct}%` : '';
      return `<div class="pm-comm-item">
        <span class="pm-comm-name">${esc(item.name)}</span>
        <div class="pm-comm-val-group">
          <span class="pm-comm-price">${esc(String(item.val))}</span>
          ${pctStr ? `<span class="pm-comm-chg ${isUp ? 'up' : 'down'}">${pctStr}</span>` : ''}
        </div>
      </div>`;
    }).join('');
  }

  if ($('pm-global-vix-pill') && data?.vix) {
    $('pm-global-vix-pill').textContent = `VIX: ${data.vix.price}`;
    $('pm-global-vix-pill').className = `pm-vix-badge ${data.vix.price < 17 ? 'vix-normal' : 'vix-elevated'}`;
  }

  // Pillar 3 Catalyst
  const globCat = pillars?.global_macro?.catalyst;
  if (globCat && $('pm-global-lead-box') && $('pm-global-lead-link')) {
    $('pm-global-lead-box').hidden = false;
    $('pm-global-lead-link').textContent = globCat.title;
    $('pm-global-lead-link').href = globCat.url && globCat.url !== '#' ? safeUrl(globCat.url) : '#';
  } else if ($('pm-global-lead-box')) {
    $('pm-global-lead-box').hidden = true;
  }

  // Update Floor Pivots Title for Evening Session Setup
  const pvtTitle = document.querySelector('.pivots-title');
  if (pvtTitle) {
    pvtTitle.textContent = "TOMORROW'S CALCULATED FLOOR PIVOTS";
  }
}

// Pre-Market / Post-Market Trading Desk Brief Renderer
function renderPremarket(data) {
  if (!data || data.schema_version !== 2 || !$('premarket-brief')) {
    if ($('premarket-brief')) $('premarket-brief').hidden = true;
    return;
  }
  if (region === 'Events') {
    $('premarket-brief').hidden = true;
    return;
  }
  $('premarket-brief').hidden = false;

  const session = getISTSession();
  if ($('premarket-tag')) {
    $('premarket-tag').textContent = session.tag;
  }
  if ($('pm-col-label')) {
    $('pm-col-label').textContent = session.colLabel;
  }

  const bias = 'LATEST AVAILABLE QUOTE';
  const price = data.live_nifty_price || '--';
  const pts = data.live_pts;
  const pct = data.live_pct;
  const isUp = pts >= 0;

  if ($('premarket-bias-badge')) {
    $('premarket-bias-badge').textContent = bias;
    $('premarket-bias-badge').className = `premarket-bias-badge ${isUp ? 'up' : 'down'}`;
  }
  if ($('pm-gift-nifty')) {
    $('pm-gift-nifty').textContent = price;
  }
  if ($('pm-gift-chg')) {
    const sign = isUp ? '+' : '';
    const arrow = isUp ? '▲ ' : '▼ ';
    $('pm-gift-chg').textContent = pts == null ? 'Unavailable' : `${arrow}${sign}${pts} pts (${sign}${pct}%)`;
    $('pm-gift-chg').className = `pm-chg ${isUp ? 'up' : 'down'}`;
  }
  if ($('pm-collapsed-price')) {
    $('pm-collapsed-price').textContent = price;
  }
  if ($('pm-collapsed-chg')) {
    const sign = isUp ? '+' : '';
    const arrow = isUp ? '▲ ' : '▼ ';
    $('pm-collapsed-chg').textContent = pts == null ? '' : `${arrow}${sign}${pts} pts (${sign}${pct}%)`;
    $('pm-collapsed-chg').className = `pm-collapsed-chg ${isUp ? 'up' : 'down'}`;
  }

  initSessionMonitorState();

  if ($('pm-gift-sub')) {
    $('pm-gift-sub').textContent = `Quote session: ${data.quote_date || 'date unavailable'} · Source: ${data.quote_source || 'yfinance'} · Prev Close: ${data.nifty_prev_close || '--'} · Fetched: ${data.quote_updated ? new Date(data.quote_updated).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) + ' IST' : 'time unavailable'}`;
  }

  const isPostMarket = (session.id === 'postmarket' || session.id === 'overnight');
  if ($('premarket-cols')) $('premarket-cols').hidden = isPostMarket;
  if ($('postmarket-cols')) $('postmarket-cols').hidden = !isPostMarket;

  if (isPostMarket) {
    renderPostMarketPillars(data);
  }

  // Institutional flows
  if (data.fii_dii && (data.fii_dii.fii_net_cr != null || data.fii_dii.dii_net_cr != null)) {
    const fii = Number(data.fii_dii.fii_net_cr) || 0;
    const dii = Number(data.fii_dii.dii_net_cr) || 0;
    const fiiSign = fii >= 0 ? '+' : '-';
    const diiSign = dii >= 0 ? '+' : '-';
    if ($('pm-fii-val')) {
      $('pm-fii-val').textContent = `${fiiSign}₹${Math.abs(Math.round(fii)).toLocaleString('en-IN')} Cr`;
      $('pm-fii-val').className = `flow-val ${fii >= 0 ? 'up' : 'down'}`;
    }
    if ($('pm-dii-val')) {
      $('pm-dii-val').textContent = `${diiSign}₹${Math.abs(Math.round(dii)).toLocaleString('en-IN')} Cr`;
      $('pm-dii-val').className = `flow-val ${dii >= 0 ? 'up' : 'down'}`;
    }
    const net = data.fii_dii.net_cr != null ? Number(data.fii_dii.net_cr) : (fii + dii);
    const netSign = net >= 0 ? '+' : '-';
    if ($('pm-net-val')) {
      $('pm-net-val').textContent = `${netSign}₹${Math.abs(Math.round(net)).toLocaleString('en-IN')} Cr`;
      $('pm-net-val').className = `flow-val ${net >= 0 ? 'up' : 'down'}`;
    }
    if ($('pm-flows-sub')) {
      const sessionDate = data.fii_dii.date ? data.fii_dii.date.replace(/\s*\(Prev Close\)/gi, '') : 'Previous session';
      const actionDesc = net >= 0 ? 'Net institutional buying' : 'Net institutional absorption';
      $('pm-flows-sub').textContent = `${sessionDate} · ${actionDesc}`;
    }
  } else {
    if ($('pm-fii-val')) $('pm-fii-val').textContent = '--';
    if ($('pm-dii-val')) $('pm-dii-val').textContent = '--';
    if ($('pm-net-val')) $('pm-net-val').textContent = '--';
    if ($('pm-flows-sub')) $('pm-flows-sub').textContent = 'Unavailable · dated, verified source required';
  }

  // India VIX Volatility Gauge
  if (data.vix && $('pm-vix-badge')) {
    const vx = data.vix;
    const vPrice = parseFloat(vx.price) || 0;
    let cls = 'vix-normal';
    if (vPrice < 13) cls = 'vix-calm';
    else if (vPrice < 17) cls = 'vix-normal';
    else if (vPrice < 22) cls = 'vix-elevated';
    else cls = 'vix-fear';

    $('pm-vix-badge').textContent = `VIX ${vx.price} (${vx.change_pct})`;
    $('pm-vix-badge').className = `pm-vix-badge ${cls}`;
    $('pm-vix-badge').title = `India VIX: ${vx.price} (${vx.change_pct}) · Regime: ${vx.regime || 'Observed'}`;
  } else if ($('pm-vix-badge')) {
    $('pm-vix-badge').textContent = 'VIX: --';
    $('pm-vix-badge').className = 'pm-vix-badge';
  }

  // Overnight macro cues
  if (data.overnight) {
    const sp = data.overnight.SP500;
    const nq = data.overnight.NASDAQ;
    const us10 = data.overnight.US10Y;
    if (sp && $('pm-sp-val')) {
      const sign = (sp.pct || 0) >= 0 ? '+' : '';
      const pctStr = sp.pct != null ? `${sign}${sp.pct}%` : '';
      $('pm-sp-val').innerHTML = `<span class="cue-num">${esc(sp.val)}</span>${pctStr ? `<span class="cue-pill ${(sp.pct || 0) >= 0 ? 'up' : 'down'}">${pctStr}</span>` : ''}`;
      $('pm-sp-val').className = `cue-v ${(sp.pct || 0) >= 0 ? 'up' : 'down'}`;
    }
    if (nq && $('pm-nasdaq-val')) {
      const sign = (nq.pct || 0) >= 0 ? '+' : '';
      const pctStr = nq.pct != null ? `${sign}${nq.pct}%` : '';
      $('pm-nasdaq-val').innerHTML = `<span class="cue-num">${esc(nq.val)}</span>${pctStr ? `<span class="cue-pill ${(nq.pct || 0) >= 0 ? 'up' : 'down'}">${pctStr}</span>` : ''}`;
      $('pm-nasdaq-val').className = `cue-v ${(nq.pct || 0) >= 0 ? 'up' : 'down'}`;
    }
    if (us10 && $('pm-us10y-val')) {
      $('pm-us10y-val').innerHTML = `<span class="cue-num">${esc(us10.val)}</span><span class="cue-pill neutral">10Y</span>`;
      $('pm-us10y-val').className = 'cue-v';
    }
    if ($('pm-macro-date') && (sp?.date || nq?.date)) {
      $('pm-macro-date').textContent = `${sp?.date || nq?.date} Close`;
    }
  }
  if (data.brent && $('pm-brent-val')) {
    const isUp = data.brent.direction === 'up';
    const sign = isUp ? '+' : '';
    const pctStr = data.brent.change_pct != null ? `${sign}${data.brent.change_pct}%` : '';
    $('pm-brent-val').innerHTML = `<span class="cue-num">${esc(data.brent.price)}</span>${pctStr ? `<span class="cue-pill ${isUp ? 'up' : 'down'}">${pctStr}</span>` : ''}`;
    $('pm-brent-val').className = `cue-v ${isUp ? 'up' : 'down'}`;
  }

  for (const id of ['pm-sp-val', 'pm-nasdaq-val', 'pm-us10y-val']) {
    const key = { 'pm-sp-val': 'SP500', 'pm-nasdaq-val': 'NASDAQ', 'pm-us10y-val': 'US10Y' }[id];
    if (!data.overnight?.[key] && $(id)) $(id).innerHTML = '<span class="cue-num">--</span>';
  }
  for (const prefix of ['pm-nifty', 'pm-bn']) for (const key of ['s2', 's1', 'pivot', 'r1', 'r2']) {
    if ($(`${prefix}-${key}`)) $(`${prefix}-${key}`).textContent = '--';
  }
  const pivotNote = document.querySelector('.pivots-sub');
  if (pivotNote) pivotNote.textContent = `Calculated from completed sessions · Nifty ${data.pivots?.nifty?.date || 'unavailable'} · Bank Nifty ${data.pivots?.banknifty?.date || 'unavailable'}`;

  if (!data.brent && $('pm-brent-val')) $('pm-brent-val').textContent = 'Unavailable';

  // Floor Pivots Sentinel
  if (data.pivots) {
    if (data.pivots.nifty) {
      const np = data.pivots.nifty;
      if ($('pm-nifty-s2')) $('pm-nifty-s2').textContent = (np.s2 || '--').toLocaleString('en-IN');
      if ($('pm-nifty-s1')) $('pm-nifty-s1').textContent = (np.s1 || '--').toLocaleString('en-IN');
      if ($('pm-nifty-pivot')) $('pm-nifty-pivot').textContent = (np.pivot || '--').toLocaleString('en-IN');
      if ($('pm-nifty-r1')) $('pm-nifty-r1').textContent = (np.r1 || '--').toLocaleString('en-IN');
      if ($('pm-nifty-r2')) $('pm-nifty-r2').textContent = (np.r2 || '--').toLocaleString('en-IN');
    }
    if (data.pivots.banknifty) {
      const bp = data.pivots.banknifty;
      if ($('pm-bn-s2')) $('pm-bn-s2').textContent = (bp.s2 || '--').toLocaleString('en-IN');
      if ($('pm-bn-s1')) $('pm-bn-s1').textContent = (bp.s1 || '--').toLocaleString('en-IN');
      if ($('pm-bn-pivot')) $('pm-bn-pivot').textContent = (bp.pivot || '--').toLocaleString('en-IN');
      if ($('pm-bn-r1')) $('pm-bn-r1').textContent = (bp.r1 || '--').toLocaleString('en-IN');
      if ($('pm-bn-r2')) $('pm-bn-r2').textContent = (bp.r2 || '--').toLocaleString('en-IN');
    }
  }

  // 52-Week Range Ruler in Indicated Open (Tipsheet-Inspired)
  const range52 = data.posture ? {
    low_fmt: data.posture.low52_fmt,
    high_fmt: data.posture.high52_fmt,
    pos_pct: data.posture.pos_52w,
    pct_from_high: data.posture.pct_from_high52
  } : null;

  if (range52 && $('pm-nifty-ruler')) {
    $('pm-nifty-ruler').hidden = false;
    if ($('pm-ruler-min')) $('pm-ruler-min').textContent = `52W L: ${range52.low_fmt}`;
    if ($('pm-ruler-max')) $('pm-ruler-max').textContent = `52W H: ${range52.high_fmt}`;
    if ($('pm-ruler-pos')) {
      const ddSign = (range52.pct_from_high || 0) >= 0 ? '+' : '';
      $('pm-ruler-pos').textContent = `${range52.pos_pct}% of band (${ddSign}${range52.pct_from_high}% from peak)`;
    }
    if ($('pm-ruler-dot')) {
      $('pm-ruler-dot').style.left = `${range52.pos_pct}%`;
    }
  } else if ($('pm-nifty-ruler')) {
    $('pm-nifty-ruler').hidden = true;
  }

  // Inline 50/200 DMA indicator in Col 1 & Regime on Pivots Strip
  if (data.posture) {
    const p = data.posture;
    if ($('pm-dma-row')) $('pm-dma-row').hidden = false;
    if ($('pm-dma50-val')) $('pm-dma50-val').textContent = p.dma50_fmt || '--';
    if ($('pm-dma50-chg')) {
      const sign = (p.pct_dma50 || 0) >= 0 ? '+' : '';
      $('pm-dma50-chg').textContent = p.pct_dma50 != null ? `(${sign}${p.pct_dma50}%)` : '';
      $('pm-dma50-chg').className = `dma-pct ${(p.pct_dma50 || 0) >= 0 ? 'up' : 'down'}`;
    }
    if ($('pm-dma200-val')) $('pm-dma200-val').textContent = p.dma200_fmt || '--';
    if ($('pm-dma200-chg')) {
      const sign = (p.pct_dma200 || 0) >= 0 ? '+' : '';
      $('pm-dma200-chg').textContent = p.pct_dma200 != null ? `(${sign}${p.pct_dma200}%)` : '';
      $('pm-dma200-chg').className = `dma-pct ${(p.pct_dma200 || 0) >= 0 ? 'up' : 'down'}`;
    }
    if ($('pm-regime-badge')) {
      $('pm-regime-badge').textContent = p.regime || 'OBSERVED';
      const isBull = p.regime?.includes('UPTREND');
      $('pm-regime-badge').className = `breadth-badge ${isBull ? 'up' : 'down'}`;
    }
  } else {
    if ($('pm-dma-row')) $('pm-dma-row').hidden = true;
    if ($('pm-regime-badge')) $('pm-regime-badge').hidden = true;
  }

  // Inline Sector Breadth in Col 2
  if (data.sector_breadth) {
    const sb = data.sector_breadth;
    if ($('pm-sector-ratio')) $('pm-sector-ratio').textContent = `${sb.advances}/${sb.total} Green`;
    if ($('pm-sector-chips') && sb.sectors) {
      $('pm-sector-chips').innerHTML = sb.sectors.map(s => {
        const isUp = s.pct >= 0;
        const sign = isUp ? '+' : '';
        return `<span class="sector-chip ${isUp ? 'up' : 'down'}" title="${esc(s.name)}: ${sign}${s.pct}%">
          <span class="chip-name">${esc(s.name)}</span>
          <span class="chip-pct">${sign}${s.pct}%</span>
        </span>`;
      }).join('');
    }
  }

  // Desk Takeaway - Structured Executive Highlights
  if ($('pm-takeaway-text')) {
    const np = data.pivots?.nifty;
    const post = data.posture;
    const sb = data.sector_breadth;

    if (np && post) {
      const priceNum = parseFloat(String(data.live_nifty_price || '').replace(/,/g, ''));
      const isAbovePivot = !isNaN(priceNum) && priceNum >= (np.pivot || 0);
      const stanceText = isAbovePivot
        ? `Above Pivot (${(np.pivot || '--').toLocaleString('en-IN')}) · Next Target R1: ${(np.r1 || '--').toLocaleString('en-IN')}`
        : `Below Pivot (${(np.pivot || '--').toLocaleString('en-IN')}) · Next Support S1: ${(np.s1 || '--').toLocaleString('en-IN')}`;

      const dmaSign = (post.pct_dma200 || 0) >= 0 ? '+' : '';
      const isBull = (post.regime || '').includes('UPTREND');

      let breadthDesc = sb?.summary || '--';
      if (sb?.sectors && sb.sectors.length >= 2) {
        const topS = sb.sectors[0];
        const botS = sb.sectors[sb.sectors.length - 1];
        breadthDesc = `${sb.summary} · Top: ${topS.name} (${topS.pct >= 0 ? '+' : ''}${topS.pct}%), Lag: ${botS.name} (${botS.pct >= 0 ? '+' : ''}${botS.pct}%)`;
      }

      $('pm-takeaway-text').innerHTML = `
        <div class="takeaway-chips">
          <div class="takeaway-chip">
            <span class="takeaway-chip-k">PIVOT STANCE</span>
            <span class="takeaway-chip-v"><span class="stance-dot ${isAbovePivot ? 'up' : 'down'}">●</span> ${stanceText}</span>
          </div>
          <div class="takeaway-chip">
            <span class="takeaway-chip-k">MARKET REGIME</span>
            <span class="takeaway-chip-v"><span class="regime-pill ${isBull ? 'up' : 'down'}">${esc(post.regime || 'OBSERVED')}</span> ${dmaSign}${post.pct_dma200}% vs 200-DMA</span>
          </div>
          <div class="takeaway-chip">
            <span class="takeaway-chip-k">SECTOR BREADTH</span>
            <span class="takeaway-chip-v">${esc(breadthDesc)}</span>
          </div>
        </div>
      `;
    } else if (data.trader_take) {
      let cleanTake = data.trader_take
        .replace(/Pivots are calculated references, not confirmed support or resistance\.\s*/gi, '')
        .replace(/Latest available Nifty quote:\s*[\d,.]+\s*\([^)]*\)\.\s*/gi, '')
        .trim();
      $('pm-takeaway-text').textContent = cleanTake || data.trader_take;
    }
  }
}

// Helper to fetch live API with static /data fallback for Cloudflare Pages
async function safeFetch(primaryUrl, fallbackUrl) {
  const isLocal = ['localhost', '127.0.0.1'].includes(window.location.hostname);
  const hasEdgeApi = ['/api/briefing', '/api/market'].includes(primaryUrl);
  const addBust = u => (u && u.endsWith('.json')) ? `${u}?t=${Math.floor(Date.now() / 60000)}` : u;
  const first = (isLocal || hasEdgeApi) ? primaryUrl : addBust(fallbackUrl || primaryUrl);
  const second = (isLocal || hasEdgeApi) ? addBust(fallbackUrl) : primaryUrl;

  const fetchOpt = { cache: 'no-store' };
  try {
    const res = await fetch(first, fetchOpt);
    const ct = res.headers.get('content-type') || '';
    if (res.ok && (ct.includes('json') || first.includes('.json'))) return res;
  } catch (_) {}

  if (second && second !== first) {
    try {
      const fb = await fetch(second, fetchOpt);
      const ct = fb.headers.get('content-type') || '';
      if (fb.ok && (ct.includes('json') || second.includes('.json'))) return fb;
    } catch (_) {}
  }
  return fetch(first, fetchOpt);
}

// Client-side story deduplication & multi-source clustering safeguard
function extractStorySubject(title) {
  const t = String(title || '').trim();
  const tLow = t.toLowerCase();

  const known = [
    'senco gold', 'fino payments', 'pc jeweller', 'tcs', 'infosys', 'hcl tech', 'tech mahindra',
    'wipro', 'hdfc bank', 'icici bank', 'sbi', 'axis bank', 'kotak bank', 'adani', 'reliance',
    'tata motors', 'maruti', 'l&t', 'vedanta', 'tsmc', 'samsung', 'nvidia', 'apple', 'tesla',
    'microsoft', 'google', 'meta', 'amazon', 'zoho', 'swiggy', 'zomato', 'paytm', 'liquidia',
    'everpure', 'accenture', 'ifci', 'gm breweries'
  ];
  for (const k of known) {
    if (new RegExp(`\\b${k}\\b`, 'i').test(tLow)) return k;
  }

  // Ticker pattern e.g. Liquidia (NASDAQ:LQDA)
  const m1 = t.match(/\b([A-Z][a-zA-Z0-9\.\s&'\-]+?)\s*\((?:NASDAQ|NYSE|BSE|NSE|OTCMKTS|LON|TSE):\s*([A-Za-z0-9\.\-]+)\)/i);
  if (m1) {
    const clean = m1[1].toLowerCase().replace(/\b(corp|corporation|inc|incorporated|ltd|limited|co)\b/g, '').trim();
    if (clean.length >= 3) return clean;
  }

  // Executive insider pattern e.g. Liquidia CCO Scott Moomaw sells...
  const m2 = t.match(/^([A-Z][a-zA-Z0-9&'\-]+(?:\s+[A-Z][a-zA-Z0-9&'\-]+){0,2})\s+(?:cmo|cco|clo|ceo|cfo|coo|cto|cro|chief\s+[a-z]+\s+officer|director|general\s+counsel|president|chairman|corp|inc|ltd)\b/i);
  if (m2) {
    const clean = m2[1].toLowerCase().replace(/\b(corp|corporation|inc|incorporated|ltd|limited|co)\b/g, '').trim();
    if (clean.length >= 3 && !['the', 'why', 'what', 'how', 'when', 'today', 'live'].includes(clean)) return clean;
  }

  // Corporate designation e.g. Liquidia Corp general counsel...
  const m3 = t.match(/\b([A-Z][a-zA-Z0-9&'\-]+(?:\s+[A-Z][a-zA-Z0-9&'\-]+){0,2})\s+(?:Corp|Corporation|Inc|Incorporated|Ltd|Limited|Holdings|Technologies|Therapeutics|Pharma|Enterprises|Industries)\b/);
  if (m3) {
    const clean = m3[1].toLowerCase();
    if (clean.length >= 3 && !['the', 'why', 'what', 'how', 'when'].includes(clean)) return clean;
  }

  // Possessive entity e.g. Zoho’s pay freeze
  const m4 = t.match(/^([A-Z][a-zA-Z0-9&'\-]+(?:\s+[A-Z][a-zA-Z0-9&'\-]+){0,1})['’]s\b/);
  if (m4) {
    const clean = m4[1].toLowerCase();
    if (clean.length >= 3 && !['the', 'today', 'india', 'world', 'here'].includes(clean)) return clean;
  }

  return null;
}

function getStoryEventType(title) {
  const t = String(title || '').toLowerCase();
  if (/\b(sells?|sold|disposes?|disposition|buys?|bought|purchased?|acquires?|offloads?)\b.*?\b(stock|shares?|stake|equity)\b|\b(?:cmo|cco|clo|ceo|cfo|coo|director|officer|general counsel)\b.*?\b(sells?|sold|disposes?|disposition|buys?|bought)\b/.test(t)) {
    return 'insider_trade';
  }
  if (/\b(q[1-4]|quarterly|earnings|net profit|revenue|pat|ebitda|financial results?)\b/.test(t)) {
    return 'earnings';
  }
  if (/\b(sc\b|supreme court|high court|sebi|ed\b|cbi|probe|investigation|penalty|fine|directs|orders|litigation|lawsuit)/.test(t)) {
    return 'legal_regulatory';
  }
  if (/\b(secures|bags|wins?|order|contract|pact|deal|mou|acquisition|merger|partners?)\b/.test(t)) {
    return 'deal_contract';
  }
  return null;
}

function deduplicateStories(stories) {
  if (!Array.isArray(stories) || stories.length === 0) return stories;
  const clusters = [];

  for (const story of stories) {
    const sTitle = story.title || '';
    const sSubj = extractStorySubject(sTitle);
    const sEvt = getStoryEventType(sTitle);

    let matched = null;
    for (const c of clusters) {
      const cTitle = c.title || '';
      const cSubj = extractStorySubject(cTitle);
      const cEvt = getStoryEventType(cTitle);

      // Same named company + same action archetype (e.g. routine insider sales)
      if (sSubj && cSubj && sSubj === cSubj) {
        if (sEvt && cEvt && sEvt === cEvt) {
          matched = c;
          break;
        }
        if ((sEvt === 'insider_trade' || cEvt === 'insider_trade') && /\b(sells?|buys?|shares?|stock|stake|dispos\w*)\b/i.test(sTitle + ' ' + cTitle)) {
          matched = c;
          break;
        }
      }

      // High token similarity overlap
      const wordsA = new Set(sTitle.toLowerCase().replace(/[^\w\s]/g, ' ').split(/\s+/).filter(w => w.length > 3));
      const wordsB = new Set(cTitle.toLowerCase().replace(/[^\w\s]/g, ' ').split(/\s+/).filter(w => w.length > 3));
      let inter = 0;
      wordsA.forEach(w => { if (wordsB.has(w)) inter++; });
      const union = new Set([...wordsA, ...wordsB]).size;
      const jaccard = union > 0 ? inter / union : 0;
      if (jaccard >= 0.40) {
        matched = c;
        break;
      }
    }

    if (matched) {
      // Merge sources without duplicating names
      const existingSources = new Set((matched.sources || []).map(src => src.name));
      (story.sources || []).forEach(src => {
        if (!existingSources.has(src.name)) {
          matched.sources = matched.sources || [];
          matched.sources.push(src);
          existingSources.add(src.name);
        }
      });
      // Attach related angle if not already present
      matched.related = matched.related || [];
      if (story.title !== matched.title && !matched.related.some(r => r.title === story.title)) {
        matched.related.push({
          title: story.title,
          url: story.url || (story.sources?.[0]?.url) || '#',
          source: story.sources?.[0]?.name || ''
        });
      }
    } else {
      clusters.push(Object.assign({}, story));
    }
  }

  return clusters;
}

// Load feeds from server or static data
async function load() {
  try {
    const results = await Promise.all([
      safeFetch('/api/briefing', '/data/briefing.json'),
      safeFetch('/api/events', '/data/events.json')
    ]);
    if (results.some(r => !r.ok)) throw new Error('Fetch failed');
    briefing = await results[0].json();
    events = await results[1].json();
    if (briefing && briefing.stories) {
      briefing.stories = deduplicateStories(briefing.stories);
    }
    if (briefing.premarket) {
      premarketData = briefing.premarket;
      renderPremarket(premarketData);
    }
    render();
    updateShortsFilterCounts();
    if (isShortsOpen && !shortsList.length) {
      const freshList = getLatestSortedStories({ unreadOnly: shortsFilterUnreadOnly, region: shortsRegion });
      if (freshList.length > 0) {
        openShorts(0);
      }
    }
  } catch (error) {
    $('notice').hidden = false;
    $('notice').textContent = `Cannot load briefing · ${error?.message || 'check server'}`;
  }
}

// Market ticker loader & renderer
function renderMarketTicker(data) {
  const container = $('ticker-inner');
  if (!container) return;
  const tickers = data?.tickers || [];
  if (!tickers.length) {
    container.innerHTML = '<span class="ticker-loading">Market quotes unavailable</span>';
    return;
  }
  container.innerHTML = tickers.map((t, idx) => {
    const isUp = t.direction === 'up';
    const sign = isUp ? '+' : '';
    const arrow = isUp ? '▲' : '▼';
    const cls = isUp ? 'up' : 'down';
    const divider = idx > 0 ? '<div class="ticker-divider" aria-hidden="true"></div>' : '';
    const r = t.range_52w;
    const rulerHtml = r ? `
      <span class="ticker-ruler-wrap" title="52W Range: ${esc(r.low_fmt)} — ${esc(r.high_fmt)} (${r.pos_pct}% of band · ${r.pct_from_high >= 0 ? '+' : ''}${r.pct_from_high}% from peak)">
        <span class="ticker-ruler-track">
          <span class="ticker-ruler-band"></span>
          <span class="ticker-ruler-dot" style="left: ${r.pos_pct}%;"></span>
        </span>
      </span>` : '';
    return `${divider}
      <div class="ticker-item" title="${r ? `52W Range: ${r.low_fmt} to ${r.high_fmt} (${r.pos_pct}% of band)` : ''}">
        <span class="ticker-name">${esc(t.label)}</span>
        <span class="ticker-val">${esc(t.price)}</span>
        <span class="ticker-pct ${cls}">${arrow} ${sign}${t.change_pct}%</span>
        ${rulerHtml}
      </div>`;
  }).join('');
}

async function loadMarket() {
  try {
    const res = await safeFetch('/api/market', '/data/market.json');
    if (!res.ok) throw new Error('Market fetch failed');
    const data = await res.json();
    renderMarketTicker(data);
  } catch (err) {
    const container = $('ticker-inner');
    if (container && !container.querySelector('.ticker-item')) {
      container.innerHTML = '<span class="ticker-loading">Market quotes temporarily unavailable</span>';
    }
  }
}

// Carousel Controls
$('hero-prev').addEventListener('click', () => {
  prevHeroSlide();
  stopHeroAutoPlay();
});
$('hero-next').addEventListener('click', () => {
  nextHeroSlide();
  stopHeroAutoPlay();
});
$('hero-carousel').addEventListener('mouseenter', stopHeroAutoPlay);
$('hero-carousel').addEventListener('mouseleave', startHeroAutoPlay);

document.addEventListener('click', e => {
  const dot = e.target.closest('.hero-dot-indicator');
  if (dot) {
    heroIndex = Number(dot.dataset.index);
    updateHeroSlide();
    stopHeroAutoPlay();
    return;
  }
  const relBtn = e.target.closest('.related-toggle-btn');
  if (relBtn) {
    const id = relBtn.dataset.toggle;
    const tray = $(`tray-${id}`);
    if (tray) {
      const isHidden = tray.hidden;
      tray.hidden = !isHidden;
      relBtn.setAttribute('aria-expanded', String(isHidden));
    }
    return;
  }
  const catBtn = e.target.closest('.cat-filter-btn');
  if (catBtn) {
    activeCatalystFilter = catBtn.dataset.filter;
    document.querySelectorAll('.cat-filter-btn').forEach(b => {
      b.classList.toggle('active', b === catBtn);
    });
    renderCatalysts();
    return;
  }
});

// Market Movers Filter Button
if ($('movers-filter-btn')) {
  $('movers-filter-btn').addEventListener('click', () => {
    activeMarketMoversOnly = !activeMarketMoversOnly;
    $('movers-filter-btn').classList.toggle('active', activeMarketMoversOnly);
    $('movers-filter-btn').setAttribute('aria-pressed', String(activeMarketMoversOnly));
    render();
  });
}

// Latest First Sort Toggle Button
if ($('latest-sort-btn')) {
  $('latest-sort-btn').classList.toggle('active', activeLatestFirst);
  $('latest-sort-btn').setAttribute('aria-pressed', String(activeLatestFirst));
  $('latest-sort-btn').addEventListener('click', () => {
    activeLatestFirst = !activeLatestFirst;
    save('newsland.sort_latest', activeLatestFirst);
    $('latest-sort-btn').classList.toggle('active', activeLatestFirst);
    $('latest-sort-btn').setAttribute('aria-pressed', String(activeLatestFirst));
    render();
  });
}

// Pre-Market Brief Collapse/Expand
if ($('premarket-toggle')) {
  $('premarket-toggle').addEventListener('click', () => {
    const body = $('premarket-body');
    if (!body) return;
    const isNowCollapsed = !body.hidden;
    setSessionMonitorCollapsed(isNowCollapsed);
    save('newsland.brief_collapsed', isNowCollapsed);
  });
}

// Sector Pills Clicks
document.querySelectorAll('.sector-pill').forEach(btn => {
  btn.addEventListener('click', () => {
    const sector = btn.dataset.sector;
    activeSector = (activeSector === sector && sector !== 'all') ? 'all' : sector;
    document.querySelectorAll('.sector-pill').forEach(b => {
      b.classList.toggle('active', b.dataset.sector === activeSector);
    });
    render();
  });
});
