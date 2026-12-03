const MARKET_SYMBOLS = {
  SENSEX:   { yf: '^BSESN',    label: 'Sensex',      unit: '' },
  NIFTY:    { yf: '^NSEI',     label: 'Nifty 50',    unit: '' },
  INDIAVIX: { yf: '^INDIAVIX', label: 'India VIX',   unit: '' },
  GOLD:     { yf: 'GC=F',      label: 'Gold',        unit: 'USD/oz' },
  SILVER:   { yf: 'SI=F',      label: 'Silver',      unit: 'USD/oz' },
  BRENT:    { yf: 'BZ=F',      label: 'Brent Crude', unit: 'USD/bbl' },
  WTI:      { yf: 'CL=F',      label: 'WTI Crude',   unit: 'USD/bbl' },
  NATGAS:   { yf: 'NG=F',      label: 'Natural Gas', unit: 'USD/MMBtu' },
  USDINR:   { yf: 'INR=X',     label: 'INR / USD',   unit: '' },
};

function fmtPrice(val, key) {
  if (key === 'SENSEX' || key === 'NIFTY') {
    return Math.round(val).toLocaleString('en-US');
  }
  return val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export async function fetchChartQuote(yfSymbol) {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yfSymbol)}?range=5d&interval=1d`;
  const resp = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; Newsland/1.0)' },
    signal: AbortSignal.timeout(5000),
  });
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  const data = await resp.json();
  const result = data?.chart?.result?.[0];
  if (!result) throw new Error('No chart result');
  const meta = result.meta || {};
  const closes = (result.indicators?.quote?.[0]?.close || []).filter(v => v != null);
  const timestamps = result.timestamp || [];
  const price = meta.regularMarketPrice ?? closes[closes.length - 1];
  const prev = meta.chartPreviousClose ?? meta.previousClose ?? (closes.length >= 2 ? closes[closes.length - 2] : null);
  const lastTs = meta.regularMarketTime ?? timestamps[timestamps.length - 1];
  const quoteDate = lastTs ? new Date(lastTs * 1000).toISOString().slice(0, 10) : null;
  return {
    price,
    prev,
    quoteDate,
    yearHigh: meta.fiftyTwoWeekHigh ?? null,
    yearLow: meta.fiftyTwoWeekLow ?? null,
  };
}

export async function fetchAllMarketTickers() {
  const entries = Object.entries(MARKET_SYMBOLS);
  const results = await Promise.allSettled(
    entries.map(async ([key, cfg]) => {
      const q = await fetchChartQuote(cfg.yf);
      if (q.price == null || !q.prev) return null;
      const chg = q.price - q.prev;
      const pct = (chg / q.prev) * 100;
      let range_52w = null;
      if (q.yearHigh != null && q.yearLow != null && q.yearHigh > q.yearLow) {
        const pos_pct = Math.round(Math.max(0, Math.min(100, ((q.price - q.yearLow) / (q.yearHigh - q.yearLow)) * 100)) * 10) / 10;
        const pct_from_high = Math.round(((q.price - q.yearHigh) / q.yearHigh) * 10000) / 100;
        range_52w = {
          low: Math.round(q.yearLow * 100) / 100,
          high: Math.round(q.yearHigh * 100) / 100,
          low_fmt: fmtPrice(q.yearLow, key),
          high_fmt: fmtPrice(q.yearHigh, key),
          pos_pct,
          pct_from_high,
        };
      }
      return {
        key,
        quote_date: q.quoteDate,
        label: cfg.label,
        price: fmtPrice(q.price, key),
        price_raw: Math.round(q.price * 10000) / 10000,
        prev_close: Math.round(q.prev * 10000) / 10000,
        prev_close_fmt: fmtPrice(q.prev, key),
        change: Math.round(chg * 10000) / 10000,
        change_pct: Math.round(pct * 100) / 100,
        direction: pct >= 0 ? 'up' : 'down',
        unit: cfg.unit,
        range_52w,
      };
    })
  );
  return results
    .filter(r => r.status === 'fulfilled' && r.value)
    .map(r => r.value);
}

export async function onRequestGet(context) {
  const { request, env } = context;
  const cache = caches.default;
  const cacheKey = new Request(new URL('/api/market', request.url).toString(), { method: 'GET' });
  const cached = await cache.match(cacheKey);
  if (cached) return cached;

  try {
    const tickers = await fetchAllMarketTickers();
    if (tickers.length >= 3) {
      const payload = {
        updated: new Date().toISOString(),
        tickers,
        source: 'yfinance-edge',
      };
      const response = new Response(JSON.stringify(payload), {
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'public, max-age=120, s-maxage=120',
          'Access-Control-Allow-Origin': '*',
        },
      });
      context.waitUntil(cache.put(cacheKey, response.clone()));
      return response;
    }
  } catch (_) {}

  // Fallback to static asset
  if (env?.ASSETS) {
    return env.ASSETS.fetch(new Request(new URL('/data/market.json', request.url)));
  }
  return new Response(JSON.stringify({ updated: null, tickers: [], source: 'unavailable' }), {
    status: 503,
    headers: { 'Content-Type': 'application/json' },
  });
}
