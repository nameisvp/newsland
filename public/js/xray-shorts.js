'use strict';

// Helper to render TradingView candlestick chart
function renderTradingViewChart(symbolOrName) {
  const container = $('xray-chart-container');
  if (!container) return;
  const rawSym = String(symbolOrName || '').toUpperCase().trim();
  const cleanTicker = rawSym.replace(/\.NS$/, '').replace(/\.BO$/, '').trim();
  if (!cleanTicker) {
    container.innerHTML = '<div class="xray-chart-placeholder">Chart unavailable for this asset</div>';
    return;
  }
  const isDark = document.documentElement.getAttribute('data-theme') === 'slate' ||
                 document.documentElement.getAttribute('data-theme') === 'night';
  const tvTheme = isDark ? 'dark' : 'light';
  if ($('xray-chart-symbol-badge')) {
    $('xray-chart-symbol-badge').textContent = `BSE / NSE · ${cleanTicker} · Daily`;
  }
  const tvUrl = `https://s.tradingview.com/widgetembed/?frameElementId=tradingview_xray&symbol=BSE:${encodeURIComponent(cleanTicker)}&interval=D&hidesidetoolbar=1&symboledit=0&saveimage=0&toolbarbg=f1f3f6&theme=${tvTheme}&style=1&timezone=Asia%2FKolkata&locale=en`;
  container.innerHTML = `<iframe id="tradingview-xray-iframe" src="${tvUrl}" style="width: 100%; height: 100%; border: none;" allowtransparency="true" scrolling="no"></iframe>`;
}

// Company Financial X-Ray Flyout Logic
async function openCompanyXRay(symbolOrName) {
  if (!symbolOrName) return;
  const modal = $('company-modal');
  if (!modal) return;

  modal.hidden = false;
  $('xray-name').textContent = symbolOrName;
  $('xray-symbol').textContent = 'Fetching quote…';
  $('xray-sector').textContent = '—';
  $('xray-price').textContent = 'Loading…';
  $('xray-chg').textContent = '';
  $('xray-chg').className = 'xray-chg';
  $('xray-52l').textContent = '—';
  $('xray-52h').textContent = '—';
  $('xray-mcap').textContent = '—';
  $('xray-pe').textContent = '—';
  $('xray-prev').textContent = '—';
  $('xray-sector-tag').textContent = '—';
  $('xray-stories-list').innerHTML = '<div class="xray-loading-text">Loading company coverage & stats…</div>';

  // Embed TradingView interactive chart
  renderTradingViewChart(symbolOrName);

  try {
    const cleanSym = String(symbolOrName || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const res = await safeFetch(`/api/company?q=${encodeURIComponent(symbolOrName)}`, `/data/companies/${cleanSym}.json`);
    if (!res.ok) throw new Error('Failed to retrieve company data');
    const data = await res.json();
    currentXRayData = data;

    $('xray-name').textContent = data.name || symbolOrName;
    $('xray-symbol').textContent = data.symbol || symbolOrName;
    $('xray-sector').textContent = data.sector || 'Equities';
    $('xray-sector-tag').textContent = data.sector || 'Equities';
    if (data.symbol && data.symbol !== symbolOrName) {
      renderTradingViewChart(data.symbol);
    }

    $('xray-price').textContent = data.price || '--';
    if (data.change_pct !== undefined) {
      const isUp = data.direction === 'up';
      const sign = isUp ? '+' : '';
      $('xray-chg').textContent = `${sign}${data.change} (${sign}${data.change_pct}%)`;
      $('xray-chg').className = `xray-chg ${isUp ? 'up' : 'down'}`;
    }

    $('xray-prev').textContent = data.prev_close || '--';
    $('xray-52l').textContent = data.low_52w || '--';
    $('xray-52h').textContent = data.high_52w || '--';
    $('xray-mcap').textContent = data.market_cap_cr || '--';
    $('xray-pe').textContent = data.pe_ratio ? `${data.pe_ratio}x` : 'N/A';

    // Position 52W range needle
    const needle = $('xray-range-needle');
    if (needle && data.price_raw && data.low_52w_raw && data.high_52w_raw) {
      const range = data.high_52w_raw - data.low_52w_raw;
      if (range > 0) {
        let pct = ((data.price_raw - data.low_52w_raw) / range) * 100;
        pct = Math.max(2, Math.min(98, pct));
        needle.style.left = `${pct}%`;
      }
    }

    // Render matching stories from Newsland coverage
    const stories = data.stories || [];
    $('xray-news-count').textContent = `${stories.length} ${stories.length === 1 ? 'cluster' : 'clusters'}`;
    if (stories.length) {
      $('xray-stories-list').innerHTML = stories.map(st => `
        <div class="xray-story-row">
          <a class="xray-story-link" href="${safeUrl(st.url)}" target="_blank" rel="noopener noreferrer">${esc(st.title)}</a>
          <div class="xray-story-meta">
            <span>${esc(st.category || 'News')}</span>
            <span>·</span>
            <span>${timeAgo(st.published)}</span>
            ${st.sources?.length ? `<span>·</span><span>${esc(st.sources[0].name)}</span>` : ''}
          </div>
        </div>
      `).join('');
    } else {
      $('xray-stories-list').innerHTML = '<div class="xray-loading-text">No direct company coverage clusters in today\'s active briefing.</div>';
    }

  } catch (err) {
    $('xray-price').textContent = '--';
    $('xray-stories-list').innerHTML = `<div class="xray-loading-text">Could not load company details: ${esc(err.message)}</div>`;
  }
}

// Close company drawer
if ($('close-company-drawer')) {
  $('close-company-drawer').addEventListener('click', () => {
    if ($('company-modal')) $('company-modal').hidden = true;
  });
}
if ($('company-backdrop')) {
  $('company-backdrop').addEventListener('click', () => {
    if ($('company-modal')) $('company-modal').hidden = true;
  });
}

// Copy Company X-Ray Snapshot Memo
if ($('copy-xray-memo-btn')) {
  $('copy-xray-memo-btn').addEventListener('click', async () => {
    if (!currentXRayData) return;
    const d = currentXRayData;
    const sign = (d.change_pct || 0) >= 0 ? '+' : '';
    let memo = `📊 *${d.name} (${d.symbol})* | Financial & Catalyst X-Ray\n`;
    memo += `• Live Quote: ${d.price} (${sign}${d.change} · ${sign}${d.change_pct}%)\n`;
    memo += `• 52W Envelope: Low ${d.low_52w} – High ${d.high_52w}\n`;
    memo += `• Valuation: Market Cap ${d.market_cap_cr} | P/E: ${d.pe_ratio ? d.pe_ratio + 'x' : 'N/A'}\n`;
    memo += `• Sector: ${d.sector}\n`;
    if (d.stories && d.stories.length) {
      memo += `• Active Catalysts:\n`;
      d.stories.slice(0, 3).forEach((s, idx) => {
        memo += `  ${idx + 1}. ${s.title}\n`;
      });
    }
    memo += `\nTrack institutional catalysts zero noise: https://newsland.in`;
    try {
      await navigator.clipboard.writeText(memo);
      const btn = $('copy-xray-memo-btn');
      const orig = btn.textContent;
      btn.textContent = 'Copied ✓';
      setTimeout(() => { btn.textContent = orig; }, 2000);
    } catch (_) {}
  });
}

// Global click delegation for .company-tag
document.addEventListener('click', e => {
  const companyBtn = e.target.closest('.company-tag');
  if (companyBtn) {
    e.preventDefault();
    e.stopPropagation();
    const sym = companyBtn.dataset.symbol;
    if (sym) openCompanyXRay(sym);
    return;
  }
});

// Restore hidden stories
$('reset-feedback').addEventListener('click', () => {
  for (const id of Object.keys(feedback)) {
    if (feedback[id] === 'hide') delete feedback[id];
  }
  save('newsland.feedback', feedback);
  render();
});

// Keyboard shortcuts: '/' focuses search, 'Escape' closes drawer/modals
document.addEventListener('keydown', e => {
  if (e.key === '/' && document.activeElement !== $('search-input') && document.activeElement !== $('watch-input')) {
    e.preventDefault();
    $('search-input').focus();
  }
  if (e.key === 'Escape') {
    if (document.activeElement === $('search-input')) {
      if ($('search-input').value) {
        $('search-input').value = '';
        searchQuery = '';
        $('search-clear').hidden = true;
        render();
      }
      $('search-input').blur();
      return;
    }
    if (isShortsOpen) {
      closeShorts();
      return;
    }
    $('drawer-modal').hidden = true;
    $('source-modal').hidden = true;
    if ($('company-modal')) $('company-modal').hidden = true;
  }
  if (isShortsOpen) {
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      nextShort();
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      prevShort();
    }
  }
});

/* ========================================================
   9. MOBILE INSTAGRAM-STYLE SHORT NEWS STORIES (SHORTS)
   ======================================================== */

let shortsList = [];
let shortsActiveIndex = 0;
let isShortsOpen = false;
let isTransitioning = false;

function getLatestSortedStories(options = {}) {
  const unreadOnly = options.unreadOnly ?? shortsFilterUnreadOnly;
  const targetRegion = options.region ?? shortsRegion;

  const isMonday = new Date().toLocaleDateString('en-US', { ...ist, weekday: 'short' }) === 'Mon';
  const cutoff = Date.now() / 1000 - (horizon === 'week' ? 7 : isMonday ? 3 : 1) * 86400;

  let base = (briefing.stories || []).filter(s => {
    // 1. Hide filter
    if (feedback[s.id] === 'hide') return false;

    // 2. Irrelevant & non-financial filter
    if (isIrrelevantClient(s)) return false;

    // 3. Unread filter
    if (unreadOnly && isStoryRead(s.id)) return false;

    // 4. Time cutoff (keep stories within horizon, but retain if published timestamp is slightly recent or unset)
    if (s.published && s.published < cutoff) return false;

    return true;
  });

  // If sector is selected
  if (activeSector !== 'all') {
    const kws = SECTOR_KEYWORDS[activeSector] || [];
    base = base.filter(s => {
      const titleLower = s.title.toLowerCase();
      const catLower = (s.category || '').toLowerCase();
      const assets = (s.impact_assets || []).map(a => a.toLowerCase());
      return kws.some(kw => titleLower.includes(kw) || catLower.includes(kw) || assets.includes(kw));
    });
  }

  // If region is selected
  if (targetRegion === 'Global') base = base.filter(s => s.region === 'Global' || isGlobalStoryClient(s));
  else if (targetRegion === 'India') base = base.filter(s => s.region === 'India' && !isGlobalStoryClient(s));

  // Strict sorting: latest news first
  base.sort((a, b) => {
    const timeA = Number(a.published) || 0;
    const timeB = Number(b.published) || 0;
    if (timeB !== timeA) return timeB - timeA;
    return (viewScore(b) || 0) - (viewScore(a) || 0);
  });

  // Deduplicate near-redundant headlines
  const deduped = [];
  for (const s of base) {
    if (!deduped.some(existing => isNearDuplicateStory(s, existing))) {
      deduped.push(s);
    }
  }

  return deduped;
}

function updateShortsFilterCounts() {
  const unreadStories = getLatestSortedStories({ unreadOnly: true, region: shortsRegion });
  const count = unreadStories.length;
  const label = $('shorts-unread-label');
  if (label) {
    label.textContent = shortsFilterUnreadOnly ? `Unread (${count})` : 'All Stories';
  }
  const unreadBtn = $('shorts-filter-unread-btn');
  if (unreadBtn) {
    unreadBtn.classList.toggle('active', shortsFilterUnreadOnly);
    unreadBtn.title = shortsFilterUnreadOnly ? `Showing unread stories only (${count} available). Tap to show all.` : 'Showing all stories. Tap to filter unread only.';
  }
}

// Generate Card HTML adhering 100% to Newsland's Exact Broadsheet Page Styling
function generateShortCardHTML(s) {
  if (!s) return '';
  return cardHTML(s);
}

// Render Instagram-Style Progress Bar Segments
function renderShortProgressBar(index, total) {
  const pBar = $('shorts-progress-bar');
  if (!pBar) return;
  if (total <= 0) {
    pBar.innerHTML = '';
    return;
  }
  const maxVisibleSegments = 20;
  let segmentsHtml = '';

  if (total <= maxVisibleSegments) {
    for (let i = 0; i < total; i++) {
      const status = i < index ? 'completed' : i === index ? 'active' : '';
      segmentsHtml += `<div class="short-prog-seg ${status}"><span class="short-prog-fill"></span></div>`;
    }
  } else {
    const half = Math.floor(maxVisibleSegments / 2);
    let start = Math.max(0, Math.min(index - half, total - maxVisibleSegments));
    let end = start + maxVisibleSegments;
    for (let i = start; i < end; i++) {
      const status = i < index ? 'completed' : i === index ? 'active' : '';
      segmentsHtml += `<div class="short-prog-seg ${status}"><span class="short-prog-fill"></span></div>`;
    }
  }
  pBar.innerHTML = segmentsHtml;
}

// Update Footer Buttons & Header Counter
function updateShortsUI(index) {
  const total = shortsList.length;
  if (!total) {
    $('short-counter').textContent = 'Caught Up';
    const prevBtn = $('short-prev-btn');
    const nextBtn = $('short-next-btn');
    if (prevBtn) { prevBtn.disabled = true; prevBtn.style.opacity = '0.35'; }
    if (nextBtn) { nextBtn.disabled = true; nextBtn.style.opacity = '0.35'; }
    const readBtn = $('short-read-btn');
    if (readBtn) { readBtn.removeAttribute('href'); readBtn.style.pointerEvents = 'none'; }
    return;
  }

  const s = shortsList[index];
  if (!s) return;

  const modeTag = shortsFilterUnreadOnly ? ' unread' : '';
  $('short-counter').textContent = `${index + 1} / ${total}${modeTag}`;

  const readBtn = $('short-read-btn');
  if (readBtn) {
    readBtn.href = safeUrl(s.url);
    readBtn.style.pointerEvents = 'auto';
    readBtn.onclick = () => markStoryAsRead(s.id);
  }

  const usefulBtn = $('short-useful-btn');
  if (usefulBtn) {
    const isUseful = feedback[s.id] === 'useful';
    usefulBtn.classList.toggle('is-useful', isUseful);
    const icon = $('short-useful-icon');
    if (icon) icon.textContent = isUseful ? '★' : '☆';
  }

  const prevBtn = $('short-prev-btn');
  const nextBtn = $('short-next-btn');
  if (prevBtn) {
    prevBtn.disabled = (index === 0);
    prevBtn.style.opacity = index === 0 ? '0.35' : '1';
  }
  if (nextBtn) {
    nextBtn.disabled = (index === total - 1);
    nextBtn.style.opacity = index === total - 1 ? '0.35' : '1';
  }
}

// Open Shorts Mode
function openShorts(startIndex = 0) {
  updateShortsFilterCounts();
  shortsList = getLatestSortedStories({ unreadOnly: shortsFilterUnreadOnly, region: shortsRegion });

  const modal = $('shorts-modal');
  if (!modal) return;

  modal.hidden = false;
  isShortsOpen = true;
  document.body.style.overflow = 'hidden';

  // Update mobile mode switcher pills
  if ($('btn-mode-shorts')) $('btn-mode-shorts').classList.add('active');
  if ($('btn-mode-broadsheet')) $('btn-mode-broadsheet').classList.remove('active');

  if (!shortsList.length) {
    shortsActiveIndex = 0;
    renderCaughtUpDeck();
    renderShortProgressBar(0, 0);
    updateShortsUI(0);
    return;
  }

  shortsActiveIndex = Math.max(0, Math.min(startIndex, shortsList.length - 1));

  // Mark the displayed story as read
  if (shortsList[shortsActiveIndex]) {
    markStoryAsRead(shortsList[shortsActiveIndex].id);
  }

  renderDeck(shortsActiveIndex);
  renderShortProgressBar(shortsActiveIndex, shortsList.length);
  updateShortsUI(shortsActiveIndex);
}

// Render Caught Up Card when 0 unread stories
function renderCaughtUpDeck() {
  const activeCard = $('short-card-active');
  const underCard = $('short-card-underneath');
  if (!activeCard) return;

  activeCard.className = 'deck-card card-top';
  activeCard.style.transform = '';
  activeCard.style.opacity = '';
  activeCard.style.transition = '';
  activeCard.scrollTop = 0;

  const readCount = Object.keys(readStories).length;

  activeCard.innerHTML = `
    <article class="feed-card shorts-caught-up-card">
      <div class="caught-up-icon">🎉</div>
      <div class="card-eyebrow" style="justify-content: center; margin-bottom: 6px;">
        <span class="card-tag">ALL CAUGHT UP</span>
        <span class="card-dot">·</span>
        <span class="card-time">${esc(shortsRegion)} Edition</span>
      </div>
      <h2 class="caught-up-title">You've read all latest stories!</h2>
      <p class="caught-up-sub">
        No new unread stories right now in <strong>${esc(shortsRegion)}</strong>.
        Fresh market news will arrive here automatically as feeds update.
      </p>
      <div class="caught-up-stats">
        <span>✓ ${readCount} stories read</span>
      </div>
      <div class="caught-up-actions">
        <button id="btn-replay-all-shorts" class="short-read-action-btn caught-up-btn">
          <span>↺ Browse All Stories Anyway</span>
        </button>
        <button id="btn-reset-read-shorts" class="caught-up-secondary-btn">
          <span>Mark All as Unread</span>
        </button>
      </div>
    </article>
  `;

  if (underCard) {
    underCard.style.display = 'none';
    underCard.innerHTML = '';
  }

  const replayBtn = $('btn-replay-all-shorts');
  if (replayBtn) {
    replayBtn.addEventListener('click', () => {
      shortsFilterUnreadOnly = false;
      const unreadBtn = $('shorts-filter-unread-btn');
      if (unreadBtn) unreadBtn.classList.remove('active');
      openShorts(0);
    });
  }

  const resetBtn = $('btn-reset-read-shorts');
  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      resetReadStories();
      shortsFilterUnreadOnly = true;
      const unreadBtn = $('shorts-filter-unread-btn');
      if (unreadBtn) unreadBtn.classList.add('active');
      openShorts(0);
    });
  }
}

// Render Bumble-Style Dual Stacked Cards
function renderDeck(index) {
  const activeCard = $('short-card-active');
  const underCard = $('short-card-underneath');
  if (!activeCard) return;

  if (!shortsList.length) {
    renderCaughtUpDeck();
    return;
  }

  // Render top active card
  activeCard.className = 'deck-card card-top';
  activeCard.style.transform = '';
  activeCard.style.opacity = '';
  activeCard.style.transition = '';
  activeCard.innerHTML = generateShortCardHTML(shortsList[index]);
  activeCard.scrollTop = 0;

  // Render underneath card if a subsequent story exists
  if (underCard) {
    if (index + 1 < shortsList.length) {
      underCard.style.display = 'block';
      underCard.className = 'deck-card card-underneath';
      underCard.style.transform = '';
      underCard.style.opacity = '';
      underCard.style.transition = '';
      underCard.innerHTML = generateShortCardHTML(shortsList[index + 1]);
      underCard.scrollTop = 0;
    } else {
      underCard.style.display = 'none';
      underCard.innerHTML = '';
    }
  }
}

// Close Shorts Mode
function closeShorts() {
  const modal = $('shorts-modal');
  if (modal) modal.hidden = true;
  isShortsOpen = false;
  document.body.style.overflow = '';

  // Update mobile mode switcher pills
  if ($('btn-mode-broadsheet')) $('btn-mode-broadsheet').classList.add('active');
  if ($('btn-mode-shorts')) $('btn-mode-shorts').classList.remove('active');
}

// Bumble / Tinder Card Throw Navigation
function navigateBumble(direction) {
  if (!isShortsOpen || !shortsList.length || isTransitioning) return;

  const targetIndex = direction === 'next' ? shortsActiveIndex + 1 : shortsActiveIndex - 1;
  const activeCard = $('short-card-active');
  const underCard = $('short-card-underneath');

  // Boundary checks with rubber-band bump feedback
  if (targetIndex < 0 || targetIndex >= shortsList.length) {
    if (activeCard) {
      activeCard.classList.remove('bounce-left', 'bounce-right');
      void activeCard.offsetWidth;
      activeCard.classList.add(direction === 'next' ? 'bounce-left' : 'bounce-right');
      setTimeout(() => activeCard.classList.remove('bounce-left', 'bounce-right'), 220);
    }
    return;
  }

  isTransitioning = true;

  if (direction === 'next') {
    // Throw top card off to the left with rotation, revealing card underneath
    if (activeCard) {
      activeCard.style.transition = '';
      activeCard.className = 'deck-card card-top card-throw-left';
    }
    if (underCard) {
      underCard.style.transition = 'transform 0.3s cubic-bezier(0.2, 0.9, 0.3, 1), opacity 0.26s ease';
      underCard.style.transform = 'scale(1) translate3d(0, 0, 0)';
      underCard.style.opacity = '1';
    }

    renderShortProgressBar(targetIndex, shortsList.length);
    const modeTag = shortsFilterUnreadOnly ? ' unread' : '';
    $('short-counter').textContent = `${targetIndex + 1} / ${shortsList.length}${modeTag}`;

    setTimeout(() => {
      shortsActiveIndex = targetIndex;
      if (shortsList[shortsActiveIndex]) {
        markStoryAsRead(shortsList[shortsActiveIndex].id);
      }
      renderDeck(shortsActiveIndex);
      updateShortsUI(shortsActiveIndex);
      isTransitioning = false;
    }, 300);

  } else {
    // Previous card rewinds back in from the left onto the top of the stack
    if (underCard && activeCard) {
      underCard.innerHTML = activeCard.innerHTML;
      underCard.style.display = 'block';
      underCard.className = 'deck-card card-underneath';
      underCard.style.transform = 'scale(0.94) translate3d(0, 14px, 0)';
      underCard.style.opacity = '0.72';
    }
    if (activeCard) {
      activeCard.innerHTML = generateShortCardHTML(shortsList[targetIndex]);
      activeCard.scrollTop = 0;
      activeCard.style.transition = '';
      activeCard.className = 'deck-card card-top card-enter-left';
    }

    renderShortProgressBar(targetIndex, shortsList.length);
    const modeTag = shortsFilterUnreadOnly ? ' unread' : '';
    $('short-counter').textContent = `${targetIndex + 1} / ${shortsList.length}${modeTag}`;

    setTimeout(() => {
      shortsActiveIndex = targetIndex;
      if (shortsList[shortsActiveIndex]) {
        markStoryAsRead(shortsList[shortsActiveIndex].id);
      }
      renderDeck(shortsActiveIndex);
      updateShortsUI(shortsActiveIndex);
      isTransitioning = false;
    }, 300);
  }
}

function nextShort() {
  navigateBumble('next');
}

function prevShort() {
  navigateBumble('prev');
}

// Attach Shorts event listeners
if ($('shorts-floating-btn')) {
  $('shorts-floating-btn').addEventListener('click', () => openShorts(0));
}
if ($('nav-shorts-btn')) {
  $('nav-shorts-btn').addEventListener('click', () => openShorts(0));
}
if ($('btn-mode-shorts')) {
  $('btn-mode-shorts').addEventListener('click', () => openShorts(0));
}
if ($('btn-mode-broadsheet')) {
  $('btn-mode-broadsheet').addEventListener('click', closeShorts);
}
if ($('drawer-shorts-btn')) {
  $('drawer-shorts-btn').addEventListener('click', () => {
    $('drawer-modal').hidden = true;
    openShorts(0);
  });
}
if ($('close-shorts')) {
  $('close-shorts').addEventListener('click', closeShorts);
}
if ($('shorts-backdrop')) {
  $('shorts-backdrop').addEventListener('click', closeShorts);
}
if ($('short-prev-btn')) {
  $('short-prev-btn').addEventListener('click', e => {
    e.stopPropagation();
    prevShort();
  });
}
if ($('short-next-btn')) {
  $('short-next-btn').addEventListener('click', e => {
    e.stopPropagation();
    nextShort();
  });
}

// Filter tabs inside Shorts
if ($('shorts-region-tabs')) {
  $('shorts-region-tabs').addEventListener('click', e => {
    const btn = e.target.closest('.s-tab-btn');
    if (!btn) return;
    $('shorts-region-tabs').querySelectorAll('.s-tab-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    const sReg = btn.dataset.sregion || btn.dataset.region || 'All';
    shortsRegion = sReg;
    openShorts(0);
  });
}

// Unread filter pill toggle
if ($('shorts-filter-unread-btn')) {
  $('shorts-filter-unread-btn').addEventListener('click', () => {
    shortsFilterUnreadOnly = !shortsFilterUnreadOnly;
    $('shorts-filter-unread-btn').classList.toggle('active', shortsFilterUnreadOnly);
    openShorts(0);
  });
}

// Reset read stories button
if ($('shorts-reset-read-btn')) {
  $('shorts-reset-read-btn').addEventListener('click', () => {
    resetReadStories();
    shortsFilterUnreadOnly = true;
    if ($('shorts-filter-unread-btn')) $('shorts-filter-unread-btn').classList.add('active');
    openShorts(0);
  });
}

// Feedback toggle within shorts
if ($('short-useful-btn')) {
  $('short-useful-btn').addEventListener('click', e => {
    e.stopPropagation();
    if (!shortsList[shortsActiveIndex]) return;
    const s = shortsList[shortsActiveIndex];
    if (feedback[s.id] === 'useful') {
      delete feedback[s.id];
    } else {
      feedback[s.id] = 'useful';
    }
    save('newsland.feedback', feedback);
    updateShortsUI(shortsActiveIndex);
    render();
  });
}

// Interactive Real-Time Touch Drag & Bumble Swipe Gestures
(function initShortsSwipe() {
  const stage = $('shorts-deck-stage');
  if (!stage) return;

  let startX = 0;
  let startY = 0;
  let startTime = 0;
  let isDragging = false;
  let isHorizontal = false;
  let hasDragged = false;

  function getActiveCard() { return $('short-card-active'); }
  function getUnderCard() { return $('short-card-underneath'); }

  stage.addEventListener('touchstart', e => {
    if (!isShortsOpen || isTransitioning) return;
    if (e.target.closest('a, button, .company-tag, .source-link, .related-toggle-btn, .card-btn, [data-ticker]')) return;

    const t = e.touches[0];
    startX = t.clientX;
    startY = t.clientY;
    startTime = Date.now();
    isDragging = true;
    isHorizontal = false;
    hasDragged = false;

    const activeCard = getActiveCard();
    const underCard = getUnderCard();
    if (activeCard) activeCard.style.transition = 'none';
    if (underCard) underCard.style.transition = 'none';
  }, { passive: true });

  stage.addEventListener('touchmove', e => {
    if (!isDragging || !isShortsOpen || isTransitioning) return;
    const t = e.touches[0];
    const dx = t.clientX - startX;
    const dy = t.clientY - startY;

    if (!isHorizontal) {
      if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) {
        isHorizontal = true;
      } else if (Math.abs(dy) > 10) {
        // Natural vertical scroll within story
        isDragging = false;
        return;
      }
    }

    if (isHorizontal) {
      hasDragged = true;
      if (e.cancelable) e.preventDefault();

      const activeCard = getActiveCard();
      const underCard = getUnderCard();
      const rot = Math.max(-25, Math.min(25, dx * 0.08));

      if (activeCard) {
        activeCard.style.transform = `translate3d(${dx}px, ${dy * 0.2}px, 0) rotate(${rot}deg)`;
      }
      if (underCard && shortsActiveIndex + 1 < shortsList.length) {
        const progress = Math.min(1, Math.abs(dx) / 220);
        underCard.style.transform = `scale(${0.94 + 0.06 * progress}) translate3d(0, ${14 * (1 - progress)}px, 0)`;
        underCard.style.opacity = `${0.72 + 0.28 * progress}`;
      }
    }
  }, { passive: false });

  function endSwipe(endX) {
    if (!isDragging || !isShortsOpen || isTransitioning) return;
    isDragging = false;

    const activeCard = getActiveCard();
    const underCard = getUnderCard();
    if (activeCard) activeCard.style.transition = '';
    if (underCard) underCard.style.transition = '';

    if (isHorizontal) {
      const dx = endX - startX;
      const dt = Math.max(1, Date.now() - startTime);
      const velocity = Math.abs(dx) / dt;

      const isSwipeLeft = (dx < -48) || (dx < -20 && velocity > 0.35);
      const isSwipeRight = (dx > 48) || (dx > 20 && velocity > 0.35);

      if (isSwipeLeft) {
        navigateBumble('next');
      } else if (isSwipeRight) {
        navigateBumble('prev');
      } else {
        // Snap back
        if (activeCard) {
          activeCard.style.transition = 'transform 0.24s cubic-bezier(0.18, 0.89, 0.32, 1.15), opacity 0.2s ease';
          activeCard.style.transform = 'translate3d(0, 0, 0) rotate(0deg)';
        }
        if (underCard) {
          underCard.style.transition = 'transform 0.24s ease, opacity 0.2s ease';
          underCard.style.transform = '';
          underCard.style.opacity = '';
        }
        setTimeout(() => {
          if (activeCard) activeCard.style.transition = '';
          if (underCard) underCard.style.transition = '';
        }, 250);
      }
    }
    isHorizontal = false;
  }

  stage.addEventListener('touchend', e => {
    const t = e.changedTouches[0];
    endSwipe(t.clientX);
  }, { passive: true });

  stage.addEventListener('touchcancel', () => {
    if (!isDragging) return;
    isDragging = false;
    isHorizontal = false;
    const activeCard = getActiveCard();
    const underCard = getUnderCard();
    if (activeCard) { activeCard.style.transition = ''; activeCard.style.transform = ''; }
    if (underCard) { underCard.style.transition = ''; underCard.style.transform = ''; underCard.style.opacity = ''; }
  });

  // Mouse drag support for desktop testing & review
  let mouseStartX = 0;
  let mouseStartY = 0;
  let isMouseDown = false;

  stage.addEventListener('mousedown', e => {
    if (!isShortsOpen || isTransitioning) return;
    if (e.target.closest('a, button, .company-tag, .source-link, .card-btn, [data-ticker]')) return;
    isMouseDown = true;
    mouseStartX = e.clientX;
    mouseStartY = e.clientY;
    startTime = Date.now();
    hasDragged = false;
    const activeCard = getActiveCard();
    const underCard = getUnderCard();
    if (activeCard) activeCard.style.transition = 'none';
    if (underCard) underCard.style.transition = 'none';
  });

  window.addEventListener('mousemove', e => {
    if (!isMouseDown || !isShortsOpen || isTransitioning) return;
    const dx = e.clientX - mouseStartX;
    const dy = e.clientY - mouseStartY;
    if (Math.abs(dx) > 6) {
      hasDragged = true;
      const rot = Math.max(-25, Math.min(25, dx * 0.08));
      const activeCard = getActiveCard();
      const underCard = getUnderCard();
      if (activeCard) {
        activeCard.style.transform = `translate3d(${dx}px, ${dy * 0.2}px, 0) rotate(${rot}deg)`;
      }
      if (underCard && shortsActiveIndex + 1 < shortsList.length) {
        const progress = Math.min(1, Math.abs(dx) / 220);
        underCard.style.transform = `scale(${0.94 + 0.06 * progress}) translate3d(0, ${14 * (1 - progress)}px, 0)`;
        underCard.style.opacity = `${0.72 + 0.28 * progress}`;
      }
    }
  });

  window.addEventListener('mouseup', e => {
    if (!isMouseDown) return;
    isMouseDown = false;
    const dx = e.clientX - mouseStartX;
    const activeCard = getActiveCard();
    const underCard = getUnderCard();
    if (activeCard) activeCard.style.transition = '';
    if (underCard) underCard.style.transition = '';

    if (dx < -45) {
      navigateBumble('next');
    } else if (dx > 45) {
      navigateBumble('prev');
    } else if (hasDragged) {
      if (activeCard) {
        activeCard.style.transition = 'transform 0.24s cubic-bezier(0.18, 0.89, 0.32, 1.15), opacity 0.2s ease';
        activeCard.style.transform = 'translate3d(0, 0, 0) rotate(0deg)';
      }
      if (underCard) {
        underCard.style.transition = 'transform 0.24s ease, opacity 0.2s ease';
        underCard.style.transform = '';
        underCard.style.opacity = '';
      }
      setTimeout(() => {
        if (activeCard) activeCard.style.transition = '';
        if (underCard) underCard.style.transition = '';
      }, 250);
    }
  });

  // Stage click navigation (only when not dragged)
  stage.addEventListener('click', e => {
    if (hasDragged) {
      hasDragged = false;
      return;
    }
    if (e.target.closest('a, button, .company-tag, .source-link, .related-toggle-btn, .card-btn, [data-ticker]')) return;

    const rect = stage.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const width = rect.width;

    if (clickX < width * 0.28) {
      navigateBumble('prev');
    } else {
      navigateBumble('next');
    }
  });
})();

// 60-Second Audio Morning/Evening Desk Brief (Web Speech API)
let isAudioPlaying = false;

function stopAudioBrief() {
  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
  isAudioPlaying = false;
  const btn = $('audio-brief-btn');
  const wave = $('audio-soundwave');
  if (btn) {
    btn.classList.remove('is-playing');
    const label = btn.querySelector('.audio-label');
    const icon = btn.querySelector('.audio-icon');
    if (label) label.textContent = '60s Audio Brief';
    if (icon) icon.textContent = '▶';
  }
  if (wave) wave.hidden = true;

  const digestPlayBtn = $('digest-play-btn');
  if (digestPlayBtn) {
    digestPlayBtn.classList.remove('playing');
    const dLabel = $('digest-play-label');
    const dIcon = $('digest-play-icon');
    if (dLabel) dLabel.textContent = 'Listen to 60s Brief';
    if (dIcon) dIcon.textContent = '▶';
  }
}

function playAudioBrief() {
  if (!('speechSynthesis' in window)) {
    alert('Web Speech API is not supported in this browser.');
    return;
  }
  window.speechSynthesis.cancel();

  const parts = [];
  const session = typeof getISTSession === 'function' ? getISTSession() : { tag: 'Market Briefing', isPostMarket: false };
  const isPost = session.isPostMarket || session.phase === 'postmarket' || session.phase === 'overnight';

  if (isPost) {
    parts.push(`Good evening. Here is your Newsland post-market commodities, corporate earnings, and global macro wrap for the ${session.tag}.`);
  } else {
    parts.push(`Good day. Here is your Newsland 60-second financial desk brief for the ${session.tag}.`);
  }

  if (premarketData) {
    if (premarketData.live_nifty_price && premarketData.live_nifty_price !== '--') {
      const pts = premarketData.live_pts;
      const dir = (pts != null && pts >= 0) ? 'up' : 'down';
      const ptsAbs = pts != null ? Math.abs(pts) : '';
      const pct = premarketData.live_pct ? Math.abs(premarketData.live_pct) : '';
      if (isPost) {
        parts.push(`Benchmark Nifty closed at ${premarketData.live_nifty_price}, ${dir} ${ptsAbs} points or ${pct} percent.`);
      } else {
        parts.push(`Benchmark Nifty is trading at ${premarketData.live_nifty_price}, ${dir} ${ptsAbs} points or ${pct} percent.`);
      }
    }

    if (premarketData.vix) {
      parts.push(`India VIX is at ${premarketData.vix.price}, reflecting ${premarketData.vix.regime || 'observed volatility'}.`);
    }

    if (premarketData.fii_dii) {
      const fii = Math.round(premarketData.fii_dii.fii_net_cr || 0);
      const dii = Math.round(premarketData.fii_dii.dii_net_cr || 0);
      const net = Math.round(premarketData.fii_dii.net_cr || (fii + dii));
      const fiiAct = fii >= 0 ? `bought ${fii} crores` : `sold ${Math.abs(fii)} crores`;
      const diiAct = dii >= 0 ? `bought ${dii} crores` : `sold ${Math.abs(dii)} crores`;
      const netAct = net >= 0 ? `net buying of ${net} crores` : `net selling of ${Math.abs(net)} crores`;
      parts.push(`In institutional flows, Foreign institutional investors ${fiiAct}, while Domestic institutions ${diiAct}, closing with ${netAct}.`);
    }

    // Commodities & Earnings in Post-market
    if (isPost) {
      const comms = premarketData.postmarket_pillars?.commodities || {};
      const brentPrice = comms.brent?.price || premarketData.brent?.price;
      const wtiPrice = comms.wti?.price;
      const natgasPrice = comms.natgas?.price;
      if (brentPrice || natgasPrice) {
        let commScript = 'In commodities action: ';
        if (brentPrice) commScript += `Brent crude is trading at ${brentPrice} dollars per barrel. `;
        if (wtiPrice) commScript += `WTI crude is at ${wtiPrice} dollars. `;
        if (natgasPrice) commScript += `Natural Gas is at ${natgasPrice} dollars. `;
        parts.push(commScript.trim());
      }

      const earnings = premarketData.postmarket_pillars?.earnings || [];
      if (earnings.length) {
        const topEarn = earnings.slice(0, 2).map(e => e.title.replace(/[\(\)\[\]"]/g, '').trim()).join('. And ');
        parts.push(`On corporate earnings: ${topEarn}.`);
      }
    }
  }

  // Pre-market catalysts
  if (!isPost) {
    const topStories = (briefing?.stories || [])
      .slice()
      .sort((a, b) => (b.score || 0) - (a.score || 0))
      .slice(0, 2);

    if (topStories.length) {
      parts.push("Top catalysts driving today's session include:");
      topStories.forEach((s, idx) => {
        const cleanTitle = s.title.replace(/[\(\)\[\]"]/g, '').trim();
        parts.push(`Catalyst ${idx + 1}: ${cleanTitle}.`);
      });
    }
  }

  // Key Floor Pivots
  if (premarketData?.pivots?.nifty?.pivot) {
    parts.push(`Nifty key floor pivot sits at ${premarketData.pivots.nifty.pivot}, with support one at ${premarketData.pivots.nifty.s1} and resistance one at ${premarketData.pivots.nifty.r1}.`);
  }

  parts.push(isPost ? 'Stay informed, analyze risk, and have a restful evening.' : 'Trade your plan, manage risk strictly, and have a profitable session.');

  const speechText = parts.join(' ');
  const utterance = new SpeechSynthesisUtterance(speechText);
  utterance.rate = 1.05;
  utterance.pitch = 1.0;

  const voices = window.speechSynthesis.getVoices();
  const englishVoice = voices.find(v => v.lang.startsWith('en-IN')) ||
                       voices.find(v => v.name.includes('Natural') && v.lang.startsWith('en')) ||
                       voices.find(v => v.lang.startsWith('en-US')) ||
                       voices.find(v => v.lang.startsWith('en'));
  if (englishVoice) {
    utterance.voice = englishVoice;
  }

  utterance.onstart = () => {
    isAudioPlaying = true;
    const btn = $('audio-brief-btn');
    const wave = $('audio-soundwave');
    if (btn) {
      btn.classList.add('is-playing');
      const label = btn.querySelector('.audio-label');
      const icon = btn.querySelector('.audio-icon');
      if (label) label.textContent = 'Playing Brief';
      if (icon) icon.textContent = '⏹';
    }
    if (wave) wave.hidden = false;

    const digestPlayBtn = $('digest-play-btn');
    if (digestPlayBtn) {
      digestPlayBtn.classList.add('playing');
      const dLabel = $('digest-play-label');
      const dIcon = $('digest-play-icon');
      if (dLabel) dLabel.textContent = 'Stop Brief';
      if (dIcon) dIcon.textContent = '⏹';
    }
  };

  utterance.onend = () => {
    stopAudioBrief();
  };

  utterance.onerror = () => {
    stopAudioBrief();
  };

  window.speechSynthesis.speak(utterance);
}

function initAudioBrief() {
  const btn = $('audio-brief-btn');
  if (!btn) return;
  btn.addEventListener('click', () => {
    if (isAudioPlaying) {
      stopAudioBrief();
    } else {
      playAudioBrief();
    }
  });

  if ('speechSynthesis' in window && window.speechSynthesis.onvoiceschanged !== undefined) {
    window.speechSynthesis.onvoiceschanged = () => {};
  }
}
