/* Men's college basketball on the Bozo board (Dec 2026): ESPN's public D-I scoreboard →
   schedule:cbb:<season>, the observed-team alias registry, overtime finals, the refresh
   cadence and budget, grading of moneyline, spread and totals off that doc, and the free
   ESPN DraftKings line at the college-basketball path.
   Runs the assembled Worker's Bozo region in a sandbox with fetch and KV faked.
   The scoreboards below are SYNTHETIC: built in ESPN's site-API scoreboard shape (the same
   shape tests/bozo-nhl.test.js uses), not captured — ESPN is not reachable from the build
   sandbox. The odds row is the real recorded NFL DraftKings item re-pointed at a CBB game. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const worker = fs.readFileSync(path.join(root, 'dawg-bot-worker.js'), 'utf8');
const seedSource = fs.readFileSync(path.join(root, 'bozo-team-registry.mjs'), 'utf8');
const seed = JSON.parse(seedSource.slice(seedSource.indexOf('{'), seedSource.lastIndexOf('};') + 1));
const sliceBetween = (a, b) => { const x = worker.indexOf(a); const y = worker.indexOf(b, x); assert.ok(x >= 0 && y > x, a); return worker.slice(x, y); };
const context = vm.createContext({
  Intl, Date, Number, String, Object, Array, Set, Map, Promise, JSON, Math, Response, URL,
  crypto, btoa, atob, TextEncoder, TextDecoder, Uint8Array, Request, setTimeout, clearTimeout, AbortController,
  console: { log: () => {} },
  BOZO_ESPN_TEAM_SEED: seed, SEASON: 2026,
  bzNorm: s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, ''),
  playerName: s => decodeURIComponent(s),
});
context.json = (body, status, headers) => Response.json(body, { status, headers });
vm.runInContext(sliceBetween('const ROYALE_SD = {', 'function rExpected(')
  + '\n' + sliceBetween('function royaleBeatDeficit(', '/* Score every losing leg on one lever.')
  + '\n' + sliceBetween('const BOZO_GRADEABLE_SPORTS', '\nconst ledgerKey')
  + '\n' + sliceBetween('const BOZO_TEAM_FALLBACK_ALIASES', '\n// The two sides of each game-level market.')
  + '\n' + sliceBetween('function bozoScheduledTeamSide', '\nasync function requireAdmin')
  + '\n' + sliceBetween('async function handleScores(', '/* ================================== /tts')
  + '\n' + sliceBetween('const BOZO_ODDS_API_SPORT =', '\nfunction bozoOddsApiMarkets(')
  + `\nthis.api={BOZO_GRADEABLE_SPORTS,BOZO_ODDS_API_SPORT,bozoBuildTeamRegistry,bozoTeamRegistry,bozoTeamNorm,
     bozoNormalizeCbbScoreboard,runBozoCbbSchedule,runBozoNhlSchedule,bozoGradeFromScheduleKv,bozoScheduleFindGame,
     bozoWeekGateError,handleScores,bozoCanonicalScheduleKey,bozoPeriodError};`, context);
const api = context.api;
const clone = x => JSON.parse(JSON.stringify(x));

// Synthetic ESPN men's college basketball events (ESPN ids for Duke 150, UNC 153, Kansas 2305, Kentucky 96).
const team = (id, abbreviation, displayName, shortDisplayName, location) => ({ id, abbreviation, displayName, shortDisplayName, location });
const UNC = team('153', 'UNC', 'North Carolina Tar Heels', 'North Carolina', 'North Carolina');
const DUKE = team('150', 'DUKE', 'Duke Blue Devils', 'Duke', 'Duke');
const KU = team('2305', 'KU', 'Kansas Jayhawks', 'Kansas', 'Kansas');
const UK = team('96', 'UK', 'Kentucky Wildcats', 'Kentucky', 'Kentucky');
const status = (state, name, detail, period, completed = state === 'post') =>
  ({ period, type: { name, state, completed, description: detail, detail, shortDetail: detail } });
function ev(id, date, away, home, st, scores = {}, neutral = false) {
  return { id, date, season: { year: 2027, type: 2 }, status: st, competitions: [{ id, date, status: st, neutralSite: neutral, competitors: [
    { homeAway: 'home', team: home, score: scores.home },
    { homeAway: 'away', team: away, score: scores.away },
  ] }] };
}
const PRE = status('pre', 'STATUS_SCHEDULED', 'Sat, December 19th at 12:00 PM EST', 0);
const FINAL = status('post', 'STATUS_FINAL', 'Final', 2);
const FINAL_OT = status('post', 'STATUS_FINAL', 'Final/OT', 3);
const FINAL_2OT = status('post', 'STATUS_FINAL', 'Final/2OT', 4);
const LIVE = status('in', 'STATUS_IN_PROGRESS', '2nd 10:02', 2);
const PPD = status('post', 'STATUS_POSTPONED', 'Postponed', 0, true);
// UNC @ DUKE, Saturday Dec 19, noon ET = 17:00Z.
const UNC_DUKE = (st, scores) => ev('401820001', '2026-12-19T17:00Z', UNC, DUKE, st, scores);
const KU_UK = (st, scores) => ev('401820002', '2026-12-19T21:30Z', KU, UK, st, scores, true);

test('men\'s college basketball is a gradeable Bozo sport, alongside the others', () => {
  assert.ok(api.BOZO_GRADEABLE_SPORTS.has('cbb'));
  for (const s of ['nfl', 'cfb', 'nhl']) assert.ok(api.BOZO_GRADEABLE_SPORTS.has(s), s);
  assert.ok(!api.BOZO_GRADEABLE_SPORTS.has('nba'), 'NBA still has no adapter');
  assert.equal(api.BOZO_ODDS_API_SPORT.cbb, 'basketball_ncaab', 'the Odds API fallback knows the sport');
  assert.equal(api.bozoPeriodError({ sport: 'cbb', mkt: 'spread', period: '1h' }), null, 'halves stay legal (hand-graded)');
  assert.match(api.bozoPeriodError({ sport: 'cbb', mkt: 'spread', period: '1q' }), /not supported for cbb/);
});

test('normalize: a scheduled game is kept with no score; abbreviations build the same key', () => {
  const [g] = api.bozoNormalizeCbbScoreboard({ events: [UNC_DUKE(PRE, {})] }, '2026-12-16T22:00:00.000Z');
  assert.equal(g.espnEventId, '401820001');
  assert.equal(g.startsAt, '2026-12-19T17:00:00.000Z');
  assert.equal(g.localDate, '2026-12-19');
  assert.equal(g.canonicalKey, 'cbb|dukebluedevils~northcarolinatarheels|2026-12-19');
  assert.deepEqual([g.completed, g.homeScore, g.awayScore], [false, null, null]);
  assert.deepEqual([g.away.abbr, g.home.abbr, g.home.short, g.home.location], ['UNC', 'DUKE', 'Duke', 'Duke']);
  assert.equal(g.neutralSite, false);
});

test('normalize: regulation and overtime finals; in-progress, postponed and level scores are not final', () => {
  const at = '2026-12-19T20:00:00.000Z';
  const one = (st, scores) => api.bozoNormalizeCbbScoreboard({ events: [UNC_DUKE(st, scores)] }, at)[0];
  const reg = one(FINAL, { home: '78', away: '71' });
  assert.deepEqual([reg.completed, reg.homeScore, reg.awayScore, reg.finalPeriod, reg.scoreSource], [true, 78, 71, 'REG', 'espn']);
  const ot = one(FINAL_OT, { home: '84', away: '86' });
  assert.deepEqual([ot.completed, ot.homeScore, ot.awayScore, ot.finalPeriod], [true, 84, 86, 'OT']);
  assert.equal(one(FINAL_2OT, { home: '90', away: '88' }).finalPeriod, 'OT', 'double overtime is overtime');
  const live = one(LIVE, { home: '40', away: '38' });
  assert.deepEqual([live.completed, live.homeScore, live.awayScore], [false, null, null], 'an in-progress score is never stored');
  assert.deepEqual([one(PPD, { home: '0', away: '0' }).completed], [false]);
  assert.deepEqual([one(FINAL, { home: '70', away: '70' }).completed], [false], 'a basketball final cannot be level');
  assert.throws(() => api.bozoNormalizeCbbScoreboard({}, at), /no events array/);
});

function rig(boards) {
  const store = new Map(), urls = [];
  const env = { RL: {
    async get(k, type) { const v = store.get(k); return v === undefined ? null : (type === 'json' ? clone(v) : JSON.stringify(v)); },
    async put(k, v) { store.set(k, JSON.parse(v)); },
  } };
  const fetcher = async url => {
    url = String(url); urls.push(url);
    const m = url.match(/basketball\/mens-college-basketball\/scoreboard\?dates=(\d{8})/);
    if (!m) return new Response('not found', { status: 404 });
    const board = typeof boards === 'function' ? boards(m[1], url) : boards[m[1]];
    if (board instanceof Response) return board;
    return new Response(JSON.stringify(board || { events: [] }), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  return { env, store, urls, fetcher };
}

test('refresh: asks ESPN for all of Division I, covers yesterday to six days out, three dates a tick', async () => {
  const r = rig({ '20261219': { events: [UNC_DUKE(PRE, {}), KU_UK(PRE, {})] } });
  const t0 = Date.parse('2026-12-16T15:00:00Z');                 // Wednesday 10 AM ET
  const out = await api.runBozoCbbSchedule(r.env, t0, 2026, r.fetcher);
  assert.equal(out.read, 3);
  assert.equal(r.urls.length, 3, 'at most three dates a tick');
  assert.ok(r.urls.every(u => /^https:\/\/site\.api\.espn\.com\/apis\/site\/v2\/sports\/basketball\/mens-college-basketball\/scoreboard\?dates=\d{8}&groups=50&limit=400$/.test(u)),
    'groups=50 (Division I) on every read: ' + r.urls[0]);
  for (let i = 0; i < 3; i++) await api.runBozoCbbSchedule(r.env, t0 + (i + 1) * 300000, 2026, r.fetcher);
  const dates = r.urls.map(u => u.match(/dates=(\d{8})/)[1]);
  for (const d of ['20261215', '20261216', '20261217', '20261218', '20261219', '20261220', '20261221', '20261222'])
    assert.ok(dates.includes(d), 'covers yesterday through six days out: ' + d);
  const doc = r.store.get('schedule:cbb:2026');
  assert.equal(doc.source, 'espn'); assert.equal(doc.sport, 'cbb');
  assert.equal(doc.games.length, 2);
  assert.deepEqual(Object.keys(doc.teams).sort(), ['150', '153', '2305', '96'], 'every team ESPN showed is kept for the registry');
  assert.equal(doc.teams['150'].shortDisplayName, 'Duke');
  assert.equal(r.store.get('schedule:nhl:2026'), undefined, 'CBB writes its own doc, never the NHL one');
  const before = r.urls.length;
  const quiet = await api.runBozoCbbSchedule(r.env, t0 + 25 * 60000, 2026, r.fetcher);
  assert.equal(quiet.skipped, 'fresh'); assert.equal(r.urls.length, before, 'no game due: nothing re-read inside the hour');
});

test('refresh: a due game is re-read every tick until final, and a final is never un-graded', async () => {
  let board = { events: [UNC_DUKE(LIVE, { home: '60', away: '58' })] };
  const r = rig(d => d === '20261219' ? board : { events: [] });
  const all = ['20261218', '20261219', '20261220', '20261221', '20261222', '20261223', '20261224', '20261225'];
  r.store.set('schedule:cbb:2026', { source: 'espn', games: api.bozoNormalizeCbbScoreboard({ events: [UNC_DUKE(PRE, {})] }, '2026-12-19T12:00:00Z'),
    dates: Object.fromEntries(all.map(d => [d, '2026-12-19T19:00:00.000Z'])) });
  const t = Date.parse('2026-12-19T19:10:00Z');                  // 2 h 10 m after tip
  await api.runBozoCbbSchedule(r.env, t, 2026, r.fetcher);
  assert.ok(r.urls.some(u => u.includes('dates=20261219')), 'the due date is read');
  assert.equal(r.store.get('schedule:cbb:2026').games[0].completed, false);
  board = { events: [UNC_DUKE(FINAL_OT, { home: '84', away: '86' })] };
  await api.runBozoCbbSchedule(r.env, t + 300000, 2026, r.fetcher);
  let g = r.store.get('schedule:cbb:2026').games[0];
  assert.deepEqual([g.completed, g.awayScore, g.homeScore, g.finalPeriod], [true, 86, 84, 'OT']);
  board = { events: [UNC_DUKE(LIVE, { home: '60', away: '58' })] };
  r.store.set('schedule:cbb:2026', { ...r.store.get('schedule:cbb:2026'), dates: {} });
  await api.runBozoCbbSchedule(r.env, t + 600000, 2026, r.fetcher);
  g = r.store.get('schedule:cbb:2026').games[0];
  assert.equal(g.completed, true, 'FINAL MEANS FINAL');
});

test('refresh: the daily request cap holds, and the 150-game Saturday is one request', async () => {
  const many = { events: Array.from({ length: 150 }, (_, i) =>
    ev(String(401830000 + i), '2026-12-19T17:00Z', team(String(5000 + 2 * i), 'A' + i, 'Away Team ' + i, 'Away ' + i, 'Away ' + i),
      team(String(5001 + 2 * i), 'H' + i, 'Home Team ' + i, 'Home ' + i, 'Home ' + i), PRE)) };
  const r = rig(d => d === '20261219' ? many : { events: [] });
  const t0 = Date.parse('2026-12-17T15:00:00Z');
  r.store.set('schedule:cbb:2026', { calls: { day: '2026-12-17', n: 399 } });
  const out = await api.runBozoCbbSchedule(r.env, t0, 2026, r.fetcher);
  assert.equal(r.urls.length, 1, 'one request left in the day');
  assert.equal(r.store.get('schedule:cbb:2026').calls.n, 400);
  const r2 = rig(d => d === '20261219' ? many : { events: [] });
  for (let i = 0; i < 4; i++) await api.runBozoCbbSchedule(r2.env, t0 + i * 300000, 2026, r2.fetcher);
  assert.equal(r2.urls.filter(u => u.includes('dates=20261219')).length, 1, 'the busy date is a single read');
  assert.equal(r2.store.get('schedule:cbb:2026').games.length, 150);
  assert.ok(out.read <= 1);
});

test('refresh: games older than nine days are pruned; the team list survives the prune', async () => {
  const r = rig({});
  r.store.set('schedule:cbb:2026', { source: 'espn',
    games: api.bozoNormalizeCbbScoreboard({ events: [UNC_DUKE(FINAL, { home: '78', away: '71' })] }, '2026-12-19T20:00:00Z'),
    teams: { '150': { abbreviation: 'DUKE', displayName: 'Duke Blue Devils', shortDisplayName: 'Duke', location: 'Duke' } } });
  await api.runBozoCbbSchedule(r.env, Date.parse('2026-12-29T15:00:00Z'), 2026, r.fetcher);
  const doc = r.store.get('schedule:cbb:2026');
  assert.equal(doc.games.length, 0);
  assert.equal(doc.teams['150'].displayName, 'Duke Blue Devils');
});

test('registry: built from the teams the schedule doc has seen; slip spellings reach one name', async () => {
  assert.equal(api.bozoBuildTeamRegistry('cbb').teamCount, 0, 'no generated CBB seed');
  const r = rig({ '20261219': { events: [UNC_DUKE(PRE, {}), KU_UK(PRE, {})] } });
  await api.runBozoCbbSchedule(r.env, Date.parse('2026-12-18T15:00:00Z'), 2026, r.fetcher);
  const reg = await api.bozoTeamRegistry(r.env, 'cbb');
  const n = s => api.bozoTeamNorm(s, reg);
  for (const s of ['DUKE', 'Duke', 'Duke Blue Devils']) assert.equal(n(s), 'dukebluedevils', s);
  for (const s of ['UNC', 'North Carolina', 'North Carolina Tar Heels']) assert.equal(n(s), 'northcarolinatarheels', s);
  for (const s of ['KU', 'Kansas', 'Kansas Jayhawks']) assert.equal(n(s), 'kansasjayhawks', s);
  const nhl = await api.bozoTeamRegistry(r.env, 'nhl');
  assert.equal(api.bozoTeamNorm('NYR', nhl), 'newyorkrangers', 'the NHL hand list is untouched');
  assert.deepEqual(Object.keys(await api.bozoTeamRegistry({ RL: { async get() { return null; } } }, 'cbb')), [],
    'no doc yet: an empty table, never a throw');
});

// Legs exactly as dd_submit_bozo_leg stores them: away @ home, abbreviations, line = points given up.
const leg = (mkt, side, line, label) => ({ sport: 'cbb', eventId: '401820001', espnEventId: '401820001', game: 'UNC @ DUKE',
  mkt, side, line, label, price: -115, period: 'game', startsAt: '2026-12-19T17:00:00.000Z',
  canonicalKey: 'cbb|dukebluedevils~northcarolinatarheels|2026-12-19' });
async function grade(final, picks) {
  const r = rig({});
  r.store.set('schedule:cbb:2026', { source: 'espn', fetchedAt: '2026-12-19T20:00:00.000Z',
    games: api.bozoNormalizeCbbScoreboard({ events: [final] }, '2026-12-19T20:00:00.000Z') });
  return api.bozoGradeFromScheduleKv(r.env, { season: 2026, picks });
}

test('grading: sides, moneyline and totals off the ESPN final, overtime included', async () => {
  // UNC win 86-84 in overtime: 170 total, UNC by two.
  const out = await grade(UNC_DUKE(FINAL_OT, { home: '84', away: '86' }), {
    A: leg('total', 'over', 152.5, 'Over 152.5'),
    B: leg('total', 'under', 152.5, 'Under 152.5'),
    C: leg('ml', 'UNC', null, 'UNC ML'),
    D: leg('ml', 'Duke', null, 'Duke ML'),
    E: leg('spread', 'DUKE', 3.5, 'DUKE -3.5'),
    F: leg('spread', 'UNC', -3.5, 'UNC +3.5'),
    G: leg('spread', 'North Carolina Tar Heels', 2, 'UNC -2'),
  });
  assert.equal(out.pending.length, 0);
  const res = k => out.results[k].result;
  assert.equal(res('A'), 'won', 'overtime points count toward the total'); assert.equal(out.results.A.actual, 170);
  assert.equal(out.results.A.gradeSource, 'espn');
  assert.equal(res('B'), 'lost'); assert.equal(res('C'), 'won');
  assert.equal(res('D'), 'lost', 'a side named by ESPN\'s short name ("Duke") still matches');
  assert.equal(res('E'), 'lost'); assert.equal(res('F'), 'won'); assert.equal(res('G'), 'push');
});

test('grading: before the final the leg stays pending; a half leg is left to the manager', async () => {
  const out = await grade(UNC_DUKE(LIVE, { home: '40', away: '38' }), { A: leg('total', 'under', 152.5, 'Under 152.5') });
  assert.equal(out.pending.length, 1); assert.equal(out.pending[0].reason, 'scores_pending');
  assert.equal(out.results.A, undefined);
  const half = await grade(UNC_DUKE(FINAL, { home: '78', away: '71' }), { H: { ...leg('spread', 'DUKE', 2.5, 'DUKE 1H -2.5'), period: '1h' } });
  assert.equal(half.results.H, undefined, 'the doc has no half scores, so a 1H leg is never graded off the final');
});

test('week gate: the Saturday game sits inside Bozo Week 15, a game the next Tuesday does not', () => {
  const gate = { week: 15, window: { week: 15, loDate: '2026-12-17', hiDate: '2026-12-21' }, docs: {} };
  assert.equal(api.bozoWeekGateError({ sport: 'cbb', game: 'UNC @ DUKE', startsAt: '2026-12-19T17:00:00.000Z' }, gate), null);
  assert.match(api.bozoWeekGateError({ sport: 'cbb', game: 'UNC @ DUKE', startsAt: '2026-12-23T00:00:00.000Z' }, gate), /^out_of_week/);
});

test('/scores?sport=cbb serves the doc in the public shape the board\'s game picker reads', async () => {
  const r = rig({});
  r.store.set('schedule:cbb:2026', { source: 'espn', fetchedAt: '2026-12-16T15:00:00.000Z',
    games: api.bozoNormalizeCbbScoreboard({ events: [UNC_DUKE(PRE, {}), KU_UK(PRE, {})] }, '2026-12-16T15:00:00.000Z') });
  const res = await api.handleScores(new URL('https://fixture.invalid/scores?sport=cbb&dates=20261219'), r.env, {});
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.games.length, 2);
  assert.equal(body.games[0].id, '401820001'); assert.equal(body.games[0].short, 'UNC @ DUKE');
  const found = api.bozoScheduleFindGame(r.store.get('schedule:cbb:2026'),
    { sport: 'cbb', game: 'UNC @ DUKE', startsAt: '2026-12-19T17:00:00Z' });
  assert.equal(found.espnEventId, '401820001', 'a leg with no ESPN id still finds its game by teams and date');
});

/* ---- the free ESPN DraftKings line at the college-basketball path ---- */
const espnFixture = JSON.parse(fs.readFileSync(path.join(root, 'tests/fixtures/espn-odds-dk-401873024-20261028.json'), 'utf8')).data;
test('close capture: ESPN\'s DraftKings line is read at the mens-college-basketball path', async () => {
  const src = worker, cut = (a, b) => src.slice(src.indexOf(a), src.indexOf(b, src.indexOf(a)));
  const start = new Date(Date.now() + 3600000).toISOString();
  const game = { espnEventId: '401820001', startsAt: start, home: { name: 'DUKE', abbr: 'DUKE' }, away: { name: 'UNC', abbr: 'UNC' } };
  const urls = [];
  const ctx = { Request, Response, URL, AbortController, setTimeout, clearTimeout, Date, console: { log: () => {} },
    BOZO_CLOSE_BOOK: 'draftkings', SEASON: 2026,
    fetch: async u => { urls.push(String(u)); return Response.json(espnFixture); } };
  vm.createContext(ctx);
  vm.runInContext([`const BOZO_ESPN_TEAM_SEED=${JSON.stringify(seed)};`,
    cut('const BOZO_GRADEABLE_SPORTS', 'const ledgerKey'), cut('const bzNorm =', '/* ---------------- player props'),
    cut('const bzAmerican =', '/* Resolve one free-text prop'), cut('function bozoMatchEvent(', '/* The cron body.'),
    'this.api={bozoEspnOddsCapture};'].join('\n'), ctx);
  ctx.bozoScheduleDoc = async () => ({ games: [game] });
  const p = { sport: 'cbb', game: 'UNC @ DUKE', side: 'DUKE', mkt: 'ml', line: 0, period: 'game', eventId: '401820001', startsAt: start, label: 'DUKE ML' };
  const out = await ctx.api.bozoEspnOddsCapture({}, p, {}, { nowMs: Date.now() });
  assert.equal(urls[0], 'https://sports.core.api.espn.com/v2/sports/basketball/leagues/mens-college-basketball/events/401820001/competitions/401820001/odds');
  assert.equal(out.ok, true, out.reason);
  assert.equal(out.quote.provider, 'espn');
  assert.deepEqual([out.quote.price, out.quote.opp], [-500, 380], 'the home side priced from the DraftKings row');
});
