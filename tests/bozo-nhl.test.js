/* NHL on the Bozo board (Dec 2026): ESPN's public NHL scoreboard → schedule:nhl:<season>,
   the alias registry's hand NHL list, overtime and shootout finals, the refresh cadence,
   and grading of moneyline, puck line and totals off that doc.
   Runs the assembled Worker's Bozo region in a sandbox with fetch and KV faked.
   The scoreboards below are SYNTHETIC: built in ESPN's site-API scoreboard shape (the shape
   tests/fixtures/espn-scoreboard-2026-10.json records for football), not captured. */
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
vm.runInContext('const BOZO_ODDS_API_SPORT = {nfl:"americanfootball_nfl", cfb:"americanfootball_ncaaf"};', context);
vm.runInContext(sliceBetween('const ROYALE_SD = {', 'function rExpected(')
  + '\n' + sliceBetween('function royaleBeatDeficit(', '/* Score every losing leg on one lever.')
  + '\n' + sliceBetween('const BOZO_GRADEABLE_SPORTS', '\nconst ledgerKey')
  + '\n' + sliceBetween('const BOZO_TEAM_FALLBACK_ALIASES', '\n// The two sides of each game-level market.')
  + '\n' + sliceBetween('function bozoScheduledTeamSide', '\nasync function requireAdmin')
  + '\n' + sliceBetween('async function handleScores(', '/* ================================== /tts')
  + `\nthis.api={BOZO_GRADEABLE_SPORTS,bozoBuildTeamRegistry,bozoTeamNorm,bozoNormalizeNhlScoreboard,runBozoNhlSchedule,
     bozoGradeFromScheduleKv,bozoScheduledOutcome,bozoScheduleFindGame,bozoWeekGateError,handleScores,bozoCanonicalScheduleKey};`, context);
const api = context.api;
const clone = x => JSON.parse(JSON.stringify(x));

// Synthetic ESPN NHL events. NYR @ DET is Tony's Dec 11 game, 7:10 PM ET = 00:10Z Dec 12.
const team = (id, abbreviation, displayName, shortDisplayName, location) => ({ id, abbreviation, displayName, shortDisplayName, location });
const NYR = team('13', 'NYR', 'New York Rangers', 'Rangers', 'New York');
const DET = team('5', 'DET', 'Detroit Red Wings', 'Red Wings', 'Detroit');
const LA = team('8', 'LA', 'Los Angeles Kings', 'Kings', 'Los Angeles');
const NJ = team('1', 'NJ', 'New Jersey Devils', 'Devils', 'New Jersey');
const status = (state, name, detail, period, completed = state === 'post') =>
  ({ period, type: { name, state, completed, description: detail, detail, shortDetail: detail } });
function ev(id, date, away, home, st, scores = {}, winner = null) {
  return { id, date, season: { year: 2027, type: 2 }, status: st, competitions: [{ id, date, status: st, competitors: [
    { homeAway: 'home', team: home, score: scores.home, winner: winner === 'home' },
    { homeAway: 'away', team: away, score: scores.away, winner: winner === 'away' },
  ] }] };
}
const PRE = status('pre', 'STATUS_SCHEDULED', 'Fri, December 11th at 7:10 PM EST', 0);
const FINAL = status('post', 'STATUS_FINAL', 'Final', 3);
const FINAL_OT = status('post', 'STATUS_FINAL', 'Final/OT', 4);
const FINAL_SO = status('post', 'STATUS_FINAL', 'Final/SO', 5);
const LIVE = status('in', 'STATUS_IN_PROGRESS', '2nd 10:02', 2);
const PPD = status('post', 'STATUS_POSTPONED', 'Postponed', 0, true);
const NYR_DET = (st, scores, winner) => ev('401803311', '2026-12-12T00:10Z', NYR, DET, st, scores, winner);

test('NHL is a gradeable Bozo sport', () => {
  assert.ok(api.BOZO_GRADEABLE_SPORTS.has('nhl'));
  assert.ok(api.BOZO_GRADEABLE_SPORTS.has('nfl') && api.BOZO_GRADEABLE_SPORTS.has('cfb'));
});

test('registry: ESPN, DraftKings and Odds API spellings of a team reach one canonical name', () => {
  const reg = api.bozoBuildTeamRegistry('nhl');
  assert.equal(reg.teamCount, 32);
  const n = s => api.bozoTeamNorm(s, reg.aliases);
  for (const s of ['NYR', 'New York Rangers', 'NY Rangers', 'Rangers']) assert.equal(n(s), 'newyorkrangers', s);
  for (const s of ['DET', 'Detroit Red Wings', 'DET Red Wings', 'Red Wings']) assert.equal(n(s), 'detroitredwings', s);
  for (const s of ['LA', 'LAK', 'Los Angeles Kings']) assert.equal(n(s), 'losangeleskings', s);
  assert.notEqual(n('New York'), 'newyorkrangers', 'a shared location is ambiguous and never picks a team');
  assert.notEqual(n('New York'), 'newyorkislanders');
});

test('normalize: a scheduled game is kept with no score, keyed like the football docs', () => {
  const [g] = api.bozoNormalizeNhlScoreboard({ events: [NYR_DET(PRE, {})] }, '2026-12-10T22:00:00.000Z');
  assert.equal(g.espnEventId, '401803311');
  assert.equal(g.startsAt, '2026-12-12T00:10:00.000Z');
  assert.equal(g.localDate, '2026-12-11', 'Eastern date: a 7:10 PM Friday puck drop');
  assert.equal(g.canonicalKey, 'nhl|detroitredwings~newyorkrangers|2026-12-12');
  assert.equal(g.completed, false); assert.equal(g.homeScore, null); assert.equal(g.awayScore, null);
  assert.equal(g.away.abbr, 'NYR'); assert.equal(g.home.abbr, 'DET');
  assert.equal(g.canonicalKey, api.bozoCanonicalScheduleKey('nhl', 'NYR', 'DET', '2026-12-12T00:10:00Z'),
    'the abbreviations a leg is submitted with build the same key');
});

test('normalize: regulation, overtime and shootout finals; in-progress and postponed are not final', () => {
  const at = '2026-12-12T03:30:00.000Z';
  const one = (st, scores, winner) => api.bozoNormalizeNhlScoreboard({ events: [NYR_DET(st, scores, winner)] }, at)[0];
  const reg = one(FINAL, { home: '4', away: '2' }, 'home');
  assert.deepEqual([reg.completed, reg.homeScore, reg.awayScore, reg.finalPeriod, reg.scoreSource], [true, 4, 2, 'REG', 'espn']);
  const ot = one(FINAL_OT, { home: '3', away: '2' }, 'home');
  assert.deepEqual([ot.completed, ot.homeScore, ot.awayScore, ot.finalPeriod], [true, 3, 2, 'OT']);
  const so = one(FINAL_SO, { home: '2', away: '3' }, 'away');
  assert.deepEqual([so.completed, so.homeScore, so.awayScore, so.finalPeriod], [true, 2, 3, 'SO'],
    'ESPN already counts the shootout goal: kept as reported');
  const soLevel = one(FINAL_SO, { home: '2', away: '2' }, 'away');
  assert.deepEqual([soLevel.completed, soLevel.homeScore, soLevel.awayScore], [true, 2, 3],
    'a level shootout final gets the one goal DraftKings counts, for the flagged winner');
  const soUnknown = one(FINAL_SO, { home: '2', away: '2' }, null);
  assert.deepEqual([soUnknown.completed, soUnknown.homeScore], [false, null], 'no winner flag: never grade a tie');
  const live = one(LIVE, { home: '1', away: '0' });
  assert.deepEqual([live.completed, live.homeScore, live.awayScore], [false, null, null], 'an in-progress score is never stored');
  const ppd = one(PPD, { home: '0', away: '0' });
  assert.deepEqual([ppd.completed, ppd.homeScore], [false, null]);
  assert.throws(() => api.bozoNormalizeNhlScoreboard({}, at), /no events array/);
});

function rig(boards) {
  const store = new Map(), urls = [];
  const env = { RL: {
    async get(k, type) { const v = store.get(k); return v === undefined ? null : (type === 'json' ? clone(v) : JSON.stringify(v)); },
    async put(k, v) { store.set(k, JSON.parse(v)); },
  } };
  const fetcher = async url => {
    url = String(url); urls.push(url);
    const m = url.match(/hockey\/nhl\/scoreboard\?dates=(\d{8})/);
    if (!m) return new Response('not found', { status: 404 });
    const board = typeof boards === 'function' ? boards(m[1], url) : boards[m[1]];
    if (board instanceof Response) return board;
    return new Response(JSON.stringify(board || { events: [] }), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  return { env, store, urls, fetcher };
}

test('refresh: fills schedule:nhl from today\'s window, three dates a tick, then backs off', async () => {
  const r = rig({ '20261211': { events: [NYR_DET(PRE, {})] } });
  const t0 = Date.parse('2026-12-10T22:30:00Z');                 // Thursday 5:30 PM ET
  const out = await api.runBozoNhlSchedule(r.env, t0, 2026, r.fetcher);
  assert.equal(out.read, 3);
  assert.equal(r.urls.length, 3, 'at most three dates a tick');
  assert.ok(r.urls.every(u => u.startsWith('https://site.api.espn.com/apis/site/v2/sports/hockey/nhl/scoreboard?dates=')));
  for (let i = 0; i < 3; i++) await api.runBozoNhlSchedule(r.env, t0 + (i + 1) * 300000, 2026, r.fetcher);
  const dates = r.urls.map(u => u.match(/dates=(\d{8})/)[1]);
  for (const d of ['20261209', '20261210', '20261211', '20261212', '20261213', '20261214'])
    assert.ok(dates.includes(d), 'covers yesterday through four days out: ' + d);
  const doc = r.store.get('schedule:nhl:2026');
  assert.equal(doc.source, 'espn'); assert.equal(doc.sport, 'nhl');
  assert.equal(doc.games.length, 1);
  const before = r.urls.length;
  const quiet = await api.runBozoNhlSchedule(r.env, t0 + 25 * 60000, 2026, r.fetcher);
  assert.equal(quiet.skipped, 'fresh'); assert.equal(r.urls.length, before, 'no game due: nothing re-read inside the hour');
});

test('refresh: a due game is re-read every tick until final, and a final is never un-graded', async () => {
  let board = { events: [NYR_DET(LIVE, { home: '1', away: '1' })] };
  const r = rig(d => d === '20261211' ? board : { events: [] });
  r.store.set('schedule:nhl:2026', { source: 'espn', games: api.bozoNormalizeNhlScoreboard({ events: [NYR_DET(PRE, {})] }, '2026-12-11T12:00:00Z'),
    dates: Object.fromEntries(['20261210', '20261211', '20261212', '20261213', '20261214', '20261215'].map(d => [d, '2026-12-12T02:00:00.000Z'])) });
  const t = Date.parse('2026-12-12T02:20:00Z');                  // 2 h 10 m after puck drop
  await api.runBozoNhlSchedule(r.env, t, 2026, r.fetcher);
  assert.ok(r.urls.some(u => u.includes('dates=20261211')), 'the due date is read');
  assert.equal(r.store.get('schedule:nhl:2026').games[0].completed, false);
  board = { events: [NYR_DET(FINAL_SO, { home: '2', away: '3' }, 'away')] };
  await api.runBozoNhlSchedule(r.env, t + 300000, 2026, r.fetcher);
  let g = r.store.get('schedule:nhl:2026').games[0];
  assert.deepEqual([g.completed, g.awayScore, g.homeScore], [true, 3, 2]);
  board = { events: [NYR_DET(LIVE, { home: '1', away: '1' })] };
  r.store.set('schedule:nhl:2026', { ...r.store.get('schedule:nhl:2026'), dates: {} });
  await api.runBozoNhlSchedule(r.env, t + 600000, 2026, r.fetcher);
  g = r.store.get('schedule:nhl:2026').games[0];
  assert.equal(g.completed, true, 'FINAL MEANS FINAL');
});

test('refresh: a blocked host falls through to the second host and is skipped for six hours', async () => {
  const r = rig((d, url) => url.startsWith('https://site.api.espn.com') ? new Response('no', { status: 403 }) : { events: [] });
  const t0 = Date.parse('2026-12-10T22:30:00Z');
  const out = await api.runBozoNhlSchedule(r.env, t0, 2026, r.fetcher);
  assert.equal(out.read, 3); assert.equal(out.via, 'site-web');
  const doc = r.store.get('schedule:nhl:2026');
  assert.ok(Date.parse(doc.hosts.site.blockedUntil) > t0);
  const n = r.urls.filter(u => u.startsWith('https://site.api.espn.com')).length;
  await api.runBozoNhlSchedule(r.env, t0 + 300000, 2026, r.fetcher);
  assert.equal(r.urls.filter(u => u.startsWith('https://site.api.espn.com')).length, n, 'blocked host not asked again');
});

// Legs exactly as dd_submit_bozo_leg stores them: away @ home, abbreviations, line = points given up.
const leg = (mkt, side, line, label) => ({ sport: 'nhl', eventId: '401803311', espnEventId: '401803311', game: 'NYR @ DET',
  mkt, side, line, label, price: -125, period: 'game', startsAt: '2026-12-12T00:10:00.000Z',
  canonicalKey: 'nhl|detroitredwings~newyorkrangers|2026-12-12' });
async function grade(final, picks) {
  const r = rig({});
  r.store.set('schedule:nhl:2026', { source: 'espn', fetchedAt: '2026-12-12T03:00:00.000Z',
    games: api.bozoNormalizeNhlScoreboard({ events: [final] }, '2026-12-12T03:00:00.000Z') });
  return api.bozoGradeFromScheduleKv(r.env, { season: 2026, picks });
}

test('grading: Tony\'s Under 6.5 and the other game lines, shootout counted as one goal', async () => {
  // NYR win 3-2 in a shootout (2-2 after OT). DK total = 5, NYR by one.
  const out = await grade(NYR_DET(FINAL_SO, { home: '2', away: '3' }, 'away'), {
    Tony: leg('total', 'under', 6.5, 'Under 6.5'),
    A: leg('total', 'over', 6.5, 'Over 6.5'),
    B: leg('ml', 'NYR', null, 'NYR ML'),
    C: leg('ml', 'DET', null, 'DET ML'),
    D: leg('spread', 'NYR', -1.5, 'NYR +1.5'),
    E: leg('spread', 'DET', -1.5, 'DET +1.5'),
    F: leg('spread', 'NYR', 1.5, 'NYR -1.5'),
    G: leg('total', 'over', 5, 'Over 5'),
  });
  assert.equal(out.pending.length, 0);
  const res = k => out.results[k].result;
  assert.equal(res('Tony'), 'won'); assert.equal(out.results.Tony.actual, 5);
  assert.equal(out.results.Tony.gradeSource, 'espn');
  assert.equal(res('A'), 'lost'); assert.equal(res('B'), 'won'); assert.equal(res('C'), 'lost');
  assert.equal(res('D'), 'won'); assert.equal(res('E'), 'won', 'a one-goal shootout loss covers +1.5');
  assert.equal(res('F'), 'lost', 'a one-goal shootout win does not cover -1.5');
  assert.equal(res('G'), 'push');
});

test('grading: overtime goals count toward the total and the moneyline', async () => {
  const out = await grade(NYR_DET(FINAL_OT, { home: '4', away: '3' }, 'home'), {
    Tony: leg('total', 'under', 6.5, 'Under 6.5'), B: leg('ml', 'DET', null, 'DET ML'), C: leg('spread', 'DET', 1.5, 'DET -1.5'),
  });
  assert.equal(out.results.Tony.result, 'lost', '4-3 in OT is 7 goals');
  assert.equal(out.results.B.result, 'won'); assert.equal(out.results.C.result, 'lost');
});

test('grading: before the final the leg stays pending', async () => {
  const out = await grade(NYR_DET(LIVE, { home: '1', away: '0' }), { Tony: leg('total', 'under', 6.5, 'Under 6.5') });
  assert.equal(out.pending.length, 1); assert.equal(out.pending[0].reason, 'scores_pending');
  assert.equal(out.results.Tony, undefined);
});

test('week gate: the Friday NHL game sits inside Bozo Week 14, a game the next Tuesday does not', () => {
  const gate = { week: 14, window: { week: 14, loDate: '2026-12-10', hiDate: '2026-12-14' }, docs: {} };
  assert.equal(api.bozoWeekGateError({ sport: 'nhl', game: 'NYR @ DET', startsAt: '2026-12-12T00:10:00.000Z' }, gate), null);
  assert.match(api.bozoWeekGateError({ sport: 'nhl', game: 'NYR @ DET', startsAt: '2026-12-16T00:10:00.000Z' }, gate), /^out_of_week/);
});

test('/scores?sport=nhl serves the doc in the public shape', async () => {
  const r = rig({});
  r.store.set('schedule:nhl:2026', { source: 'espn', fetchedAt: '2026-12-10T22:30:00.000Z',
    games: api.bozoNormalizeNhlScoreboard({ events: [NYR_DET(PRE, {})] }, '2026-12-10T22:30:00.000Z') });
  const res = await api.handleScores(new URL('https://fixture.invalid/scores?sport=nhl&dates=20261211'), r.env, {});
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.games.length, 1);
  assert.equal(body.games[0].id, '401803311'); assert.equal(body.games[0].short, 'NYR @ DET');
  const nba = await api.handleScores(new URL('https://fixture.invalid/scores?sport=nba'), r.env, {});
  assert.equal(nba.status, 422, 'sports with no adapter still refuse');
});
