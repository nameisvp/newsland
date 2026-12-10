import { fetchAllMarketTickers, fetchChartQuote } from './market.js';

import SOURCES from '../../sources.json' with { type: 'json' };
import { assessStory, detectRegion, groupStories, isIrrelevant, parseDate } from '../../lib/engine.mjs';

function decodeEntities(str) {
  if (!str) return '';
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTag(block, tag) {
  const rx = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'i');
  const m = block.match(rx);
  return m ? decodeEntities(m[1]) : '';
}

function extractLink(block) {
  const plain = extractTag(block, 'link');
  if (plain && /^https?:\/\//i.test(plain)) return plain;
  const atomAlt = block.match(/<link[^>]*rel=["']alternate["'][^>]*href=["']([^"']+)["']/i)
    || block.match(/<link[^>]*href=["']([^"']+)["'][^>]*rel=["']alternate["']/i)
    || block.match(/<link[^>]*href=["']([^"']+)["']/i);
  return atomAlt ? decodeEntities(atomAlt[1]) : '';
}

async function hashId(str) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
  return Array.from(new Uint8Array(buf)).slice(0, 8).map(b => b.toString(16).padStart(2, '0')).join('');
}

async function fetchSource(source) {
  const status = { ...source, checked: new Date().toISOString(), status: 'ok', count: 0 };
  try {
    const resp = await fetch(source.url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'application/rss+xml, application/atom+xml, application/xml, text/xml, */*',
      },
      signal: AbortSignal.timeout(6000),
    });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const xml = await resp.text();
    const blocks = [...xml.matchAll(/<(?:item|entry)(?:\s[^>]*)?>([\s\S]*?)<\/(?:item|entry)>/gi)].slice(0, 80);
    if (!blocks.length) throw new Error('No entries');

    const nowSec = Date.now() / 1000;
    const stories = [];
    for (const m of blocks) {
      const block = m[1];
      const title = extractTag(block, 'title');
      const link = extractLink(block);
      if (!title || !/^https?:\/\//i.test(link)) continue;
      const summary = (extractTag(block, 'description') || extractTag(block, 'summary')).slice(0, 350);
      if (isIrrelevant(title, link)) continue;

      const dateStr = extractTag(block, 'pubDate') || extractTag(block, 'published') || extractTag(block, 'updated') || extractTag(block, 'dc:date');
      const published = parseDate(dateStr); // null when undated: never shown as just published
      if (published && (published > nowSec + 3600 || nowSec - published > 7 * 86400)) continue;

      const region = detectRegion(title, source.region);
      const assessment = assessStory(title, region, source.official);
      const id = await hashId(link);
      stories.push({
        id,
        title,
        url: link,
        published,
        region,
        official: source.official,
        sources: [{ name: source.name, url: link }],
        score: assessment.score,
        summary,
        category: assessment.category,
        reason: assessment.reason,
        matched: assessment.matched,
        tier: assessment.tier,
      });
    }
    status.count = stories.length;
    return { stories, status };
  } catch (err) {
    status.status = 'unavailable';
    status.error = String(err?.message || err).slice(0, 140);
    return { stories: [], status };
  }
}

export async function onRequestGet(context) {
  const { request, env } = context;
  const cache = caches.default;
  const cacheKey = new Request(new URL('/api/briefing', request.url).toString(), { method: 'GET' });
  const cached = await cache.match(cacheKey);
  if (cached) return cached;

  const [baseRes, feedResults, marketTickers, overnightRes] = await Promise.all([
    env?.ASSETS ? env.ASSETS.fetch(new Request(new URL('/data/briefing.json', request.url))).then(r => r.ok ? r.json() : null).catch(() => null) : Promise.resolve(null),
    Promise.all(SOURCES.map(fetchSource)),
    fetchAllMarketTickers().catch(() => []),
    Promise.allSettled([
      fetchChartQuote('^GSPC').then(q => ['SP500', q]),
      fetchChartQuote('^IXIC').then(q => ['NASDAQ', q]),
      fetchChartQuote('^TNX').then(q => ['US10Y', q]),
    ]),
  ]);

  const rawStories = feedResults.flatMap(r => r.stories);
  const sources = feedResults.map(r => r.status);
  const live = rawStories.length >= 10;
  const stories = live ? groupStories(rawStories) : (baseRes?.stories || []);

  // Merge live quotes into premarket brief while preserving pivots, posture, FII/DII, sector breadth
  let premarket = baseRes?.premarket ? { ...baseRes.premarket } : null;
  if (premarket && marketTickers.length) {
    const byKey = Object.fromEntries(marketTickers.map(t => [t.key, t]));
    const nifty = byKey.NIFTY;
    const vix = byKey.INDIAVIX;
    const brent = byKey.BRENT;
    const usdinr = byKey.USDINR;
    const nowIso = new Date().toISOString();
    premarket.quote_updated = nowIso;
    if (nifty) {
      premarket.quote_date = nifty.quote_date || premarket.quote_date;
      premarket.live_nifty_price = nifty.price;
      premarket.live_pts = Math.round(nifty.change);
      premarket.live_pct = nifty.change_pct;
      premarket.nifty_prev_close = nifty.prev_close_fmt;
    }
    if (vix) {
      const vp = vix.price_raw;
      premarket.vix = {
        price: vp.toFixed(2),
        change: `${vix.change >= 0 ? '+' : ''}${vix.change.toFixed(2)}`,
        change_pct: `${vix.change_pct >= 0 ? '+' : ''}${vix.change_pct.toFixed(2)}%`,
        regime: vp < 13 ? 'Calm / Low Vol' : vp < 17 ? 'Normal Volatility' : vp < 22 ? 'Elevated Swings' : 'High Fear',
      };
    }
    if (brent) premarket.brent = brent;
    if (usdinr) premarket.usdinr = usdinr;
    if (overnightRes?.length) {
      const overnight = { ...(premarket.overnight || {}) };
      for (const r of overnightRes) {
        if (r.status === 'fulfilled' && r.value) {
          const [k, q] = r.value;
          if (q.price != null && q.prev) {
            overnight[k] = {
              val: k === 'US10Y' ? `${q.price.toFixed(2)}%` : Math.round(q.price).toLocaleString('en-US'),
              pct: Math.round(((q.price / q.prev) - 1) * 10000) / 100,
              date: q.quoteDate || overnight[k]?.date,
            };
          }
        }
      }
      premarket.overnight = overnight;
    }
  }

  const payload = {
    // Saved stories keep their own timestamp so old news never looks fresh.
    updated: live ? new Date().toISOString() : (baseRes?.updated || null),
    stories,
    sources,
    refreshing: false,
    calendar: baseRes?.calendar || { checked: Date.now() / 1000, status: 'ok' },
    premarket,
  };

  const response = new Response(JSON.stringify(payload), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=120, s-maxage=180',
      'Access-Control-Allow-Origin': '*',
    },
  });
  context.waitUntil(cache.put(cacheKey, response.clone()));
  return response;
}
