/* The Central Tokyo rail graph and the algorithms that run on it.
   Distances are in kilometres and match Table A.1 of the report. */

const STATIONS = {
  1:  { name: "Tokyo",           jp: "東京" },
  2:  { name: "Kanda",           jp: "神田" },
  3:  { name: "Akihabara",       jp: "秋葉原" },
  4:  { name: "Okachimachi",     jp: "御徒町" },
  5:  { name: "Ueno",            jp: "上野" },
  6:  { name: "Ochanomizu",      jp: "御茶ノ水" },
  7:  { name: "Shinjuku",        jp: "新宿" },
  8:  { name: "Shibuya",         jp: "渋谷" },
  9:  { name: "Yotsuya",         jp: "四ツ谷" },
  10: { name: "Shinagawa",       jp: "品川" },
  11: { name: "Hamamatsuchō",    jp: "浜松町" },
  12: { name: "Shimbashi",       jp: "新橋" },
  13: { name: "Yūrakuchō",       jp: "有楽町" },
  14: { name: "Kasumigaseki",    jp: "霞ケ関" },
  15: { name: "Akasaka-mitsuke", jp: "赤坂見附" },
  16: { name: "Roppongi",        jp: "六本木" },
  17: { name: "Hongō-sanchōme",  jp: "本郷三丁目" },
  18: { name: "Ginza",           jp: "銀座" },
  19: { name: "Nihombashi",      jp: "日本橋" },
  20: { name: "Ōtemachi",        jp: "大手町" }
};

/* path: stations in order; km: length of each edge;
   hops: real station-to-station hops inside each edge (used for subway times) */
const LINES = {
  JY: { name: "Yamanote Line",    operator: "JR",    color: "#80c241",
        path: [10,11,12,13,1,2,3,4,5,7,8,10],
        km:   [3.7,1.2,1.1,0.8,1.3,0.7,1.0,0.6,13.5,3.4,7.2] },
  JC: { name: "Chūō Line Rapid",  operator: "JR",    color: "#f15a22",
        path: [1,2,6,9,7], km: [1.3,1.3,4.0,3.7] },
  G:  { name: "Ginza Line",       operator: "Metro", color: "#f39700",
        path: [8,15,12,18,19,2,4,5], km: [4.0,2.3,0.9,1.4,1.3,1.7,0.9],
        hops: [4,3,1,2,2,2,1] },
  M:  { name: "Marunouchi Line",  operator: "Metro", color: "#e60012",
        path: [7,9,15,14,18,1,20,6,17], km: [2.9,1.3,1.6,1.0,1.1,0.6,1.7,0.8],
        hops: [4,1,2,1,1,1,2,1] },
  H:  { name: "Hibiya Line",      operator: "Metro", color: "#8fa3ad",
        path: [16,14,13,18,3,4,5], km: [2.8,1.2,0.4,4.9,1.0,0.5],
        hops: [3,1,1,7,1,1] },
  E:  { name: "Ōedo Line",        operator: "Toei",  color: "#b6007a",
        path: [7,17,4,11,16,7], km: [6.8,0.8,11.6,3.2,4.6],
        hops: [7,1,11,3,4] }
};

/* Adult IC fares from Table 3.3: [upper limit in km, yen] */
const FARES = {
  JR:    [[3,155],[6,199],[10,209],[15,253]],
  Metro: [[6,178],[11,209],[19,252],[27,293]],
  Toei:  [[4,178],[9,220],[15,272],[21,325]]
};

const MINUTES_PER_KM = { JY: 60 / 34.5, JC: 14.5 / 10.3 };
const MINUTES_PER_HOP = 2;
const MINUTES_PER_TRANSFER = 4;

const VERTICES = Object.keys(STATIONS).map(Number);
const round1 = x => Math.round(x * 10) / 10;

/* All 41 edges of the multigraph */
const EDGES = Object.entries(LINES).flatMap(([line, l]) =>
  l.km.map((km, i) => ({ line, a: l.path[i], b: l.path[i + 1], km, hops: l.hops ? l.hops[i] : 0 })));

/* Simple graph: where lines run in parallel, keep the shortest (Equation 3.2) */
const GRAPH = Object.fromEntries(VERTICES.map(v => [v, new Map()]));
for (const e of EDGES) {
  const old = GRAPH[e.a].get(e.b);
  if (old === undefined || e.km < old) {
    GRAPH[e.a].set(e.b, e.km);
    GRAPH[e.b].set(e.a, e.km);
  }
}

/* Dijkstra's algorithm. Returns the path, its length and every step taken. */
function dijkstra(source, target, closed = null) {
  const dist = Object.fromEntries(VERTICES.map(v => [v, Infinity]));
  const prev = {}, settled = new Set(), steps = [];
  dist[source] = 0;

  while (true) {
    // 1. pick the unsettled station with the smallest distance
    let u = null;
    for (const v of VERTICES)
      if (v !== closed && !settled.has(v) && dist[v] < Infinity && (u === null || dist[v] < dist[u])) u = v;
    if (u === null) return { km: Infinity, path: [], steps };

    // 2. its distance is now final
    settled.add(u);
    const updated = [];

    // 3. see whether going through it is shorter for its neighbours
    if (u !== target)
      for (const [v, km] of GRAPH[u]) {
        if (v === closed || settled.has(v)) continue;
        const d = round1(dist[u] + km);
        if (d < dist[v]) { dist[v] = d; prev[v] = u; updated.push(v); }
      }
    steps.push({ settled: u, km: dist[u], updated, dist: { ...dist }, done: [...settled] });
    if (u === target) break;
  }

  const path = [target];
  while (path[0] !== source) path.unshift(prev[path[0]]);
  return { km: dist[target], path, steps };
}

/* Turn a list of edges into rides (one ride per line without changing train) */
function toLegs(edges) {
  const legs = [];
  for (const e of edges) {
    const last = legs[legs.length - 1];
    if (last && last.line === e.line) {
      last.km = round1(last.km + e.km); last.hops += e.hops; last.stations.push(e.to);
    } else legs.push({ line: e.line, km: e.km, hops: e.hops, stations: [e.from, e.to] });
  }
  return legs;
}

/* Choose a line for every step of a path, staying on the same train when lines tie */
function legsForPath(path) {
  let options = [{ edges: [], line: null, changes: 0 }];
  for (let i = 0; i + 1 < path.length; i++) {
    const [a, b] = [path[i], path[i + 1]];
    const lines = EDGES.filter(e => e.km === GRAPH[a].get(b) &&
      ((e.a === a && e.b === b) || (e.a === b && e.b === a)));
    options = lines.map(e => {
      const cost = o => o.changes + (o.line && o.line !== e.line ? 1 : 0);
      const best = options.reduce((x, y) => cost(y) < cost(x) ? y : x);
      return { edges: [...best.edges, { ...e, from: a, to: b }], line: e.line, changes: cost(best) };
    });
  }
  return toLegs(options.reduce((x, y) => y.changes < x.changes ? y : x).edges);
}

function fareOf(legs) {
  const runs = [];
  for (const l of legs) {
    const op = LINES[l.line].operator, last = runs[runs.length - 1];
    if (last && last.op === op) last.km = round1(last.km + l.km);
    else runs.push({ op, km: l.km });
  }
  let yen = 0;
  runs.forEach((r, i) => {
    const band = FARES[r.op].find(([top]) => Math.ceil(r.km) <= top);
    yen += band ? band[1] : Infinity;
    const pair = i ? runs[i - 1].op + r.op : "";
    if (pair === "MetroToei" || pair === "ToeiMetro") yen -= 70;
  });
  return yen;
}

function minutesOf(legs) {
  const ride = legs.reduce((t, l) =>
    t + (MINUTES_PER_KM[l.line] ? l.km * MINUTES_PER_KM[l.line] : l.hops * MINUTES_PER_HOP), 0);
  return Math.round(ride + (legs.length - 1) * MINUTES_PER_TRANSFER);
}

const summary = legs => ({
  legs, km: round1(legs.reduce((t, l) => t + l.km, 0)),
  transfers: legs.length - 1, minutes: minutesOf(legs), yen: fareOf(legs)
});

function shortestRoute(source, target, closed) {
  const r = dijkstra(source, target, closed);
  return { ...summary(legsForPath(r.path)), path: r.path, steps: r.steps };
}

/* The route with the fewest transfers; the cheapest one if several tie */
function simplestRoute(source, target, closed = null) {
  for (let limit = 0; limit < 6; limit++) {
    let best = null;
    const walk = (at, line, changes, seen, edges) => {
      if (at === target) {
        const s = summary(toLegs(edges));
        if (s.yen < Infinity && (!best || s.yen < best.yen || (s.yen === best.yen && s.km < best.km)))
          best = { ...s, path: [source, ...edges.map(e => e.to)] };
        return;
      }
      for (const e of EDGES) {
        if (e.a !== at && e.b !== at) continue;
        const to = e.a === at ? e.b : e.a;
        const c = changes + (line && line !== e.line ? 1 : 0);
        if (c > limit || to === closed || seen.includes(to)) continue;
        walk(to, e.line, c, [...seen, to], [...edges, { ...e, from: at, to }]);
      }
    };
    walk(source, null, 0, [source], []);
    if (best) return best;
  }
  return null;
}

if (typeof module !== "undefined")
  module.exports = { VERTICES, EDGES, GRAPH, dijkstra, shortestRoute, simplestRoute };
