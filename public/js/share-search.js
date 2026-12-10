'use strict';

// ============================================================================
// Share Modal & Pre-Market Visual Card Engine
// ============================================================================

function drawShareCard(canvas, pm, stories) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const W = 1200;
  const H = 1200;
  canvas.width = W;
  canvas.height = H;

  // Background: Newsland signature warm paper newsprint
  ctx.fillStyle = '#FAF9F5';
  ctx.fillRect(0, 0, W, H);

  // Card Outer Inset Container
  drawRoundRect(ctx, 24, 24, W - 48, H - 48, 16, '#FFFFFF', '#E2E8F0', 2);

  // Helper: Rounded Rectangle
  function drawRoundRect(c, x, y, w, h, r, fill, stroke, lw) {
    c.save();
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw || 1; c.stroke(); }
    c.restore();
  }

  // Helper: Wrap Text
  function wrapText(c, text, x, y, maxW, lineH, maxLines) {
    const words = (text || '').split(' ');
    let line = '';
    let curY = y;
    let linesDrawn = 0;

    for (let n = 0; n < words.length; n++) {
      const testLine = line + words[n] + ' ';
      const metrics = c.measureText(testLine);
      if (metrics.width > maxW && n > 0) {
        linesDrawn++;
        if (maxLines && linesDrawn >= maxLines) {
          c.fillText(line.trim() + '...', x, curY);
          return curY;
        }
        c.fillText(line.trim(), x, curY);
        line = words[n] + ' ';
        curY += lineH;
      } else {
        line = testLine;
      }
    }
    c.fillText(line.trim(), x, curY);
    return curY;
  }

  // Header: Brand & Meta
  ctx.font = '850 34px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillStyle = '#0F172A';
  ctx.textAlign = 'left';
  ctx.fillText('NEWSLAND', 64, 88);
  const brandW = ctx.measureText('NEWSLAND').width;
  ctx.fillStyle = '#DC2626';
  ctx.fillText('.', 64 + brandW, 88);

  const session = typeof getISTSession === 'function' ? getISTSession() : { tag: 'PRE-MARKET' };
  const sessionTag = (session.tag || 'PRE-MARKET').toUpperCase();
  drawRoundRect(ctx, 300, 60, 204, 36, 18, '#FEF2F2', '#FECDD3', 1);
  ctx.font = '700 12px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillStyle = '#DC2626';
  ctx.textAlign = 'center';
  ctx.fillText(`●  ${sessionTag} BRIEF`, 402, 83);

  const now = new Date();
  const dateStr = now.toLocaleDateString('en-IN', { ...ist, weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).toUpperCase();
  ctx.font = '600 14px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillStyle = '#64748B';
  ctx.textAlign = 'right';
  ctx.fillText(`${dateStr} · IST`, W - 64, 83);

  // Top Divider
  ctx.beginPath();
  ctx.moveTo(64, 116);
  ctx.lineTo(W - 64, 116);
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Section 1: Benchmark Hero Box (Y: 136, H: 144)
  drawRoundRect(ctx, 64, 136, W - 128, 144, 12, '#FAF9F5', '#E2E8F0', 1);

  ctx.textAlign = 'left';
  ctx.font = '750 11.5px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillStyle = '#64748B';
  ctx.fillText('INDICATIVE BENCHMARK · NIFTY 50', 92, 168);

  const price = pm?.live_nifty_price || '--';
  const pts = pm?.live_pts ?? 0;
  const pct = pm?.live_pct ?? 0;
  const isUp = Number(pts) >= 0;
  const ptsSign = isUp ? '+' : '';
  const pctSign = isUp ? '+' : '';

  ctx.font = '850 52px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillStyle = '#0F172A';
  ctx.fillText(String(price), 92, 230);

  // Change Pill
  const pillW = 210;
  const pillH = 40;
  const pillX = 330;
  const pillY = 194;
  const pillBg = isUp ? '#DCFCE7' : '#FEE2E2';
  const pillBorder = isUp ? '#86EFAC' : '#FCA5A5';
  const pillColor = isUp ? '#15803D' : '#B91C1C';
  drawRoundRect(ctx, pillX, pillY, pillW, pillH, 8, pillBg, pillBorder, 1);
  ctx.font = '800 17px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillStyle = pillColor;
  ctx.textAlign = 'center';
  ctx.fillText(`${ptsSign}${pts} pts (${pctSign}${pct}%)`, pillX + (pillW / 2), pillY + 26);

  // Right column of Hero Box: Posture & Breadth
  ctx.textAlign = 'right';
  if (pm?.posture?.regime) {
    drawRoundRect(ctx, W - 310, 154, 218, 28, 6, '#FEF3C7', '#FCD34D', 1);
    ctx.font = '750 11px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillStyle = '#B45309';
    ctx.textAlign = 'center';
    ctx.fillText(pm.posture.regime, W - 310 + 109, 172);
  }

  ctx.textAlign = 'right';
  ctx.font = '600 13px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillStyle = '#475569';
  if (pm?.posture?.pct_from_high52) {
    ctx.fillText(`${pm.posture.pct_from_high52}% vs 52W High · 50-DMA: ${pm.posture.dma50_fmt || '--'}`, W - 92, 212);
  }
  const breadthSummary = pm?.sector_breadth?.summary || 'Sector breadth tracking live';
  ctx.font = '500 12.5px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillStyle = '#64748B';
  ctx.fillText(`Breadth: ${breadthSummary}`, W - 92, 238);

  // Section 2: Three Mini Cards (Y: 298, H: 136)
  const colW = (W - 128 - 36) / 3; // 338px
  const colY = 298;
  const colH = 136;

  // Mini Card 1: India VIX
  drawRoundRect(ctx, 64, colY, colW, colH, 10, '#FAF9F5', '#E2E8F0', 1);
  ctx.textAlign = 'left';
  ctx.font = '750 11px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillStyle = '#64748B';
  ctx.fillText('INDIA VIX VOLATILITY GAUGE', 86, colY + 30);
  ctx.font = '850 36px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillStyle = '#0F172A';
  ctx.fillText(pm?.vix?.price || '14.6', 86, colY + 76);
  ctx.font = '650 13px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillStyle = '#0284C7';
  ctx.fillText(`${pm?.vix?.regime || 'Normal Volatility'} (${pm?.vix?.change_pct || '--'})`, 86, colY + 106);

  // Mini Card 2: FII / DII Institutional Flows
  const col2X = 64 + colW + 18;
  drawRoundRect(ctx, col2X, colY, colW, colH, 10, '#FAF9F5', '#E2E8F0', 1);
  ctx.font = '750 11px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillStyle = '#64748B';
  ctx.fillText('INSTITUTIONAL FLOWS (CR)', col2X + 22, colY + 30);
  const netCr = pm?.fii_dii?.net_cr ?? 0;
  const netUp = netCr >= 0;
  ctx.font = '850 24px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillStyle = netUp ? '#15803D' : '#B91C1C';
  ctx.fillText(`Net ${netUp ? '+' : '-'}₹${Math.abs(Math.round(netCr)).toLocaleString('en-IN')} Cr`, col2X + 22, colY + 68);
  ctx.font = '600 12.5px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillStyle = '#475569';
  const fiiVal = Math.round(pm?.fii_dii?.fii_net_cr ?? 0);
  const diiVal = Math.round(pm?.fii_dii?.dii_net_cr ?? 0);
  ctx.fillText(`FII: ${fiiVal >= 0 ? '+' : '-'}₹${Math.abs(fiiVal).toLocaleString('en-IN')}  ·  DII: ${diiVal >= 0 ? '+' : '-'}₹${Math.abs(diiVal).toLocaleString('en-IN')}`, col2X + 22, colY + 104);

  // Mini Card 3: Macro & Commodities
  const col3X = col2X + colW + 18;
  drawRoundRect(ctx, col3X, colY, colW, colH, 10, '#FAF9F5', '#E2E8F0', 1);
  ctx.font = '750 11px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillStyle = '#64748B';
  ctx.fillText('OVERNIGHT MACRO & CRUDE', col3X + 22, colY + 30);
  const spVal = pm?.overnight?.SP500?.val || '--';
  const spPct = pm?.overnight?.SP500?.pct ?? 0;
  ctx.font = '700 13.5px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillStyle = '#1E293B';
  ctx.fillText(`S&P 500: ${spVal} (${spPct >= 0 ? '+' : ''}${spPct}%)`, col3X + 22, colY + 62);
  const brentVal = pm?.brent?.price || '--';
  const brentPct = pm?.brent?.change_pct ?? 0;
  ctx.fillText(`Brent Crude: $${brentVal} (${brentPct >= 0 ? '+' : ''}${brentPct}%)`, col3X + 22, colY + 86);
  ctx.font = '500 12px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillStyle = '#64748B';
  ctx.fillText(`USD/INR: ₹${pm?.usdinr?.price || '--'}`, col3X + 22, colY + 110);

  // Section 3: Key Technical Floor Pivots (Y: 450, H: 86)
  drawRoundRect(ctx, 64, 450, W - 128, 86, 10, '#FAF9F5', '#E2E8F0', 1);
  ctx.font = '750 11px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillStyle = '#64748B';
  ctx.fillText('KEY TECHNICAL LEVELS (FLOOR PIVOTS)', 86, 474);

  const np = pm?.pivots?.nifty || { s1: '--', pivot: '--', r1: '--' };
  const bp = pm?.pivots?.banknifty || { s1: '--', pivot: '--', r1: '--' };

  ctx.font = '650 13px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillStyle = '#1E293B';
  ctx.fillText(`NIFTY 50:    S1  ${np.s1}   ·   [ PIVOT  ${np.pivot} ]   ·   R1  ${np.r1}`, 86, 502);
  ctx.fillText(`BANK NIFTY:  S1  ${bp.s1}   ·   [ PIVOT  ${bp.pivot} ]   ·   R1  ${bp.r1}`, 86, 523);

  // Section 4: Top 3 Market Catalysts (Y: 554)
  ctx.font = '800 12px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillStyle = '#DC2626';
  ctx.fillText('TOP MARKET-MOVING CATALYSTS FOR TODAY', 66, 570);

  const topStories = (stories || [])
    .slice()
    .sort((a, b) => (b.score || 0) - (a.score || 0))
    .slice(0, 3);

  const catYStart = 586;
  const catH = 138;
  const catGap = 16;

  topStories.forEach((s, idx) => {
    const curY = catYStart + idx * (catH + catGap);
    drawRoundRect(ctx, 64, curY, W - 128, catH, 10, '#FAF9F5', '#E2E8F0', 1);

    // Number Badge (01, 02, 03)
    const numBadgeX = 86;
    const numBadgeY = curY + 22;
    drawRoundRect(ctx, numBadgeX, numBadgeY, 36, 36, 6, '#F1F5F9', '#CBD5E1', 1);
    ctx.font = '800 16px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillStyle = '#0F172A';
    ctx.textAlign = 'center';
    ctx.fillText(`0${idx + 1}`, numBadgeX + 18, numBadgeY + 24);

    // Category Eyebrow & Source Tag
    ctx.textAlign = 'left';
    ctx.font = '750 11px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillStyle = '#64748B';
    const cat = (s.category || 'MARKET PULSE').toUpperCase();
    const sourceCount = (s.clusterSources && s.clusterSources.length) ? `${s.clusterSources.length} SOURCES` : (s.source || 'WIRE');
    ctx.fillText(`${cat}  ·  ● ${sourceCount}`, 136, curY + 36);

    // Headline (Wrapped, Max 2 lines)
    ctx.font = '650 21px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillStyle = '#0F172A';
    const cleanHeadline = (s.title || '').replace(/[\(\)\[\]"]/g, '').trim();
    wrapText(ctx, cleanHeadline, 136, curY + 68, W - 230, 28, 2);
  });

  // Section 5: Desk Takeaway & Footer Watermark (Y: 1060 to 1140)
  ctx.textAlign = 'left';
  if (pm?.trader_take) {
    ctx.font = 'italic 500 13px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillStyle = '#64748B';
    const cleanTake = `Desk Take: ${pm.trader_take}`;
    ctx.fillText(cleanTake.length > 130 ? cleanTake.slice(0, 127) + '...' : cleanTake, 64, 1076);
  }

  // Bottom Line Divider
  ctx.beginPath();
  ctx.moveTo(64, 1100);
  ctx.lineTo(W - 64, 1100);
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Footer Branding
  ctx.font = '850 17px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillStyle = '#0F172A';
  ctx.fillText('newsland.in', 64, 1136);

  ctx.font = '500 13px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillStyle = '#64748B';
  ctx.fillText('·  Institutional Signal. Zero Noise.', 166, 1136);

  ctx.textAlign = 'right';
  ctx.font = '600 12px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillStyle = '#64748B';
  ctx.fillText('Curated for Serious Traders & Investors', W - 64, 1136);
}

function generateShareTextMemo(pm, stories) {
  const session = typeof getISTSession === 'function' ? getISTSession() : { tag: 'PRE-MARKET' };
  const now = new Date();
  const dateStr = now.toLocaleDateString('en-IN', { ...ist, weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' });
  const timeStr = now.toLocaleTimeString('en-IN', { ...ist, hour: '2-digit', minute: '2-digit', hour12: true });

  const price = pm?.live_nifty_price || '--';
  const pts = pm?.live_pts ?? '--';
  const pct = pm?.live_pct ?? '--';
  const ptsSign = Number(pts) >= 0 ? '+' : '';
  const pctSign = Number(pct) >= 0 ? '+' : '';

  let lines = [];
  lines.push(`📊 *NEWSLAND ${session.tag.toUpperCase()}*`);
  lines.push(`🗓️ ${dateStr} · ${timeStr} IST\n`);

  lines.push(`📌 *NIFTY 50 BENCHMARK:*`);
  lines.push(`• Latest Quote: ${price} (${ptsSign}${pts} pts, ${pctSign}${pct}%)`);
  if (pm?.posture) {
    const p = pm.posture;
    lines.push(`• Regime: ${p.regime} (${p.pct_from_high52}% from 52W High | 50-DMA: ${p.dma50_fmt})`);
  }
  lines.push('');

  if (pm?.fii_dii) {
    const f = pm.fii_dii;
    const fii = f.fii_net_cr ?? 0;
    const dii = f.dii_net_cr ?? 0;
    const net = f.net_cr ?? (fii + dii);
    lines.push(`🏛️ *INSTITUTIONAL FLOWS:*`);
    lines.push(`• FII: ${fii >= 0 ? '+' : '-'}₹${Math.abs(Math.round(fii)).toLocaleString('en-IN')} Cr | DII: ${dii >= 0 ? '+' : '-'}₹${Math.abs(Math.round(dii)).toLocaleString('en-IN')} Cr`);
    lines.push(`• Combined Net: ${net >= 0 ? '+' : '-'}₹${Math.abs(Math.round(net)).toLocaleString('en-IN')} Cr (${f.trend || ''})`);
    lines.push('');
  }

  if (pm?.postmarket_pillars?.commodities) {
    const c = pm.postmarket_pillars.commodities;
    lines.push(`🛢️ *MCX & COMMODITIES (EVENING ACTIVE):*`);
    if (c.brent) lines.push(`• Brent Crude: $${c.brent.price} (${c.brent.change_pct >= 0 ? '+' : ''}${c.brent.change_pct}%)`);
    if (c.wti) lines.push(`• WTI Crude: $${c.wti.price} (${c.wti.change_pct >= 0 ? '+' : ''}${c.wti.change_pct}%)`);
    if (c.natgas) lines.push(`• Natural Gas: $${c.natgas.price} (${c.natgas.change_pct >= 0 ? '+' : ''}${c.natgas.change_pct}%)`);
    if (c.gold) lines.push(`• Gold: $${c.gold.price} (${c.gold.change_pct >= 0 ? '+' : ''}${c.gold.change_pct}%)`);
    if (c.silver) lines.push(`• Silver: $${c.silver.price} (${c.silver.change_pct >= 0 ? '+' : ''}${c.silver.change_pct}%)`);
    if (c.catalyst?.title) lines.push(`• Driver: ${c.catalyst.title}`);
    lines.push('');
  } else {
    lines.push(`🌐 *MACRO & COMMODITIES:*`);
    if (pm?.overnight?.SP500) {
      const sp = pm.overnight.SP500;
      lines.push(`• S&P 500: ${sp.val || '--'} (${sp.pct >= 0 ? '+' : ''}${sp.pct ?? 0}%)`);
    }
    if (pm?.brent) {
      const b = pm.brent;
      lines.push(`• Brent Crude: $${b.price || '--'} (${b.change_pct >= 0 ? '+' : ''}${b.change_pct ?? 0}%)`);
    }
    if (pm?.usdinr) {
      lines.push(`• USD/INR: ₹${pm.usdinr.price || '--'}`);
    }
    if (pm?.vix) {
      lines.push(`• India VIX: ${pm.vix.price} (${pm.vix.regime || 'Volatility'})`);
    }
    lines.push('');
  }

  if (pm?.postmarket_pillars?.earnings?.length) {
    lines.push(`📑 *AFTER-MARKET EARNINGS & FILINGS:*`);
    pm.postmarket_pillars.earnings.forEach((e, idx) => {
      lines.push(`${idx + 1}. ${e.title}`);
    });
    lines.push('');
  }

  if (pm?.pivots?.nifty) {
    const np = pm.pivots.nifty;
    const bp = pm.pivots.banknifty;
    lines.push(`🎯 *KEY FLOOR PIVOTS:*`);
    lines.push(`• NIFTY: S1 ${np.s1} | Pivot ${np.pivot} | R1 ${np.r1}`);
    if (bp) {
      lines.push(`• BANK NIFTY: S1 ${bp.s1} | Pivot ${bp.pivot} | R1 ${bp.r1}`);
    }
    lines.push('');
  }

  const topCats = (stories || [])
    .slice()
    .sort((a, b) => (b.score || 0) - (a.score || 0))
    .slice(0, 3);

  if (topCats.length) {
    lines.push(`⚡ *TOP MARKET CATALYSTS:*`);
    topCats.forEach((s, idx) => {
      const cleanTitle = (s.title || '').replace(/[\(\)\[\]"]/g, '').trim();
      lines.push(`${idx + 1}. ${cleanTitle}`);
    });
    lines.push('');
  }

  if (pm?.trader_take) {
    lines.push(`💡 *DESK TAKE:*`);
    lines.push(`${pm.trader_take}\n`);
  }

  lines.push(`🔗 Sourced institutional signals with zero noise: https://newsland.in`);
  return lines.join('\n');
}

function openShareModal() {
  const modal = $('share-modal');
  if (!modal) return;
  modal.hidden = false;
  document.body.style.overflow = 'hidden';

  // Render Visual Card onto Canvas
  const canvas = $('share-canvas');
  if (canvas) {
    drawShareCard(canvas, premarketData, briefing?.stories || []);
  }

  // Populate Text Memo
  const textArea = $('share-text-area');
  if (textArea) {
    textArea.value = generateShareTextMemo(premarketData, briefing?.stories || []);
  }
}

function closeShareModal() {
  const modal = $('share-modal');
  if (!modal) return;
  modal.hidden = true;
  document.body.style.overflow = '';
}

function initShareModal() {
  const triggerBtn = $('share-card-btn');
  if (triggerBtn) {
    triggerBtn.addEventListener('click', openShareModal);
  }

  const closeBtn = $('close-share-modal');
  if (closeBtn) {
    closeBtn.addEventListener('click', closeShareModal);
  }

  const backdrop = $('share-backdrop');
  if (backdrop) {
    backdrop.addEventListener('click', closeShareModal);
  }

  // Escape key closes modal
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      const modal = $('share-modal');
      if (modal && !modal.hidden) closeShareModal();
    }
  });

  // Tab Switcher
  const tabVisual = $('tab-visual-card');
  const tabText = $('tab-text-memo');
  const paneVisual = $('pane-visual-card');
  const paneText = $('pane-text-memo');

  if (tabVisual && tabText && paneVisual && paneText) {
    tabVisual.addEventListener('click', () => {
      tabVisual.classList.add('active');
      tabText.classList.remove('active');
      paneVisual.hidden = false;
      paneText.hidden = true;
    });

    tabText.addEventListener('click', () => {
      tabText.classList.add('active');
      tabVisual.classList.remove('active');
      paneText.hidden = false;
      paneVisual.hidden = true;
    });
  }

  // Action: Copy Canvas Image to Clipboard
  const copyImgBtn = $('copy-image-btn');
  const imgStatus = $('image-copy-status');
  if (copyImgBtn) {
    copyImgBtn.addEventListener('click', async () => {
      const canvas = $('share-canvas');
      if (!canvas) return;

      const setStatus = (msg, isErr) => {
        if (!imgStatus) return;
        imgStatus.textContent = msg;
        imgStatus.style.color = isErr ? 'var(--red-ticker)' : 'var(--green-ticker)';
        imgStatus.hidden = false;
        setTimeout(() => { imgStatus.hidden = true; }, 3500);
      };

      try {
        canvas.toBlob(async (blob) => {
          if (!blob) {
            setStatus('Failed to export image.', true);
            return;
          }
          if (navigator.clipboard && window.ClipboardItem) {
            try {
              await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
              setStatus('✓ Card image copied to clipboard! Paste directly into Slack or WhatsApp.');
              return;
            } catch (clipErr) {
              console.warn('ClipboardItem error, falling back to download:', clipErr);
            }
          }
          // Fallback to download if direct clipboard write fails
          triggerCanvasDownload(canvas);
          setStatus('✓ Image downloaded (direct clipboard paste not supported on this device).');
        }, 'image/png');
      } catch (err) {
        console.error('Error copying image:', err);
        triggerCanvasDownload(canvas);
        setStatus('✓ Image downloaded.');
      }
    });
  }

  // Action: Download Image PNG
  const downloadImgBtn = $('download-image-btn');
  if (downloadImgBtn) {
    downloadImgBtn.addEventListener('click', () => {
      const canvas = $('share-canvas');
      if (canvas) {
        triggerCanvasDownload(canvas);
        if (imgStatus) {
          imgStatus.textContent = '✓ High-res card downloaded as PNG.';
          imgStatus.style.color = 'var(--green-ticker)';
          imgStatus.hidden = false;
          setTimeout(() => { imgStatus.hidden = true; }, 3500);
        }
      }
    });
  }

  function triggerCanvasDownload(canvas) {
    const link = document.createElement('a');
    const dateStr = new Date().toISOString().slice(0, 10);
    link.download = `newsland-brief-${dateStr}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  }

  // Action: Copy Text Memo
  const copyTextBtn = $('copy-text-btn');
  const textStatus = $('text-copy-status');
  if (copyTextBtn) {
    copyTextBtn.addEventListener('click', async () => {
      const textArea = $('share-text-area');
      if (!textArea) return;
      try {
        await navigator.clipboard.writeText(textArea.value);
        if (textStatus) {
          textStatus.textContent = '✓ Memo text copied to clipboard!';
          textStatus.style.color = 'var(--green-ticker)';
          textStatus.hidden = false;
          setTimeout(() => { textStatus.hidden = true; }, 3000);
        }
      } catch (err) {
        textArea.select();
        document.execCommand('copy');
        if (textStatus) {
          textStatus.textContent = '✓ Memo text copied!';
          textStatus.hidden = false;
          setTimeout(() => { textStatus.hidden = true; }, 3000);
        }
      }
    });
  }

  // Action: Share on X (Twitter)
  const shareXBtn = $('share-x-btn');
  if (shareXBtn) {
    shareXBtn.addEventListener('click', () => {
      const dateStr = new Date().toLocaleDateString('en-IN', { ...ist, day: 'numeric', month: 'short' });
      const price = premarketData?.live_nifty_price || '--';
      const pts = premarketData?.live_pts ?? 0;
      const ptsSign = Number(pts) >= 0 ? '+' : '';
      const netCr = premarketData?.fii_dii?.net_cr ?? 0;
      const netSign = netCr >= 0 ? '+' : '-';
      const tweet = `📊 Newsland Pre-Market Brief (${dateStr}):\n• Nifty: ${price} (${ptsSign}${pts} pts)\n• FII/DII Net: ${netSign}₹${Math.abs(Math.round(netCr))} Cr\n• VIX: ${premarketData?.vix?.price || '--'}\n\nInstitutional signal. Zero noise 👇\n`;
      const url = `https://twitter.com/intent/tweet?text=${encodeURIComponent(tweet)}&url=${encodeURIComponent('https://newsland.in')}`;
      window.open(url, '_blank', 'noopener,noreferrer');
    });
  }

  // Action: Share on WhatsApp
  const shareWaBtn = $('share-wa-btn');
  if (shareWaBtn) {
    shareWaBtn.addEventListener('click', () => {
      const memo = generateShareTextMemo(premarketData, briefing?.stories || []);
      const url = `https://api.whatsapp.com/send?text=${encodeURIComponent(memo)}`;
      window.open(url, '_blank', 'noopener,noreferrer');
    });
  }
}

// Section Tabs
document.querySelectorAll('button.tab-btn[data-region]').forEach(b => {
  b.addEventListener('click', () => {
    region = b.dataset.region;
    document.querySelectorAll('button.tab-btn[data-region]').forEach(x => {
      x.classList.toggle('active', x === b);
      x.setAttribute('aria-selected', String(x === b));
    });
    if (region === 'Events') {
      stopHeroAutoPlay();
      $('hero-carousel').hidden = true;
      if ($('premarket-brief')) $('premarket-brief').hidden = true;
    } else {
      startHeroAutoPlay();
      if ($('premarket-brief') && premarketData) $('premarket-brief').hidden = false;
    }
    render();
  });
});

// Trending Keyword Clicks
document.addEventListener('click', e => {
  const pill = e.target.closest('.trend-pill');
  if (!pill) return;
  const word = pill.dataset.word;
  activeTrendingWord = (activeTrendingWord.toLowerCase() === word.toLowerCase()) ? '' : word;
  render();
});

// ============================================================================
// Phase 3: Instant Ticker Quick-Search & Command Menu
// ============================================================================

let currentXRayData = null;

const KNOWN_COMPANIES = [
  { symbol: 'RELIANCE.NS', name: 'Reliance Industries', ticker: 'RELIANCE', sector: 'Oil & Conglomerate' },
  { symbol: 'TCS.NS', name: 'Tata Consultancy Services', ticker: 'TCS', sector: 'IT Services' },
  { symbol: 'HDFCBANK.NS', name: 'HDFC Bank', ticker: 'HDFCBANK', sector: 'Private Banking' },
  { symbol: 'ICICIBANK.NS', name: 'ICICI Bank', ticker: 'ICICIBANK', sector: 'Private Banking' },
  { symbol: 'INFY.NS', name: 'Infosys', ticker: 'INFY', sector: 'IT Services' },
  { symbol: 'SBIN.NS', name: 'State Bank of India', ticker: 'SBIN', sector: 'Public Banking' },
  { symbol: 'BHARTIARTL.NS', name: 'Bharti Airtel', ticker: 'BHARTIARTL', sector: 'Telecom' },
  { symbol: 'ITC.NS', name: 'ITC Limited', ticker: 'ITC', sector: 'FMCG' },
  { symbol: 'LT.NS', name: 'Larsen & Toubro', ticker: 'LT', sector: 'Infrastructure' },
  { symbol: 'TATAMOTORS.NS', name: 'Tata Motors', ticker: 'TATAMOTORS', sector: 'Automobile' },
  { symbol: 'BAJFINANCE.NS', name: 'Bajaj Finance', ticker: 'BAJFINANCE', sector: 'NBFC / Lending' },
  { symbol: 'MARUTI.NS', name: 'Maruti Suzuki', ticker: 'MARUTI', sector: 'Automobile' },
  { symbol: 'SUNPHARMA.NS', name: 'Sun Pharma', ticker: 'SUNPHARMA', sector: 'Pharmaceuticals' },
  { symbol: 'TITAN.NS', name: 'Titan Company', ticker: 'TITAN', sector: 'Consumer & Jewellery' },
  { symbol: 'TATASTEEL.NS', name: 'Tata Steel', ticker: 'TATASTEEL', sector: 'Metals & Mining' },
  { symbol: 'JSWSTEEL.NS', name: 'JSW Steel', ticker: 'JSWSTEEL', sector: 'Metals & Mining' },
  { symbol: 'HINDALCO.NS', name: 'Hindalco Industries', ticker: 'HINDALCO', sector: 'Metals & Aluminium' },
  { symbol: 'VEDL.NS', name: 'Vedanta Limited', ticker: 'VEDL', sector: 'Natural Resources' },
  { symbol: 'ONGC.NS', name: 'Oil & Natural Gas Corp', ticker: 'ONGC', sector: 'Oil & Gas' },
  { symbol: 'BPCL.NS', name: 'Bharat Petroleum', ticker: 'BPCL', sector: 'Oil Marketing' },
  { symbol: 'NTPC.NS', name: 'NTPC Limited', ticker: 'NTPC', sector: 'Power Generation' },
  { symbol: 'ADANIENT.NS', name: 'Adani Enterprises', ticker: 'ADANIENT', sector: 'Infrastructure' },
  { symbol: 'WIPRO.NS', name: 'Wipro Limited', ticker: 'WIPRO', sector: 'IT Services' },
  { symbol: 'HCLTECH.NS', name: 'HCL Technologies', ticker: 'HCLTECH', sector: 'IT Services' },
  { symbol: 'TECHM.NS', name: 'Tech Mahindra', ticker: 'TECHM', sector: 'IT Services' },
  { symbol: 'INDIGO.NS', name: 'InterGlobe Aviation', ticker: 'INDIGO', sector: 'Aviation' },
  { symbol: 'DLF.NS', name: 'DLF Limited', ticker: 'DLF', sector: 'Real Estate' },
  { symbol: 'GODREJPROP.NS', name: 'Godrej Properties', ticker: 'GODREJPROP', sector: 'Real Estate' },
  { symbol: 'HAL.NS', name: 'Hindustan Aeronautics', ticker: 'HAL', sector: 'Aerospace & Defence' },
  { symbol: 'BEL.NS', name: 'Bharat Electronics', ticker: 'BEL', sector: 'Defence Electronics' },
  { symbol: 'MAZDOCK.NS', name: 'Mazagon Dock', ticker: 'MAZDOCK', sector: 'Defence Shipbuilding' },
  { symbol: 'DIXON.NS', name: 'Dixon Technologies', ticker: 'DIXON', sector: 'Electronics' },
  { symbol: 'VOLTAS.NS', name: 'Voltas Limited', ticker: 'VOLTAS', sector: 'Consumer Durables' },
  { symbol: 'MUTHOOTFIN.NS', name: 'Muthoot Finance', ticker: 'MUTHOOTFIN', sector: 'Gold Finance' },
  { symbol: 'KALYANKJIL.NS', name: 'Kalyan Jewellers', ticker: 'KALYANKJIL', sector: 'Gems & Jewellery' },
  { symbol: 'ASIANPAINT.NS', name: 'Asian Paints', ticker: 'ASIANPAINT', sector: 'Paints & Coatings' },
  { symbol: 'CIPLA.NS', name: 'Cipla Limited', ticker: 'CIPLA', sector: 'Pharmaceuticals' },
  { symbol: 'MRF.NS', name: 'MRF Tyres', ticker: 'MRF', sector: 'Automobile Components' },
  { symbol: 'APOLLOTYRE.NS', name: 'Apollo Tyres', ticker: 'APOLLOTYRE', sector: 'Automobile Components' },
  { symbol: 'TSM', name: 'TSMC', ticker: 'TSM', sector: 'Semiconductors' },
  { symbol: 'NVDA', name: 'NVIDIA Corp', ticker: 'NVDA', sector: 'AI Semiconductors' },
  { symbol: 'AAPL', name: 'Apple Inc', ticker: 'AAPL', sector: 'Consumer Tech' }
];

function renderSearchDropdown(query) {
  const drop = $('search-dropdown');
  if (!drop) return;
  const q = (query || '').trim().toLowerCase();

  if (!q) {
    drop.innerHTML = `
      <div class="search-drop-section">
        <span class="search-drop-title">POPULAR &amp; WATCHLIST TICKERS</span>
        <div class="search-quick-tickers">
          <button class="quick-ticker-pill" data-sym="RELIANCE.NS">RELIANCE</button>
          <button class="quick-ticker-pill" data-sym="TCS.NS">TCS</button>
          <button class="quick-ticker-pill" data-sym="HDFCBANK.NS">HDFC BANK</button>
          <button class="quick-ticker-pill" data-sym="INFY.NS">INFOSYS</button>
          <button class="quick-ticker-pill" data-sym="ICICIBANK.NS">ICICI BANK</button>
          <button class="quick-ticker-pill" data-sym="TATAMOTORS.NS">TATA MOTORS</button>
          <button class="quick-ticker-pill" data-sym="BAJFINANCE.NS">BAJAJ FINANCE</button>
          <button class="quick-ticker-pill" data-sym="BRENT">BRENT CRUDE</button>
          <button class="quick-ticker-pill" data-sym="GOLD">GOLD</button>
        </div>
      </div>
      <div class="search-drop-footer">
        <span>Press ⌘K or / to search anytime</span>
        <span>Esc to close</span>
      </div>
    `;
    drop.hidden = false;
    return;
  }

  // Filter matching companies
  const matchedTickers = KNOWN_COMPANIES.filter(c =>
    c.ticker.toLowerCase().includes(q) ||
    c.name.toLowerCase().includes(q) ||
    c.sector.toLowerCase().includes(q) ||
    c.symbol.toLowerCase().includes(q)
  ).slice(0, 5);

  // Filter matching stories from current briefing
  const matchedStories = (briefing?.stories || []).filter(s =>
    s.title.toLowerCase().includes(q) ||
    (s.category && s.category.toLowerCase().includes(q))
  ).slice(0, 3);

  let html = '';

  if (matchedTickers.length) {
    html += `
      <div class="search-drop-section">
        <span class="search-drop-title">COMPANY TICKERS · INSTANT X-RAY</span>
        ${matchedTickers.map(t => `
          <div class="search-ticker-item" data-sym="${esc(t.symbol)}">
            <div class="search-ticker-left">
              <span class="search-ticker-badge">${esc(t.ticker)}</span>
              <div class="search-ticker-meta">
                <span class="search-ticker-name">${esc(t.name)}</span>
                <span class="search-ticker-sector">${esc(t.sector)}</span>
              </div>
            </div>
            <button class="search-xray-cta">Open X-Ray ↗</button>
          </div>
        `).join('')}
      </div>
    `;
  }

  if (matchedStories.length) {
    html += `
      <div class="search-drop-section">
        <span class="search-drop-title">HEADLINE CATALYSTS</span>
        ${matchedStories.map(s => `
          <div class="search-story-item" data-id="${esc(s.id)}" data-url="${safeUrl(s.url)}">
            <span class="search-story-title">${esc(s.title)}</span>
            <span class="search-story-meta">${esc(s.sources?.[0]?.name || s.source || 'Wire')} · ${timeAgo(s.published)}</span>
          </div>
        `).join('')}
      </div>
    `;
  }

  if (!matchedTickers.length && !matchedStories.length) {
    html += `
      <div class="search-drop-section">
        <span class="search-drop-title">NO DIRECT MATCHES</span>
        <div style="font-size:11px; color:var(--ink-muted); padding: 4px 0;">
          Press Enter to run broadsheet search for "${esc(q)}"
        </div>
      </div>
    `;
  }

  html += `
    <div class="search-drop-footer">
      <span>Press Enter to filter full broadsheet</span>
      <span>Esc to close</span>
    </div>
  `;

  drop.innerHTML = html;
  drop.hidden = false;
}

function initInstantTickerSearch() {
  const input = $('search-input');
  const drop = $('search-dropdown');
  const wrap = $('search-wrap');
  const clearBtn = $('search-clear');
  if (!input || !drop) return;

  input.addEventListener('focus', () => {
    renderSearchDropdown(input.value);
  });

  input.addEventListener('input', e => {
    searchQuery = e.target.value;
    if (clearBtn) clearBtn.hidden = !searchQuery;
    if (wrap) wrap.classList.toggle('has-value', Boolean(searchQuery));
    renderSearchDropdown(searchQuery);
    render();
  });

  input.addEventListener('search', () => {
    if (!input.value) {
      searchQuery = '';
      if (clearBtn) clearBtn.hidden = true;
      if (wrap) wrap.classList.remove('has-value');
      render();
      drop.hidden = true;
    }
  });

  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      input.value = '';
      searchQuery = '';
      clearBtn.hidden = true;
      if (wrap) wrap.classList.remove('has-value');
      input.focus();
      render();
      renderSearchDropdown('');
    });
  }

  // Handle clicks inside search dropdown
  drop.addEventListener('click', e => {
    const tickerItem = e.target.closest('.search-ticker-item');
    if (tickerItem) {
      const sym = tickerItem.dataset.sym;
      if (sym) {
        drop.hidden = true;
        openCompanyXRay(sym);
      }
      return;
    }

    const quickPill = e.target.closest('.quick-ticker-pill');
    if (quickPill) {
      const sym = quickPill.dataset.sym;
      if (sym) {
        drop.hidden = true;
        openCompanyXRay(sym);
      }
      return;
    }

    const storyItem = e.target.closest('.search-story-item');
    if (storyItem) {
      const url = storyItem.dataset.url;
      if (url && url !== '#') {
        window.open(url, '_blank', 'noopener,noreferrer');
      }
      return;
    }
  });

  // Close dropdown on outside click
  document.addEventListener('click', e => {
    if (!e.target.closest('.search-pill-wrap')) {
      if (drop && !drop.hidden) drop.hidden = true;
    }
  });

  // Keyboard navigation & global shortcuts
  document.addEventListener('keydown', e => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      input.focus();
      input.select();
      renderSearchDropdown(input.value);
      return;
    }

    if (e.key === '/' && document.activeElement !== input && document.activeElement !== $('watch-input') && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA') {
      e.preventDefault();
      input.focus();
      input.select();
      renderSearchDropdown(input.value);
      return;
    }

    if (e.key === 'Escape') {
      if (!drop.hidden) {
        drop.hidden = true;
        return;
      }
    }

    if (e.key === 'Enter' && document.activeElement === input) {
      drop.hidden = true;
    }
  });
}

// Off-Canvas Drawer (Hamburger)
$('menu-btn').addEventListener('click', () => $('drawer-modal').hidden = false);
$('close-drawer').addEventListener('click', () => $('drawer-modal').hidden = true);
$('drawer-backdrop').addEventListener('click', () => $('drawer-modal').hidden = true);

// Horizon switch in drawer
document.querySelectorAll('.horizon-btn').forEach(b => {
  b.addEventListener('click', () => {
    horizon = b.dataset.horizon;
    save('newsland.horizon', horizon);
    document.querySelectorAll('.horizon-btn').forEach(x => x.classList.toggle('active', x === b));
    render();
  });
});

// Filter checkboxes
$('watch-only').addEventListener('change', render);
$('new-only').addEventListener('change', render);

// Settings in drawer
$('font-serif-btn').addEventListener('click', () => applyFont('serif'));
$('font-sans-btn').addEventListener('click', () => applyFont('sans'));

document.querySelectorAll('.size-opt').forEach(btn => {
  btn.addEventListener('click', () => applySize(btn.dataset.sizeVal));
});
if ($('font-dec')) $('font-dec').addEventListener('click', () => {
  const sizes = ['sm', 'md', 'lg'];
  const idx = sizes.indexOf(currentSize);
  if (idx > 0) applySize(sizes[idx - 1]);
});
if ($('font-inc')) $('font-inc').addEventListener('click', () => {
  const sizes = ['sm', 'md', 'lg'];
  const idx = sizes.indexOf(currentSize);
  if (idx < sizes.length - 1) applySize(sizes[idx + 1]);
});

document.querySelectorAll('.theme-opt').forEach(btn => {
  btn.addEventListener('click', () => applyTheme(btn.dataset.themeVal));
});

// Refresh button
$('refresh').addEventListener('click', load);

// Sources modal in drawer
$('sources-button').addEventListener('click', () => $('source-modal').hidden = false);
$('close-sources').addEventListener('click', () => $('source-modal').hidden = true);
$('sources-backdrop').addEventListener('click', () => $('source-modal').hidden = true);

// Watchlist Form
$('watch-form').addEventListener('submit', e => {
  e.preventDefault();
  const term = $('watch-input').value.trim();
  if (term && /[a-z0-9]/i.test(term) && !watchlist.some(w => w.toLowerCase() === term.toLowerCase())) {
    watchlist.push(term);
    save('newsland.watchlist', watchlist);
    $('watch-input').value = '';
    renderWatch();
    render();
  }
});

// Click delegation: watchlist remove & feedback
document.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;

  if (b.dataset.remove !== undefined) {
    watchlist.splice(Number(b.dataset.remove), 1);
    save('newsland.watchlist', watchlist);
    renderWatch();
    render();
    return;
  }

  if (b.dataset.feedback) {
    const id = b.dataset.id;
    if (b.dataset.feedback === 'useful') {
      if (feedback[id] === 'useful') delete feedback[id];
      else feedback[id] = 'useful';
    } else if (b.dataset.feedback === 'hide') {
      feedback[id] = 'hide';
    }
    save('newsland.feedback', feedback);
    render();
    return;
  }

  const a = e.target.closest('a');
  if (a) {
    const card = a.closest('.feed-card');
    if (card && card.dataset.storyId) {
      markStoryAsRead(card.dataset.storyId);
    }
  }
});
