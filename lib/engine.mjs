// Scoring, clustering and filtering for the live site. Mirrors server.py; rules live in rules.json.
// test_collector.py checks that both produce the same output.
import RULES from '../rules.json';
import IMPACT_GRAPH from '../data/impact_graph.json';

const P = Object.fromEntries(Object.entries(RULES.patterns).map(([k, v]) => [k, new RegExp(v, 'i')]));
const TOPICS = RULES.topics.map(([name, pattern, score, reason]) => [name, new RegExp(pattern, 'i'), score, reason]);
const FILLER = new Set(RULES.fillerWords);
const COMPANY_KEYS = Object.keys(RULES.companies).sort((a, b) => b.length - a.length)
  .map(k => [k, new RegExp(`\\b${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`)]);

const caches_ = [];
function memo(fn) {
  const cache = new Map();
  caches_.push(cache);
  return key => {
    let value = cache.get(key);
    if (value === undefined) cache.set(key, value = fn(key));
    return value;
  };
}

export const isIrrelevant = (title, url = '') =>
  (!!url && P.irrelevantUrlPatterns.test(url)) || P.irrelevantPatterns.test(title);

export function parseDate(value) {
  const v = String(value || '').trim().replace(/^(\d{1,2} \w{3}), (\d{4}) ([+-]\d{4})$/, '$1 $2 00:00:00 $3');
  const ms = Date.parse(v);
  return Number.isFinite(ms) ? Math.floor(ms / 1000) : null;
}

export function detectRegion(title, sourceRegion = 'Global') {
  const t = String(title || '').trim();
  const india = P.indiaMarketPatterns.test(t);
  const global = P.pureGlobalPatterns.test(t) || P.globalCommodityPatterns.test(t);
  if (india && !global) return 'India';
  if (global && !india) return 'Global';
  if (india && global) return /\b(rupee|nifty|sensex|rbi|dalal street|india could gain|indian)\b/i.test(t) ? 'India' : 'Global';
  if (P.globalCurrencyOrDollar.test(t) && !/(₹|\brs\.?|\binr\b|\bcrore|\blakh)/i.test(t)) return 'Global';
  return sourceRegion === 'India' ? 'India' : 'Global';
}

const tierFor = score => score >= 6 ? 'Must know' : score >= 3 ? 'Watch' : 'More';

export function assessStory(title, region = 'Global', official = false) {
  let matches = TOPICS.filter(r => r[1].test(title));
  const add = (name, reason) => matches.push([name, null, 3, reason]);
  const india = region === 'India';
  if (india && !matches.length && P.companyShareMove.test(title)) add('Company move', 'A named company or share-price move may affect that stock and its peers.');
  if (india && !matches.length && P.indiaMaterialOrder.test(title) && P.largeValue.test(title)) add('Company move', 'A large contract or order may affect the company and its sector; check execution and guidance.');
  if (!matches.length && /\b(commits?|invests?|investment|expansion|orders?|contracts?)\b.*?\b(?:₹|rs\.?|\$|€)\s*\d+.*?\b(?:billion|crore|cr|million)\b/i.test(title)) add('Corporate development', 'A large investment, contract or capital commitment directly impacts forward guidance.');
  if (india && !matches.length && P.aviationCost.test(title)) add('Sector & corporate news', 'Airfares, fuel charges and aviation costs can affect airline demand and margins.');
  if (india && !matches.length && P.globalEarningsFocus.test(title) && /\b(growth beat|results?|guidance|revenue|profit|outlook)\b/i.test(title)) add('Earnings', 'Compare results and guidance with expectations for the company and its sector.');
  if (P.historical.test(title)) matches = matches.filter(r => r[0] !== 'Energy & geopolitics');
  if (/criminal probe|doj|former fed chair/i.test(title)) matches = matches.filter(r => r[0] !== 'Monetary policy');

  const names = matches.map(r => r[0]);
  let score = matches.reduce((mx, r) => Math.max(mx, r[2]), 0);
  if (matches.length && official) score += 1;
  if (matches.length > 1) score += 1;
  if (matches.length && P.marketAction.test(title)) score += 1;
  if (!india && matches.length && P.indiaLink.test(title)) score += 1;
  if (!india && names.includes('Economic data') && P.peripheralEconomy.test(title) && !P.indiaLink.test(title)) score -= 3;
  if (!india && names.includes('Earnings') && !P.globalEarningsFocus.test(title) && !P.indiaLink.test(title)) score -= 2;
  if (!india && names.includes('Monetary policy') && P.globalSecondaryCb.test(title) && !P.indiaLink.test(title)) score -= 1;
  if (P.lowSignal.test(title)) score -= 1;
  if (P.noise.test(title)) score -= 5;
  score = Math.max(0, score);
  const reason = matches[0]?.[3] || (P.noise.test(title)
    ? 'Low direct market signal; retained in More for review.'
    : 'No strong market-driver rule matched; retained in More for review.');
  return { score, category: names[0] || 'Other news', matched: names, tier: tierFor(score), reason };
}

export const extractCompanies = memo(title => {
  const t = String(title || '').toLowerCase();
  const found = new Map();
  for (const [k, rx] of COMPANY_KEYS) {
    const name = RULES.companies[k];
    if (t.includes(k) && !found.has(name) && rx.test(t)) found.set(name, { name, symbol: k });
  }
  return [...found.values()];
});

const primarySubject = memo(title => {
  const raw = String(title || '').trim();
  const known = extractCompanies(raw)[0];
  if (known) return known.name.toLowerCase();
  const strip = n => n.trim().toLowerCase().replace(/\b(corp|corporation|inc|incorporated|ltd|limited|co)\b/g, '').trim();
  const patterns = [
    /\b([A-Z][a-zA-Z0-9.\s&'-]+?)\s*\((?:NASDAQ|NYSE|BSE|NSE|OTCMKTS|LON|TSE):\s*([A-Za-z0-9.-]+)\)/i,
    /^([A-Z][a-zA-Z0-9.\s&'-]+?)\s+\b(?:cmo|cco|clo|ceo|cfo|coo|cto|cro|chief\s+[a-z]+\s+officer|director|general\s+counsel|president|chairman|vp|evp|svp)\b/,
  ];
  for (const rx of patterns) {
    const m = raw.match(rx);
    if (m && strip(m[1]).length >= 3) return strip(m[1]);
  }
  return null;
});

const eventType = memo(title => {
  const t = String(title || '').toLowerCase();
  if (/\b(sells?|sold|disposes?|disposition|buys?|bought|purchased?|acquires?|offloads?)\b.*?\b(stock|shares?|stake|equity)\b|\b(?:cmo|cco|clo|ceo|cfo|coo|director|officer|general counsel)\b.*?\b(sells?|sold|disposes?|disposition|buys?|bought)\b/.test(t)) return 'insider_trade';
  if (/\b(q[1-4]|quarterly|earnings|net profit|revenue|pat|ebitda|financial results?)\b/.test(t)) return 'earnings';
  if (/\b(sc\b|supreme court|high court|sebi|ed\b|cbi|probe|investigation|penalty|fine|directs|orders|litigation|lawsuit)/.test(t)) return 'legal_regulatory';
  if (/\b(secures|bags|wins?|order|contract|pact|deal|mou|acquisition|merger|partners?)\b/.test(t)) return 'deal_contract';
  return null;
});

const tokens = memo(title => {
  const t = String(title || '').toLowerCase()
    .replace(/\bbiz\b/g, 'business').replace(/\bpts?\b/g, 'points').replace(/\bresults?\b/g, 'earnings')
    .replace(/\brs\.?\b/g, '').replace(/₹/g, '').replace(/\bcrores?\b/g, 'cr');
  return new Set((t.match(/[a-z0-9]+/g) || []).filter(w => w.length > 2 && !FILLER.has(w)));
});

const rateEvent = memo(title => {
  if (!/\b(rates?|hikes?|hiked|fomc|mpc|hawkish|dovish|repo|monetary|post-fed|fed decision|fed signals?)\b/i.test(title)) return null;
  if (/\b(fed|federal reserve|fomc)\b/i.test(title)) return 'fed';
  return /\b(rbi|mpc)\b/i.test(title) ? 'rbi' : null;
});

const direction = memo(title => {
  const up = /\b(rises?|gains?|jumps?|surges?|rall(?:y|ies)|climbs?|soars?|higher)\b/i.test(title);
  const down = /\b(falls?|drops?|slips?|slumps?|plunges?|crash(?:es)?|tanks?|declines?|down|lower)\b/i.test(title);
  return up === down ? null : up;
});

const CRUDE_MOVES = [['DROP', '(?:falls?|drops?|slumps?|slides?|eases?|retreats?|dips?|declines?)'], ['SURGE', '(?:rises?|gains?|surges?|jumps?|rallies|climbs?)']]
  .map(([name, action]) => {
    const asset = '(?:crude|oil|brent)(?: prices?)?';
    return [name, new RegExp(`\\b${asset}\\s+${action}\\b|\\b${action}\\s+(?:in\\s+)?${asset}\\b`)];
  });
const crudeDirection = memo(title => {
  const t = title.toLowerCase();
  return CRUDE_MOVES.find(m => m[1].test(t))?.[0] || null;
});

// Topic flags used when comparing two headlines.
const TOPIC_TESTS = {
  fx: /\b(rupee|inr|dollar|usdinr|forex|currency)\b/,
  fxMove: /\b(gain\w*|rise\w*|fell|fall\w*|slump\w*|drop\w*|strengthen\w*|weaken\w*|record low|paise|\$|against dollar|inflows?|outflows?|depreciat\w*|appreciat\w*)\b/,
  oil: /\b(crude|brent|oil|opec)\b/,
  metal: /\b(gold|silver|bullion)\b/,
  bank: /\b(rbi|repo|mpc|fed|fomc)\b/,
  rate: /\b(rate hike|rate cut|repo rate|policy rate|interest rate|rates|tightening)\b/,
  index: /\b(sensex|nifty|market|dalal street|d-street)\b/,
  indexFall: /\b(crash|down|slump|tank|fall|falls|drop|drops|plunge|red|negative)\b/,
};
const flags = memo(t => Object.fromEntries(Object.entries(TOPIC_TESTS).map(([k, rx]) => [k, rx.test(t)])));
const rateNumbers = memo(t => [...t.matchAll(/(?:repo rate|policy rate|interest rate)\s*(\d+(?:\.\d+)?%?)/g)].map(m => m[1]).join());

export function shouldCluster(s1, s2) {
  if (Math.abs((s1.published || 0) - (s2.published || 0)) > 48 * 3600) return false;
  const t1 = String(s1.title || '').toLowerCase();
  const t2 = String(s2.title || '').toLowerCase();
  const r1 = rateNumbers(t1), r2 = rateNumbers(t2);
  if (r1 && r2 && r1 !== r2) return false;

  const bank = rateEvent(t1);
  if (bank && bank === rateEvent(t2)) return true;
  const d1 = direction(t1), d2 = direction(t2);
  if (d1 !== null && d2 !== null && d1 !== d2) return false;

  const subj1 = primarySubject(s1.title), subj2 = primarySubject(s2.title);
  const names = new Set(extractCompanies(s2.title).map(c => c.name));
  const shared = extractCompanies(s1.title).some(c => names.has(c.name));
  if (subj1 && subj2 && subj1 !== subj2 && !shared) return false;
  const evt1 = eventType(s1.title), evt2 = eventType(s2.title);
  const specific = e => e === 'insider_trade' || e === 'earnings';
  if ((specific(evt1) || specific(evt2)) && !shared && (!subj1 || !subj2 || subj1 !== subj2)) return false;

  const w1 = tokens(s1.title), w2 = tokens(s2.title);
  const inter = [...w1].filter(w => w2.has(w)).length;
  const union = w1.size + w2.size - inter;
  const jaccard = union ? inter / union : 0;
  const minLen = Math.min(w1.size, w2.size);

  if ((subj1 && subj1 === subj2) || shared) {
    if (evt1 && evt1 === evt2) return true;
    const moves = ['deal', 'acquisition', 'stake', 'merger', 'buy', 'buys', 'fall', 'falls', 'slump', 'drop', 'surge', 'shares', 'stock'];
    if (moves.some(w => t1.includes(w)) && moves.some(w => t2.includes(w)) && (inter >= 2 || jaccard >= 0.16)) return true;
    if ((evt1 === 'insider_trade' || evt2 === 'insider_trade') && /\b(sells?|buys?|shares?|stock|stake|dispos\w*)\b/.test(`${t1} ${t2}`)) return true;
    return inter >= 1 || jaccard >= 0.15;
  }
  if (!w1.size || !w2.size) return false;

  const oil1 = crudeDirection(t1), oil2 = crudeDirection(t2);
  if (oil1 && oil2 && oil1 !== oil2) return false;
  if ([t1, t2].every(t => /\bcook\b/.test(t) && t.includes('fed') && t.includes('trump') && /\b(hearing|inquiry)\b/.test(t))) return true;

  const close = inter >= 2 || jaccard >= 0.25;
  const f1 = flags(t1), f2 = flags(t2);
  const both = k => f1[k] && f2[k];
  if (both('fx') && both('fxMove')) return true;
  if (both('oil') && close) return true;
  if (both('metal') && close) return true;
  if (both('bank') && both('rate') && close) return true;
  if (both('index') && both('indexFall')) return true;
  if (t1.includes('risk-o-meter') && t2.includes('risk-o-meter')) return true;

  return jaccard >= 0.28 || (minLen >= 3 && inter / minLen >= 0.45) || inter >= 4;
}

// Lead a rate cluster with the decision itself, not a side-effect headline.
function promoteDecision(c) {
  if (!rateEvent(c.title)) return;
  for (const pattern of [/^(?:the )?(?:us )?(?:fed|federal reserve|fomc|rbi)(?: mpc)? (?:\w+ )?(?:raises|hikes|cuts|holds|keeps|lowers|delivers)\b/i, /^(?:the )?(?:us )?(?:fed|federal reserve|fomc|rbi)(?: mpc)? rate (?:hike|cut)\b/i]) {
    if (pattern.test(c.title)) return;
    const item = c.related.find(r => pattern.test(r.title));
    if (!item) continue;
    const old = { title: c.title, url: c.url || '', source: c.sources[0]?.name || '', published: c.published };
    Object.assign(c, { title: item.title, url: item.url, published: item.published, summary: '' });
    c.related = [old, ...c.related.filter(r => r !== item)];
    return;
  }
}

const ENTITIES = [
  ['RBI', /\b(rbi|repo|mpc|shaktikanta|sanjay malhotra)\b/], ['FED', /\b(fed|fomc|powell|federal reserve)\b/],
  ['SEBI', /\b(sebi|madhabi|buch)\b/], ['ECB', /\b(ecb|lagarde)\b/], ['CRUDE', /\b(crude|oil|brent|opec)\b/],
  ['GOLD', /\b(gold|bullion)\b/], ['SILVER', /\b(silver)\b/], ['FX', /\b(rupee|inr|dollar|dxy)\b/],
  ['INFLATION', /\b(cpi|inflation|wpi)\b/], ['YIELDS', /\b(yields?|treasury|g-sec|bond)\b/],
  ['FLOWS', /\b(fii|fpi|dii|foreign outflow|foreign inflow)\b/], ['ADANI', /\b(adani)\b/],
  ['RELIANCE', /\b(reliance|ril|jio)\b/], ['TCS_TATA', /\b(tata|tcs)\b/], ['HDFC', /\b(hdfc)\b/], ['ICICI', /\b(icici)\b/],
  ['SBI', /\b(sbi|state bank)\b/], ['INFOSYS', /\b(infosys|infy)\b/], ['AIRTEL', /\b(airtel|bharti)\b/],
  ['INDICES', /\b(nifty|sensex|dalal street|d-street)\b/],
];

function impactAssets(title, category, ents) {
  const has = (...k) => k.some(x => ents.has(x));
  const assets = [];
  if (has('RBI', 'FED', 'YIELDS') || category === 'Monetary policy') assets.push('Rates');
  if (has('INDICES', 'TCS_TATA', 'RELIANCE', 'ADANI', 'HDFC', 'SBI', 'INFOSYS', 'AIRTEL') || ['Earnings', 'Monetary policy', 'Market flows'].includes(category)) assets.push('Equities');
  if (has('CRUDE', 'GOLD', 'SILVER') || category === 'Energy & geopolitics') assets.push('Commodities');
  if (has('FX', 'FLOWS') || /\b(rupee|inr|dollar|dxy)\b/i.test(title)) assets.push('FX');
  return assets.length ? assets : ['Equities'];
}

function whyItMatters(title, category, ents) {
  const t = title.toLowerCase();
  if (ents.has('RBI') && /\b(rupee|forex|dollar|window)\b/.test(t)) return 'This RBI action concerns currency-market liquidity or dollar demand; it is not a repo-rate decision.';
  if (ents.has('RBI') || (category === 'Monetary policy' && t.includes('rbi'))) return 'Directly shifts commercial bank cost of funds, repo borrowing rates, and rate-sensitive equity multiples (banks, real estate, auto).';
  if (/\blisa cook\b/.test(t)) return 'The dispute concerns Federal Reserve governance and independence; it does not itself announce an interest-rate decision.';
  if (ents.has('FED') || (category === 'Monetary policy' && t.includes('fed'))) return 'Guides global liquidity dynamics, US Dollar Index (DXY) trajectory, and foreign institutional (FII) capital allocations.';
  if (ents.has('INFLATION') || t.includes('cpi')) return 'Key determinant of central bank interest rate paths; elevated prints restrict policy easing and compress real yields.';
  if (ents.has('CRUDE') || t.includes('oil')) {
    const d = crudeDirection(t);
    if (d === 'DROP') return 'Falling crude can ease India’s import bill and input costs for airlines and paints, while reducing upstream oil realizations.';
    if (d === 'SURGE') return 'Rising crude can increase India’s import bill and input costs, while supporting upstream oil realizations.';
    return 'Crude affects India’s import bill and energy-sensitive sectors; the headline does not establish a clear price direction.';
  }
  if (ents.has('FLOWS') || t.includes('fii')) return 'Measures institutional risk appetite and liquidity; sustained foreign outflows cap benchmark equity upside.';
  if (ents.has('TCS_TATA') || t.includes('earnings') || t.includes('q2') || category === 'Earnings') return 'Directly benchmarks valuation multiples against quarterly operational delivery and forward revenue guidance.';
  if (ents.has('SEBI') || category === 'Regulation') return 'Alters market structure, compliance mandates, capital allocation rules, and retail derivative trading liquidity.';
  return 'Key market catalyst driving market liquidity and session volatility.';
}

function impactChain(title) {
  const t = String(title || '').toLowerCase();
  const chain = key => {
    const r = IMPACT_GRAPH[key];
    return r ? { rule: key, catalyst: r.label, tailwinds: r.tailwinds, headwinds: r.headwinds, rationale: r.rationale } : null;
  };
  if (/\b(crude|brent|opec)\b/.test(t) || (/\boil\b/.test(t) && !/\b(sunflower|palm|mustard|cooking|edible|olive|soybean)\s+oil\b/.test(t))) {
    const d = crudeDirection(t);
    if (d && IMPACT_GRAPH[`CRUDE_${d}`]) return chain(`CRUDE_${d}`);
  }
  if (/\b(bets?|hopes?|may|might|could|unlikely|rules out|no|expected|expectations?)\b/.test(t)) return null;
  const checks = [
    ['RATE_CUT', /\b(rate cut|repo rate cut|policy easing)\b/],
    ['RATE_HIKE', /\b(rate hike|repo rate hike|monetary tightening|fed hike|mpc hike|rate hikes)\b/],
    ['INR_WEAK', /\b(rupee|inr)\b.{0,25}\b(falls?|drops?|slumps?|slides?|record low|weakens?)\b|\b(falls?|drops?|slumps?|slides?)\b.{0,25}\b(rupee|inr)\b/],
    ['INR_STRONG', /\b(rupee|inr)\b.{0,25}\b(gains?|rallies|rises?|strengthens?)\b/],
    ['GOLD_RALLY', /\b(gold|silver|bullion)\b/, /\b(price|rises?|gains?|surges?|rally|high)\b/],
    ['DEFENCE_ORDERS', /\b(defence|defense)\b/, /\b(order|orders|procurement|contract|missile|warship)\b/],
    ['AI_TECH_BOOM', /\b(ai chip|ai demand|ai boom|semiconductor|cloud capex)\b/],
    ['METALS_SPIKE', /\b(steel|copper|aluminium|iron ore)\b/, /\b(prices?|rally|surge|rises?)\b/],
  ];
  for (const [key, ...patterns] of checks) {
    if (patterns.every(p => p.test(t)) && IMPACT_GRAPH[key]) return chain(key);
  }
  return null;
}

export function groupStories(raw, nowSec = Date.now() / 1000) {
  caches_.forEach(c => c.clear());
  const sorted = raw.filter(s => !isIrrelevant(s.title, s.url))
    .sort((a, b) => (b.score - a.score) || ((b.published || 0) - (a.published || 0)));
  const clusters = [];
  for (const story of sorted) {
    const match = clusters.find(c => shouldCluster(story, c));
    if (!match) { clusters.push({ ...story, sources: [...story.sources], related: [] }); continue; }
    const seen = new Set(match.sources.map(s => s.name));
    for (const src of story.sources) {
      if (!seen.has(src.name)) { match.sources.push(src); seen.add(src.name); }
    }
    if (story.title !== match.title && !match.related.some(r => r.title === story.title)) {
      match.related.push({ title: story.title, url: story.url, source: story.sources[0]?.name || '', published: story.published });
    }
  }

  for (const c of clusters) {
    promoteDecision(c);
    const n = c.sources.length;
    c.cluster_count = n;
    c.region = detectRegion(c.title, c.region);
    c.score += n >= 4 ? 5 : n >= 3 ? 4 : n >= 2 ? 2 : 0;
    c.tier = tierFor(c.score);
    const t = c.title.toLowerCase();
    const ents = new Set(ENTITIES.filter(e => e[1].test(t)).map(e => e[0]));
    c.impact_assets = impactAssets(c.title, c.category, ents);
    c.why_it_matters = whyItMatters(c.title, c.category, ents);
    c.impact_chain = impactChain(c.title);
    c.companies = extractCompanies(c.title);
    if (!c.reason || c.reason.includes('No strong market-driver') || c.reason.includes('Rates and liquidity can influence')) c.reason = c.why_it_matters;
  }

  const rank = s => {
    const age = s.published ? (nowSec - s.published) / 3600 : 999;
    return s.score + (age < 1 ? 5 : age < 3 ? 3.5 : age < 6 ? 1.5 : age < 10 ? 0 : age < 16 ? -3 : age < 24 ? -5.5 : -8);
  };
  const ranked = clusters
    .filter(c => !isIrrelevant(c.title, c.url) && !P.noise.test(c.title) && !P.junk.test(c.title) && (c.score > 0 || c.cluster_count > 1))
    .sort((a, b) => (rank(b) - rank(a)) || ((b.published || 0) - (a.published || 0)));

  let must = 0;
  for (const c of ranked) {
    if (c.tier !== 'Must know') continue;
    if (P.soft.test(c.title) || must >= RULES.mustKnowLimit) c.tier = 'Watch';
    else must++;
  }
  return ranked;
}
