'use strict';

// DOM selector helper
const $ = id => document.getElementById(id);

// LocalStorage helpers
const read = (key, fallback) => {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
  catch { return fallback; }
};
const save = (key, value) => {
  try { localStorage.setItem(key, JSON.stringify(value)); }
  catch {}
};

// State
const previousVisit = read('newsland.visit', 0);
save('newsland.visit', Date.now());

let horizon = read('newsland.horizon', 'today');
let region = 'All';
let briefing = { stories: [], sources: [] };
let watchlist = read('newsland.watchlist', []);
let feedback = read('newsland.feedback', {});
let readStories = read('newsland.read_stories', {});
let shortsFilterUnreadOnly = true;
let shortsRegion = 'All';

function markStoryAsRead(id) {
  if (!id) return;
  if (!readStories[id]) {
    readStories[id] = Date.now();
    // Prune entries older than 14 days
    const maxAge = Date.now() - 14 * 86400 * 1000;
    for (const k in readStories) {
      if (readStories[k] < maxAge) delete readStories[k];
    }
    save('newsland.read_stories', readStories);
    if (typeof updateShortsFilterCounts === 'function') updateShortsFilterCounts();
  }
}

function isStoryRead(id) {
  return Boolean(id && readStories[id]);
}

function resetReadStories() {
  readStories = {};
  save('newsland.read_stories', readStories);
  if (typeof updateShortsFilterCounts === 'function') updateShortsFilterCounts();
}

let events = [];
let searchQuery = '';
let activeTrendingWord = '';
let activeCatalystFilter = 'all';
let activeMarketMoversOnly = false;
let activeLatestFirst = read('newsland.sort_latest', false);
let activeSector = 'all';
let premarketData = null;

const SECTOR_KEYWORDS = {
  banking: ['bank', 'banking', 'rbi', 'repo', 'hdfc', 'icici', 'sbi', 'axis', 'kotak', 'nbfc', 'loan', 'emi', 'deposit', 'fd', 'fintech', 'fino', 'credit', 'rate hike'],
  it: ['it', 'tech', 'tcs', 'infosys', 'infy', 'wipro', 'hcl', 'accenture', 'software', 'ai', 'chip', 'semiconductor', 'tsmc', 'nasdaq'],
  energy: ['crude', 'oil', 'brent', 'petroleum', 'omc', 'refinery', 'gas', 'reliance', 'ril', 'opec', 'fuel', 'bpcl', 'ioc', 'hpcl'],
  auto: ['auto', 'automotive', 'car', 'vehicle', 'tata motors', 'maruti', 'mahindra', 'bajaj', 'hero', 'ev', 'sales'],
  metals: ['metal', 'metals', 'steel', 'iron', 'copper', 'aluminum', 'mining', 'vedanta', 'tata steel', 'jsw', 'gold', 'silver', 'bullion'],
  earnings: ['earnings', 'quarterly', 'results', 'q1', 'q2', 'q3', 'q4', 'profit', 'revenue', 'pat', 'ebitda', 'dividend', 'buyback', 'margin', 'guidance', 'board meeting'],
  commodities: ['crude', 'oil', 'brent', 'wti', 'natgas', 'natural gas', 'gold', 'silver', 'copper', 'metals', 'opec', 'eia', 'barrel', 'mcx', 'comex', 'energy']
};

function getISTSession() {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    hour: 'numeric',
    minute: 'numeric',
    hour12: false
  }).formatToParts(now);
  const hour = parseInt(parts.find(p => p.type === 'hour').value, 10);
  const minute = parseInt(parts.find(p => p.type === 'minute').value, 10);
  const totalMinutes = hour * 60 + minute;

  const weekday = parts.find(p => p.type === 'weekday').value;
  if (weekday === 'Sat' || weekday === 'Sun') return { id: 'closed', tag: 'MARKET CLOSED · WEEKEND BRIEF', colLabel: 'LATEST NIFTY QUOTE', subPrefix: 'Previous close' };

  if (totalMinutes >= 450 && totalMinutes < 555) {
    return {
      id: 'premarket',
      tag: 'PRE-MARKET DESK BRIEF',
      colLabel: 'LATEST NIFTY QUOTE',
      subPrefix: 'Previous close'
    };
  } else if (totalMinutes >= 555 && totalMinutes < 930) {
    return {
      id: 'live',
      tag: 'SESSION MONITOR · QUOTES MAY BE DELAYED',
      colLabel: 'BENCHMARK PULSE',
      subPrefix: 'Previous close'
    };
  } else if (totalMinutes >= 930 && totalMinutes < 1170) {
    return {
      id: 'postmarket',
      tag: 'POST-MARKET CLOSE & WRAP',
      colLabel: 'SESSION CLOSE',
      subPrefix: 'Final Close · Prev Close'
    };
  } else {
    return {
      id: 'overnight',
      tag: 'OVERNIGHT GLOBAL MONITOR',
      colLabel: 'GLOBAL DRIFT',
      subPrefix: 'Overnight Cues · Next Prep'
    };
  }
}

// Reading settings state
let currentTheme = read('newsland.theme', 'paper');
let currentFont = read('newsland.font', 'serif');
if (currentFont !== 'sans') currentFont = 'serif';
let currentSize = read('newsland.size', 'md');

// Hero Carousel State
let heroStories = [];
let heroIndex = 0;
let heroTimer = null;

// HTML entity and safe link sanitizer
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[c]));
const escapeHtml = esc;

const safeUrl = url => {
  try {
    const u = new URL(url);
    return ['http:', 'https:'].includes(u.protocol) ? esc(u.href) : '#';
  } catch {
    return '#';
  }
};

const ist = { timeZone: 'Asia/Kolkata' };

// Publisher Name Extractor
function getPublisherName(url, fallbackName) {
  try {
    const host = new URL(url).hostname.toLowerCase();
    if (host.includes('economictimes')) return 'Economic Times';
    if (host.includes('business-standard')) return 'Business Standard';
    if (host.includes('ndtvprofit') || host.includes('ndtv')) return 'NDTV Business';
    if (host.includes('thehindu')) return 'The Hindu Business';
    if (host.includes('livemint') || host.includes('mint')) return 'Mint';
    if (host.includes('moneycontrol')) return 'Moneycontrol';
    if (host.includes('cnbc')) return 'CNBC';
    if (host.includes('investing')) return 'Investing.com';
    if (host.includes('bloomberg')) return 'Bloomberg';
    if (host.includes('reuters')) return 'Reuters';
    if (host.includes('sebi')) return 'SEBI';
    if (host.includes('federalreserve')) return 'Federal Reserve';
    if (host.includes('bls.gov')) return 'US BLS';
  } catch (e) {}
  return fallbackName || 'Financial Wire';
}

// Relative Time (e.g. "23 minutes ago", "2 hours ago", "2 days ago")
function timeAgo(publishedSeconds) {
  if (!publishedSeconds) return 'Just now';
  const diffSec = Math.floor(Date.now() / 1000 - publishedSeconds);
  if (diffSec < 60) return 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins} ${mins === 1 ? 'minute' : 'minutes'} ago`;
  const hours = Math.floor(mins / 60);
  if (hours === 1) return '1 hour ago';
  if (hours < 24) return `${hours} hours ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days} days ago`;
  return new Date(publishedSeconds * 1000).toLocaleDateString('en-IN', {
    ...ist, month: 'short', day: 'numeric'
  });
}

function dateText(value) {
  return new Date(value).toLocaleString('en-IN', {
    ...ist, day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'
  });
}
const dayKey = value => new Date(value).toLocaleDateString('en-CA', ist);

function setDates() {
  const now = new Date();
  const dateStr = now.toLocaleDateString('en-IN', {
    ...ist,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });
  if ($('date')) $('date').textContent = `${dateStr} 📅`;
}
setDates();
window.addEventListener('resize', setDates, { passive: true });

// Theme, Font & Size switchers
function applyTheme(theme) {
  currentTheme = theme;
  document.documentElement.setAttribute('data-theme', theme);
  save('newsland.theme', theme);
  document.querySelectorAll('.theme-opt').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.themeVal === theme);
  });
}

function applyFont(font) {
  currentFont = (font === 'sans') ? 'sans' : 'serif';
  document.documentElement.setAttribute('data-font', currentFont);
  save('newsland.font', currentFont);
  if ($('font-serif-btn')) $('font-serif-btn').classList.toggle('active', currentFont === 'serif');
  if ($('font-sans-btn')) $('font-sans-btn').classList.toggle('active', currentFont === 'sans');
}

function applySize(size) {
  currentSize = ['sm', 'md', 'lg'].includes(size) ? size : 'md';
  document.documentElement.setAttribute('data-size', currentSize);
  save('newsland.size', currentSize);
  document.querySelectorAll('.size-opt').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.sizeVal === currentSize);
  });
}

applyTheme(currentTheme);
applyFont(currentFont);
applySize(currentSize);

// Watchlist Matching
function watchMatch(story) {
  const text = story.title.toLowerCase().replace(/[^a-z0-9]/g, '');
  const aliases = {
    'hdfcbank': ['hdfcbank', 'hdfc'],
    'niftyit': ['infosys', 'tcs', 'wipro', 'accenture', 'itservices'],
    'banknifty': ['bank', 'rbi', 'sbi', 'icici', 'hdfc']
  };
  return watchlist.some(term => {
    const key = term.toLowerCase().replace(/[^a-z0-9]/g, '');
    const variants = [term, ...(aliases[key] || [])];
    return variants.some(alias => text.includes(alias.toLowerCase().replace(/[^a-z0-9]/g, '')));
  });
}

// Category Eyebrow Tag Formatter (Matches Mockup)
function getCategoryTag(story) {
  const cat = story.category || '';
  if (cat === 'Energy & geopolitics') return 'COMMODITIES';
  if (cat === 'Monetary policy') return story.region === 'India' ? 'INDIA' : 'GLOBAL MARKETS';
  if (cat === 'Economic data') return 'MARKETS';
  if (cat === 'Earnings') return 'RESULTS';
  if (cat === 'Regulation') return 'REGULATION';
  if (cat === 'Market flows') return 'MARKETS';
  return story.region === 'India' ? 'INDIA' : 'GLOBAL';
}

// Trending Keywords Bar (Mockup default keywords + dynamic top market terms)
const DEFAULT_TRENDS = ['Shares', 'Growth', 'Sensex', 'Nifty', 'Gold', 'Prices', 'Data', 'Fed', 'War', 'Yields', 'Business'];

function renderTrendingKeywords(stories) {
  const terms = DEFAULT_TRENDS;
  $('trending-keywords').innerHTML = terms.map(term => {
    const isActive = activeTrendingWord.toLowerCase() === term.toLowerCase();
    return `<span class="trend-pill ${isActive ? 'active' : ''}" data-word="${esc(term)}">${esc(term)}</span>`;
  }).join('');
}

// Hero Carousel Manager
function updateHeroSlide() {
  if (!heroStories.length || region === 'Events') {
    $('hero-carousel').hidden = true;
    return;
  }
  $('hero-carousel').hidden = false;

  const story = heroStories[heroIndex];
  if (!story) return;

  const catTag = getCategoryTag(story);
  $('hero-cat').textContent = catTag;
  $('hero-time').textContent = timeAgo(story.published);
  $('hero-link').textContent = story.title;
  $('hero-link').href = safeUrl(story.url);

  // Multi-source confirmation badge in hero
  const numSources = story.sources ? story.sources.length : 1;
  if ($('hero-cluster') && $('hero-cluster-dot')) {
    if (numSources > 1) {
      $('hero-cluster').textContent = `● ${numSources} SOURCES`;
      $('hero-cluster').hidden = false;
      $('hero-cluster-dot').hidden = false;
    } else {
      $('hero-cluster').hidden = true;
      $('hero-cluster-dot').hidden = true;
    }
  }

  // Snippet: Contextual "Why It Matters" Market Catalyst
  const snippet = story.why_it_matters || (story.summary && story.summary.trim().length > 20 ? story.summary : story.reason) || 'Key market catalyst driving market liquidity and session volatility.';
  $('hero-snippet').textContent = snippet;

    // Hero Intelligence: Impact assets and confirming publishers
  if ($('hero-intel')) {
    const assets = story.impact_assets?.length ? story.impact_assets.join(' · ') : 'Equities';
    if ($('hero-impact')) $('hero-impact').textContent = assets;
    if ($('hero-sources')) {
      const sourcesMarkup = story.sources?.map(src => `<a class="hero-src-link" href="${safeUrl(src.url)}" target="_blank" rel="noopener noreferrer">${esc(src.name)}</a>`).join(' · ') || '';
      $('hero-sources').innerHTML = sourcesMarkup ? `Coverage: ${sourcesMarkup}` : '';
    }
    $('hero-intel').hidden = false;
  }

  // Hero Impact Chain
  if ($('hero-chain')) {
    if (story.impact_chain) {
      const chain = story.impact_chain;
      const tailwindsHtml = chain.tailwinds?.length
        ? `<span class="chain-group up"><span class="chain-arrow">↗</span> ${chain.tailwinds.map(w => `<button class="company-tag" data-symbol="${esc(w)}" title="View ${esc(w)} X-Ray">${esc(w)}</button>`).join(', ')}</span>`
        : '';
      const headwindsHtml = chain.headwinds?.length
        ? `<span class="chain-group down"><span class="chain-arrow">↘</span> ${chain.headwinds.map(h => `<button class="company-tag" data-symbol="${esc(h)}" title="View ${esc(h)} X-Ray">${esc(h)}</button>`).join(', ')}</span>`
        : '';
      const sep = (tailwindsHtml && headwindsHtml) ? '<span class="chain-sep">·</span>' : '';
      $('hero-chain').innerHTML = `
        <span class="chain-catalyst">${esc(chain.catalyst)}:</span>
        ${tailwindsHtml}
        ${sep}
        ${headwindsHtml}
      `;
      $('hero-chain').hidden = false;
    } else {
      $('hero-chain').hidden = true;
    }
  }

  // Hero Named Company Entities
  if ($('hero-companies')) {
    if (story.companies && story.companies.length) {
      $('hero-companies').innerHTML = `
        <span class="companies-label">Companies:</span>
        ${story.companies.map(c => `<button class="company-tag" data-symbol="${esc(c.symbol || c.name)}" title="Inspect ${esc(c.name)} Financial X-Ray">↗ ${esc(c.name)}</button>`).join(' · ')}
      `;
      $('hero-companies').hidden = false;
    } else {
      $('hero-companies').hidden = true;
    }
  }

  // Typographic counter: 1 / 5
  if ($('hero-counter')) {
    $('hero-counter').textContent = `${heroIndex + 1} / ${heroStories.length}`;
  }
}

function nextHeroSlide() {
  if (!heroStories.length) return;
  heroIndex = (heroIndex + 1) % heroStories.length;
  updateHeroSlide();
}

function prevHeroSlide() {
  if (!heroStories.length) return;
  heroIndex = (heroIndex - 1 + heroStories.length) % heroStories.length;
  updateHeroSlide();
}

function startHeroAutoPlay() {
  stopHeroAutoPlay();
  if (heroStories.length > 1) heroTimer = setInterval(nextHeroSlide, 8000);
}

function stopHeroAutoPlay() {
  if (heroTimer) clearInterval(heroTimer);
}

// Render Feed Cards with Multi-Source Clustering & Asset Impact
function cardHTML(s) {
  const catTag = getCategoryTag(s);
  const isUseful = feedback[s.id] === 'useful';
  const tier = viewTier(s);
  const tierLabel = tier === 'Must know' ? 'DRIVER' : tier === 'Watch' ? 'WATCH' : 'MORE';
  const sources = s.sources || [];
  const numSources = sources.length;
  const isMultiSource = numSources > 1;

  // Distilled Snippet / Why It Matters
  const snippet = s.why_it_matters || s.summary || s.reason || '';

  // Asset impact row
  const impactRow = s.impact_assets && s.impact_assets.length
    ? `<div class="card-impact-row"><span class="impact-label">Impact:</span> ${s.impact_assets.map(a => `<span class="impact-val">${esc(a)}</span>`).join(' · ')}</div>`
    : '';

  // Impact Chain transmission row
  let impactChainRow = '';
  if (s.impact_chain) {
    const chain = s.impact_chain;
    const tailwindsHtml = chain.tailwinds?.length
      ? `<span class="chain-group up"><span class="chain-arrow">↗</span> ${chain.tailwinds.map(w => `<button class="company-tag" data-symbol="${esc(w)}" title="View ${esc(w)} X-Ray">${esc(w)}</button>`).join(', ')}</span>`
      : '';
    const headwindsHtml = chain.headwinds?.length
      ? `<span class="chain-group down"><span class="chain-arrow">↘</span> ${chain.headwinds.map(h => `<button class="company-tag" data-symbol="${esc(h)}" title="View ${esc(h)} X-Ray">${esc(h)}</button>`).join(', ')}</span>`
      : '';
    const sep = (tailwindsHtml && headwindsHtml) ? '<span class="chain-sep">·</span>' : '';
    impactChainRow = `
    <div class="card-impact-chain">
      <span class="chain-catalyst">${esc(chain.catalyst)}:</span>
      ${tailwindsHtml}
      ${sep}
      ${headwindsHtml}
    </div>`;
  }

  // Named Company Entities row
  let companiesRow = '';
  if (s.companies && s.companies.length) {
    const existingPills = new Set([
      ...(s.impact_chain?.tailwinds || []),
      ...(s.impact_chain?.headwinds || [])
    ].map(x => x.toLowerCase()));
    const unshown = s.companies.filter(c => !existingPills.has(c.name.toLowerCase()) && !existingPills.has(c.symbol.toLowerCase()));
    if (unshown.length) {
      companiesRow = `
      <div class="card-companies-row">
        <span class="companies-label">Entities:</span>
        ${unshown.map(c => `<button class="company-tag" data-symbol="${esc(c.symbol || c.name)}" title="Inspect ${esc(c.name)} Financial X-Ray">↗ ${esc(c.name)}</button>`).join(' · ')}
      </div>`;
    }
  }

  // Sources bar: cluster of publications or single publisher
  let sourcesBar = '';
  if (isMultiSource) {
    sourcesBar = `
    <div class="card-source-cluster">
      <span class="cluster-sources">${sources.map(src => `<a class="source-link" href="${safeUrl(src.url)}" target="_blank" rel="noopener noreferrer">${esc(src.name)}</a>`).join('<span class="source-sep">·</span>')}</span>
      ${s.related?.length ? `<button class="related-toggle-btn" data-toggle="${esc(s.id)}">+${s.related.length} related ▾</button>` : ''}
    </div>`;
  } else {
    const publisher = getPublisherName(s.url, sources[0]?.name);
    sourcesBar = `<span class="card-source">${esc(publisher)}</span>`;
  }

  // Related reporting drawer
  const relatedTray = s.related && s.related.length
    ? `<div class="related-tray" id="tray-${esc(s.id)}" hidden>
        ${s.related.map(r => `
          <div class="related-row">
            <a class="related-link" href="${safeUrl(r.url)}" target="_blank" rel="noopener noreferrer">${esc(r.title)}</a>
            <span class="related-src">${esc(r.source)}</span>
          </div>
        `).join('')}
      </div>`
    : '';

  return `
  <article class="feed-card" data-story-id="${esc(s.id)}">
    <div class="card-eyebrow">
      <span class="card-tag">${esc(catTag)}</span>
      <span class="card-tier tier-${tier === 'Must know' ? 'driver' : tier.toLowerCase()}">${tierLabel}</span>
      ${isMultiSource ? `<span class="card-cluster-badge">● ${numSources} SOURCES</span>` : ''}
      <span class="card-dot">·</span>
      <span class="card-time">${timeAgo(s.published)}</span>
    </div>
    <div class="card-title-row">
      <a class="card-title" href="${safeUrl(s.url)}" target="_blank" rel="noopener noreferrer">
        ${esc(s.title)}
      </a>
      <span class="card-chevron" aria-hidden="true">›</span>
    </div>
    ${snippet ? `<p class="card-snippet">${esc(snippet)}</p>` : ''}
    ${impactRow}
    ${impactChainRow}
    ${companiesRow}
    <div class="card-source-bar">
      ${sourcesBar}
      <div class="card-actions">
        <button class="card-btn ${isUseful ? 'is-useful' : ''}" data-feedback="useful" data-id="${esc(s.id)}" aria-pressed="${isUseful}" title="Give this headline a small ranking boost">${isUseful ? 'Useful to me ✓' : 'Useful to me'}</button>
        <button class="card-btn" data-feedback="hide" data-id="${esc(s.id)}" title="Hide this headline. Restore hidden stories in Settings.">Hide story</button>
      </div>
    </div>
    ${relatedTray}
  </article>`;
}

function viewScore(story) {
  let score = Number(story.score) || 0;
  // If story has no market signal at all and is from a single source, do not artificially boost it into a false catalyst
  if (score <= 0 && (!story.sources || story.sources.length <= 1)) return 0;

  const ageHours = story.published ? (Date.now() / 1000 - story.published) / 3600 : 999;

  // Intraday freshness velocity curve: boost breaking high-signal news within today's session
  if (horizon === 'today') {
    if (ageHours < 1) score += 4.0;       // Breaking in last hour
    else if (ageHours < 2) score += 2.5;  // Fresh catalyst
    else if (ageHours < 4) score += 1.0;  // Recent session catalyst
    else if (ageHours < 8) score += 0.0;  // Earlier today
    else if (ageHours < 16) score -= 3.0; // Older overnight news
    else if (ageHours < 24) score -= 5.0; // Previous session
    else score -= 8.0;                    // Multi-day old
  } else if (horizon === 'week') {
    if (ageHours > 72) score -= 1;
  }

  if (feedback[story.id] === 'useful') score += 1;
  if (watchMatch(story)) score += 2;
  if ((story.sources?.length || 0) > 1) score += Math.min(2, story.sources.length - 1);
  return score;
}

function viewTier(story) {
  let score = viewScore(story);
  if (story.tier !== 'Must know' && !watchMatch(story)) score = Math.min(score, 5);
  return score >= 6 ? 'Must know' : score >= 3 ? 'Watch' : 'More';
}

function fillColumns(prefix, stories, numCols) {
  const buckets = Array.from({ length: 3 }, () => []);
  stories.forEach((story, index) => buckets[index % numCols].push(story));
  buckets.forEach((bucket, index) => {
    const target = $(`${prefix}${index}`);
    if (target) target.innerHTML = bucket.map(cardHTML).join('');
  });
}

// Filtering, region and clustering are decided by the engine (rules.json); the page only reads them.
function isIrrelevantClient(s) {
  return !s || !s.title || s.tier === 'Exclude' || s.category === 'Irrelevant';
}

function isGlobalStoryClient(s) {
  return s?.region === 'Global';
}

function isNearDuplicateStory(s1, s2) {
  if (!s1 || !s2) return false;
  return (s1.id && s1.id === s2.id) || (s1.title || '').toLowerCase() === (s2.title || '').toLowerCase();
}

// Main Render Function
function render() {
  const isMonday = new Date().toLocaleDateString('en-US', { ...ist, weekday: 'short' }) === 'Mon';
  let cutoff = Date.now() / 1000 - (horizon === 'week' ? 7 : isMonday ? 3 : 1) * 86400;

  let base = briefing.stories.filter(s =>
    s.published &&
    s.published >= cutoff &&
    feedback[s.id] !== 'hide' &&
    !isIrrelevantClient(s) &&
    (!$('new-only').checked || (s.published * 1000 > previousVisit))
  );

  // Fallback to 48h window if today's 24h slice is too sparse (e.g. delayed upstream collector)
  if (horizon !== 'week' && !$('new-only').checked && base.length < 12) {
    cutoff = Date.now() / 1000 - 2 * 86400;
    base = briefing.stories.filter(s =>
      s.published &&
      s.published >= cutoff &&
      feedback[s.id] !== 'hide' &&
      !isIrrelevantClient(s)
    );
  }

  // Watchlist filter
  if ($('watch-only').checked) {
    base = base.filter(s =>
      watchMatch(s) || s.matched.some(m => ['Monetary policy', 'Economic data', 'Energy & geopolitics', 'Regulation'].includes(m))
    );
  }

  // Active trending keyword filter
  if (activeTrendingWord) {
    const tw = activeTrendingWord.toLowerCase();
    base = base.filter(s => s.title.toLowerCase().includes(tw) || (s.category && s.category.toLowerCase().includes(tw)));
  }

  // Live search filter
  if (searchQuery.trim()) {
    const q = searchQuery.toLowerCase().trim();
    base = base.filter(s =>
      s.title.toLowerCase().includes(q) ||
      (s.category && s.category.toLowerCase().includes(q)) ||
      (s.reason && s.reason.toLowerCase().includes(q)) ||
      (s.sources && s.sources.some(src => src.name.toLowerCase().includes(q)))
    );
  }

  // Sector filter
  if (activeSector !== 'all') {
    const kws = SECTOR_KEYWORDS[activeSector] || [];
    base = base.filter(s => {
      const titleLower = s.title.toLowerCase();
      const catLower = (s.category || '').toLowerCase();
      const assets = (s.impact_assets || []).map(a => a.toLowerCase());
      return kws.some(kw => titleLower.includes(kw) || catLower.includes(kw) || assets.includes(kw));
    });
  }

  // High-conviction Market Movers only filter
  if (activeMarketMoversOnly) {
    base = base.filter(s => {
      const score = viewScore(s);
      const clusterCount = s.sources?.length || 1;
      const isDriverCat = ['Monetary policy', 'Energy & geopolitics', 'Economic data', 'Regulation'].includes(s.category);
      return score >= 6 || (clusterCount >= 2 && score >= 4) || (isDriverCat && score >= 5);
    });
  }

  let filtered = base;
  if (region === 'Global') filtered = base.filter(s => s.region === 'Global' || isGlobalStoryClient(s));
  else if (region === 'India') filtered = base.filter(s => s.region === 'India' && !isGlobalStoryClient(s));

  // Render trending keywords list
  renderTrendingKeywords(filtered);

  const FRONT_PAGE_LIMIT = 18; // 6 balanced rows of 3 columns
  let primaryStories = [];
  let lowerStories = [];
  let fallbackUsed = false;

  // Strict Curation: prioritize actionable market movers and exclude 0-signal filler
  const highSignalCandidates = filtered.filter(s => viewTier(s) !== 'More');
  const pool = highSignalCandidates.length >= 6 ? [...highSignalCandidates] : [...filtered];

  // Sort pool: Latest First if toggled, otherwise Top Impact Score
  if (activeLatestFirst) {
    pool.sort((a, b) => {
      const timeA = Number(a.published) || 0;
      const timeB = Number(b.published) || 0;
      if (timeB !== timeA) return timeB - timeA;
      return (viewScore(b) - viewScore(a));
    });
  } else {
    pool.sort((a, b) => {
      return (viewScore(b) - viewScore(a)) || ((b.published || 0) - (a.published || 0));
    });
  }

  // Deduplicate pool so redundant coverage does not fill multiple cards
  const dedupedPool = [];
  for (const s of pool) {
    if (!dedupedPool.some(existing => isNearDuplicateStory(s, existing))) {
      dedupedPool.push(s);
    }
  }

  // Primary front-page grid is strictly capped at FRONT_PAGE_LIMIT
  primaryStories = dedupedPool.slice(0, FRONT_PAGE_LIMIT);
  lowerStories = dedupedPool.slice(FRONT_PAGE_LIMIT);
  if (!highSignalCandidates.length) fallbackUsed = true;

  // Hero Carousel: Prioritize breaking, high-impact market drivers
  function heroRank(s) {
    const base = viewScore(s);
    const ageHours = s.published ? (Date.now() / 1000 - s.published) / 3600 : 999;
    let recencyBoost = 0;
    if (ageHours < 1) recencyBoost = 6;       // Just broke in last hour
    else if (ageHours < 3) recencyBoost = 4;  // Breaking in last 3 hours
    else if (ageHours < 6) recencyBoost = 2;  // Active intraday catalyst
    else if (ageHours < 10) recencyBoost = 0; // Earlier today
    else if (ageHours > 12) recencyBoost = -5;// Older overnight news
    return base + recencyBoost;
  }

  const mustKnow = filtered.filter(s => viewTier(s) === 'Must know');
  const sortedHeroCandidates = activeLatestFirst
    ? [...filtered].sort((a, b) => (Number(b.published) || 0) - (Number(a.published) || 0))
    : [...mustKnow].sort((a, b) => (heroRank(b) - heroRank(a)) || ((b.published || 0) - (a.published || 0)));

  // Deduplicate hero slides from each other
  heroStories = [];
  for (const c of sortedHeroCandidates) {
    if (!heroStories.some(h => isNearDuplicateStory(c, h))) {
      heroStories.push(c);
      if (heroStories.length >= 3) break;
    }
  }

  if (heroStories.length) {
    if (heroIndex >= heroStories.length) heroIndex = 0;
    updateHeroSlide();
    const singleLead = heroStories.length < 2;
    $('hero-prev').hidden = singleLead;
    $('hero-next').hidden = singleLead;
    $('hero-counter').hidden = singleLead;
    startHeroAutoPlay();
  } else {
    $('hero-carousel').hidden = true;
  }

  // Main grid: Exclude items featured in hero carousel OR near-duplicates of hero stories
  const heroIds = new Set(heroStories.map(s => s.id));
  const gridStories = primaryStories.filter(s => !heroIds.has(s.id) && !heroStories.some(h => isNearDuplicateStory(s, h)));

  const width = window.innerWidth;
  const numCols = width <= 680 ? 1 : width <= 960 ? 2 : 3;
  fillColumns('col-', gridStories, numCols);
  fillColumns('more-col-', lowerStories, numCols);
  $('more-details').hidden = lowerStories.length === 0;
  $('more-label').textContent = `More headlines · ${lowerStories.length}`;

  const hasFilter = Boolean(searchQuery.trim() || activeTrendingWord || activeMarketMoversOnly || (activeSector !== 'all') || $('watch-only').checked || $('new-only').checked);

  if (activeSector !== 'all') {
    $('ranking-note').hidden = false;
    $('ranking-note').textContent = `Sector: ${activeSector.toUpperCase()} (${filtered.length} headlines matched)`;
  } else if (activeMarketMoversOnly) {
    $('ranking-note').hidden = false;
    $('ranking-note').textContent = `⚡ High-conviction market movers (${filtered.length} headlines matched)`;
  } else {
    $('ranking-note').hidden = hasFilter || filtered.length === 0;
    $('ranking-note').textContent = fallbackUsed
      ? `Showing ${primaryStories.length} curated headlines for today's session.`
      : `${primaryStories.length} market-moving catalysts · ${lowerStories.length} additional headlines in More`;
  }

  $('empty-feed').hidden = primaryStories.length > 0 || lowerStories.length > 0;

  // View switching: Feed vs Catalysts & Pre-Market Brief
  $('briefing').hidden = region === 'Events';
  $('hero-carousel').hidden = region === 'Events' || !heroStories.length;
  $('calendar-view').hidden = region !== 'Events';
  if ($('premarket-brief')) {
    $('premarket-brief').hidden = region === 'Events' || !premarketData;
  }

  // Update Catalysts tab badge for today's market catalysts
  const todayCount = events.filter(e => e.verified && dayKey(e.at) === dayKey(Date.now())).length;
  const catalystsTab = document.querySelector('.tab-btn[data-region="Events"]');
  if (catalystsTab) {
    catalystsTab.innerHTML = todayCount > 0
      ? `Catalysts <span class="tab-badge">${todayCount}</span>`
      : 'Catalysts';
  }

  // Watchlist badge count
  if ($('watch-count')) $('watch-count').textContent = watchlist.length ? watchlist.length : '0';
  $('reset-feedback').hidden = !Object.values(feedback).includes('hide');

  // Source health
  const failures = briefing.sources.filter(s => s.status !== 'ok');
  $('health').textContent = `${briefing.sources.length - failures.length}/${briefing.sources.length}`;
  $('notice').hidden = failures.length === 0;
  $('notice').innerHTML = failures.length === 0
    ? ''
    : `<span class="notice-dot">●</span> ${failures.length} ${failures.length === 1 ? 'source is' : 'sources are'} unavailable · briefing may be incomplete`;

  $('source-list').innerHTML = briefing.sources.map(s => `
    <div class="source-row">
      <a href="${safeUrl(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.name)}</a>
      <span class="${s.status === 'ok' ? 'source-ok' : 'source-err'}">
        ${s.status === 'ok' ? `${s.count} items` : 'Unavailable'}
      </span>
      <span class="source-time">
        ${s.status === 'ok' ? `Checked ${dateText(s.checked)}` : esc(s.error)}
      </span>
    </div>
  `).join('');

  // Catalysts / Events view rendering
  renderCatalysts();
}
