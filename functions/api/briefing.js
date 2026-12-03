import { fetchAllMarketTickers, fetchChartQuote } from './market.js';

const SOURCES = [
  { name: 'Mint Markets',      url: 'https://www.livemint.com/rss/markets',                                region: 'India',  official: false },
  { name: 'Mint Companies',    url: 'https://www.livemint.com/rss/companies',                              region: 'India',  official: false },
  { name: 'SEBI',              url: 'https://www.sebi.gov.in/sebirss.xml',                                 region: 'India',  official: true  },
  { name: 'Federal Reserve',   url: 'https://www.federalreserve.gov/feeds/press_monetary.xml',             region: 'Global', official: true  },
  { name: 'US BLS',            url: 'https://www.bls.gov/feed/bls_latest.rss',                             region: 'Global', official: true  },
  { name: 'Investing.com',     url: 'https://www.investing.com/rss/news.rss',                              region: 'Global', official: false },
  { name: 'CNBC World',        url: 'https://www.cnbc.com/id/100727362/device/rss/rss.html',               region: 'Global', official: false },
  { name: 'Zerodha Pulse',     url: 'https://pulse.zerodha.com/feed.php',                                  region: 'India',  official: false },
  { name: 'ET Markets',        url: 'https://economictimes.indiatimes.com/markets/rssfeeds/1977021501.cms',region: 'India',  official: false },
  { name: 'ET Economy',        url: 'https://economictimes.indiatimes.com/news/economy/rssfeeds/1373380680.cms', region: 'India', official: false },
  { name: 'Business Standard', url: 'https://www.business-standard.com/rss/markets-106.rss',               region: 'India',  official: false },
  { name: 'CNBC-TV18',         url: 'https://www.cnbctv18.com/commonfeeds/v1/cne/rss/market.xml',          region: 'India',  official: false },
  { name: 'NDTV Profit',       url: 'https://feeds.feedburner.com/ndtvprofit-latest',                      region: 'India',  official: false },
  { name: 'ET Recos',          url: 'https://economictimes.indiatimes.com/markets/stocks/recos/rssfeeds/2143429.cms', region: 'India', official: false },
];

const RULES = [
  ['Monetary policy', /\b(rbi|federal reserve|fed|fomc|repo|rate cut|rate hike|interest rates?|ecb|bank of japan|monetary policy)\b/i, 5, 'Rates and liquidity can influence valuations, borrowing costs and banks.'],
  ['Economic data', /\b(cpi|inflation|payrolls?|jobs report|jobs data|employment situation|unemployment|gdp|pmi|producer price|job openings|nonfarm|economic indicators?|exports?|imports?|trade balance|trade data|current account|forex reserves?|fiscal deficit)\b/i, 4, 'Compare the release with expectations; the surprise can affect rates and risk appetite.'],
  ['Regulation', /\b(sebi|circular|derivatives|futures|margin rules|regulat\w*|tariffs?|sanctions?|exchange rules?|trade talks?|trade deals?|trade agreements?|trade negotiations?)\b/i, 4, 'Check who is covered, whether it is proposed or final, and its effective date.'],
  ['Earnings', /\b(earnings|quarterly results|guidance|profit|revenue|q[1-4]|pat|ebitda)\b/i, 3, 'Compare results and guidance with expectations for the company and its sector.'],
  ['Energy & geopolitics', /\b(crude|oil|opec|war|missile|ceasefire|invasion|strait|shipping|geopolit\w*|hostilities)\b/i, 4, 'Energy costs and disruption can affect Indian inflation, import costs and exposed sectors.'],
  ['Market flows', /\b(fii|fpi|dii|treasury|bond yields?|rupee|dollar|foreign investors|nifty|sensex|hang seng|nikkei|kospi|shanghai|msci|equity flows?|market indices|stock market|asian stocks|european stocks|us stocks|chipmakers?|wall street)\b/i, 3, 'Flows, currency and yields provide context for Indian equity risk appetite.'],
];

const NOISE = /\b(stocks to buy|buy or sell|multibagger|target price|horoscope|stock recommendations|technical picks|box office|movie review|celebrity|wedding|marriage|engaged|fianc[eé]|dating|rumours|sports betting|iphone deals?|gmp today|grey market premium)\b|recovery certificate|remittance order|release order|settlement order|verification system|notice of demand|notice of attachment|appeal no\.|summons|case status|decree holder|searched (?:his|her|their) home|feud explained|campaigns in [a-z]+|banning \d+ media|judge indefinitely blocks|\b(?:cmo|cco|clo|director|officer|general counsel|chief [a-z]+ officer)\b.*?\b(?:sells?|disposes?|buys?)\b.*?\$\d{1,3},\d{3}\b/i;

const IRRELEVANT_PATTERNS = /\b(cricket|test ton|test match|ipl|wpl|bcci|icc|world cup|asia cup|t20|odi|innings|wicket|bowler|batsman|batsmen|batting|bowling|runs in|century|hat-trick|fifa|football|soccer|tennis|badminton|hockey|kabaddi|olympics|medal|coach|captaincy|rishabh pant|virat kohli|rohit sharma|ms dhoni|jasprit bumrah|kl rahul|hardik pandya|babar azam|gilchrist|mccullum|live streaming|match prediction|when and where to watch|pitch report|toss updates?|rising stars match|playing xi|squad announced|water crisis|water supply|water cut|supply disruption|pipeline burst|sewage|drainage|drinking water|potholes|auto strike|taxi strike|cab strike|bus strike|metro strike|commuters need to know|traffic advisory|traffic jam|route diverted|route diversion|local train delayed|road closed|panvel residents|mumbai commuters|pune commuters|delhi commuters|thane and other maharashtra cities|weather forecast|heavy rains?|heatwave|dense fog|aqi level|air pollution in|air quality index|gta\s*[56v]|grand theft auto|playstation|xbox|video game|pubg|bgmi|pavel durov|telegram jibe|viral video|meme|box office collection|ott release|movie review|trailer out|teaser out|horoscope|astrology|tarot|rashifal|zodiac|thanksgiving holiday|delayed ahead of thanksgiving|flight delays? ahead of thanksgiving|holiday travel rush|black friday sales)\b/i;

const IRRELEVANT_URL_PATTERNS = /\/(?:sports|cricket|entertainment|lifestyle|trending|viral|travel|gaming|astrology|bollywood|horoscope)\//i;

const INDIA_MARKET_PATTERNS = /(₹|\brs\.?\s*\d|\bcrores?\b|\bcr\b|\blakhs?\b|\b(?:nifty|sensex|rupee|inr|paise|rbi|sebi|bse|nse|dalal street|d-street|india|indian|new delhi|mumbai|bengaluru|hyderabad|chennai|kolkata|finmin|nirmala sitharaman|saktikanta das|gst council|fii|dii|fpi|reliance|ril|tcs|infosys|infy|hdfc|icici|sbi|axis bank|kotak|itc|l&t|tata motors|tata steel|tata power|maruti|bharti airtel|airtel|adani|swiggy|zomato|paytm|indusind|apl apollo|tbz|aurobindo|nalco|iifl|sterlite|paradeep|persistent|dabur|eicher|bajaj|vedanta|hindalco|jsw|ongc|bpcl|ioc|bhel|lic|coforge|meesho|triveni|hindustan copper|power grid|dr reddy|sun pharma|cipla|divis|kathpalia)\b)/i;

const PURE_GLOBAL_PATTERNS = /\b(wall street|nasdaq|s&p 500|s&p|dow jones|dow|nyse|fed|federal reserve|fomc|jerome powell|us inflation|us economy|us jobs|us stocks|us treasury|treasury yields|treasury futures|treasuries|dollar edges|dollar firms|dollar index|dxy|greenback|yen softens|yen|yuan|euro|pound sterling|trump|biden|white house|pentagon|yemen|houthi|saudi oil|saudi aramco|saudi arabia|saudi|opec|iran|tehran|israel|gaza|lebanon|beirut|middle east|ukraine|russia|putin|zelenskyy|china|chinese|beijing|xi jinping|taiwan\w*|tsmc|south korea\w*|korea\w*|kospi|seoul|tokyo|japan\w*|nikkei|bank of japan|boj|australia\w*|south australian|sydney|bhp|rio tinto|indonesia\w*|prabowo|dalio|jakarta|ecb|european central bank|eurozone|frankfurt|london|ftse|bank of england|anthropic|openai|chatgpt|sam altman|coreweave|sellas|momentus|thanksgiving|global stocks|global equities)\b/i;

const GLOBAL_COMMODITY_PATTERNS = /\b(copper|crude|brent|wti|gold|silver|bullion|metals? turmoil)\b.*(?:\$|\busd\b|iran war|opec|global)|(?:\$|\busd\b).*(?:copper|crude|brent|wti|metals?)/i;

const MARKET_ACTION = /\b(cuts?|hikes?|holds?|keeps?|raises?|lowers?|beats?|misses?|surges?|jumps?|plunges?|falls?|drops?|rises?|dips?|slumps?|declin\w*|retreat\w*|weak\w*|strengthen\w*|weaken\w*|sell.?offs?|approves?|bans?|releases?|announces?|orders?|suspends?|delays?|tightens?|eases?)\b/i;
const INDIA_LINK = /\b(india|indian|rbi|sebi|rupee|nifty|sensex|nse|bse|mumbai|new delhi)\b/i;
const LOW_SIGNAL = /\b(opinion|explainer|what to know|what it means|top stocks|best stocks|should you|price target|analyst pick|reshaped markets|look back|year in review|retrospective|charts indicate|technical indicators|dead cat bounce)\b/i;
const COMPANY_SHARE_MOVE = /\b(shares?|share price|stock)\b.{0,70}\b(soars?|surges?|jumps?|rall(?:y|ies)|rises?|falls?|drops?|crashes?|slumps?|plunges?|lower circuit|upper circuit|52.week low|record high)\b|\b(soars?|surges?|jumps?|rall(?:y|ies)|rises?|falls?|drops?|crashes?|slumps?|plunges?)\b.{0,70}\b(shares?|share price|stock)\b/i;

const COMPANY_DISPLAY_MAP = {
  'tcs': 'TCS', 'infosys': 'Infosys', 'infy': 'Infosys', 'wipro': 'Wipro',
  'reliance': 'Reliance', 'ril': 'Reliance', 'ongc': 'ONGC', 'oil india': 'Oil India',
  'bpcl': 'BPCL', 'hpcl': 'HPCL', 'ioc': 'IOC', 'asian paints': 'Asian Paints',
  'indigo': 'IndiGo', 'sbi': 'SBI', 'icici bank': 'ICICI Bank', 'icici': 'ICICI Bank',
  'hdfc bank': 'HDFC Bank', 'hdfc': 'HDFC Bank', 'axis bank': 'Axis Bank',
  'kotak bank': 'Kotak Bank', 'indusind bank': 'IndusInd Bank', 'indusind': 'IndusInd Bank',
  'tata motors': 'Tata Motors', 'tata steel': 'Tata Steel', 'tata power': 'Tata Power',
  'apl apollo': 'APL Apollo', 'jsw steel': 'JSW Steel', 'hindalco': 'Hindalco', 'vedanta': 'Vedanta',
  'bajaj finance': 'Bajaj Finance', 'bajaj auto': 'Bajaj Auto', 'maruti': 'Maruti Suzuki',
  'sun pharma': 'Sun Pharma', 'cipla': 'Cipla', 'titan': 'Titan', 'l&t': 'L&T',
  'bel': 'BEL', 'hal': 'HAL', 'adani': 'Adani', 'itc': 'ITC', 'tech mahindra': 'Tech Mahindra',
  'hcl tech': 'HCL Tech', 'ntpc': 'NTPC', 'swiggy': 'Swiggy', 'zomato': 'Zomato', 'paytm': 'Paytm',
  'nvidia': 'Nvidia', 'apple': 'Apple', 'tesla': 'Tesla', 'tsmc': 'TSMC',
};

const COMMON_FILLER = new Set('the a an and or to of in for on as at with by is are was were from after amid says said market markets stock stocks news live updates today what why how who when its their this that these those check here list into over under out up down than then share shares price prices point points gain gains jump jumps surge surges rally rallies rise rises slump slumps drop drops crash crashes tank tanks fall falls details ahead lies strong weak best top decode vs experts expert buzz buzzing trend trending key factors reasons behind buck trend day'.split(' '));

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

function detectStoryRegion(title, sourceRegion) {
  const t = String(title || '').trim();
  const hasIndia = INDIA_MARKET_PATTERNS.test(t);
  const hasGlobal = PURE_GLOBAL_PATTERNS.test(t) || GLOBAL_COMMODITY_PATTERNS.test(t);
  if (hasIndia && !hasGlobal) return 'India';
  if (hasGlobal && !hasIndia) return 'Global';
  if (hasIndia && hasGlobal) {
    return /\b(rupee|nifty|sensex|rbi|dalal street|india could gain|indian)\b/i.test(t) ? 'India' : 'Global';
  }
  if (/(\$\s*\d|\busd\b|\bcents?\b|\byen\b|\beuro\b|\bpounds?\b)/i.test(t) && !/(₹|\brs\.?|\binr\b|\bcrore|\blakh)/i.test(t)) {
    return 'Global';
  }
  return sourceRegion === 'India' ? 'India' : 'Global';
}

function assessStory(title, region, official) {
  const matches = RULES.filter(r => r[1].test(title));
  if (region === 'India' && !matches.length && COMPANY_SHARE_MOVE.test(title)) {
    matches.push(['Company move', null, 3, 'A named company or share-price move may affect that stock and its peers.']);
  }
  const category = matches[0]?.[0] || 'Other news';
  let score = matches.reduce((mx, r) => Math.max(mx, r[2]), 0);
  if (matches.length && official) score += 1;
  if (matches.length > 1) score += 1;
  if (matches.length && MARKET_ACTION.test(title)) score += 1;
  if (region === 'Global' && matches.length && INDIA_LINK.test(title)) score += 1;
  if (LOW_SIGNAL.test(title)) score -= 1;
  if (NOISE.test(title)) score -= 5;
  score = Math.max(0, score);
  const tier = score >= 6 ? 'Must know' : score >= 3 ? 'Watch' : 'More';
  const reason = matches[0]?.[3] || 'Key market catalyst driving market liquidity and session volatility.';
  return { score, category, matched: matches.map(r => r[0]), tier, reason };
}

function extractCompanies(title) {
  const tLow = String(title || '').toLowerCase();
  const found = [];
  const seen = new Set();
  for (const k of Object.keys(COMPANY_DISPLAY_MAP).sort((a, b) => b.length - a.length)) {
    if (new RegExp(`\\b${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(tLow)) {
      const name = COMPANY_DISPLAY_MAP[k];
      if (!seen.has(name)) {
        seen.add(name);
        found.push({ name, symbol: k });
      }
    }
  }
  return found;
}

function substantiveTokens(title) {
  const words = String(title || '').toLowerCase().replace(/[^\w\s]/g, ' ').split(/\s+/);
  return new Set(words.filter(w => w.length > 2 && !COMMON_FILLER.has(w)));
}

function shouldCluster(s1, s2) {
  if (Math.abs((s1.published || 0) - (s2.published || 0)) > 48 * 3600) return false;
  const t1 = s1.title.toLowerCase();
  const t2 = s2.title.toLowerCase();
  if (t1 === t2) return true;

  const w1 = substantiveTokens(t1);
  const w2 = substantiveTokens(t2);
  let inter = 0;
  for (const w of w1) if (w2.has(w)) inter++;
  const union = w1.size + w2.size - inter;
  const jaccard = union > 0 ? inter / union : 0;
  const minLen = Math.min(w1.size, w2.size);

  if (jaccard >= 0.28 || (minLen >= 3 && inter / minLen >= 0.45) || inter >= 4) return true;
  if (/\b(rupee|inr|dollar)\b/.test(t1) && /\b(rupee|inr|dollar)\b/.test(t2) &&
      /\b(gain|rise|fall|slump|drop|paise|against)\b/.test(t1) && /\b(gain|rise|fall|slump|drop|paise|against)\b/.test(t2)) return true;
  if (/\b(sensex|nifty|market)\b/.test(t1) && /\b(sensex|nifty|market)\b/.test(t2) &&
      /\b(down|slump|fall|falls|crash|drop|live|points|pts)\b/.test(t1) && /\b(down|slump|fall|falls|crash|drop|live|points|pts)\b/.test(t2)) return true;
  return false;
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
    const blocks = [...xml.matchAll(/<(?:item|entry)(?:\s[^>]*)?>([\s\S]*?)<\/(?:item|entry)>/gi)].slice(0, 60);
    if (!blocks.length) throw new Error('No entries');

    const nowSec = Date.now() / 1000;
    const stories = [];
    for (const m of blocks) {
      const block = m[1];
      const title = extractTag(block, 'title');
      const link = extractLink(block);
      if (!title || !/^https?:\/\//i.test(link)) continue;
      const summary = (extractTag(block, 'description') || extractTag(block, 'summary')).slice(0, 350);
      if (IRRELEVANT_URL_PATTERNS.test(link) || IRRELEVANT_PATTERNS.test(title) || NOISE.test(title)) continue;

      const dateStr = extractTag(block, 'pubDate') || extractTag(block, 'published') || extractTag(block, 'updated') || extractTag(block, 'dc:date');
      const parsedMs = dateStr ? Date.parse(dateStr) : NaN;
      const published = Number.isFinite(parsedMs) ? Math.floor(parsedMs / 1000) : Math.floor(nowSec);
      if (published > nowSec + 3600 || nowSec - published > 7 * 86400) continue;

      const region = detectStoryRegion(title, source.region);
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
        companies: extractCompanies(title),
        why_it_matters: assessment.reason,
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

function groupStories(rawStories) {
  const sorted = [...rawStories].sort((a, b) => (b.score - a.score) || (b.published - a.published));
  const clusters = [];
  for (const story of sorted) {
    const match = clusters.find(c => shouldCluster(story, c));
    if (match) {
      const seen = new Set(match.sources.map(s => s.name));
      for (const src of story.sources) {
        if (!seen.has(src.name)) {
          match.sources.push(src);
          seen.add(src.name);
        }
      }
      if (story.title !== match.title && !match.related.some(r => r.title === story.title)) {
        match.related.push({
          title: story.title,
          url: story.url,
          source: story.sources[0]?.name || '',
          published: story.published,
        });
      }
    } else {
      clusters.push({ ...story, related: [] });
    }
  }

  const nowSec = Date.now() / 1000;
  for (const c of clusters) {
    const n = c.sources.length;
    c.cluster_count = n;
    const boost = n >= 4 ? 5 : n >= 3 ? 4 : n >= 2 ? 2 : 0;
    c.score += boost;
    c.tier = c.score >= 6 ? 'Must know' : c.score >= 3 ? 'Watch' : 'More';
  }

  return clusters
    .filter(c => c.score > 0 || c.cluster_count > 1)
    .sort((a, b) => {
      const rank = s => {
        const ageH = (nowSec - (s.published || nowSec)) / 3600;
        const rec = ageH < 1 ? 5 : ageH < 3 ? 3.5 : ageH < 6 ? 1.5 : ageH < 10 ? 0 : ageH < 16 ? -3 : ageH < 24 ? -5.5 : -8;
        return s.score + rec;
      };
      return (rank(b) - rank(a)) || (b.published - a.published);
    });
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
  const stories = rawStories.length >= 10 ? groupStories(rawStories) : (baseRes?.stories || []);

  // Merge live quotes into premarket brief while preserving pivots, posture, FII/DII, sector breadth
  let premarket = baseRes?.premarket ? { ...baseRes.premarket } : null;
  if (premarket && marketTickers.length) {
    const byKey = Object.fromEntries(marketTickers.map(t => [t.key, t]));
    const nifty = byKey.NIFTY;
    const vix = byKey.INDIAVIX;
    const brent = byKey.BRENT;
    const usdinr = byKey.USDINR;
    const nowIso = new Date().toISOString();
    premarket.updated = nowIso;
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
    updated: new Date().toISOString(),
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
