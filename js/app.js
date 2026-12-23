/* Draws the map and connects the page to the algorithms in network.js */

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const el = (tag, attrs = {}, parent) => {
  const n = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  if (parent) parent.append(n);
  return n;
};

/* ---------- map layout ---------- */

// x, y, then the label position (dx, dy, anchor)
const POS = {
  1:[760,470, 20,6,"start"],   2:[760,370,-20,24,"end"],   3:[760,250,-20,6,"end"],
  4:[760,165,-18,-14,"end"],   5:[760,60,20,6,"start"],    6:[480,300,-12,28,"end"],
  7:[90,320,-20,6,"end"],      8:[90,590,-20,6,"end"],     9:[280,320,16,24,"start"],
  10:[400,745,0,34,"middle"],  11:[650,745,-14,32,"end"],  12:[760,690,20,6,"start"],
  13:[760,565,20,6,"start"],   14:[450,520,18,4,"start"],  15:[320,465,10,-18,"start"],
  16:[325,610,-14,28,"end"],   17:[480,165,0,-22,"middle"],18:[605,565,-14,28,"end"],
  19:[880,440,-20,6,"end"],    20:[620,400,0,-22,"middle"]
};
// bends between two stations, and a sideways shift where lines run in parallel
const BENDS = {
  "JY-11-12": [[705,745]], "JY-5-7": [[130,60],[90,100]], "JY-8-10": [[90,705],[130,745]],
  "JC-2-6": [[690,300]], "JC-6-9": [[300,300]],
  "G-8-15": [[215,465]], "G-15-12": [[545,690]], "G-12-18": [[715,645],[660,645],[605,590]],
  "G-18-19": [[645,525],[840,525],[880,485]], "G-19-2": [[880,410],[840,370]], "G-2-4": [[815,315],[815,220]],
  "M-9-15": [[280,425]], "M-15-14": [[395,465]], "M-14-18": [[495,565]],
  "M-18-1": [[605,520],[655,470]], "M-1-20": [[690,400]], "M-20-6": [[580,400]],
  "H-16-14": [[360,610]], "H-14-13": [[475,495],[690,495]],
  "H-18-3": [[640,600],[890,600],[930,560],[930,290],[890,250]],
  "E-7-17": [[245,165]], "E-4-11": [[930,165],[970,205],[970,750],[935,785],[690,785]],
  "E-11-16": [[623,718],[433,718]], "E-16-7": [[245,610],[160,525],[160,390]]
};
const SHIFT = {
  "JY-1-2":[-5,0], "JC-1-2":[5,0], "JY-3-4":[-5,0], "H-3-4":[5,0],
  "JY-4-5":[-9,0], "H-4-5":[9,0], "JC-9-7":[0,-5], "M-7-9":[0,5]
};

function roundedPath(points, r = 16) {
  let d = `M${points[0]}`;
  for (let i = 1; i < points.length - 1; i++) {
    const [p, c, n] = [points[i - 1], points[i], points[i + 1]];
    const toward = (from, to) => {
      const len = Math.hypot(to[0] - from[0], to[1] - from[1]), k = Math.min(r, len / 2) / len;
      return [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k];
    };
    d += `L${toward(c, p)}Q${c} ${toward(c, n)}`;
  }
  return d + `L${points[points.length - 1]}`;
}

const map = $("#map");
const tracks = el("g", {}, map), nodes = el("g", {}, map), kmLabels = el("g", { class: "km" }, map);

for (const e of EDGES) {
  const id = `${e.line}-${e.a}-${e.b}`, [sx, sy] = SHIFT[id] || [0, 0];
  const pts = [POS[e.a], ...(BENDS[id] || []), POS[e.b]].map(p => [p[0] + sx, p[1] + sy]);
  e.track = el("path", { d: roundedPath(pts), class: "track", stroke: LINES[e.line].color }, tracks);
}

const nodeOf = {};
for (const v of VERTICES) {
  const [x, y, dx, dy, anchor] = POS[v];
  const g = nodeOf[v] = el("g", { class: "node", tabindex: 0, role: "button", transform: `translate(${x} ${y})` }, nodes);
  el("circle", { r: 14 }, g);
  el("text", { class: "num", y: 5 }, g).textContent = v;
  el("text", { x: dx, y: dy, "text-anchor": anchor }, g).textContent = STATIONS[v].name;
  g.addEventListener("click", () => pick(v));
  g.addEventListener("keydown", ev => {
    if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); pick(v); }
  });
}

const badge = line => `<span class="badge" style="--c:${LINES[line].color}">${line}</span>`;
$("#legend").innerHTML = Object.keys(LINES).map(l => `<span>${badge(l)}${LINES[l].name}</span>`).join("");

/* ---------- state ---------- */

const state = { from: 16, to: 5, closed: null, choosingEnd: false };
let route, timer = null;

const byName = VERTICES.slice().sort((a, b) => STATIONS[a].name.localeCompare(STATIONS[b].name));
const options = byName.map(v => `<option value="${v}">${STATIONS[v].name}</option>`).join("");
$$("select[name]").forEach(s => {
  s.innerHTML = options;
  s.addEventListener("change", () => { state.choosingEnd = false; setStation(s.name, +s.value); });
});
$("#closed").innerHTML = `<option value="">None, all open</option>${options}`;

function setStation(which, v) {
  const other = which === "from" ? "to" : "from";
  if (state[other] === v) state[other] = state[which];
  state[which] = v;
  if (state.closed === v) state.closed = null;
  render();
}

// first click on the map sets the start, second click sets the end
function pick(v) {
  if (v === state.closed) return;
  if (state.choosingEnd) {
    if (v === state.from) return;
    state.choosingEnd = false;
    setStation("to", v);
  } else {
    setStation("from", v);
    state.choosingEnd = true;
    $("#notice").textContent = `Starting from ${STATIONS[v].name}. Now choose where you’re going.`;
  }
}

$("#swap").addEventListener("click", () => {
  [state.from, state.to] = [state.to, state.from];
  render();
});
$("#closed").addEventListener("change", ev => {
  const v = +ev.target.value || null;
  if (v === state.from || v === state.to) {
    ev.target.value = state.closed || "";
    $("#notice").textContent = `${STATIONS[v].name} is part of this trip. Choose a different station to close.`;
    return;
  }
  state.closed = v;
  render();
});
$("#finder").addEventListener("submit", ev => {
  ev.preventDefault();
  $("#route").scrollIntoView();
  $("#route-title").focus({ preventScroll: true });
});

/* ---------- output ---------- */

const yen = n => n < Infinity ? `¥${n}` : "No fare";
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

function card(title, r) {
  const legs = r.legs.map(l => `<li>${badge(l.line)}
    <span>${STATIONS[l.stations[0]].name} to ${STATIONS[l.stations[l.stations.length - 1]].name}</span>
    <small>${l.km.toFixed(1)} km</small></li>`).join("");
  return `<h3>${title}</h3>
    <dl class="facts">
      <div><dt>distance</dt><dd>${r.km.toFixed(1)} km</dd></div>
      <div><dt>${r.transfers === 1 ? "transfer" : "transfers"}</dt><dd>${r.transfers}</dd></div>
      <div><dt>time</dt><dd>${r.minutes} min</dd></div>
      <div><dt>IC fare</dt><dd>${yen(r.yen)}</dd></div>
    </dl>
    <ol class="legs">${legs}</ol>`;
}

function verdict(s, f) {
  const same = s.path.join() === f.path.join() && s.transfers === f.transfers;
  if (same) return "Here the shortest route is also the simplest one, so there’s nothing to trade off.";
  const saved = round1(f.km - s.km), extra = s.yen - f.yen;
  const first = saved > 0 ? `The shortest route saves ${saved.toFixed(1)} km` : "Both routes are the same length";
  if (!Number.isFinite(extra)) return `${first}. The fare table doesn’t cover one of these distances.`;
  if (extra > 0) return `${first}${saved > 0 ? " but" : ", but the first one"} costs ¥${extra} more.`;
  if (extra < 0) return `${first} and costs ¥${-extra} less.`;
  return `${first} and the fare is the same.`;
}

function render() {
  stop();
  const { from, to, closed } = state;
  route = shortestRoute(from, to, closed);
  const simple = simplestRoute(from, to, closed);

  $$("select[name]").forEach(s => { s.value = state[s.name]; });
  $$("[data-jp]").forEach(s => { s.textContent = STATIONS[state[s.dataset.jp]].jp; });
  $("#closed").value = closed || "";
  $("#route-title").textContent = `${STATIONS[from].name} to ${STATIONS[to].name}`;
  $("#notice").textContent = closed ? `${STATIONS[closed].name} is closed. The network still connects these stations.` : "";

  $("#band").innerHTML = route.legs.map(l =>
    `<i style="--c:${LINES[l.line].color};--km:${l.km}" title="${LINES[l.line].name}"></i>`).join("");
  $("#quick").textContent = `${route.km.toFixed(1)} km, ${plural(route.transfers, "transfer")}, ${yen(route.yen)}`;

  $("#shortest").innerHTML = card("Shortest distance", route);
  $("#simplest").innerHTML = card("Fewest transfers", simple);
  $("#verdict").textContent = verdict(route, simple);

  const slider = $("#step");
  slider.max = route.steps.length;
  slider.value = route.steps.length;
  showStep(route.steps.length);

  // on small screens, bring the route into the visible part of the map
  const box = $(".map-scroll"), xs = route.path.map(v => POS[v][0]);
  box.scrollLeft = (Math.min(...xs) + Math.max(...xs)) / 2 / 1010 * box.scrollWidth - box.clientWidth / 2;
}

function drawKm(items) {
  kmLabels.replaceChildren();
  for (const { x, y, text } of items) {
    const w = text.length * 8 + 10;
    el("rect", { x: x - w / 2, y: y - 11, width: w, height: 22, rx: 3 }, kmLabels);
    el("text", { x, y: y + 5 }, kmLabels).textContent = text;
  }
}

/* Step n of the algorithm. The last step shows the finished route. */
function showStep(n) {
  const last = n === route.steps.length, s = route.steps[Math.max(0, n - 1)];
  const onRoute = new Set(route.path);
  map.classList.toggle("has-route", last);

  for (const v of VERTICES) {
    const g = nodeOf[v], ends = v === state.from || v === state.to;
    g.setAttribute("class", ["node",
      v === state.closed && "closed",
      last && onRoute.has(v) && "on",
      last && ends && "end",
      !last && n > 0 && s.done.includes(v) && "done",
      !last && n > 0 && s.settled === v && "now"].filter(Boolean).join(" "));
    g.setAttribute("aria-label", STATIONS[v].name + (v === state.from ? ", start" : v === state.to ? ", end" : v === state.closed ? ", closed" : ""));
  }

  const used = [];
  for (const e of EDGES) {
    const leg = route.legs.some(l => l.line === e.line && l.stations.some((x, i) =>
      (x === e.a && l.stations[i + 1] === e.b) || (x === e.b && l.stations[i + 1] === e.a)));
    e.track.classList.toggle("on", last && leg);
    if (leg) used.push(e);
  }

  if (last) {
    drawKm(used.map(e => {
      const p = e.track.getPointAtLength(e.track.getTotalLength() / 2);
      return { x: p.x, y: p.y, text: e.km.toFixed(1) };
    }));
    $("#step-text").textContent = `Finished in ${plural(route.steps.length, "step")}. The shortest distance from ${STATIONS[state.from].name} to ${STATIONS[state.to].name} is ${route.km.toFixed(1)} km.`;
  } else if (n === 0) {
    drawKm([]);
    $("#step-text").textContent = `Every distance starts at infinity except ${STATIONS[state.from].name}, which is 0.`;
  } else {
    drawKm(VERTICES.filter(v => s.dist[v] < Infinity).map(v =>
      ({ x: POS[v][0], y: POS[v][1] + ([4, 15, 17, 20].includes(v) ? 26 : -26), text: s.dist[v].toFixed(1) })));
    const seen = s.updated.map(v => `${STATIONS[v].name} (${s.dist[v].toFixed(1)} km)`);
    $("#step-text").textContent = `Step ${n} of ${route.steps.length}: ${STATIONS[s.settled].name} is the nearest unsettled station, at ${s.km.toFixed(1)} km. ` +
      (seen.length ? `Shorter distances found for ${seen.join(", ")}.` : "It gives no shorter way to any neighbour.");
  }
}

function stop() {
  clearInterval(timer);
  timer = null;
  $("#play").textContent = "Play";
}
$("#step").addEventListener("input", ev => { stop(); showStep(+ev.target.value); });
$("#play").addEventListener("click", () => {
  if (timer) return stop();
  const slider = $("#step");
  if (+slider.value >= route.steps.length) slider.value = 0;
  showStep(+slider.value);
  $("#play").textContent = "Pause";
  timer = setInterval(() => {
    slider.value = +slider.value + 1;
    showStep(+slider.value);
    if (+slider.value >= route.steps.length) stop();
  }, 1100);
});

/* ---------- findings ---------- */

const signed = (n, unit) => n > 0 ? `+${n}${unit}` : n < 0 ? `−${-n}${unit}` : `0${unit}`;
$("#trips").innerHTML = [[16,5],[10,5],[16,1],[7,1],[8,5]].map(([a, b]) => {
  const s = shortestRoute(a, b), f = simplestRoute(a, b), extra = s.yen - f.yen;
  return `<tr><td><button type="button" data-trip="${a},${b}">${STATIONS[a].name} to ${STATIONS[b].name}</button></td>
    <td>${round1(f.km - s.km).toFixed(1)} km</td><td>${signed(s.transfers - f.transfers, "")}</td>
    <td>${signed(s.minutes - f.minutes, " min")}</td><td>+¥${extra} (+${Math.round(extra / f.yen * 100)}%)</td></tr>`;
}).join("");
$("#trips").addEventListener("click", ev => {
  const b = ev.target.closest("[data-trip]");
  if (!b) return;
  [state.from, state.to] = b.dataset.trip.split(",").map(Number);
  state.closed = null;
  state.choosingEnd = false;
  render();
  $("#route").scrollIntoView();
  $("#route-title").focus({ preventScroll: true });
});

$("#degrees").innerHTML = VERTICES.filter(v => GRAPH[v].size >= 5)
  .sort((a, b) => GRAPH[b].size - GRAPH[a].size)
  .map(v => `<div>${STATIONS[v].name}<span role="img" aria-label="${GRAPH[v].size} links">${"<i></i>".repeat(GRAPH[v].size)}</span></div>`).join("");

render();
