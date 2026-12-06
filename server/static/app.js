"use strict";
const $app = document.getElementById("app");
const state = { me: null, cfg: null, tab: "home", entered: false };
/* the page you're on lives in the address (/aion2#ludra), so refresh, Back and links to a page all work.
   Plain /aion2 (the GAMES menu link) always opens on the Aion 2 intro first. */
function readHash() {
  const k = decodeURIComponent(location.hash.slice(1));
  if (!TAB_KEYS().includes(k)) { state.entered = false; return; }
  state.tab = k; state.entered = true;
}
function goTab(k) {
  if (location.hash === "#" + k) { state.tab = k; route(); return; }
  location.hash = k;   // the hashchange below does the rest
}
addEventListener("hashchange", () => { readHash(); if (state.me) { scrollTo(0, 0); route(); } });

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const brand = () => (state.cfg && state.cfg.brand) || "XOXO";
const hourLabel = (h) => { h = ((h % 24) + 24) % 24; return h === 0 ? "12 AM" : h === 12 ? "12 PM" : h > 12 ? h - 12 + " PM" : h + " AM"; };

async function api(path, opts = {}) {
  const o = { method: opts.method || "GET", headers: {} };
  if (opts.body !== undefined) { o.headers["Content-Type"] = "application/json"; o.body = JSON.stringify(opts.body); }
  const r = await fetch(path, o);
  let data = {};
  try { data = await r.json(); } catch (e) { /* empty */ }
  return { ok: r.ok, status: r.status, data };
}
let toastTimer;
function toast(msg) {
  const t = document.getElementById("toast");
  t.textContent = msg; t.classList.add("show");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("show"), 2600);
}
function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }

/* ------------------------------------------------------------ boot */
async function boot() {
  const { data } = await api("/api/me");
  state.me = data.user; state.cfg = data.config;
  readHash();
  route();
}
function route() {
  const u = state.me;
  // every visit to /aion2 opens on the Aion 2 intro (the 3D art) first; signed-in members press Enter to go in
  if (!u || !state.entered) return renderLanding();
  if (!u.character) return renderClaim();
  if (!u.member) return renderPending();
  if (state.tab === "members" && !u.isAdmin) { history.replaceState(null, "", "#home"); state.tab = "home"; }
  renderShell();
}

/* ------------------------------------------------------------ landing */
function renderLanding() {
  const u = state.me;
  const dev = state.cfg.devLogin ? `<div class="devbox">Local test mode &nbsp; <input id="devname" value="admin" aria-label="test user name"> <button class="btn small" id="devgo">Dev login</button><br>Use the name <b>admin</b> for the officer view. This box never appears on the live site.</div>` : "";
  const side = [4, 3, 2, 1].map((k) => `<img class="tside" style="--k:${k}" src="/new/assets/aion-tilt-side.webp?v=2" alt="">`).join("");
  $app.innerHTML = `<div class="landing">
    <div class="land-copy">
      <span class="eyebrow">${esc(brand())} Legion &middot; ${esc(String(state.cfg.server || "").split(" (")[0])}</span>
      <h1>Aion 2</h1>
      ${u ? `<p>Welcome back${u.character ? ", <b>" + esc(u.character.name) + "</b>" : ""}. Roster, Ludra runs, the siege board and events are all inside.</p>
      <button class="btn primary big" id="enter">${!u.character ? "Pick your main" : !u.member ? "Check my status" : "Enter the legion hub"}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h15M14 6l6 6-6 6"/></svg></button>`
        : `<p>Our legion hub: roster, Ludra runs, the siege board and events. Sign in at the top right with Discord to get in.</p>
      <a class="join hidden" id="join" href="#" target="_blank" rel="noopener">Not a member? Join our Discord<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h15M14 6l6 6-6 6"/></svg></a>
      ${dev}`}
      <div class="land-stats hidden" id="lstats"></div>
    </div>
    <div class="tiltwrap" aria-hidden="true"><div class="tiltin">${side}<img class="tfront" src="/new/assets/aion-tilt-front.webp?v=2" alt=""></div></div>
  </div>`;
  tiltArt($app.querySelector(".tiltwrap"));
  landingStats();
  const en = document.getElementById("enter");
  if (en) en.onclick = () => goTab(state.tab || "home");
  const g = document.getElementById("devgo");
  if (g) g.onclick = () => { location.href = "/auth/dev?next=/aion2&name=" + encodeURIComponent(document.getElementById("devname").value); };
}

/* the live strip on the intro (member count, Ludra raids, next event) and the Join our Discord link */
async function landingStats() {
  const r = await api("/api/legion-summary");
  if (!r.ok) return;
  const d = r.data, box = document.getElementById("lstats"), join = document.getElementById("join");
  if (join && d.invite && /^https:\/\/(discord\.gg|discord\.com\/invite)\//.test(d.invite)) { join.href = d.invite; join.classList.remove("hidden"); }
  if (!box) return;
  const bits = [];
  if (d.members) bits.push(`<span><b>${num(d.members)}</b> member${d.members === 1 ? "" : "s"}</span>`);
  if (d.next) {
    const day = new Date(d.next.day + "T12:00:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
    const [h, m] = String(d.next.time || "").split(":").map(Number);
    const at = Number.isFinite(h) ? " &middot; " + (h % 12 || 12) + (m ? ":" + String(m).padStart(2, "0") : "") + (h < 12 ? " AM" : " PM") + " PT" : "";
    bits.push(`<span>Next <b>${esc(d.next.title)}</b> ${esc(day)}${at}</span>`);
  }
  if (d.ludraRaids) bits.push(`<span><b>${num(d.ludraRaids)}</b> Ludra run${d.ludraRaids === 1 ? "" : "s"} planned</span>`);
  if (!bits.length) return;
  box.innerHTML = bits.join("");
  box.classList.remove("hidden");
}

/* the 3D Aion art: leans toward the mouse, and you can grab it and turn it; it eases back when you let go */
function tiltArt(wrap) {
  if (!wrap) return;
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const aim = { x: 0, y: 0 }, now = { x: 0, y: 0 };
  let grab = null, running = false, last = 0;
  const step = (t) => {
    if (!wrap.isConnected) { running = false; return; }
    const dt = Math.min(64, t - (last || t)); last = t;
    const k = 1 - Math.exp(-dt / (grab ? 40 : 160));
    now.x += (aim.x - now.x) * k; now.y += (aim.y - now.y) * k;
    wrap.style.setProperty("--rx", now.x.toFixed(3)); wrap.style.setProperty("--ry", now.y.toFixed(3));
    if (Math.abs(aim.x - now.x) + Math.abs(aim.y - now.y) > 0.002) requestAnimationFrame(step); else { running = false; last = 0; }
  };
  const go = () => { if (!running) { running = true; requestAnimationFrame(step); } };
  const clamp = (v, m) => Math.max(-m, Math.min(m, v));
  const onMove = (e) => {
    if (grab && e.pointerId === grab.id) { aim.x = clamp(grab.x + (e.clientX - grab.cx) / 9, 40); aim.y = clamp(grab.y - (e.clientY - grab.cy) / 12, 22); go(); return; }
    if (calm || grab || e.pointerType !== "mouse" || !wrap.isConnected) return;
    aim.x = (e.clientX / innerWidth - 0.5) * 26; aim.y = (e.clientY / innerHeight - 0.5) * -14; go();
  };
  const onUp = (e) => { if (!grab || e.pointerId !== grab.id) return; grab = null; wrap.classList.remove("grabbing"); aim.x = 0; aim.y = 0; go(); };
  wrap.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    grab = { id: e.pointerId, cx: e.clientX, cy: e.clientY, x: now.x, y: now.y };
    wrap.classList.add("grabbing");
    try { wrap.setPointerCapture(e.pointerId); } catch (err) { /* fine */ }
  });
  addEventListener("pointermove", onMove, { passive: true });
  addEventListener("pointerup", onUp); addEventListener("pointercancel", onUp);
}

/* ------------------------------------------------------------ character card */
const num = (n) => (n == null ? "?" : Number(n).toLocaleString());
// gold for Top 10, hot purple for the Best Look top 3 (gold wins if someone is both)
const nameCls = (x) => (x.top10 ? "gname" : x.bestLook ? "gname2" : "");
// small tags in the top right of a card; they stack downward when someone has more than one
const CM_LABEL = { pvp: "PvP Class Master", pve: "PvE Class Master" };
const badgesHtml = (c) => [c.role && [c.role, c.role === "leader" ? "Leader" : "Officer"], c.top10 && ["", "Top 10"], c.bestLook && ["lav", "Best Look"], ...(c.classMaster || []).map((k) => [k, CM_LABEL[k]])]
  .filter((b) => b && b[1]).map(([cls, label], i) => `<span class="topbadge ${cls}" style="top:${10 + i * 28}px">${label}</span>`).join("");
// the leader's and officers' aura: wisps and a halo that flow out past the card's border (the card itself clips, so they live in a layer behind it)
const auraHtml = (role) => {
  // wisps start on the card's top and side edges and rise off them; the bottom edge is left alone because they would hide behind the card
  const n = role === "leader" ? 34 : 30;
  let s = role === "leader" ? 11 : 5;
  const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280;
  let out = "";
  for (let i = 0; i < n; i++) {
    const t = ((i + rnd() * 0.8) / n) * 3, side = Math.min(2, Math.floor(t)), p = t - side;   // 0 = top edge, 1 = right edge, 2 = left edge
    const x = side === 0 ? 3 + p * 94 : side === 1 ? 100 + rnd() * 2 : -rnd() * 2;
    const y = side === 0 ? rnd() * 3 : 92 - p * 84;
    const w = role === "leader" ? 34 + rnd() * 34 : 22 + rnd() * 26, h = role === "leader" ? 80 + rnd() * 70 : 62 + rnd() * 60;
    const d = role === "leader" ? 3.2 + rnd() * 2.4 : 1.3 + rnd() * 1.4;
    out += `<i style="--x:${x.toFixed(1)}%;--y:${y.toFixed(1)}%;--w:${w.toFixed(0)}px;--h:${h.toFixed(0)}px;--d:${d.toFixed(2)}s;--dl:-${(rnd() * d).toFixed(2)}s;--sw:${(rnd() * 14 - 7).toFixed(1)}deg"></i>`;
  }
  return `<div class="aura">${out}</div>`;
};
// two thin orbit rings in an X that cross the card and pass its edges, with 4-point stars circling them. The back copy sits behind the card and
// the front copy (lower half of each ring only) sits over it, so the rings look like they wrap around the card. Leader only.
const orbitHtml = (front) => {
  const calm = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const path = "M-76 0A76 15 0 1 1 76 0A76 15 0 1 1 -76 0Z";
  const ring = (tilt, rev, at) => `<g transform="rotate(${tilt})"${front ? ' clip-path="url(#ofront)"' : ""}>
    <ellipse rx="76" ry="15" fill="none" stroke="#7f8cff" stroke-width=".7" stroke-opacity="${front ? 0.95 : 0.5}"/>
    <ellipse rx="76" ry="15" fill="none" stroke="#eef0ff" stroke-width="1.5" stroke-linecap="round" pathLength="100" stroke-dasharray="14 86">${calm ? "" : `<animate attributeName="stroke-dashoffset" values="${rev ? "0;100" : "0;-100"}" dur="6s" begin="${at}s" repeatCount="indefinite"/>`}</ellipse>
    ${[0, 4.5].map((d, i) => `<use href="#ostar"${calm ? ` x="${i ? -76 : 76}"` : ""}>${calm ? "" : `<animateMotion dur="9s" begin="${at - d}s" repeatCount="indefinite" path="${path}"${rev ? ' keyPoints="1;0" keyTimes="0;1" calcMode="linear"' : ""}/>`}</use>`).join("")}
  </g>`;
  return `<svg class="orbit ${front ? "front" : "back"}" viewBox="0 0 100 150" preserveAspectRatio="xMidYMid meet" aria-hidden="true"><defs>
    <g id="ostar"><path d="M0 -5.4Q.7 -.7 5.4 0Q.7 .7 0 5.4Q-.7 .7 -5.4 0Q-.7 -.7 0 -5.4Z" fill="#fff"/><circle r="1.2" fill="#fff"/>${calm ? "" : '<animate attributeName="opacity" values=".6;1;.6" dur="1.3s" repeatCount="indefinite"/>'}</g>
    <clipPath id="ofront"><rect x="-90" y="0" width="180" height="40"/></clipPath></defs>
    <g transform="translate(50 75)">${ring(-17, false, 0)}${ring(17, true, -2.5)}</g></svg>`;
};
function cardHtml(c, o = {}) {
  const card = `<div class="cc ${c.top10 ? "gold" : c.bestLook ? "lav" : ""} ${c.role && !o.mini ? "role-" + c.role : ""} ${o.big ? "big" : ""} ${o.mini ? "mini" : ""} ${o.me ? "me" : ""} ${o.rank === 1 ? "top1" : ""}">
    <div class="pic">${o.rank ? `<span class="rank">#${o.rank}</span>` : ""}${badgesHtml(c)}${c.image ? `<img src="${esc(c.image)}" alt="${esc(c.name)}" referrerpolicy="no-referrer" onerror="this.style.display='none'">` : ""}</div>
    <div class="body"><h3 class="${nameCls(c)}">${c.profile ? `<a class="plink" href="/u/${encodeURIComponent(c.profile)}" title="See ${esc(c.name)}'s profile">${esc(c.name)}</a>` : esc(c.name)}</h3><div class="cls">${esc(c.className)} &middot; Level ${esc(c.level)}${c.alt ? " &middot; Alt" : ""}${c.alliance ? " &middot; Alliance" : ""}${c.discord ? " &middot; " + esc(c.discord) : ""}</div>
    ${o.oneline ? `<div class="stats one"><span class="gs"><b>${num(c.itemLevel)}</b> GS</span><span class="dot">&middot;</span><span class="cpw"><b>${num(c.combatPower)}</b> CP</span></div>` : ""}<div class="stats ${o.oneline ? "hide" : ""}">${o.cp ? `<div class="stat"><b>${num(c.combatPower)}</b><span>Battle power</span></div><div class="stat"><b>${num(c.itemLevel)}</b><span>Gear score</span></div>` : `<div class="stat"><b>${num(c.itemLevel)}</b><span>Gear score</span></div><div class="stat"><b>${num(c.combatPower)}</b><span>Battle power</span></div>`}</div>
    <div class="legion">${c.legion ? esc(c.legion) : "No legion"}</div>${o.toggle && c.id ? `<button class="t10btn" type="button" data-t10="${esc(c.id)}">${c.top10 ? "Remove Top 10" : "Mark Top 10"}</button>` : ""}${o.move && c.id ? `<div class="ordctl"><button class="t10btn" type="button" data-mv="-1" data-id="${esc(c.id)}" ${o.first ? "disabled" : ""} aria-label="Move earlier">&larr; Earlier</button><button class="t10btn" type="button" data-mv="1" data-id="${esc(c.id)}" ${o.last ? "disabled" : ""} aria-label="Move later">Later &rarr;</button></div>` : ""}</div></div>`;
  if (!c.role || o.mini) return card;
  const lead = c.role === "leader";
  return `<div class="auraw ${c.role} ${o.big ? "big" : ""}">${auraHtml(c.role)}${lead ? orbitHtml(false) : ""}${card}${lead ? orbitHtml(true) : ""}</div>`;
}

/* ------------------------------------------------------------ claim main */
function renderClaim(msg) {
  $app.innerHTML = `<div class="center"><div class="card">
    <h2>Pick your main</h2>
    <div class="muted">Signed in as <b>${esc(state.me.username)}</b>. Search your main character on ${esc(state.cfg.server)}. One Discord account can claim one character.</div>
    <form class="search" id="sf"><input id="q" placeholder="Character name" autocomplete="off" aria-label="Character name"><button class="btn primary" type="submit">Search</button></form>
    <div id="results" class="picker"></div><div class="err" id="cerr">${esc(msg || "")}</div>
    <p><button class="btn small" id="out">Sign out</button></p></div></div>`;
  document.getElementById("out").onclick = signOut;
  document.getElementById("sf").onsubmit = async (ev) => {
    ev.preventDefault();
    const q = document.getElementById("q").value.trim();
    const box = document.getElementById("results"), err = document.getElementById("cerr");
    err.textContent = ""; box.innerHTML = '<div class="muted">Searching...</div>';
    const r = await api("/api/characters/search?q=" + encodeURIComponent(q));
    if (!r.ok) { box.innerHTML = ""; err.textContent = r.data.error || "Search failed."; return; }
    if (!r.data.results.length) { box.innerHTML = '<div class="muted">No Asmodian characters with that name on Israphel.</div>'; return; }
    box.innerHTML = r.data.results.map((c, i) => `<button class="pick" data-i="${i}">${c.image ? `<img src="${esc(c.image)}" alt="" referrerpolicy="no-referrer" onerror="this.style.visibility='hidden'">` : "<span></span>"}<span><b>${esc(c.name)}</b><br><span class="muted">Level ${esc(c.level)}</span></span></button>`).join("");
    box.querySelectorAll(".pick").forEach((b) => (b.onclick = () => showCard(r.data.results[+b.dataset.i])));
  };
}
async function showCard(c) {
  $app.innerHTML = `<div class="center"><div class="cardflow"><div class="muted">Loading ${esc(c.name)}...</div></div></div>`;
  const r = await api("/api/characters/preview?characterId=" + encodeURIComponent(c.characterId));
  if (!r.ok) return renderClaim(r.data.error || "Could not load that character.");
  const d = r.data, legion = esc(brand());
  let verdict;
  if (!d.inLegion && d.canAlliance && !d.claimed) verdict = `<div class="verdict"><h2>Join as alliance?</h2><div class="muted">${d.card.legion ? "This character is in " + esc(d.card.legion) + "." : "This character is not in a legion."} Alliance members can use the site, but an officer has to approve you first.</div></div>`;
  else if (!d.inLegion) verdict = `<div class="verdict bad"><h2>Not part of ${legion}</h2><div class="muted">${d.card.legion ? "This character is in " + esc(d.card.legion) + "." : "This character is not in a legion."} Only ${legion} members can use this site.</div></div>`;
  else if (d.claimed && !d.mine) verdict = `<div class="verdict bad"><h2>Already claimed</h2><div class="muted">Another Discord account claimed this character. Ask an officer if that is a mistake.</div></div>`;
  else verdict = `<div class="verdict"><div class="muted">Is this your main?</div></div>`;
  const canClaim = (d.inLegion || d.canAlliance) && !d.claimed;
  $app.innerHTML = `<div class="center"><div class="cardflow">${cardHtml(d.card, { big: true })}${verdict}
    <div class="row">${canClaim ? `<button class="btn primary big" id="cl">${d.inLegion ? "This is my main" : "Join as alliance"}</button>` : ""}<button class="btn" id="bk">${canClaim ? "Back" : "Search again"}</button><button class="btn small" id="out">Sign out</button></div><div class="err" id="cerr"></div></div></div>`;
  document.getElementById("bk").onclick = () => renderClaim();
  document.getElementById("out").onclick = signOut;
  const cl = document.getElementById("cl");
  if (cl) cl.onclick = async () => {
    cl.disabled = true;
    const x = await api("/api/claim", { method: "POST", body: { characterId: c.characterId, alliance: !d.inLegion } });
    if (x.ok && x.data.ok) { await boot(); return; }
    document.getElementById("cerr").textContent = x.data.reason === "not_in_legion" ? "Not part of " + brand() + "." : x.data.reason === "already_claimed" ? "That character was just claimed by someone else." : (x.data.error || "Could not claim that character.");
    cl.disabled = false;
  };
}
function renderPending() {
  const c = state.me.character, rej = state.me.status === "rejected";
  $app.innerHTML = `<div class="center"><div class="card big-msg ${rej ? "bad" : ""}"><div class="mark">${rej ? "&#10060;" : "&#9203;"}</div>
    <h2>${rej ? "Request declined" : "Waiting for officer approval"}</h2>
    <p class="muted"><b>${esc(c.name)}</b> (${esc(c.className)}) ${(c.legion || "").toLowerCase() !== state.cfg.legion.toLowerCase() ? "is on Israphel in " + esc(c.legion || "no legion") + " and is joining as alliance." : "is verified as a " + esc(brand()) + " member."} ${rej ? "Please contact an officer in Discord." : "An officer needs to approve you before you can see the legion pages. Check back soon."}</p>
    <p><button class="btn small" id="re">Check again</button> <button class="btn small" id="out">Sign out</button></p></div></div>`;
  document.getElementById("re").onclick = boot;
  document.getElementById("out").onclick = signOut;
}
async function signOut() { await api("/auth/logout", { method: "POST", body: {} }); state.me = null; location.href = "/aion2"; }

/* ------------------------------------------------------------ shell */
const TABS = [["home", "Home"], ["calendar", "Calendar"], ["roster", "Roster"], ["ludra", "Ludra"], ["siege", "Siege"], ["masters", "Class masters"]];
const OTHER_TABS = [["profile", "My character"]];
const EVENT_TABS = [["looks", "Best Look"], ["vacation", "Vacations"]];
const ADMIN_TABS = [["members", "Members"]];
const TAB_KEYS = () => [...TABS, ...OTHER_TABS, ...EVENT_TABS, ...ADMIN_TABS].map((t) => t[0]);
function renderShell() {
  const u = state.me;
  const tab = ([k, l]) => `<button type="button" class="ltab ${state.tab === k ? "on" : ""}" data-t="${k}"${state.tab === k ? ' aria-current="page"' : ""}>${esc(l)}${k === "members" && state.waiting ? `<span class="n">${state.waiting > 9 ? "9+" : state.waiting}</span>` : ""}</button>`;
  // the legion bar: one row under the site header on every legion page (it replaced the left sidebar)
  $app.innerHTML = `<nav class="lbar" aria-label="Legion pages"><div class="lbar-in">
      <a class="lmark" href="#home"><b>Aion 2</b><span>${esc(brand())} Legion &middot; ${esc(String(state.cfg.server || "").split(" (")[0])}</span></a>
      <div class="ltabs">${[...TABS, ...EVENT_TABS].map(tab).join("")}<span class="lsep" aria-hidden="true"></span>${OTHER_TABS.map(tab).join("")}${u.isAdmin ? ADMIN_TABS.map(tab).join("") : ""}</div>
    </div></nav>
    <main class="main lmain" id="main"></main>`;
  $app.querySelectorAll(".ltab").forEach((b) => (b.onclick = () => goTab(b.dataset.t)));
  // phones: the tabs are one swipeable row; keep the current one in view
  const row = $app.querySelector(".ltabs"), cur = $app.querySelector(".ltab.on");
  if (row && cur && row.scrollWidth > row.clientWidth) row.scrollLeft = cur.offsetLeft - (row.clientWidth - cur.offsetWidth) / 2;
  const v = { home: viewHome, calendar: viewCalendar, roster: viewRoster, alliance: (e) => viewRoster(e, true), masters: viewMasters, schedule: viewSchedule, siege: viewSiege, ludra: viewLudra, availability: viewAvailability, needs: viewNeeds, vacation: viewVacation, profile: viewProfile, looks: viewLooks, members: viewMembers }[state.tab];
  v(document.getElementById("main"));
  if (u.isAdmin && state.waiting === undefined) officerCount();
}
// officers: how many people wait for approval, for the red count on Members (the header badge uses the same number)
async function officerCount() {
  const r = await api("/api/session");
  state.waiting = (r.ok && r.data.user && r.data.user.waiting) || 0;
  const m = $app.querySelector('.ltab[data-t="members"]');
  if (m && state.waiting) m.insertAdjacentHTML("beforeend", `<span class="n">${state.waiting > 9 ? "9+" : state.waiting}</span>`);
}

/* ------------------------------------------------------------ availability */
async function viewAvailability(el) {
  const { data } = await api("/api/availability");
  const on = new Set(data.slots.map(([d, h]) => d + "," + h));
  const hours = state.cfg.hours, days = state.cfg.days;
  el.innerHTML = `<h2>Availability</h2><div class="sub">Click every hour you can run dungeons. Hours are Pacific time, with Mountain, Central and Eastern next to each one. Click a day or hour label to toggle the whole row.</div>
    <div class="panel"><div class="grid" id="g"></div><div class="row" style="margin-top:14px">
      <button class="btn small" id="all">Select all</button><button class="btn small" id="none">Clear</button><span class="saved" id="saved"></span></div></div>`;
  const g = el.querySelector("#g");
  const save = debounce(async () => {
    const slots = [...on].map((s) => s.split(",").map(Number));
    const r = await api("/api/availability", { method: "PUT", body: { slots } });
    el.querySelector("#saved").textContent = r.ok ? "Saved" : "Could not save";
  }, 500);
  const draw = () => {
    let h = '<div></div>' + days.map((d, i) => `<button class="gh" data-d="${i}">${d.slice(0, 3)}</button>`).join("");
    hours.forEach((hr) => {
      h += `<button class="gl ${hr >= 17 ? "prime" : ""}" data-h="${hr}">${hourRowHtml(hr)}</button>`;
      days.forEach((_, d) => { const k = d + "," + hr; h += `<button class="cell ${on.has(k) ? "on" : ""}" data-k="${k}" aria-pressed="${on.has(k)}">${on.has(k) ? "Available" : ""}</button>`; });
    });
    g.innerHTML = h;
  };
  const toggleSet = (keys) => { const all = keys.every((k) => on.has(k)); keys.forEach((k) => (all ? on.delete(k) : on.add(k))); draw(); save(); };
  g.onclick = (e) => {
    const t = e.target.closest("button"); if (!t) return;
    if (t.dataset.k) { on.has(t.dataset.k) ? on.delete(t.dataset.k) : on.add(t.dataset.k); draw(); save(); }
    else if (t.dataset.d) toggleSet(hours.map((h) => t.dataset.d + "," + h));
    else if (t.dataset.h) toggleSet(days.map((_, d) => d + "," + t.dataset.h));
  };
  el.querySelector("#all").onclick = () => { days.forEach((_, d) => hours.forEach((h) => on.add(d + "," + h))); draw(); save(); };
  el.querySelector("#none").onclick = () => { on.clear(); draw(); save(); };
  draw();
}

/* ------------------------------------------------------------ needs */
async function viewNeeds(el) {
  const { data } = await api("/api/needs");
  const needs = { ...data.needs };
  const il = state.me.character.itemLevel || 0;
  el.innerHTML = `<h2>What do you need?</h2><div class="sub">Check everything you still need this week and how many runs. Officers use this to build parties.</div>
    <div id="n"></div><div class="saved" id="saved"></div>`;
  const save = debounce(async () => {
    const r = await api("/api/needs", { method: "PUT", body: { needs } });
    el.querySelector("#saved").textContent = r.ok ? "Saved" : "Could not save";
  }, 500);
  const runsSelect = (key, n) => `<select class="runsel" data-k="${key}" aria-label="runs needed"><option value="99" ${n >= 99 ? "selected" : ""}>As many runs as possible</option>${Array.from({ length: 14 }, (_, i) => `<option value="${i + 1}" ${n === i + 1 ? "selected" : ""}>${i + 1} run${i ? "s" : ""}</option>`).join("")}</select>`;
  const lowTag = (c) => (c.min && il && il < c.min ? `<span class="chip warn">Your IL is under ${c.min}</span>` : "");
  const entry = (c) => {
    const n = needs[c.key] || 0;
    return `<div class="need ${c._cls} ${n ? "on" : ""}"><label><input type="checkbox" data-k="${c.key}" ${n ? "checked" : ""}> ${esc(c.name)}</label>
      <div class="minil">${c.min ? "Entry about " + c.min + " item level" : "Entry level not confirmed"} ${lowTag(c)}</div>${n ? runsSelect(c.key, n) : ""}</div>`;
  };
  const groupCard = (title, items, cls) => {
    const any = items.some((c) => needs[c.key]);
    return `<div class="need ${cls} ${any ? "on" : ""}"><div class="gtitle">${esc(title)}</div>
      <div class="minil">${items[0].min ? "Entry about " + items[0].min + " item level" : ""} ${lowTag(items[0])}</div>` +
      items.map((c) => { const n = needs[c.key] || 0; return `<div class="subrow ${n ? "on" : ""}"><label><input type="checkbox" data-k="${c.key}" ${n ? "checked" : ""}> ${esc(c.sub)}</label>${n ? runsSelect(c.key, n) : ""}</div>`; }).join("") + "</div>";
  };
  const section = (kind, title, cls) => {
    const out = [], seen = {};
    state.cfg.content.filter((c) => c.kind === kind).forEach((c) => {
      if (!c.group) { out.push(entry(Object.assign({}, c, { _cls: c.cls || cls }))); return; }
      if (seen[c.group]) return;
      seen[c.group] = true;
      out.push(groupCard(c.group, state.cfg.content.filter((x) => x.group === c.group), cls));
    });
    return `<div class="panel"><h3 style="margin-bottom:12px">${title}</h3><div class="cols">${out.join("")}</div></div>`;
  };
  const draw = () => { el.querySelector("#n").innerHTML = section("conquest", "Conquest", "") + section("conquest_hm", "Conquest (Hard Mode)", "hm") + section("transcendence", "Transcendence", "tr") + section("raid", "Raids", ""); };
  el.onchange = (e) => {
    const t = e.target;
    if (t.matches("input[type=checkbox]")) { needs[t.dataset.k] = t.checked ? 99 : 0; draw(); save(); }
    else if (t.matches("select.runsel")) { needs[t.dataset.k] = +t.value; draw(); save(); }
  };
  draw();
}

/* ------------------------------------------------------------ vacation */
const iso = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
async function viewVacation(el) {
  let vacs = (await api("/api/vacations")).data.vacations || [];
  const me = state.me; let month = new Date(); month.setDate(1);
  let a = null, b = null;
  const reload = async () => { vacs = (await api("/api/vacations")).data.vacations || []; draw(); };
  const draw = () => {
    const y = month.getFullYear(), m = month.getMonth();
    const first = new Date(y, m, 1), lead = (first.getDay() + 6) % 7, dim = new Date(y, m + 1, 0).getDate();
    const today = iso(new Date());
    let cells = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => `<div class="dow">${d}</div>`).join("");
    for (let i = 0; i < lead; i++) cells += '<div></div>';
    for (let d = 1; d <= dim; d++) {
      const k = iso(new Date(y, m, d));
      const cnt = vacs.filter((v) => v.start <= k && k <= v.end).length;
      const mine = vacs.some((v) => v.discordId === me.discordId && v.start <= k && k <= v.end);
      const lo = a && b ? (a < b ? a : b) : a, hi = a && b ? (a < b ? b : a) : a;
      const pick = lo && k >= lo && k <= hi;
      cells += `<button class="day ${mine ? "mine" : ""} ${pick ? "pick" : ""} ${k === today ? "today" : ""}" data-k="${k}">${d}${cnt ? `<span class="cnt">${cnt}</span>` : ""}</button>`;
    }
    const sel = a ? `${a}${b ? " to " + (a < b ? b : a) : " (click an end date, or add for one day)"}` : "Click a start date, then an end date";
    const mine = vacs.filter((v) => v.discordId === me.discordId);
    const others = vacs;
    el.innerHTML = `<h2>Vacation</h2><div class="sub">Mark days you will be away. Small orange numbers show how many members are away that day. You can edit or delete your own entries any time.</div>
      <div class="vac"><div><div class="cal"><div class="calhead"><button class="btn small" id="pm">&lsaquo;</button><b>${first.toLocaleString("en-US", { month: "long", year: "numeric" })}</b><button class="btn small" id="nm">&rsaquo;</button></div>
        <div class="calgrid" id="cg">${cells}</div></div>
        <div class="panel" style="margin-top:14px"><div class="muted" style="margin-bottom:8px">${esc(sel)}</div>
          <input type="text" id="note" maxlength="140" placeholder="Note (optional)" style="width:100%;margin-bottom:10px">
          <button class="btn primary" id="add" ${a ? "" : "disabled"}>Add vacation</button> <button class="btn small" id="clr">Clear</button></div></div>
      <div class="panel"><h3 style="margin-bottom:6px">${me.alliance ? "Alliance vacations" : "Everyone's vacations"}</h3><div class="muted" style="margin-bottom:8px">Upcoming and current. ${me.isAdmin ? "As an officer you can edit any entry." : "Edit buttons appear on your own entries."}</div>
        ${others.length ? others.map((v) => vacRow(v, v.discordId === me.discordId || me.isAdmin)).join("") : '<div class="muted">Nobody has listed a vacation yet.</div>'}</div></div>`;
    el.querySelector("#pm").onclick = () => { month = new Date(y, m - 1, 1); draw(); };
    el.querySelector("#nm").onclick = () => { month = new Date(y, m + 1, 1); draw(); };
    el.querySelector("#cg").onclick = (e) => {
      const t = e.target.closest(".day"); if (!t) return;
      if (!a || (a && b)) { a = t.dataset.k; b = null; } else b = t.dataset.k;
      const note = el.querySelector("#note")?.value; draw(); el.querySelector("#note").value = note || "";
    };
    el.querySelector("#clr").onclick = () => { a = b = null; draw(); };
    el.querySelector("#add").onclick = async () => {
      const lo = b && b < a ? b : a, hi = b && b > a ? b : b ? a : a;
      const r = await api("/api/vacations", { method: "POST", body: { start: lo, end: hi, note: el.querySelector("#note").value } });
      if (r.ok) { a = b = null; toast("Vacation added"); vacs = r.data.vacations; draw(); } else toast(r.data.error || "Could not add");
    };
    el.querySelectorAll("[data-edit]").forEach((btn) => (btn.onclick = () => editRow(btn.dataset.edit)));
    el.querySelectorAll("[data-del]").forEach((btn) => (btn.onclick = async () => { if (confirm("Delete this vacation?")) { await api("/api/vacations/" + btn.dataset.del, { method: "DELETE" }); toast("Deleted"); reload(); } }));
  };
  const vacRow = (v, can) => {
    const now = iso(new Date()), live = v.start <= now && now <= v.end;
    return `<div class="vrow" id="v${v.id}"><div><b class="${nameCls(v)}">${esc(v.name)}</b> <span class="muted">${esc(v.className || "")}</span> ${live ? '<span class="chip warn">Away now</span>' : ""}<br>
      <span>${esc(v.start)} to ${esc(v.end)}</span> <span class="muted">${esc(v.note)}</span></div>
      ${can ? `<div class="acts"><button class="btn small" data-edit="${v.id}">Edit</button><button class="btn small bad" data-del="${v.id}">Delete</button></div>` : ""}</div>`;
  };
  const editRow = (id) => {
    const v = vacs.find((x) => String(x.id) === String(id)), row = el.querySelector("#v" + id);
    row.innerHTML = `<div class="row"><input type="date" value="${esc(v.start)}" id="es"><input type="date" value="${esc(v.end)}" id="ee"><input type="text" id="en" maxlength="140" value="${esc(v.note)}" placeholder="Note"></div>
      <div class="acts"><button class="btn small good" id="sv">Save</button><button class="btn small" id="cn">Cancel</button></div>`;
    row.querySelector("#cn").onclick = draw;
    row.querySelector("#sv").onclick = async () => {
      const r = await api("/api/vacations/" + id, { method: "PUT", body: { start: row.querySelector("#es").value, end: row.querySelector("#ee").value, note: row.querySelector("#en").value } });
      if (r.ok) { toast("Updated"); reload(); } else toast(r.data.error || "Could not save");
    };
  };
  draw();
}

/* ------------------------------------------------------------ profile */
function viewProfile(el) {
  const c = state.me.character;
  el.innerHTML = `<h2>My character</h2><div class="sub">Your claimed main. It is locked to this Discord account.</div>
    ${cardHtml(c, { big: true, me: true })}
    <div class="verdict"><span class="chip ${state.me.status === "approved" ? "good" : "warn"}">${esc(state.me.status)}</span></div>
    <p style="text-align:center;margin-top:16px"><button class="btn" id="rf">Refresh from Aion 2</button><br><span class="muted">Pulls your latest gear score and battle power.</span></p>
    <div class="muted" style="text-align:center">Wrong character claimed? Ask an officer to unlink it.</div>
    ${state.me.isAdmin ? '<div id="alts"></div>' : ""}`;
  if (state.me.isAdmin) mountAlts(el.querySelector("#alts"));
  el.querySelector("#rf").onclick = async () => {
    const r = await api("/api/me/refresh", { method: "POST", body: {} });
    if (r.ok) { toast("Updated"); await boot(); } else toast(r.data.error || "Could not refresh");
  };
}

/* ------------------------------------------------------------ class masters */
async function viewMasters(el) {
  const admin = state.me.isAdmin;
  let data = (await api("/api/class-masters")).data;
  // each class has a PvP spot and a PvE spot; officers pick who fills each one from the members who play that class
  const spot = (c, kind) => {
    const m = c[kind];
    const pick = admin ? `<select class="runsel cmsel" data-cls="${esc(c.className)}" data-kind="${kind}" aria-label="${esc(c.className)} ${kind === "pvp" ? "PvP" : "PvE"} class master">
      <option value="">${m ? "Clear this spot" : "Choose a member"}</option>${c.candidates.map((x) => `<option value="${esc(x.id)}" ${c[kind + "Id"] === x.id ? "selected" : ""}>${esc(x.name)} &middot; ${num(x.combatPower)} CP</option>`).join("")}</select>` : "";
    return `<div class="cmspot"><div class="cmhead ${kind}">${kind === "pvp" ? "PvP" : "PvE"}</div>${m ? cardHtml(m, { me: m.me, cp: true }) : '<div class="cmvacant">Vacant</div>'}${pick}</div>`;
  };
  const draw = () => {
    el.innerHTML = `<h2>Class Masters</h2><div class="sub">${admin ? "Pick who fills each spot. Only members who play that class can be chosen, and they get a Class Master tag on their card." : "One PvP and one PvE Class Master for each class."}</div>` +
      (data.classes || []).map((c) => `<h3 class="sec">${esc(c.className)}</h3><div class="masters duo">${spot(c, "pvp")}${spot(c, "pve")}</div>`).join("");
  };
  el.onchange = async (e) => {
    const s = e.target.closest(".cmsel"); if (!s) return;
    s.disabled = true;
    const r = await api("/api/class-masters", { method: "PUT", body: { className: s.dataset.cls, kind: s.dataset.kind, id: s.value || null } });
    if (r.ok) { data = r.data; toast(s.value ? "Saved" : "Spot cleared"); }
    else { toast(r.data.error || "Could not save"); const fresh = await api("/api/class-masters"); if (fresh.ok) data = fresh.data; }
    draw();
  };
  draw();
}

/* ------------------------------------------------------------ roster */
async function viewRoster(el, alliance = false) {
  const path = alliance ? "/api/alliance-roster" : "/api/roster", admin = state.me.isAdmin;
  let data = (await api(path)).data;
  const classes = [...new Set((data.roster || []).map((c) => c.className))].sort();
  let cls = "", q = "";
  el.innerHTML = `<h2>${alliance ? "Alliance Roster" : "Legion Roster"}</h2><div class="sub">Leadership comes first, then the officers in the order the officers set, then ${alliance ? brand() + " members and alliance members together" : "every approved member"} ordered by gear score (item level), highest first. Anyone on the Top 10 leaderboard in any category gets a gold border and a gold name. DM Kai to show when you reach the Top 10 leaderboard in any category.</div>
    <div id="lp"></div>
    <div class="row" style="margin-bottom:18px"><select id="fc" style="background:var(--panel);border:1px solid var(--line);border-radius:8px;padding:8px 10px;color:var(--text)"><option value="">All classes</option>${classes.map((c) => `<option>${esc(c)}</option>`).join("")}</select>
      <input type="text" id="fq" placeholder="Search name" style="background:var(--panel);border:1px solid var(--line);border-radius:8px;padding:8px 10px;color:var(--text)"><span class="muted" id="cnt"></span></div>
    <div id="rg"></div>`;
  // the leader is chosen by an officer while there is none; after that only the leader can pass leadership on
  const drawLead = () => {
    const L = data.leadership || {}, box = el.querySelector("#lp");
    if (!(L.canSelect || L.canPass)) { box.innerHTML = ""; return; }
    box.innerHTML = `<div class="panel leadbar"><div><b>${L.canPass ? "You are the leader" : "No leader chosen yet"}</b><div class="muted">${L.canPass ? "Only you can pass leadership. Other officers cannot change it." : "Choose the leader from the officers. Once someone is chosen, only they can pass leadership on."}</div></div>
      <select id="ls" class="runsel" aria-label="Officer"><option value="">Choose an officer</option>${(L.officers || []).map((o) => `<option value="${esc(o.id)}">${esc(o.name)}</option>`).join("")}</select>
      <button class="btn primary" id="lb" type="button">${L.canPass ? "Pass leadership" : "Set leader"}</button></div>`;
    box.querySelector("#lb").onclick = async () => {
      const s = box.querySelector("#ls"); if (!s.value) { toast("Choose an officer first"); return; }
      const nm = s.options[s.selectedIndex].textContent;
      if (!confirm(L.canPass ? `Pass leadership to ${nm}? After this only ${nm} can pass it on.` : `Make ${nm} the leader? After this only ${nm} can pass leadership on.`)) return;
      const r = await api("/api/leader", { method: "POST", body: { id: s.value } });
      if (!r.ok) { toast(r.data.error || "Could not change the leader"); return; }
      toast(`${nm} is the leader`); await reload();
    };
  };
  const draw = () => {
    const everyone = data.roster || [];
    const members = everyone.filter((c) => !c.role), rankOf = new Map(members.map((c, i) => [c, i + 1]));   // ranks count the gear score list only
    const ok = (c) => (!cls || c.className === cls) && (!q || c.name.toLowerCase().includes(q));
    const officersAll = everyone.filter((c) => c.role === "officer");
    const leaders = everyone.filter((c) => c.role === "leader" && ok(c)), officers = officersAll.filter(ok), rest = members.filter(ok);
    const rows = [...leaders, ...officers, ...rest], canMove = admin && !cls && !q;
    const alts = rows.filter((c) => c.alt).length, mains = rows.length - alts;
    const avg = rows.length ? Math.round(rows.reduce((t, c) => t + (c.itemLevel || 0), 0) / rows.length) : 0;
    el.querySelector("#cnt").textContent = `${mains} member${mains === 1 ? "" : "s"}${alts ? ` + ${alts} alt${alts === 1 ? "" : "s"}` : ""} · average gear score ${avg.toLocaleString()}`;
    const sec = (title, cards, cls2) => (cards.length ? `<h3 class="sec rolesec ${cls2}">${title}<span class="muted">${cards.length}</span></h3><div class="roster ${cls2 ? "rolegrid" : ""}">${cards.join("")}</div>` : "");
    el.querySelector("#rg").innerHTML = rows.length
      ? sec("Leader", leaders.map((c) => cardHtml(c, { me: c.me, toggle: admin })), "leader")
        + sec("Officers", officers.map((c) => { const i = officersAll.indexOf(c); return cardHtml(c, { me: c.me, toggle: admin, move: canMove, first: i === 0, last: i === officersAll.length - 1 }); }), "officer")
        + sec(alliance ? "Members and alliance" : "Members", rest.map((c) => cardHtml(c, { rank: rankOf.get(c), me: c.me, toggle: admin })), "")
      : '<div class="muted">No members match.</div>';
  };
  const reload = async () => { const r = await api(path); if (r.ok) data = r.data; drawLead(); draw(); };
  el.querySelector("#fc").onchange = (e) => { cls = e.target.value; draw(); };
  el.querySelector("#fq").oninput = (e) => { q = e.target.value.trim().toLowerCase(); draw(); };
  el.querySelector("#rg").onclick = async (e) => {
    const mv = e.target.closest("[data-mv]");
    if (mv) {
      mv.disabled = true;
      const r = await api("/api/officers/move", { method: "POST", body: { id: mv.dataset.id, dir: +mv.dataset.mv } });
      if (!r.ok) toast(r.data.error || "Could not move them");
      await reload(); return;
    }
    const b = e.target.closest("[data-t10]"); if (!b) return;
    const m = (data.roster || []).find((x) => x.id === b.dataset.t10); if (!m) return;
    b.disabled = true;
    const r = await api(`/api/admin/members/${encodeURIComponent(m.id)}/${m.top10 ? "untop10" : "top10"}`, { method: "POST", body: {} });
    if (r.ok) { m.top10 = !m.top10; toast(m.top10 ? `${m.name} marked Top 10` : `${m.name} is no longer Top 10`); draw(); } else { toast(r.data.error || "Could not change"); b.disabled = false; }
  };
  drawLead(); draw();
}

/* ------------------------------------------------------------ time zones */
const TZS = [["America/Los_Angeles", "Pacific"], ["America/Denver", "Mountain"], ["America/Chicago", "Central"], ["America/New_York", "Eastern"]];
function zoneOffsetMs(ts, zone) {
  const p = new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" })
    .formatToParts(new Date(ts)).reduce((a, x) => ((a[x.type] = x.value), a), {});
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - Math.floor(ts / 1000) * 1000;
}
function ptDate(dateStr, h, min = 0) {
  const [y, m, d] = dateStr.split("-").map(Number), base = Date.UTC(y, m - 1, d, h, min);
  let ts = base;
  for (let i = 0; i < 3; i++) ts = base - zoneOffsetMs(ts, "America/Los_Angeles");
  return new Date(ts);
}
const zoneTime = (date, zone, mins, abbr) => date.toLocaleTimeString("en-US", { timeZone: zone, hour: "numeric", minute: mins ? "2-digit" : undefined, timeZoneName: abbr ? "short" : undefined });
const zoneDay = (date, zone) => date.toLocaleDateString("en-CA", { timeZone: zone });
const zoneAbbr = (date, zone) => (date.toLocaleTimeString("en-US", { timeZone: zone, timeZoneName: "short" }).split(" ").pop());
const evTimes = (day, time) => { const [h, m] = time.split(":").map(Number), d = ptDate(day, h, m); return `${zoneTime(d, "America/Los_Angeles", true, true)} / ${zoneTime(d, "America/New_York", true, true)}`; };
function hourRowHtml(h) {
  const ref = nowPT().slice(0, 10), d = ptDate(ref, h), base = zoneDay(d, "America/Los_Angeles");
  const part = (zone, tag) => { const nd = zoneDay(d, zone); return `${zoneTime(d, zone)} ${tag}${nd > base ? "<sup>+1</sup>" : nd < base ? "<sup>-1</sup>" : ""}`; };
  return `<b>${hourLabel(h)} PT</b><small>${part("America/Denver", "MT")} \u00b7 ${part("America/Chicago", "CT")} \u00b7 ${part("America/New_York", "ET")}</small>`;
}
function tzBar() {
  const ref = nowPT().slice(0, 10), hours = state.cfg.hours, mine = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const zones = TZS.slice();
  if (!zones.some(([z]) => z === mine)) zones.push([mine, "Your time"]);
  const row = ([zone, name]) => {
    const abbr = zoneAbbr(ptDate(ref, hours[0]), zone);
    return `<div class="tzl"><b>${esc(abbr)}</b><span>${esc(name)}</span></div>` + hours.map((h) => {
      const d = ptDate(ref, h), next = zoneDay(d, zone) !== zoneDay(d, "America/Los_Angeles") ? zoneDay(d, zone) > zoneDay(d, "America/Los_Angeles") : null;
      return `<div class="tzc ${zone === "America/Los_Angeles" ? "base" : ""}">${esc(zoneTime(d, zone))}${next === true ? "<sup>+1</sup>" : next === false ? "<sup>-1</sup>" : ""}</div>`;
    }).join("");
  };
  return `<div class="tzbar"><div class="tzhead">Time zones</div><div class="tzgrid" style="grid-template-columns:120px repeat(${hours.length},minmax(0,1fr))">${zones.map(row).join("")}</div></div>`;
}

/* ------------------------------------------------------------ board: move people between groups (officers) */
const runsText = (n) => (n >= 99 ? "as many runs as possible" : `${n} run${n === 1 ? "" : "s"}`);
const SLOT_LABELS = ["TANK", "HEAL", "DPS", "DPS", "DPS"];
const slotRole = (i) => (i === 0 ? "tank" : i === 1 ? "heal" : "dps");
const classRole = (m) => (["Gladiator", "Templar"].includes(m.className) ? "tank" : ["Cleric", "Chanter"].includes(m.className) ? "heal" : "dps");
const offRole = (m, i) => !!m && ((i === 0 && !["Gladiator", "Templar"].includes(m.className)) || (i === 1 && m.className !== "Cleric"));
function mountBoard(el, cfg) {
  let sel = null;
  const canEdit = !!cfg.canEdit, card = cfg.render === "card";
  const ids = () => cfg.groups.map((g) => g.slots.map((m) => (m ? m.id : null)));
  const tags = (m, i) => (m.free === false ? '<span class="tag warn">not marked free</span>' : "") + (!cfg.freeSlots && offRole(m, i) ? '<span class="tag">off-role</span>' : "") + (cfg.warnBelow && m.itemLevel < cfg.warnBelow ? `<span class="tag warn">under ${cfg.warnBelow}</span>` : "");
  const isSel = (k) => sel && ((k.pool && sel.pool === k.pool) || (k.g !== undefined && sel.g === k.g && sel.s === k.s));
  const gLocked = (gi) => !!cfg.groupLocked && cfg.groupLocked(gi);
  const drag = (k) => canEdit && !(k.g !== undefined && gLocked(k.g));
  const chip = (m, i, from, k) => card && from === "slot"
    ? `<div class="cslot ${isSel(k) ? "sel" : ""}" ${drag(k) ? 'draggable="true"' : ""} data-mid="${esc(m.id)}" data-from="slot">${cfg.quickRemove && drag(k) ? '<button class="cx" type="button" data-unplace="1" title="Put back in the list" aria-label="Put back in the list">&times;</button>' : ""}${cardHtml(m, { mini: true, oneline: cfg.showCp })}${tags(m, i) ? `<div class="tags">${tags(m, i)}</div>` : ""}</div>`
    : `<div class="chip2 ${cfg.freeSlots ? classRole(m) : from === "slot" ? slotRole(i) : ""} ${m.top10 ? "t10" : m.bestLook ? "bl" : ""} ${isSel(k) ? "sel" : ""}" ${drag(k) ? 'draggable="true"' : ""} data-mid="${esc(m.id)}" data-from="${from}"><span class="n ${nameCls(m)}">${esc(m.name)}</span>${cfg.showRuns && m.runs ? `<span class="runs">(${runsText(m.runs)})</span>` : ""}<span class="s">${esc(m.className)} &middot; ${cfg.showCp ? `${num(m.itemLevel)} GS &middot; ${num(m.combatPower)} CP` : esc(m.itemLevel)}</span>${cfg.badge ? cfg.badge(m) : ""}${from === "slot" ? tags(m, i) : (m.free === false ? '<span class="tag warn">not free</span>' : "") + (cfg.warnBelow && m.itemLevel < cfg.warnBelow ? `<span class="tag warn">under ${cfg.warnBelow}</span>` : "")}</div>`;
  const draw = () => {
    let html = "", sec = null;
    const gridMode = !card && cfg.groups.some((g) => g.section);
    cfg.groups.forEach((g, gi) => {
      if (g.section && g.section !== sec) { if (gridMode && sec !== null) html += "</div>"; sec = g.section; html += `<h3 class="sec">${esc(sec)}${cfg.secHtml ? cfg.secHtml(sec, gi) : ""}</h3>` + (gridMode ? `<div class="grps ${cfg.fourAcross ? "force4" : ""}">` : ""); }
      html += `<div class="grp ${gLocked(gi) ? "locked" : ""}"><div class="grphead"><span>${esc(g.title)}</span>${canEdit && !cfg.fixed ? `<button class="x" data-rmg="${gi}" title="Remove group" aria-label="Remove group">&times;</button>` : ""}</div><div class="slots ${card ? "cards" : ""} ${cfg.freeSlots ? "free" : ""}">` +
        g.slots.map((m, si) => `<div class="slotbox ${slotRole(si)} ${canEdit && !gLocked(gi) ? "drop" : ""}" data-g="${gi}" data-s="${si}"><span class="lab">${SLOT_LABELS[si]}</span>${m ? chip(m, si, "slot", { g: gi, s: si }) : '<div class="empty">Empty</div>'}</div>`).join("") + "</div></div>";
    });
    const poolHtml = canEdit || (cfg.pool && cfg.pool.length)
      ? `<div class="pool" data-poolzone="1"><div class="pooltitle">${esc(cfg.poolTitle || "Free, not placed")} (${cfg.pool.length})</div><div class="poolchips">${cfg.pool.map((m) => chip(m, -1, "pool", { pool: m.id })).join("") || '<span class="muted">Nobody left.</span>'}</div></div>` : "";
    const others = canEdit && cfg.others && cfg.others.length
      ? `<details class="pool"><summary>${esc(cfg.othersTitle || "Not marked free")} (${cfg.others.length})</summary><div class="poolchips" data-poolzone="1">${cfg.others.map((m) => chip(m, -1, "pool", { pool: m.id })).join("")}</div></details>` : "";
    const tools = canEdit ? `<div class="boardtools">${cfg.fixed ? "" : (cfg.sections ? `<select id="addsec" class="runsel" style="width:auto">${cfg.sections.map((x) => `<option>${esc(x)}</option>`).join("")}</select><button class="btn small" data-addg="1">+ Add group</button>` : '<button class="btn small" data-addg="1">+ Add group</button>')}${cfg.saved && cfg.onReset ? '<button class="btn small" data-reset="1">Reset to auto-build</button>' : ""}<span class="muted">${esc(cfg.help || "Click a person, then click where they go. You can also drag and drop. Changes save for everyone.")}</span></div>` : "";
    if (gridMode && sec !== null) html += "</div>";
    el.innerHTML = (canEdit ? (cfg.notes || []).map((n) => `<div class="note">${esc(n)}</div>`).join("") : "") + tools + (gridMode ? `<div>${html}</div>` : `<div class="grps">${html || `<div class="muted">${esc(cfg.emptyText || "No full groups can be formed for this hour yet.")}</div>`}</div>`) + poolHtml + others;
  };
  const apply = (res) => { if (res) Object.assign(cfg, res); sel = null; draw(); };
  const commit = async (next, secs) => apply(await cfg.onChange(next, secs || cfg.groups.map((g) => g.section)));
  const move = (src, dst) => {
    const why = cfg.blocked && cfg.blocked(src, dst);
    if (why) { sel = null; draw(); return toast(why); }
    const g = ids(), srcId = src.pool || g[src.g][src.s];
    if (dst.pool) { if (src.g !== undefined) g[src.g][src.s] = null; }
    else { const dstId = g[dst.g][dst.s]; if (src.pool) g[dst.g][dst.s] = srcId; else { g[src.g][src.s] = dstId; g[dst.g][dst.s] = srcId; } }
    return commit(g);
  };
  const keyOf = (node) => (node.dataset.from === "pool" ? { pool: node.dataset.mid } : { g: +node.closest("[data-g]").dataset.g, s: +node.closest("[data-g]").dataset.s });
  if (canEdit) {
    el.onclick = (e) => {
      const rm = e.target.closest("[data-rmg]"), add = e.target.closest("[data-addg]"), rs = e.target.closest("[data-reset]");
      if (rm) { const g = ids(), secs = cfg.groups.map((x) => x.section); g.splice(+rm.dataset.rmg, 1); secs.splice(+rm.dataset.rmg, 1); return commit(g, secs); }
      if (add) {
        const g = ids(), secs = cfg.groups.map((x) => x.section), pick = cfg.sections ? el.querySelector("#addsec").value : secs[secs.length - 1], num = (t) => +String(t || "0").replace(/\D/g, "");
        let at = 0; secs.forEach((x, i) => { if (num(x) <= num(pick)) at = i + 1; });   // keep groups in force order
        g.splice(at, 0, [null, null, null, null, null]); secs.splice(at, 0, pick);
        return commit(g, secs);
      }
      if (rs) return cfg.onReset().then(apply);
      const un = e.target.closest("[data-unplace]");
      if (un) { const from = un.closest("[data-g]"); return move({ g: +from.dataset.g, s: +from.dataset.s }, { pool: true }); }
      const chipEl = e.target.closest("[data-mid]"), slotEl = e.target.closest("[data-g]"), zone = e.target.closest("[data-poolzone]");
      if (chipEl && sel) { const k = keyOf(chipEl); if ((k.pool && sel.pool === k.pool) || (k.g !== undefined && sel.g === k.g && sel.s === k.s)) { sel = null; return draw(); } }
      if (sel && slotEl) return move(sel, { g: +slotEl.dataset.g, s: +slotEl.dataset.s });
      if (sel && zone) return move(sel, { pool: true });
      if (chipEl) { const k = keyOf(chipEl); if (!drag(k)) return toast(cfg.lockedText || "Locked"); sel = k; draw(); }
    };
    el.ondragstart = (e) => { const c = e.target.closest("[data-mid]"); if (c) e.dataTransfer.setData("text/plain", JSON.stringify(keyOf(c))); };
    el.ondragover = (e) => { if (e.target.closest("[data-g],[data-poolzone]")) e.preventDefault(); };
    el.ondrop = (e) => {
      e.preventDefault();
      let src; try { src = JSON.parse(e.dataTransfer.getData("text/plain")); } catch (x) { return; }
      const slotEl = e.target.closest("[data-g]"), zone = e.target.closest("[data-poolzone]");
      if (slotEl) move(src, { g: +slotEl.dataset.g, s: +slotEl.dataset.s }); else if (zone) move(src, { pool: true });
    };
  }
  draw();
}

/* ------------------------------------------------------------ Abyss Siege: every Thursday and Saturday at 9 PM Pacific
   The next siege posts itself and closes at 10 PM Pacific, then the next one opens. Times show in the viewer's own zone.
   Members can ask to be grouped with up to four people and choose to be signed up every time. Officers arrange the
   groups, can change one siege's time or skip it, and can make a picture of the groups to paste into Discord. */
const SG_BUDDIES = 4;
async function viewSiege(el) {
  const admin = state.me.isAdmin;
  let d = null, busy = false;
  const load = async () => { const r = await api("/api/siege"); if (r.ok) d = r.data; return r.ok; };
  const at = (s) => { const [day, time] = s.split("T"), [h, m] = time.split(":").map(Number); return ptDate(day, h, m); };
  const myZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const isPT = /^America\/(Los_Angeles|Vancouver|Tijuana)$/.test(myZone);
  const dayLong = (dt) => dt.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" });
  const timeLocal = (dt) => dt.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZoneName: "short" });
  const countdown = (dt) => {
    const ms = dt.getTime() - Date.now();
    if (ms <= 0) return ms > -3600 * 1000 ? "Happening now" : "Ended";
    const m = Math.round(ms / 60000), dd = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60);
    return dd ? `Starts in ${dd} ${dd === 1 ? "day" : "days"} ${h}h` : h ? `Starts in ${h}h ${m % 60}m` : `Starts in ${m}m`;
  };
  const withTags = (m) => (m.with || []).map((w) => `<span class="tag sg-with ${w.mutual ? "duo" : ""} ${w.in ? "" : "out"}" title="${w.mutual ? "They asked for each other" : "Asked to be grouped with them"}${w.in ? "" : ". Not signed up for this one"}">${w.mutual ? "&#8644;" : "&rarr;"} ${esc(w.name)}</span>`).join("");

  const toCfg = (x) => ({
    groups: x.groups.map((g, i) => ({ title: `Group ${i + 1}`, section: `Force ${g.force}`, slots: g.slots })),
    pool: x.pool, others: x.others, notes: x.notes, saved: x.saved,
    poolTitle: "Signed up, not placed", othersTitle: "Not signed up", emptyText: "Nobody has signed up yet. Groups build themselves as people sign up.",
  });

  const render = () => {
    if (!el.isConnected) return;
    const me = d.me, start = at(d.start), nextAt = d.next ? at(d.next) : null;
    const status = me.signedUp ? `<span class="lr-chip in">You're in${me.className ? " · " + esc(me.className) : ""}</span>` : "";
    const buddyChips = me.buddies.map((b) => `<span class="sg-bud" style="--c:${(CLS[b.className] || [0, "#999"])[1]}"><b>${esc(b.name)}</b>${b.in ? "" : '<small>not signed up yet</small>'}<button type="button" data-unbud="${esc(b.id)}" aria-label="Remove ${esc(b.name)}">&times;</button></span>`).join("");
    el.innerHTML = `<div class="sg">
      <div class="lr-phead"><div><h2>Abyss Siege</h2>
        <div class="sub">Every Thursday and Saturday at 9 PM Pacific. When one ends at 10 PM, sign-ups for the next one open on their own.</div></div>
        ${admin ? '<div class="lr-pacts"><button class="btn primary" type="button" id="sgpost">Post to Discord</button></div>' : ""}</div>

      <section class="sg-next ${me.signedUp ? "in" : ""}" aria-label="Next siege">
        <div class="sg-date"><span>${start.toLocaleDateString("en-US", { weekday: "short" })}</span><b>${start.getDate()}</b><span>${start.toLocaleDateString("en-US", { month: "short" })}</span></div>
        <div class="sg-info">
          <span class="lr-lbl">Next siege</span>
          <h3>${esc(dayLong(start))} &middot; ${esc(timeLocal(start))}</h3>
          <div class="lr-meta">${isPT ? "" : `<span class="lr-t">${esc(zoneTime(start, "America/Los_Angeles", true, true))} for the legion</span>`}<span class="lr-cdn" data-cd="${start.getTime()}">${countdown(start)}</span>${d.custom ? '<span class="lr-chip">Time changed for this one</span>' : ""}</div>
          ${nextAt ? `<p class="lr-note">After this: ${esc(dayLong(nextAt))} at ${esc(timeLocal(nextAt))}</p>` : ""}
        </div>
        <div class="sg-count"><b>${d.count}</b><span class="lr-lbl">signed up</span></div>
        <div class="lr-act">${status}<div class="lr-row">${!me.hasCharacter ? '<button class="btn small" type="button" data-go="profile">Link your character to sign up</button>'
          : me.signedUp ? '<button class="btn small" type="button" id="sgout">Can\'t make it</button>' : '<button class="btn small primary" type="button" id="sgin">Sign up</button>'}</div></div>
      </section>

      ${me.hasCharacter ? `<section class="sg-prefs" aria-label="Your siege settings">
        <div class="sg-pref">
          <span class="lr-lbl">Group me with <small>optional · up to ${SG_BUDDIES}</small></span>
          <div class="sg-buds">${buddyChips || '<span class="lr-small">Nobody picked. Officers will place you wherever you fit.</span>'}</div>
          ${me.buddies.length < SG_BUDDIES ? `<div class="sg-add"><input type="text" id="sgbud" list="sgml" placeholder="Type a member's name" autocomplete="off" aria-label="Member to be grouped with"><button class="btn small" type="button" id="sgbudadd">Add</button></div>
            <datalist id="sgml">${d.members.filter((m) => !me.buddies.some((b) => b.id === m.id)).map((m) => `<option value="${esc(m.name)}">${esc(m.className || "")}</option>`).join("")}</datalist>` : ""}
          <span class="lr-small">Officers see this when they make the groups, and the auto-build keeps you together when it can. It carries over to every siege.</span>
        </div>
        <label class="lr-check sg-auto"><input type="checkbox" id="sgauto" ${me.auto ? "checked" : ""}><span>Always sign me up<small>You're signed up for every siege on your own. Press Can't make it when you'll miss one.</small></span></label>
      </section>` : ""}

      ${admin ? `<section class="sg-off" aria-label="Officer tools">
        <span class="lr-lbl">This siege only</span>
        <label class="sg-tm">Start time (Pacific) <input type="time" id="sgtime" value="${esc(d.start.slice(11))}"></label>
        <button class="btn small" type="button" id="sgtimesave">Change time</button>
        ${d.custom ? '<button class="btn small lr-ghost" type="button" id="sgtimeback">Back to 9 PM</button>' : ""}
        <button class="btn small bad" type="button" id="sgskip">Skip this siege</button>
        ${d.skipped.length ? `<span class="sg-skips">${d.skipped.map((k) => `<span class="lr-chip">Skipped ${esc(dayNice(k))}</span><button class="btn small lr-ghost" type="button" data-unskip="${k}">Undo</button>`).join("")}</span>` : ""}
      </section>` : ""}

      <div class="lr-sec"><h3>Groups</h3><small>${admin ? "Arrows show who asked to be grouped with whom. Two-way arrows: they asked for each other." : "Officers set the groups before the siege. They can change until it starts."}</small></div>
      <div id="sb"></div>
      ${d.past.length ? `<div class="lr-sec"><h3>Past sieges</h3><small>How many signed up</small></div><div class="lr-past">${d.past.map((p) => `<div class="lr-prow"><span class="lr-pd">${esc(dayNice(p.key))}</span><span class="lr-pw">Abyss Siege</span><span class="lr-res"><span class="lr-chip">${p.count} signed up</span></span></div>`).join("")}</div>` : ""}
    </div>`;

    mountBoard(el.querySelector("#sb"), Object.assign(toCfg(d), {
      canEdit: admin, render: "row", freeSlots: true, fourAcross: true, sections: ["Force 1", "Force 2", "Force 3", "Force 4"], badge: withTags,
      onChange: async (g, secs) => {
        const groups = g.map((ids, i) => ({ force: +String(secs[i] || "Force 3").replace("Force ", ""), ids }));
        const r = await api("/api/siege/plan", { method: "PUT", body: { key: d.key, groups } });
        if (!r.ok) { toast(r.data.error || "Could not save"); if (r.status === 409) { await load(); render(); } return null; }
        d = r.data; return toCfg(d);
      },
      onReset: async () => { const r = await api("/api/siege/plan", { method: "DELETE", body: { key: d.key } }); if (r.ok) d = r.data; return toCfg(d); },
    }));
  };

  const send = async (url, body, method = "POST") => {
    if (busy) return null;
    busy = true;
    const r = await api(url, { method, body: body || {} });
    busy = false;
    if (!r.ok) { toast(r.data.error || "That didn't work. Try again."); if (r.status === 409) { await load(); render(); } return null; }
    d = r.data; render(); return d;
  };
  const prefs = (buddies, auto) => send("/api/siege/prefs", { buddies, auto }, "PUT");

  el.onclick = async (e) => {
    const b = e.target.closest("button"); if (!b || !b.closest(".sg")) return;
    if (b.dataset.go) return goTab(b.dataset.go);
    if (b.id === "sgin") { if (await send("/api/siege/signup")) toast(`You're signed up. See you ${dayLong(at(d.start))} at ${timeLocal(at(d.start))}.`); return; }
    if (b.id === "sgout") { if (await send("/api/siege/signup", {}, "DELETE")) toast("Got it. You're marked as not coming to this one."); return; }
    if (b.dataset.unbud) return prefs(d.me.buddies.map((x) => x.id).filter((x) => x !== b.dataset.unbud), d.me.auto);
    if (b.id === "sgbudadd") {
      const box = el.querySelector("#sgbud"), name = box.value.trim().toLowerCase();
      if (!name) return box.focus();
      const m = d.members.find((x) => (x.name || "").toLowerCase() === name);
      if (!m) { toast("No member by that name. Pick one from the list."); return box.focus(); }
      if (await prefs([...d.me.buddies.map((x) => x.id), m.id], d.me.auto)) toast(`Saved. Officers will see you want to be grouped with ${m.name}.`);
      return;
    }
    if (b.id === "sgtimesave") { const t = el.querySelector("#sgtime").value; if (await send("/api/siege/time", { key: d.key, time: t }, "PUT")) toast("Time changed for this siege. The next ones stay at 9 PM."); return; }
    if (b.id === "sgtimeback") { if (await send("/api/siege/time", { key: d.key, time: "" }, "PUT")) toast("Back to 9 PM Pacific."); return; }
    if (b.id === "sgskip") {
      if (!confirm(`Skip the siege on ${dayNice(d.key)}? Sign-ups move on to the next one.`)) return;
      if (await send("/api/siege/skip", { key: d.key, skip: true })) toast(`Skipped. The next siege is ${dayNice(d.key)}.`);
      return;
    }
    if (b.dataset.unskip) { if (await send("/api/siege/skip", { key: b.dataset.unskip, skip: false })) toast("That siege is back on."); return; }
    if (b.id === "sgpost") return postImage(b);
  };
  el.onchange = (e) => { if (e.target.id === "sgauto") prefs(d.me.buddies.map((x) => x.id), e.target.checked).then((r) => r && toast(r.me.auto ? "You'll be signed up for every siege." : "Okay. Sign up for each siege yourself.")); };
  el.onkeydown = (e) => { if (e.target.id === "sgbud" && e.key === "Enter") { e.preventDefault(); el.querySelector("#sgbudadd").click(); } };

  /* ---------- Post to Discord: a picture of the groups, drawn here so it is always sharp ---------- */
  async function postImage(btn) {
    btn.disabled = true;
    try {
      const blob = await drawGroups();
      let copied = false;
      if (navigator.clipboard && window.ClipboardItem) {
        try { await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]); copied = true; } catch (x) { copied = false; }
      }
      const url = URL.createObjectURL(blob), a = document.createElement("a");
      a.href = url; a.download = `abyss-siege-${d.key}.png`;
      if (!copied) { document.body.appendChild(a); a.click(); a.remove(); }
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      toast(copied ? "Picture copied. Paste it in Discord with Ctrl+V." : "Picture saved. Drag it into Discord.");
    } catch (x) { toast("Could not make the picture. Try again."); }
    btn.disabled = false;
  }
  async function drawGroups() {
    try { await document.fonts.ready; } catch (x) { /* fonts not ready: the fallback looks fine */ }
    const wide = "Archivo, 'Arial Black', sans-serif", body = "Inter, Arial, sans-serif";
    const start = at(d.start), forces = [1, 2, 3, 4].map((f) => ({ f, groups: d.groups.map((g, i) => ({ ...g, n: i + 1 })).filter((g) => g.force === f && g.slots.some(Boolean)) })).filter((x) => x.groups.length);
    const P = 48, GAP = 22, cols = Math.max(1, forces.length), colW = 310, W = Math.max(1000, P * 2 + cols * colW + GAP * (cols - 1));
    const ROW = 30, GH = 34 + 5 * ROW + 18;
    const colH = Math.max(0, ...forces.map((x) => x.groups.length * GH));
    const pool = d.pool || [];
    const H = 210 + colH + (pool.length ? 90 : 0) + 60;
    const cv = document.createElement("canvas"), sc = 2;
    cv.width = W * sc; cv.height = H * sc;
    const c = cv.getContext("2d");
    c.scale(sc, sc);
    const font = (w, size, fam, stretch) => { c.font = `${w} ${size}px ${fam}`; if ("fontStretch" in c) c.fontStretch = stretch || "normal"; };
    const fit = (t, max) => { if (c.measureText(t).width <= max) return t; while (t.length > 1 && c.measureText(t + "…").width > max) t = t.slice(0, -1); return t + "…"; };
    c.fillStyle = "#0b0b0b"; c.fillRect(0, 0, W, H);
    c.fillStyle = "#e3141e"; c.fillRect(0, 0, W, 6);
    // header
    font(800, 14, wide, "expanded"); c.fillStyle = "#e3141e"; c.textBaseline = "alphabetic";
    c.fillText("XOXO · TWICE LEGION", P, P + 14);
    font(900, 64, wide, "condensed"); c.fillStyle = "#fff";
    c.fillText("ABYSS SIEGE", P, P + 80);
    font(600, 22, body); c.fillStyle = "#f4f4f4";
    const pt = zoneTime(start, "America/Los_Angeles", true, true), et = zoneTime(start, "America/New_York", true, true);
    c.fillText(`${dayLong(start)} · ${pt} / ${et}`, P, P + 118);
    font(800, 14, wide, "expanded"); c.fillStyle = "rgba(244,244,244,.6)"; c.textAlign = "right";
    c.fillText(`${d.count} SIGNED UP`, W - P, P + 14);
    c.textAlign = "left";
    // forces
    const top = 210;
    forces.forEach((fx, ci) => {
      const x = P + ci * (colW + GAP);
      font(900, 15, wide, "expanded"); c.fillStyle = "#fff";
      c.fillRect(x, top - 26, 9, 9); c.fillStyle = "#e3141e"; c.fillRect(x, top - 26, 9, 9);
      c.fillStyle = "#fff"; c.fillText(`FORCE ${fx.f}`, x + 18, top - 17);
      fx.groups.forEach((g, gi) => {
        const y = top + gi * GH;
        c.fillStyle = "#151515"; c.fillRect(x, y, colW, GH - 14);
        c.strokeStyle = "rgba(255,255,255,.12)"; c.lineWidth = 1; c.strokeRect(x + .5, y + .5, colW - 1, GH - 15);
        font(800, 12, wide, "expanded"); c.fillStyle = "rgba(244,244,244,.6)";
        c.fillText(`GROUP ${g.n}`, x + 14, y + 22);
        g.slots.forEach((m, si) => {
          const ry = y + 34 + si * ROW;
          if (!m) { font(500, 15, body); c.fillStyle = "rgba(244,244,244,.3)"; c.fillText("Open", x + 30, ry + 19); return; }
          const col = (CLS[m.className] || [0, "#999"])[1];
          c.fillStyle = col; c.fillRect(x + 14, ry + 7, 8, 16);
          font(700, 16, body); c.fillStyle = "#fff";
          const gs = num(m.itemLevel);
          font(500, 13, body); const gw = c.measureText(gs).width;
          font(700, 16, body); c.fillText(fit(m.name || "?", colW - 60 - gw), x + 30, ry + 20);
          font(500, 13, body); c.fillStyle = "rgba(244,244,244,.55)"; c.textAlign = "right"; c.fillText(gs, x + colW - 14, ry + 20); c.textAlign = "left";
        });
      });
    });
    if (!forces.length) { font(600, 22, body); c.fillStyle = "rgba(244,244,244,.6)"; c.fillText("Nobody has signed up yet.", P, top + 20); }
    let y = top + colH + 16;
    if (pool.length) {
      font(800, 12, wide, "expanded"); c.fillStyle = "rgba(244,244,244,.6)"; c.fillText(`NOT PLACED YET (${pool.length})`, P, y + 14);
      font(500, 16, body); c.fillStyle = "#f4f4f4";
      c.fillText(fit(pool.map((m) => m.name).join(", "), W - P * 2), P, y + 42);
      y += 90;
    }
    font(500, 13, body); c.fillStyle = "rgba(244,244,244,.45)";
    c.fillText("Sign up and see your group in the legion hub · Abyss Siege every Thursday and Saturday at 9 PM Pacific", P, H - 28);
    return await new Promise((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error("no image"))), "image/png"));
  }

  // keeps the countdown fresh, and moves on to the next siege when this one closes
  const tick = setInterval(async () => {
    if (!el.isConnected || !el.querySelector(".sg")) return clearInterval(tick);
    const cd = el.querySelector("[data-cd]");
    if (cd) cd.textContent = countdown(new Date(+cd.dataset.cd));
    if (d && at(d.start).getTime() + 3600 * 1000 <= Date.now() && !busy) { busy = true; await load(); busy = false; render(); }
  }, 30000);

  el.innerHTML = '<div class="muted">Loading...</div>';
  if (!(await load())) { el.innerHTML = '<div class="muted">Siege could not be loaded. Try again in a moment.</div>'; return; }
  render();
}

/* ------------------------------------------------------------ Ludra: runs at a set date and time that members join
   Whoever makes a run picks Normal or Hard mode and a team layout of 10 spots (tanks, healers, DPS, and spots any class can take).
   Members press Join and go on whichever team has room. When the spots for their class are full they wait in line and move up
   on their own. Whoever made a run, and officers, can move people between teams, take someone out, edit, cancel, and say how it went. */
const LR_ROLES = ["tank", "heal", "dps"];
const LR_ONE = { tank: "Tank", heal: "Healer", dps: "DPS" };
const LR_ROWS = [["tank", "Tanks", "Gladiator, Templar"], ["heal", "Healers", "Cleric"], ["dps", "DPS", "Assassin, Ranger, Sorcerer, Spiritmaster, Chanter"], ["any", "Any role", "Any class can take these"]];
const LR_PRESETS = [["Standard", [2, 2, 6, 0]], ["1 tank", [1, 2, 7, 0]], ["Extra healer", [1, 3, 6, 0]], ["Anyone", [0, 0, 0, 10]]];
async function viewLudra(el) {
  let d = null, sel = null, warn = null, sure = null;
  const opened = new Set();
  const load = async () => { const r = await api("/api/ludra"); if (r.ok) d = r.data; return r.ok; };
  if (!(await load())) { el.innerHTML = '<h2>Ludra</h2><div class="panel muted">Ludra could not be loaded. Try again in a moment.</div>'; return; }

  const pcount = (list, k) => list.filter((p) => p.part === k).length;
  const anyUsed = (list, lay) => LR_ROLES.reduce((a, k) => a + Math.max(0, pcount(list, k) - lay[k]), 0);
  const fitsMe = (r) => r.people.length < d.spots && (pcount(r.people, d.me.part) < r.lay[d.me.part] || anyUsed(r.people, r.lay) < r.lay.any);
  const layText = (l) => [l.tank && `${l.tank} ${l.tank === 1 ? "tank" : "tanks"}`, l.heal && `${l.heal} ${l.heal === 1 ? "healer" : "healers"}`, l.dps && `${l.dps} DPS`, l.any && `${l.any} any role`].filter(Boolean).join(" · ");
  const partWord = (k) => (k === "dps" ? "DPS" : LR_ONE[k].toLowerCase());
  const modeName = (m) => (m === "hard" ? "Hard mode" : "Normal mode");
  const startOf = (r) => { const [h, m] = r.time.split(":").map(Number); return ptDate(r.day, h, m); };
  const started = (r) => !r.tbd && startOf(r).getTime() <= Date.now();
  const until = (r) => {
    const m = Math.max(0, Math.round((startOf(r) - Date.now()) / 6e4)), dd = Math.floor(m / 1440), h = Math.floor(m % 1440 / 60);
    return dd ? `Starts in ${dd} ${dd === 1 ? "day" : "days"} ${h}h` : `Starts in ${h}h ${m % 60}m`;
  };
  const longDay = (k) => new Date(k + "T12:00:00").toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" });
  const runOf = (id) => d.runs.find((r) => r.id === id) || d.past.find((r) => r.id === id);

  // their in-game character picture, framed in their class colour. No picture: the first letter of their name.
  const pfp = (p) => { const k = CLS[p.className] || ["?", "#999"]; return `<span class="lr-pfp" style="--c:${k[1]}" aria-hidden="true">${esc((p.name || "?").charAt(0).toUpperCase())}${p.image ? `<img src="${esc(p.image)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : ""}</span>`; };
  const who = (p) => `<span class="lr-who">${esc(p.name)}${p.me ? " (you)" : ""}<small style="color:${(CLS[p.className] || [0, "#999"])[1]}">${esc(p.className || "")}</small></span>`;
  const person = (r, p, wait) => {
    const inner = `${pfp(p)}${who(p)}<span class="lr-r"><span class="lr-gs ${p.itemLevel < d.min[r.mode] ? "low" : ""}">${num(p.itemLevel)}</span><span class="lr-rt">${LR_ONE[p.part]}</span></span>`;
    const isSel = sel && sel.run === r.id && sel.id === p.id;
    return r.canManage ? `<button type="button" class="lr-slot ${p.me ? "me" : ""} ${isSel ? "sel" : ""}" data-p="${r.id}|${esc(p.id)}|${wait ? 1 : 0}" aria-pressed="${isSel}">${inner}</button>`
      : `<div class="lr-slot ${p.me ? "me" : ""}">${inner}</div>`;
  };
  const openSlot = (r, t) => r.canManage ? `<button type="button" class="lr-slot open" data-open="${r.id}|${t}"><i>+</i>Open spot</button>` : '<div class="lr-slot open"><i>+</i>Open spot</div>';
  const team = (r, t) => {
    const list = r.people.filter((p) => p.team === t).sort((a, b) => LR_ROLES.indexOf(a.part) - LR_ROLES.indexOf(b.part) || b.itemLevel - a.itemLevel);
    const gs = list.reduce((a, p) => a + (p.itemLevel || 0), 0);
    return `<div class="lr-team"><h4 class="lr-lbl">Team ${t} <small>${list.length} of 5${list.length ? " · avg " + num(Math.round(gs / list.length)) : ""}</small></h4>
      ${list.map((p) => person(r, p)).join("")}${Array.from({ length: Math.max(0, 5 - list.length) }, () => openSlot(r, t)).join("")}</div>`;
  };
  const pipRow = (label, n, cap, mine) => `<div class="lr-role ${n >= cap ? "full" : ""}"><span class="lr-lbl">${label}</span><span class="lr-pips" aria-hidden="true">${Array.from({ length: cap }, (_, i) => `<i class="${i < n ? (mine && i === n - 1 ? "me" : "on") : ""}"></i>`).join("")}</span><span class="lr-c">${n} of ${cap}</span></div>`;
  const pips = (r) => {
    const me = r.people.find((p) => p.me);
    return LR_ROLES.filter((k) => r.lay[k]).map((k) => { const n = pcount(r.people, k); return pipRow(k === "dps" ? "DPS" : LR_ONE[k] + "s", Math.min(n, r.lay[k]), r.lay[k], me && me.part === k && n <= r.lay[k]); }).join("")
      + (r.lay.any ? pipRow("Any role", anyUsed(r.people, r.lay), r.lay.any, me && pcount(r.people, me.part) > r.lay[me.part]) : "");
  };

  const card = (r, i) => {
    const mine = r.people.find((p) => p.me), wi = r.wait.findIndex((p) => p.me), live = started(r), s = r.tbd ? null : startOf(r);
    const status = mine ? `<span class="lr-chip in">You're in · Team ${mine.team}</span>` : wi >= 0 ? `<span class="lr-chip wait">Waitlist #${wi + 1}</span>` : live ? '<span class="lr-chip live">Happening now</span>' : "";
    const main = mine ? `<button class="btn small" type="button" data-leave="${r.id}">Leave</button>`
      : wi >= 0 ? `<button class="btn small" type="button" data-leave="${r.id}">Leave waitlist</button>`
      : live ? "" : !d.me.hasCharacter ? '<button class="btn small" type="button" data-go="profile">Link your character to join</button>'
      : `<button class="btn small primary" type="button" data-join="${r.id}">${fitsMe(r) ? "Join" : "Join waitlist"}</button>`;
    const isOpen = opened.has(r.id);
    let h = `<article class="lr-run ${r.mode === "hard" ? "hard" : ""} ${mine ? "mine" : ""}" style="--d:${i}">
      <div class="lr-head">
        <div class="lr-date">${r.tbd ? "<span>Time</span><b>TBD</b><span>&nbsp;</span>" : `<span>${s.toLocaleDateString("en-US", { weekday: "short", timeZone: "America/Los_Angeles" })}</span><b>${+r.day.slice(8)}</b><span>${new Date(r.day + "T12:00:00").toLocaleDateString("en-US", { month: "short" })}</span>`}</div>
        <div class="lr-info"><h3>${modeName(r.mode)}</h3>
          <div class="lr-meta"><span class="lr-t">${r.tbd ? "Time to be set" : `${esc(longDay(r.day))} · ${evTimes(r.day, r.time)}`}</span></div>
          <div class="lr-meta">${r.tbd ? "" : `<span class="lr-cdn">${live ? "Started" : until(r)}</span>`}${r.weekly ? `<span class="lr-chip">Every ${esc(new Date(r.day + "T12:00:00").toLocaleDateString("en-US", { weekday: "long" }))}</span>` : ""}<span class="lr-chip">By ${esc(r.by.name)}</span><span class="lr-chip">${layText(r.lay)}</span></div>
          ${r.note ? `<p class="lr-note">${esc(r.note)}</p>` : ""}</div>
        <div class="lr-roles">${pips(r)}${r.wait.length ? `<span class="lr-waitn">${r.wait.length} on the waitlist</span>` : ""}</div>
        <div class="lr-act">${status}<div class="lr-row">${main}<button class="btn small lr-ghost" type="button" data-toggle="${r.id}" aria-expanded="${isOpen}">${isOpen ? "Hide" : "Who's in"} (${r.people.length}/${d.spots})</button></div></div>
      </div>`;
    if (warn === r.id) h += `<div class="lr-warn" role="alert"><span><b>Your gear score is ${num(d.me.itemLevel)}.</b> ${r.mode === "hard" ? "Hard" : "Normal"} mode asks for ${num(d.min[r.mode])}+. You can still join, and whoever runs it will see it.</span>
      <div class="lr-row"><button class="btn small" type="button" data-nowarn="1">Not this time</button><button class="btn small primary" type="button" data-force="${r.id}">Join anyway</button></div></div>`;
    if (isOpen) {
      h += `<div class="lr-body"><div class="lr-teams">${team(r, 1)}${team(r, 2)}</div>`;
      if (r.wait.length) h += `<div class="lr-waitl"><span class="lr-lbl">Waitlist · first in line moves up when a spot for their class opens</span>${r.wait.map((p) => person(r, p, true)).join("")}</div>`;
      if (r.canManage) {
        const picked = sel && sel.run === r.id ? [...r.people, ...r.wait].find((p) => p.id === sel.id) : null;
        h += `<div class="lr-tools"><span class="lr-hint">${r.by.id === d.me.id ? "You made this run. " : "Officer tools. "}Tap a person, then someone on the other team to swap them, or an open spot to move them.</span>
          ${picked ? `<button class="btn small bad" type="button" data-remove="${r.id}">Take ${esc(picked.name)} out</button>` : ""}
          <button class="btn small" type="button" data-split="${r.id}">Auto-split teams</button><button class="btn small" type="button" data-edit="${r.id}">${r.tbd ? "Set the time" : "Edit"}</button>
          <button class="btn small bad" type="button" data-cancel="${r.id}">${sure === r.id ? "Tap again to cancel" : "Cancel run"}</button></div>`;
      }
      h += "</div>";
    }
    return h + "</article>";
  };
  const pastRow = (r) => {
    const n = r.people.length, res = r.result === "cleared" ? `<span class="lr-chip in">Cleared</span>` : r.result === "not" ? '<span class="lr-chip">Not cleared</span>'
      : r.canManage ? `<span class="lr-lbl">How did it go?</span><button class="btn small" type="button" data-res="${r.id}|not">Not cleared</button><button class="btn small primary" type="button" data-res="${r.id}|cleared">Cleared</button>`
      : `<span class="lr-chip">Waiting for ${esc(r.by.name)}</span>`;
    return `<div class="lr-prow"><span class="lr-pd">${esc(new Date(r.day + "T12:00:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }))}</span><span class="lr-pw">${modeName(r.mode)}<small>By ${esc(r.by.name)} · ${n} ${n === 1 ? "person" : "people"}</small></span><span class="lr-res">${res}</span></div>`;
  };

  const draw = () => {
    if (!el.isConnected) return;
    const mineN = d.runs.filter((r) => r.people.some((p) => p.me)).length;
    el.innerHTML = `<div class="lr">
      <div class="lr-phead"><div><h2>Ludra</h2>
        <div class="sub">10-man raid, two teams of five. Pick a run and press Join. Whoever makes a run picks how many tanks, healers and DPS it needs, and you take a spot for your class.</div>
        <div class="lr-reqs"><span class="lr-chip">Normal · ${num(d.min.normal)}+ gear score</span><span class="lr-chip hard">Hard · ${num(d.min.hard)}+ gear score</span></div></div>
        <div class="lr-pacts">${d.me.officer ? '<button class="btn small" type="button" id="lrfresh">Refresh gear scores</button>' : ""}<button class="btn primary" type="button" id="lrnew">+ New run</button></div></div>
      ${d.me.officer ? '<div class="muted lr-freshnote" id="lrfs"></div>' : ""}
      <div class="lr-sec"><h3>Upcoming runs</h3><small>${d.runs.length} ${d.runs.length === 1 ? "run" : "runs"}${mineN ? ` · you're in ${mineN}` : ""}</small></div>
      <div class="lr-runs">${d.runs.length ? d.runs.map(card).join("") : '<div class="lr-empty">No runs planned yet. Press New run to start one.</div>'}</div>
      ${d.past.length ? `<div class="lr-sec"><h3>Past runs</h3><small>Cleared runs give everyone on a team the Ludra cleared badge</small></div><div class="lr-past">${d.past.map(pastRow).join("")}</div>` : ""}
    </div>`;
  };

  // every change goes to the server, which sends back the whole page's data
  const send = async (url, body, method = "POST") => {
    const res = await api(url, { method, body: body || {} });
    if (!res.ok) { toast(res.data.error || "That didn't work. Try again."); if (res.status === 404 || res.status === 409) { await load(); draw(); } return null; }
    d = res.data; return res.data;
  };
  const join = async (r) => {
    warn = null;
    const res = await send(`/api/ludra/runs/${r.id}/join`);
    if (!res) return;
    opened.add(r.id);
    const now = runOf(r.id);
    if (res.team) toast(`You're in. Team ${res.team}.`);
    else toast(`The ${partWord(d.me.part)} spots are full. You're #${now.wait.findIndex((p) => p.me) + 1} on the waitlist.`);
  };
  const movedText = (m) => (m && m.length ? ` ${m.join(", ")} moved up from the waitlist.` : "");

  el.onclick = async (e) => {
    const b = e.target.closest("button"); if (!b || !b.closest(".lr")) return;   // the page container is shared: only clicks on this page
    const ds = b.dataset;
    if (b.id === "lrnew") return openDrawer(null);
    if (b.id === "lrfresh") return refreshGear(b);
    if (ds.go) return goTab(ds.go);
    if (ds.toggle) { opened.has(ds.toggle) ? opened.delete(ds.toggle) : opened.add(ds.toggle); return draw(); }
    if (ds.nowarn) { warn = null; return draw(); }
    if (ds.join) { const r = runOf(ds.join); if (d.me.itemLevel < d.min[r.mode]) { warn = r.id; return draw(); } b.disabled = true; await join(r); return draw(); }
    if (ds.force) { b.disabled = true; await join(runOf(ds.force)); return draw(); }
    if (ds.leave) { b.disabled = true; const res = await send(`/api/ludra/runs/${ds.leave}/leave`); if (res) toast("You left." + movedText(res.moved)); return draw(); }
    if (ds.split) { const res = await send(`/api/ludra/runs/${ds.split}/split`); if (res) toast("Teams balanced by class and gear score."); sel = null; return draw(); }
    if (ds.edit) return openDrawer(runOf(ds.edit));
    if (ds.cancel) {
      if (sure !== ds.cancel) { sure = ds.cancel; draw(); setTimeout(() => { if (sure === ds.cancel) { sure = null; draw(); } }, 3000); return; }
      sure = null; const r = runOf(ds.cancel);
      const res = await send(`/api/ludra/runs/${ds.cancel}`, {}, "DELETE");
      if (res) toast(r && r.weekly ? "Run cancelled. It won't repeat anymore." : "Run cancelled.");
      return draw();
    }
    if (ds.remove) {
      if (!sel) return;
      const p = [...runOf(ds.remove).people, ...runOf(ds.remove).wait].find((x) => x.id === sel.id), name = p ? p.name : "They";
      const res = await send(`/api/ludra/runs/${ds.remove}/remove`, { id: sel.id }); sel = null;
      if (res) toast(`${name} is out of the run.` + movedText(res.moved));
      return draw();
    }
    if (ds.res) {
      const [rid, result] = ds.res.split("|"), res = await send(`/api/ludra/runs/${rid}/result`, { result });
      if (res) toast(result === "cleared" ? (res.badges ? `Cleared! ${res.badges} ${res.badges === 1 ? "person got" : "people got"} the Ludra cleared badge.` : "Marked as cleared.") : "Marked as not cleared. Next time!");
      return draw();
    }
    if (ds.p) {   // tap one person, then someone on the other team: they swap. Tap again to let go.
      const [rid, id, wait] = ds.p.split("|"), r = runOf(rid);
      if (!sel || sel.run !== rid || sel.id === id || wait === "1" || sel.wait) { sel = sel && sel.run === rid && sel.id === id ? null : { run: rid, id, wait: wait === "1" }; return draw(); }
      const a = r.people.find((p) => p.id === sel.id), c = r.people.find((p) => p.id === id);
      if (!a || !c || a.team === c.team) { sel = { run: rid, id, wait: false }; return draw(); }
      const teams = Object.fromEntries(r.people.map((p) => [p.id, p.id === a.id ? c.team : p.id === c.id ? a.team : p.team]));
      sel = null;
      if (await send(`/api/ludra/runs/${rid}/teams`, { teams })) toast(`${a.name} and ${c.name} swapped teams.`);
      return draw();
    }
    if (ds.open) {   // tap a person, then an open spot: they move there
      const [rid, t] = ds.open.split("|"), r = runOf(rid);
      if (!sel || sel.run !== rid || sel.wait) { toast("Tap someone on the other team first, then the open spot."); return; }
      const a = r.people.find((p) => p.id === sel.id);
      if (!a || a.team === +t) { sel = null; return draw(); }
      const teams = Object.fromEntries(r.people.map((p) => [p.id, p.id === a.id ? +t : p.team]));
      sel = null;
      if (await send(`/api/ludra/runs/${rid}/teams`, { teams })) toast(`${a.name} moved to Team ${t}.`);
      return draw();
    }
  };

  // officers: re-read gear scores for everyone signed up, a few people per request
  const refreshGear = async (btn) => {
    const note = el.querySelector("#lrfs"); btn.disabled = true;
    const done = []; let total = 0, failed = 0;
    for (;;) {
      const r = await api("/api/ludra/refresh", { method: "POST", body: { done } });
      if (!r.ok) { toast(r.data.error || "The refresh stopped"); break; }
      done.push(...r.data.handled); total = r.data.total; failed += r.data.failed.length;
      if (note) note.textContent = `Refreshed ${done.length} of ${Math.max(total, done.length)}...`;
      if (!r.data.handled.length || !r.data.left) break;
    }
    await load(); draw();
    toast(done.length ? (failed ? `Updated ${done.length - failed}, ${failed} could not be read` : `Updated ${done.length} people`) : "Nobody is signed up yet");
  };

  /* ---------- new run / edit run panel ---------- */
  let editing = null, mode = "normal", lay = { tank: 2, heal: 2, dps: 6, any: 0 };
  const layTotal = () => lay.tank + lay.heal + lay.dps + lay.any;
  const drawer = document.createElement("div");
  drawer.className = "lr-drawer";
  drawer.innerHTML = `<div class="lr-scrim" data-close="1"></div>
    <aside class="lr-panel" role="dialog" aria-modal="true" aria-labelledby="lrdt">
      <div class="lr-dhead"><h2 id="lrdt">New run</h2><button class="btn small lr-ghost" type="button" data-close="1">Close</button></div>
      <div class="lr-dbody">
        <div class="lr-two"><label class="lr-field"><span class="lr-lbl">Date</span><input type="date" id="lrday"></label>
          <label class="lr-field"><span class="lr-lbl">Start time (Pacific)</span><input type="time" id="lrtime" value="21:00"></label></div>
        <div class="lr-field"><span class="lr-lbl">Mode</span><div class="lr-seg" id="lrmode"><button type="button" data-m="normal">Normal<small>${num(d.min.normal)}+</small></button><button type="button" data-m="hard">Hard<small>${num(d.min.hard)}+</small></button></div></div>
        <div class="lr-field"><span class="lr-lbl">Team layout · 10 spots</span>
          <div class="lr-presets" id="lrpre">${LR_PRESETS.map(([n, v]) => `<button type="button" data-pre="${v.join(",")}">${n}</button>`).join("")}</div>
          <div class="lr-lay" id="lrlay"></div><div class="lr-laysum" id="lrsum"></div>
          <span class="lr-small">People can go on either team. You can move anyone between teams after.</span></div>
        <label class="lr-field"><span class="lr-lbl">Note (optional)</span><textarea id="lrnote" maxlength="120" placeholder="e.g. Learning run, new people welcome"></textarea></label>
        <label class="lr-check"><input type="checkbox" id="lrweekly"><span>Repeat every week<small>Once this run starts, next week's is made for the same day and time.</small></span></label>
        <div class="lr-shows" id="lrshows"><b>It shows up on its own</b><ul><li>On the Calendar and on Home</li><li>On the main site's Event Schedule</li><li>You're signed up for it automatically</li></ul></div>
        <div class="lr-ferr" id="lrerr" role="alert"></div>
      </div>
      <div class="lr-dfoot"><button class="btn" type="button" data-close="1">Cancel</button><button class="btn primary" type="button" id="lrsave">Create run</button></div>
    </aside>`;
  document.body.appendChild(drawer);
  const q = (s) => drawer.querySelector(s);
  const setMode = (m) => { mode = m; drawer.querySelectorAll("#lrmode button").forEach((x) => x.classList.toggle("on", x.dataset.m === m)); };
  const drawLay = () => {
    const tot = layTotal();
    q("#lrlay").innerHTML = LR_ROWS.map(([k, n, sub]) => `<div class="lr-lrow"><span class="lr-nm">${n}<small>${sub}</small></span><span class="lr-step"><button type="button" data-st="${k}|-1" aria-label="One fewer: ${n}" ${lay[k] ? "" : "disabled"}>&minus;</button><b>${lay[k]}</b><button type="button" data-st="${k}|1" aria-label="One more: ${n}" ${tot < 10 ? "" : "disabled"}>+</button></span></div>`).join("");
    const s = q("#lrsum"); s.className = "lr-laysum " + (tot === 10 ? "good" : "bad");
    s.textContent = tot === 10 ? "All 10 spots set" : `${tot} of 10 spots set. ${10 - tot} left to give out.`;
    const key = [lay.tank, lay.heal, lay.dps, lay.any].join(",");
    drawer.querySelectorAll("#lrpre button").forEach((x) => x.classList.toggle("on", x.dataset.pre === key));
  };
  const closeDrawer = () => { drawer.classList.remove("open"); document.removeEventListener("keydown", onKey); };
  const onKey = (e) => { if (e.key === "Escape") closeDrawer(); };
  function openDrawer(r) {
    editing = r || null;
    const today = nowPT().slice(0, 10), plus3 = new Date(today + "T12:00:00"); plus3.setDate(plus3.getDate() + 3);
    q("#lrdt").textContent = r ? (r.tbd ? "Set the time" : "Edit run") : "New run";
    q("#lrsave").textContent = r ? "Save changes" : "Create run";
    q("#lrday").min = today; q("#lrday").value = r && !r.tbd ? r.day : iso(plus3);
    q("#lrtime").value = r ? r.time : "21:00";
    q("#lrnote").value = r ? r.note : ""; q("#lrweekly").checked = r ? r.weekly : false; q("#lrerr").textContent = "";
    q("#lrshows").hidden = !!r;
    setMode(r ? r.mode : "normal");
    lay = r ? { ...r.lay } : { tank: 2, heal: 2, dps: 6, any: 0 }; drawLay();
    drawer.classList.add("open"); document.addEventListener("keydown", onKey);
    setTimeout(() => q("#lrday").focus(), 250);
  }
  drawer.onclick = async (e) => {
    const b = e.target.closest("button,[data-close]"); if (!b) return;
    if (b.dataset.close) return closeDrawer();
    if (b.dataset.m) return setMode(b.dataset.m);
    if (b.dataset.pre) { const v = b.dataset.pre.split(",").map(Number); lay = { tank: v[0], heal: v[1], dps: v[2], any: v[3] }; q("#lrerr").textContent = ""; return drawLay(); }
    if (b.dataset.st) { const [k, n] = b.dataset.st.split("|"); lay[k] = Math.max(0, lay[k] + +n); q("#lrerr").textContent = ""; return drawLay(); }
    if (b.id === "lrsave") {
      if (layTotal() !== 10) { q("#lrerr").textContent = "Give out all 10 spots in the team layout."; return; }
      const body = { day: q("#lrday").value, time: q("#lrtime").value, mode, lay, note: q("#lrnote").value, weekly: q("#lrweekly").checked };
      b.disabled = true;
      const res = await api(editing ? `/api/ludra/runs/${editing.id}` : "/api/ludra/runs", { method: editing ? "PUT" : "POST", body });
      b.disabled = false;
      if (!res.ok) { q("#lrerr").textContent = res.data.error || "That didn't work. Try again."; return; }
      d = res.data; closeDrawer();
      if (editing) toast("Run updated." + movedText(d.moved));
      else { opened.add(d.created); toast(d.team === null ? "Run created." : d.team ? "Run created. It's on the Calendar now, and you're in it." : `Run created. Your layout has no ${partWord(d.me.part)} spot, so you're on its waitlist.`); }
      draw();
    }
  };

  // the page leaves: take the panel away with it
  const gone = new MutationObserver(() => { if (!el.isConnected || !el.querySelector(".lr")) { drawer.remove(); gone.disconnect(); clearInterval(tick); } });
  const tick = setInterval(() => { if (!drawer.classList.contains("open")) draw(); }, 60000);   // keeps "Starts in" current
  draw();
  gone.observe(document.body, { childList: true, subtree: true });
}

/* ------------------------------------------------------------ shared: schedule (everyone) */
const memRow = (m, role, lab) => `<div class="mem ${role}"><span class="r">${lab}</span><span class="n ${nameCls(m)}">${esc(m.name)}</span><span class="s">${esc(m.className)} &middot; ${esc(m.itemLevel)}</span></div>`;
function teamsHtml(d) {
  return `${d.notes.map((n) => `<div class="note">${esc(n)}</div>`).join("")}
    <div class="teams">${d.teams.map((t, i) => `<div class="team"><h3>Group ${i + 1}</h3>${memRow(t.tank, "tank", "TANK")}${memRow(t.heal, "heal", "HEAL")}${t.dps.map((m) => memRow(m, "dps", "DPS")).join("")}</div>`).join("")}
    ${d.bench.length ? `<div class="team"><h3>Free but not placed</h3>${d.bench.map((m) => memRow(m, "dps", "FREE")).join("")}</div>` : ""}</div>
    ${!d.teams.length && !d.notes.length ? '<div class="muted" style="margin:8px 0">No full parties can be formed for this hour yet.</div>' : ""}`;
}
async function viewSchedule(el) {
  let content = "", sel = null;
  const opts = '<option value="">Everyone (any content)</option>' + state.cfg.content.map((c) => `<option value="${c.key}">${esc(c.name)}</option>`).join("");
  const slotName = (d, h) => `${state.cfg.days[d]} ${hourLabel(h)}`;
  const draw = async () => {
    const r = await api("/api/schedule/overview?content=" + encodeURIComponent(content));
    const { grid, top, best, total } = r.data;
    if (!sel && best) sel = [best.day, best.hour];
    if (sel && !grid[sel[0]][sel[1] - state.cfg.hours[0]]) sel = best ? [best.day, best.hour] : null;
    const max = Math.max(1, ...grid.flat());
    let heat = "<div></div>" + state.cfg.days.map((d) => `<div class="gh">${d.slice(0, 3)}</div>`).join("");
    state.cfg.hours.forEach((hr, hi) => {
      heat += `<div class="gl ${hr >= 17 ? "prime" : ""}">${hourRowHtml(hr)}</div>`;
      state.cfg.days.forEach((_, d) => {
        const n = grid[d][hi];
        heat += `<button class="hc ${sel && sel[0] === d && sel[1] === hr ? "sel" : ""}" data-d="${d}" data-h="${hr}" style="background:rgba(255,255,255,${(0.05 + (n / max) * 0.42).toFixed(2)})">${n}</button>`;
      });
    });
    el.innerHTML = `<h2>Schedule</h2><div class="sub"></div>
      ${best ? `<div class="bestcard"><div class="muted">Most populated time${content ? " for " + esc(state.cfg.content.find((c) => c.key === content).name) : ""}</div>
        <div class="big">${slotName(best.day, best.hour)} Pacific</div><div>${best.free} players free &middot; ${best.groups} full ${best.groups === 1 ? "party" : "parties"}</div>
        <div class="topslots">${top.map((t) => `<button class="slotbtn ${sel && sel[0] === t.day && sel[1] === t.hour ? "sel" : ""}" data-d="${t.day}" data-h="${t.hour}">${slotName(t.day, t.hour)} &middot; ${t.free}</button>`).join("")}</div></div>`
        : '<div class="panel muted">Nobody has marked availability yet. Fill in the My Availability tab and this page will build itself.</div>'}
      <div class="panel"><div class="row" style="margin-bottom:14px"><label>Filter by need <select id="f" style="background:var(--bg);border:1px solid var(--line);border-radius:8px;padding:6px 8px;color:var(--text)">${opts}</select></label><span class="muted">${total} member(s) counted &middot; click any hour</span></div><div class="heat" id="h">${heat}</div></div>
      <div id="t"></div>`;
    el.querySelector("#f").value = content;
    el.querySelector("#f").onchange = (e) => { content = e.target.value; sel = null; draw(); };
    el.querySelectorAll(".hc,.slotbtn").forEach((b) => (b.onclick = () => { sel = [+b.dataset.d, +b.dataset.h]; draw(); }));
    if (!sel) return;
    const tl = await api(`/api/schedule/timeline?day=${sel[0]}&hour=${sel[1]}&content=${encodeURIComponent(content)}`);
    const day = sel[0], admin = state.me.isAdmin;
    el.querySelector("#t").innerHTML = `<h3 style="margin:6px 0 12px">${state.cfg.days[day]} from ${hourLabel(sel[1])} forward</h3>` +
      tl.data.slots.map((s, i) => `<details class="slot" ${i === 0 ? "open" : ""}><summary><span>${hourLabel(s.hour)} - ${hourLabel(s.hour + 1)}${s.saved ? ' <span class="chip">set by officers</span>' : ""}</span><span class="muted" data-sum="${s.hour}"></span></summary><div data-blk="${s.hour}"></div></details>`).join("") +
      (admin ? '<div class="muted">The same player can appear in more than one hour. Officers decide who actually runs when.</div>' : "");
    tl.data.slots.forEach((s) => {
      const blk = el.querySelector(`[data-blk="${s.hour}"]`), sum = el.querySelector(`[data-sum="${s.hour}"]`);
      const toCfg = (d) => ({ groups: d.groups.map((slots, i) => ({ title: `Group ${i + 1}`, slots })), pool: d.pool, others: d.others, notes: d.notes, saved: d.saved });
      const label = (d) => { sum.textContent = `${d.free} free · ${d.groups.length} ${d.groups.length === 1 ? "group" : "groups"}`; };
      const q = (extra) => ({ day, hour: s.hour, content, ...extra });
      label(s);
      mountBoard(blk, Object.assign(toCfg(s), {
        canEdit: admin, render: "row", showRuns: !!content,
        onChange: async (g) => { const r = await api("/api/plan", { method: "PUT", body: q({ groups: g }) }); if (!r.ok) { toast(r.data.error || "Could not save"); return null; } label(r.data); return toCfg(r.data); },
        onReset: async () => { const r = await api(`/api/plan?day=${day}&hour=${s.hour}&content=${encodeURIComponent(content)}`, { method: "DELETE" }); label(r.data); return toCfg(r.data); },
      }));
    });
  };
  draw();
}

/* ------------------------------------------------------------ welcome / calendar */
const fmt12 = (t) => { const [h, m] = t.split(":").map(Number); return (h % 12 || 12) + ":" + String(m).padStart(2, "0") + " " + (h >= 12 ? "PM" : "AM"); };
const nowPT = () => new Date().toLocaleString("sv-SE", { timeZone: "America/Los_Angeles" }).replace(" ", "T").slice(0, 16);
const dayNice = (d) => new Date(d + "T12:00:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
async function viewCalendar(el) {
  const me = state.me, cfg = state.cfg;
  let events = [], vacs = [], siege = null, month = new Date(), selDay = null; month.setDate(1);
  const load = async () => {
    const [e, v, sg] = await Promise.all([api("/api/events"), api("/api/vacations"), api("/api/siege/summary")]);
    events = e.data.events || []; vacs = v.data.vacations || []; siege = sg.ok ? sg.data : null;
  };
  const siegeCard = () => {
    if (!siege) return "";
    let live = siege.count > 0, [day, time] = siege.start ? siege.start.split("T") : [];
    if (siege.start) { const [h, m] = time.split(":").map(Number); live = ptDate(day, h, m).getTime() > Date.now() - 24 * 3600 * 1000; }   // hides itself a day after the siege
    if (!live) return "";
    return `<div class="next siege"><div class="muted">Abyss Siege</div><div class="big">${esc(dayNice(day))} at <b>${evTimes(day, time)}</b></div>
      <div class="muted">Every Thursday and Saturday. ${siege.count} signed up.</div>
      <div class="row" style="margin-top:12px">${siege.hasCharacter ? `<button class="btn ${siege.signedUp ? "" : "primary"}" id="sgsu">${siege.signedUp ? "Withdraw" : "Sign up"}</button>` : ""}<button class="btn" id="sgsee">See the groups</button></div></div>`;
  };
  const cname = (k) => (cfg.content.find((c) => c.key === k) || {}).name || "";
  const evForm = (ev) => `<div class="form"><input type="text" id="et" maxlength="80" placeholder="Event title (e.g. Transcendence Night)" value="${esc(ev ? ev.title : "")}">
      <div class="row"><input type="date" id="ed" style="flex:1" value="${esc(ev ? ev.day : selDay || "")}"><input type="time" id="etm" style="flex:1" value="${esc(ev ? ev.time : "19:00")}"></div>
      <select id="ec"><option value="">No specific dungeon</option>${cfg.content.map((c) => `<option value="${c.key}" ${ev && ev.content === c.key ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select>
      <input type="text" id="en" maxlength="200" placeholder="Note (optional)" value="${esc(ev ? ev.note : "")}"></div>`;
  const readForm = (root) => ({ title: root.querySelector("#et").value, day: root.querySelector("#ed").value, time: root.querySelector("#etm").value, content: root.querySelector("#ec").value, note: root.querySelector("#en").value });
  const draw = () => {
    const y = month.getFullYear(), m = month.getMonth(), first = new Date(y, m, 1), lead = (first.getDay() + 6) % 7, dim = new Date(y, m + 1, 0).getDate();
    const now = nowPT(), today = now.slice(0, 10);
    const upcoming = events.filter((e) => e.day + "T" + e.time >= now).sort((a, b) => (a.day + a.time).localeCompare(b.day + b.time));
    const nxt = upcoming.find((e) => e.kind !== "siege");
    let cells = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => `<div class="dow">${d}</div>`).join("");
    for (let i = 0; i < lead; i++) cells += "<div></div>";
    for (let d = 1; d <= dim; d++) {
      const k = iso(new Date(y, m, d)), evs = events.filter((e) => e.day === k), away = vacs.filter((v) => v.start <= k && k <= v.end).length;
      cells += `<button class="day ${evs.length ? "hasev" : ""} ${k === today ? "today" : ""} ${k === selDay ? "sel" : ""}" data-k="${k}">${d}${evs.slice(0, 2).map((e) => `<span class="evchip">${fmt12(e.time).replace(":00", "")} ${esc(e.title)}</span>`).join("")}${evs.length > 2 ? `<span class="evchip">+${evs.length - 2} more</span>` : ""}${away ? `<span class="cnt">${away}</span>` : ""}</button>`;
    }
    const shown = selDay ? events.filter((e) => e.day === selDay) : upcoming.slice(0, 8);
    const evRow = (e) => `<div class="evrow" id="e${e.id}"><div class="when">${esc(dayNice(e.day))}<small>${evTimes(e.day, e.time)}</small></div><div style="flex:1"><b>${esc(e.title)}</b>${e.content ? ` <span class="chip">${esc(cname(e.content))}</span>` : ""}<div class="muted">${esc(e.note)}</div></div>
      ${e.kind ? `<div class="acts">${e.mine ? '<span class="chip">You\'re in</span>' : ""}<button class="btn small" data-gotab="${e.kind}">Open ${e.kind === "siege" ? "Siege" : "Ludra"}</button></div>`
        : me.isAdmin ? `<div class="acts"><button class="btn small" data-ee="${e.id}">Edit</button><button class="btn small bad" data-ed="${e.id}">Delete</button></div>` : ""}</div>`;
    el.innerHTML = `<h2>Calendar</h2><div class="sub" style="margin-bottom:14px">Everything ${esc(brand())} has planned. Times show Pacific and Eastern.</div><div class="homewrap calwrap"><div class="homemain">
      ${siegeCard()}
      ${nxt ? `<div class="next"><div class="muted">Next up</div><div class="big">${esc(nxt.title)}</div><div>${esc(dayNice(nxt.day))} at <b>${evTimes(nxt.day, nxt.time)}</b> ${nxt.content ? "&middot; " + esc(cname(nxt.content)) : ""}</div>${nxt.note ? `<div class="muted">${esc(nxt.note)}</div>` : ""}</div>`
        : `<div class="next"><div class="muted">Next up</div><div class="big">Nothing scheduled yet</div><div class="muted">${me.isAdmin ? "Add the first event on the right." : "Officers will post events here."}</div></div>`}
      <div class="home"><div class="cal"><div class="calhead"><button class="btn small" id="pm">&lsaquo;</button><b>${first.toLocaleString("en-US", { month: "long", year: "numeric" })}</b><button class="btn small" id="nm">&rsaquo;</button></div><div class="calgrid" id="cg">${cells}</div>
          <div class="muted" style="margin-top:10px;font-size:12px">Red bars are events. Small orange numbers are members on vacation.</div></div>
        <div><div class="panel"><div class="row" style="justify-content:space-between;margin-bottom:6px"><h3>${selDay ? esc(dayNice(selDay)) : "Upcoming"}</h3>${selDay ? '<button class="btn small" id="allv">Show upcoming</button>' : ""}</div>
          ${shown.length ? shown.map(evRow).join("") : `<div class="muted">${selDay ? "Nothing planned that day." : "No upcoming events."}</div>`}</div>
        ${me.isAdmin ? `<div class="panel" id="addpanel"><h3 style="margin-bottom:10px">Add an event</h3>${evForm(null)}<p><button class="btn primary" id="addev">Add to calendar</button></p></div>` : ""}</div></div></div></div>`;
    el.querySelector("#pm").onclick = () => { month = new Date(y, m - 1, 1); draw(); };
    el.querySelector("#nm").onclick = () => { month = new Date(y, m + 1, 1); draw(); };
    el.querySelector("#cg").onclick = (e) => { const t = e.target.closest(".day"); if (t) { selDay = selDay === t.dataset.k ? null : t.dataset.k; draw(); } };
    const sgsee = el.querySelector("#sgsee"); if (sgsee) sgsee.onclick = () => goTab("siege");
    const sgsu = el.querySelector("#sgsu");
    if (sgsu) sgsu.onclick = async () => {
      sgsu.disabled = true;
      const r = await api("/api/siege/signup", { method: siege.signedUp ? "DELETE" : "POST", body: {} });
      if (!r.ok) { toast(r.data.error || "Could not update"); sgsu.disabled = false; return; }
      siege = { start: r.data.start, count: r.data.count, signedUp: r.data.me.signedUp, hasCharacter: r.data.me.hasCharacter };
      toast(siege.signedUp ? `You're signed up for Abyss Siege. Grouping up begins: ${siege.start ? evTimes(...siege.start.split("T")) : "TBD"}` : "You withdrew from Abyss Siege"); draw();
    };
    const allv = el.querySelector("#allv"); if (allv) allv.onclick = () => { selDay = null; draw(); };
    el.querySelectorAll("[data-gotab]").forEach((b) => (b.onclick = () => goTab(b.dataset.gotab)));   // Ludra runs and sieges are changed on their own pages
    const add = el.querySelector("#addev");
    if (add) add.onclick = async () => {
      const r = await api("/api/events", { method: "POST", body: readForm(el.querySelector("#addpanel")) });
      if (r.ok) { toast("Event added"); events = r.data.events; draw(); } else toast(r.data.error || "Could not add");
    };
    el.querySelectorAll("[data-ed]").forEach((b) => (b.onclick = async () => { if (confirm("Delete this event?")) { await api("/api/events/" + b.dataset.ed, { method: "DELETE" }); toast("Deleted"); await load(); draw(); } }));
    el.querySelectorAll("[data-ee]").forEach((b) => (b.onclick = () => {
      const ev = events.find((x) => String(x.id) === b.dataset.ee), row = el.querySelector("#e" + ev.id);
      row.style.display = "block"; row.innerHTML = evForm(ev) + '<div class="acts" style="margin-top:8px"><button class="btn small good" id="sv">Save</button><button class="btn small" id="cn">Cancel</button></div>';
      row.querySelector("#cn").onclick = draw;
      row.querySelector("#sv").onclick = async () => { const r = await api("/api/events/" + ev.id, { method: "PUT", body: readForm(row) }); if (r.ok) { toast("Updated"); await load(); draw(); } else toast(r.data.error || "Could not save"); };
    }));
  };
  await load(); draw();
}

/* ------------------------------------------------------------ Home: welcome banner, officers' line, next up, your Ludra spot, who's away, this week */
const CLS = { Gladiator: ["GL", "#ff6b4a"], Templar: ["TE", "#e8b84a"], Assassin: ["AS", "#b36bff"], Ranger: ["RA", "#5fd17a"], Sorcerer: ["SO", "#5aa2ff"], Spiritmaster: ["SP", "#3fd0c9"], Cleric: ["CL", "#f1f1d6"], Chanter: ["CH", "#ff9d3c"] };
const ago = (sec) => {
  if (!sec) return "";
  const m = Math.max(0, Math.round((Date.now() / 1000 - sec) / 60));
  return m < 2 ? "just now" : m < 60 ? m + " minutes ago" : m < 120 ? "an hour ago" : m < 1440 ? Math.round(m / 60) + " hours ago" : Math.round(m / 1440) === 1 ? "yesterday" : Math.round(m / 1440) + " days ago";
};
const addDays = (k, n) => { const d = new Date(k + "T12:00:00"); d.setDate(d.getDate() + n); return iso(d); };
function inkFor(hex) {
  if (!/^#[0-9a-f]{6}$/i.test(hex || "")) return "#fff";
  const n = parseInt(hex.slice(1), 16), c = [n >> 16 & 255, n >> 8 & 255, n & 255].map((v) => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); });
  return .2126 * c[0] + .7152 * c[1] + .0722 * c[2] > .4 ? "#000" : "#fff";
}
async function viewHome(el) {
  const me = state.me, c = me.character;
  el.innerHTML = '<div class="lh"><div class="muted">Loading...</div></div>';
  const [pr, ev, va, lu, sg, ro, mem] = await Promise.all([api("/api/profile/me"), api("/api/events"), api("/api/vacations"), api("/api/ludra"), api("/api/siege/summary"), api("/api/roster"),
    me.isAdmin ? api("/api/admin/members") : Promise.resolve({ ok: false, data: {} })]);
  if (!el.isConnected) return;
  const prof = pr.ok ? pr.data.profile : null, banners = pr.ok ? pr.data.banners : [];
  const today = nowPT().slice(0, 10), nowKey = nowPT();
  const events = (ev.data.events || []).slice().sort((x, y) => (x.day + x.time).localeCompare(y.day + y.time));
  let siege = sg.ok ? sg.data : null;

  // the banner and accent colour from their XOXO profile
  const acc = prof && /^#[0-9a-f]{6}$/i.test(prof.acc) ? prof.acc : "#e3141e";
  const bannerCss = !prof ? "" : prof.banner === -1 && prof.customBanner
    ? `background-image:url('/api/profile/${encodeURIComponent(prof.slug)}/banner?v=${prof.customBanner}');background-position:center ${prof.bannerY}%`
    : `background-image:url('/new/assets/${esc(banners[prof.banner] || "menu-aion3")}.webp')`;

  // where they stand in the legion by gear score
  const twice = (ro.data.roster || []).filter((x) => !x.alt && !x.alliance).sort((x, y) => (y.itemLevel || 0) - (x.itemLevel || 0));
  const place = twice.findIndex((x) => x.me) + 1;
  const tags = [esc(c.className), "Level " + esc(c.level ?? "?"), c.role === "leader" ? '<span class="lh-tg lead">Legion leader</span>' : c.role === "officer" ? '<span class="lh-tg off">Officer</span>' : "",
    c.top10 ? '<span class="lh-tg gold">Top 10</span>' : "", me.alliance ? "Alliance" : ""].filter(Boolean).map((t) => t.startsWith("<span") ? t : `<span class="lh-tg">${t}</span>`).join("");

  // officers: one quiet line about people waiting for approval
  const pend = (mem.data.members || []).filter((m) => m.status === "pending" && m.character);
  const oline = !me.isAdmin || !pend.length ? "" : `<div class="lh-line warn" role="status"><span><b>${pend.length} ${pend.length === 1 ? "member is" : "members are"}</b> waiting for approval: ${pend.slice(0, 3).map((m) => `${esc(m.character.name)} (${esc(m.character.className)})`).join(", ")}${pend.length > 3 ? ` and ${pend.length - 3} more` : ""}</span><button class="btn small" type="button" id="lhrev">Review</button></div>`;

  // Abyss Siege sign-up, while a siege is coming up (same rule as before: it hides itself a day after)
  const siegeLine = () => {
    if (!siege) return "";
    let live = siege.count > 0;
    const [day, time] = siege.start ? siege.start.split("T") : [];
    if (siege.start) { const [h, m] = time.split(":").map(Number); live = ptDate(day, h, m).getTime() > Date.now() - 24 * 3600 * 1000; }
    if (!live) return "";
    return `<div class="lh-line"><span><b>Abyss Siege</b> &middot; ${siege.start ? `grouping up ${esc(dayNice(day))} at ${evTimes(day, time)}` : "grouping up time to be set"} &middot; ${siege.count} signed up</span>
      <span class="lh-acts">${siege.hasCharacter ? `<button class="btn small ${siege.signedUp ? "" : "primary"}" type="button" id="lhsg">${siege.signedUp ? "Withdraw" : "Sign up"}</button>` : ""}<button class="btn small" type="button" id="lhsgsee">See the groups</button></span></div>`;
  };

  // next up, with a countdown
  const nxt = events.find((e) => e.day + "T" + e.time >= nowKey && e.kind !== "siege");   // the siege has its own line above
  const cname = (k) => (state.cfg.content.find((x) => x.key === k) || {}).name || "";
  const nextTile = nxt ? (() => {
    const [h, m] = nxt.time.split(":").map(Number), at = ptDate(nxt.day, h, m);
    const longDay = new Date(nxt.day + "T12:00:00").toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" });
    return `<div class="lh-big">${esc(nxt.title)}</div><p class="lh-when">${esc(longDay)} &middot; ${zoneTime(at, "America/Los_Angeles", true, true)}<small>${zoneTime(at, "America/New_York", true, true)}${nxt.content ? " &middot; " + esc(cname(nxt.content)) : ""}</small></p>
      <div class="lh-cd" data-at="${at.getTime()}" aria-label="Time until it starts"><div><b>0</b><span>Days</span></div><div><b>00</b><span>Hours</span></div><div><b>00</b><span>Min</span></div></div>`;
  })() : `<div class="lh-big">Nothing yet</div><p class="lh-quiet">${me.isAdmin ? "Add the next event on the Calendar." : "Officers will post the next event soon."}</p>`;

  // your next Ludra run: the first upcoming run you're on a team for, or waiting in line for
  const runs = lu.ok ? lu.data.runs || [] : [];
  const myRun = runs.find((r) => r.people.some((p) => p.me)) || runs.find((r) => r.wait.some((p) => p.me));
  const mateRow = (m) => { const k = CLS[m.className] || ["?", "#999"];
    return `<div class="lh-mate ${m.me ? "me" : ""}" style="--c:${k[1]}"><i class="lh-pfp">${m.image ? `<img src="${esc(m.image)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : ""}<span>${esc((m.name || "?").slice(0, 1))}</span></i><span class="nm">${esc(m.name)}${m.me ? " (you)" : ""}</span><span class="il">${num(m.itemLevel)}</span></div>`; };
  const runWhen = (r) => r.tbd ? "Time to be set" : `${esc(dayNice(r.day))} &middot; ${evTimes(r.day, r.time)}`;
  const nextOpen = runs.find((r) => !r.tbd && r.people.length < (lu.data.spots || 10));
  const ludraTile = !lu.ok ? '<div class="lh-big">Ludra</div><p class="lh-quiet">Ludra could not be loaded.</p>'
    : myRun ? (() => {
      const mine = myRun.people.find((p) => p.me), mates = mine ? myRun.people.filter((p) => p.team === mine.team) : [];
      const pos = myRun.wait.findIndex((p) => p.me) + 1;
      return `<div class="lh-spot"><span class="lh-big">${myRun.mode === "hard" ? "Hard mode" : "Normal mode"}</span>${mine ? `<span class="lh-mode">Team ${mine.team}</span>` : `<span class="lh-mode lock">Waiting list #${pos}</span>`}</div><p class="lh-when">${runWhen(myRun)}</p>
        ${mine ? `<div class="lh-team">${mates.map(mateRow).join("")}</div>` : `<p class="lh-quiet">You'll move onto a team when a spot for your class opens.</p>`}`;
    })()
    : `<div class="lh-big">No run yet</div><p class="lh-quiet">${nextOpen ? `The next run with open spots is ${esc(dayNice(nextOpen.day))} at ${evTimes(nextOpen.day, nextOpen.time)}. Join it on the Ludra page.` : runs.length ? "Every planned run is full right now. Start your own on the Ludra page." : "Nobody has planned a run yet. Start one on the Ludra page."}</p>`;

  // who's away in the next 7 days
  const weekEnd = addDays(today, 6);
  const away = (va.data.vacations || []).filter((v) => v.start <= weekEnd && v.end >= today).sort((x, y) => x.start.localeCompare(y.start));
  const short = (k) => new Date(k + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const awayTile = away.length ? `<div class="lh-away">${away.slice(0, 5).map((v) => { const now = v.start <= today; return `<div class="lh-aw"><div><b class="${nameCls(v)}">${esc(v.name)}</b><small>${now ? (v.end === today ? "Back tomorrow" : "Back " + esc(short(addDays(v.end, 1)))) : v.start === v.end ? esc(short(v.start)) : esc(short(v.start)) + " to " + esc(short(v.end))}</small></div><span class="lh-chip ${now ? "now" : ""}">${now ? "Away now" : "Soon"}</span></div>`; }).join("")}
      ${away.length > 5 ? `<div class="lh-quiet">and ${away.length - 5} more</div>` : ""}</div>` : '<p class="lh-quiet lh-away">Nobody is away this week.</p>';

  // this week: today and the next six days
  const days = [...Array(7)].map((_, i) => addDays(today, i)).map((k, i) => {
    const evs = events.filter((e) => e.day === k), d = new Date(k + "T12:00:00");
    return `<div class="lh-day ${i ? "" : "today"}"><div class="dh"><b>${i ? d.toLocaleDateString("en-US", { weekday: "short" }) : "Today"}</b><span>${d.getDate()}</span></div>${evs.map((e) => `<div class="lh-ev${e.mine ? " mine" : ""}">${esc(e.title)}<small>${fmt12(e.time)} PT</small></div>`).join("")}</div>`;
  }).join("");

  const picture = c.image ? `<img src="${esc(c.image)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : "";
  el.innerHTML = `<div class="lh" style="--acc:${acc};--acc-ink:${inkFor(acc)}">
    <section class="lh-hero" aria-label="Your character">
      <div class="lh-bg" style="${bannerCss}" aria-hidden="true"></div>
      <div class="lh-in">
        <div class="lh-pic"><span>${esc((c.name || "?").slice(0, 1))}</span>${picture}</div>
        <div class="lh-hello">
          <span class="lh-lbl acc">Welcome back</span>
          <h1 class="lh-name ${nameCls(c)}">${esc(c.name)}</h1>
          <div class="lh-tags">${tags}</div>
          <div class="lh-nums"><div><span class="lh-lbl">Gear score</span><b>${num(c.itemLevel)}</b></div><div><span class="lh-lbl">Battle power</span><b>${num(c.combatPower)}</b></div>${place && !me.alliance ? `<div><span class="lh-lbl">Legion rank</span><b>#${place}</b></div>` : ""}</div>
        </div>
        <div class="lh-side">
          ${prof ? `<a class="btn" href="/u/${encodeURIComponent(prof.slug)}">View my profile</a>` : ""}
          <span class="lh-fresh">${c.refreshedAt ? "Updated " + ago(c.refreshedAt) + " &middot; " : ""}<button type="button" id="lhref">Refresh</button></span>
        </div>
      </div>
    </section>
    ${oline}${siegeLine()}
    <div class="lh-tiles">
      <section class="lh-tile" style="--d:1"><div class="lh-th"><h3>Next up</h3><button type="button" data-go="calendar">Calendar</button></div>${nextTile}<button class="btn small" type="button" data-go="${nxt ? "calendar" : "calendar"}">${me.isAdmin && !nxt ? "Add an event" : "See the calendar"}</button></section>
      <section class="lh-tile" style="--d:2"><div class="lh-th"><h3>Your next Ludra run</h3><button type="button" data-go="ludra">All runs</button></div>${ludraTile}<button class="btn small" type="button" data-go="ludra">Open Ludra</button></section>
      <section class="lh-tile" style="--d:3"><div class="lh-th"><h3>Away this week</h3><button type="button" data-go="vacation">Vacations</button></div>${awayTile}<button class="btn small" type="button" data-go="vacation">Add my time away</button></section>
    </div>
    <section class="lh-week" aria-label="This week"><div class="lh-th"><h3>This week</h3><button type="button" data-go="calendar">Full calendar</button></div><div class="lh-days">${days}</div></section>
  </div>`;

  el.querySelectorAll("[data-go]").forEach((b) => (b.onclick = () => goTab(b.dataset.go)));
  const rev = el.querySelector("#lhrev"); if (rev) rev.onclick = () => goTab("members");
  const see = el.querySelector("#lhsgsee"); if (see) see.onclick = () => goTab("siege");
  const su = el.querySelector("#lhsg");
  if (su) su.onclick = async () => {
    su.disabled = true;
    const r = await api("/api/siege/signup", { method: siege.signedUp ? "DELETE" : "POST", body: {} });
    if (!r.ok) { toast(r.data.error || "Could not update"); su.disabled = false; return; }
    toast(r.data.me.signedUp ? "You're signed up for Abyss Siege" : "You withdrew from Abyss Siege");
    viewHome(el);
  };
  const ref = el.querySelector("#lhref");
  ref.onclick = async () => {
    ref.disabled = true; ref.textContent = "Refreshing...";
    const r = await api("/api/me/refresh", { method: "POST", body: {} });
    if (!r.ok) { toast(r.data.error || "Could not refresh"); ref.disabled = false; ref.textContent = "Refresh"; return; }
    const m = await api("/api/me"); if (m.ok && m.data.user) state.me = m.data.user;
    toast("Character updated"); viewHome(el);
  };
  // countdown, every 15 seconds while Home is open
  const cd = el.querySelector(".lh-cd");
  if (cd) {
    const at = +cd.dataset.at, b = cd.querySelectorAll("b");
    const tick = () => {
      if (!cd.isConnected) return clearInterval(timer);
      const s = Math.max(0, Math.floor((at - Date.now()) / 1000));
      b[0].textContent = Math.floor(s / 86400); b[1].textContent = String(Math.floor(s % 86400 / 3600)).padStart(2, "0"); b[2].textContent = String(Math.floor(s % 3600 / 60)).padStart(2, "0");
    };
    const timer = setInterval(tick, 15000); tick();
  }
}

/* ------------------------------------------------------------ officers: members */
async function viewMembers(el) {
  const draw = async () => {
    const r = await api("/api/admin/members"); const list = r.data.members || [];
    const pend = list.filter((m) => m.status === "pending");
    const gone = list.reduce((n, m) => n + (m.character && m.status === "approved" && !m.legionOk ? 1 : 0) + m.alts.filter((a) => !a.legionOk).length, 0);
    const legionChip = (ok, legion, ally, status) => ally ? `<span class="chip">${esc(legion || "no legion")}</span><br><span class="muted">alliance</span>` : (!ok && status && status !== "approved") ? `<span class="chip warn">${esc(legion || "no legion")}</span><br><span class="muted">not in ${esc(brand())}</span>` : ok ? `<span class="chip good">${esc(legion)}</span>` : `<span class="chip bad">Left ${esc(brand())}</span><br><span class="muted">${legion ? "now in " + esc(legion) : "no legion"}</span>`;
    const altRow = (m, a) => `<tr class="altrow ${a.legionOk ? "" : "gone"}"><td><span class="muted">same Discord as ${esc(m.character ? m.character.name : m.username)}</span></td>
        <td><b>${esc(a.name)}</b> <span class="chip">alt</span><br><span class="muted">${esc(a.className)} &middot; ${esc(a.itemLevel ?? "?")} IL</span></td>
        <td>${legionChip(a.legionOk, a.legion)}</td><td></td>
        <td><div class="acts"><button class="btn small" data-altmain="${esc(a.id)}" data-nm="${esc(a.name)}">Make main</button><button class="btn small" data-alt="${esc(a.id)}">Remove alt</button></div></td></tr>`;
    const row = (m) => {
      const c = m.character;
      return `<tr class="${c && m.status === "approved" && !m.legionOk ? "gone" : ""}"><td><b>${esc(m.username)}</b><br><span class="muted">${esc(m.discordId)}</span></td>
        <td>${c ? `<b class="${nameCls(c)}">${esc(c.name)}</b>${m.alliance ? ' <span class="chip">alliance</span>' : ""}<br><span class="muted">${esc(c.className)} &middot; ${esc(c.itemLevel ?? "?")} IL</span>` : '<span class="muted">no character</span>'}</td>
        <td>${c ? legionChip(m.legionOk, c.legion, m.alliance, m.status) : ""}</td>
        <td><span class="chip ${m.status === "approved" ? "good" : m.status === "pending" ? "warn" : m.status === "rejected" ? "bad" : ""}">${esc(m.status)}</span>${m.isLeader ? ' <span class="chip leaderchip">leader</span>' : m.isAdmin ? (m.hideOfficer ? ' <span class="chip" title="Has officer powers on the site but shows as a normal member on the Roster">admin (hidden)</span>' : ' <span class="chip">officer</span>') : ""}</td>
        <td><div class="acts">${m.character && m.status !== "approved" ? `${m.legionOk ? "" : `<button class="btn small good" data-a="approve_alliance" data-id="${esc(m.discordId)}">Approve as alliance</button>`}<button class="btn small good" data-a="approve" data-id="${esc(m.discordId)}">${m.legionOk ? "Approve" : "Approve as " + esc(brand())}</button>` : ""}
        ${m.character && m.status === "pending" ? `<button class="btn small bad" data-a="reject" data-id="${esc(m.discordId)}">Reject</button>` : ""}
        ${m.character ? `<button class="btn small" data-a="refresh" data-id="${esc(m.discordId)}">Refresh</button>${m.isLeader ? "" : `<button class="btn small" data-a="unlink" data-id="${esc(m.discordId)}">Unlink</button><button class="btn small" data-a="${m.alliance ? "unalliance" : "alliance"}" data-id="${esc(m.discordId)}">${m.alliance ? "Make " + esc(brand()) : "Make alliance"}</button>`}` : ""}
        ${m.isLeader ? '<span class="muted">Pass leadership on the Roster tab to change this.</span>' : `<button class="btn small" data-a="${m.isAdmin ? "demote" : "promote"}" data-id="${esc(m.discordId)}">${m.isAdmin ? "Remove officer" : "Make officer"}</button>`}${m.isAdmin && !m.isLeader ? `<button class="btn small" data-a="${m.hideOfficer ? "show_officer" : "hide_officer"}" data-id="${esc(m.discordId)}" title="${m.hideOfficer ? "Show them in the Officers section of the Roster" : "Keep every officer power but show as a normal member on the Roster"}">${m.hideOfficer ? "Show as officer" : "Hide from Officers list"}</button>` : ""}</div></td></tr>${m.alts.map((a) => altRow(m, a)).join("")}`;
    };
    el.innerHTML = `<h2>Members</h2><div class="sub">${pend.length ? `<b>${pend.length}</b> waiting for approval. ` : "Nobody is waiting for approval. "}Check that the Discord name matches the character before approving. The site cannot prove who owns a character.
      ${gone ? ` <b class="warnt">${gone} character${gone === 1 ? " is" : "s are"} no longer in ${esc(brand())}.</b>` : ""}</div>
      <div class="row" style="margin-bottom:12px"><button class="btn" id="lc">Check legion for everyone</button><span class="muted" id="lcs">Re-reads every character's legion from Aion 2. Logins and the Refresh buttons also update it.</span></div>
      <div class="panel" style="overflow:auto"><table><thead><tr><th>Discord</th><th>Character</th><th>Legion</th><th>Status</th><th></th></tr></thead><tbody>${list.map(row).join("") || '<tr><td colspan="5" class="muted">No sign-ins yet.</td></tr>'}</tbody></table></div>`;
    el.querySelectorAll("[data-altmain]").forEach((b) => (b.onclick = async () => {
      if (!confirm(`Make ${b.dataset.nm} the main character? The current main becomes an alt.`)) return;
      const x = await api(`/api/alts/${encodeURIComponent(b.dataset.altmain)}/main`, { method: "POST", body: {} });
      toast(x.ok ? `${b.dataset.nm} is now the main` : x.data.error || "Failed"); draw();
    }));
    el.querySelectorAll("[data-alt]").forEach((b) => (b.onclick = async () => {
      if (!confirm("Remove this alt from the roster?")) return;
      const x = await api(`/api/alts/${encodeURIComponent(b.dataset.alt)}`, { method: "DELETE" });
      toast(x.ok ? "Alt removed" : x.data.error || "Failed"); draw();
    }));
    el.querySelector("#lc").onclick = async (ev) => {
      const btn = ev.currentTarget, note = el.querySelector("#lcs"); btn.disabled = true;
      let since, total; const skip = [];
      for (;;) {
        const r = await api("/api/admin/legion-check", { method: "POST", body: { since, total, skip } });
        if (!r.ok) { toast(r.data.error || "The check stopped"); break; }
        since = r.data.since; total = r.data.total; skip.push(...r.data.failed);
        note.textContent = `Checked ${Math.max(0, total - r.data.left)} of ${total}...`;
        if (r.data.left <= 0) break;
      }
      toast(skip.length ? `Done. ${skip.length} could not be checked.` : "Legion check finished");
      draw();
    };
    el.querySelectorAll("[data-a]").forEach((b) => (b.onclick = async () => {
      if (b.dataset.a === "unlink" && !confirm("Unlink this character? They will have to claim again.")) return;
      const x = await api(`/api/admin/members/${encodeURIComponent(b.dataset.id)}/${b.dataset.a}`, { method: "POST", body: {} });
      toast(x.ok ? "Done" : x.data.error || "Failed"); draw();
    }));
  };
  draw();
}

boot();

/* ------------------------------------------------------------ daily refresh at midnight Eastern */
(() => {
  const etDay = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  const loaded = etDay();
  const jitter = Math.floor(Math.random() * 45000);   // spread everyone's reload over about a minute
  let due = null;
  setInterval(() => {
    if (etDay() === loaded) return;
    if (due === null) due = Date.now() + jitter;
    const a = document.activeElement, typing = a && /^(INPUT|TEXTAREA)$/.test(a.tagName) && a.type !== "checkbox" && a.value;
    if (Date.now() >= due && !typing) location.reload();
    else if (Date.now() >= due && typing) due = Date.now() + 5 * 60 * 1000;   // wait for them to finish typing
  }, 15000);
})();


/* ------------------------------------------------------------ Best Look event */
async function viewLooks(el) {
  let looks = [], entered = false, top = 3, minVotes = 10;
  const me = state.me, admin = me.isAdmin;
  const load = async () => { const r = await api("/api/looks"); looks = r.data.looks || []; entered = !!r.data.entered; top = r.data.top || 3; minVotes = r.data.minVotes || 10; };
  const draw = () => {
    const avg = (x) => (x.count ? x.avg.toFixed(1) : "-");
    el.innerHTML = `<h2>Best Look</h2><div class="sub">Show off your character. Rate everyone else's look from 1 to 5. The ${top} highest rated looks get a hot purple Best Look border and a hot purple name, and the ranking updates as votes come in. A look needs at least ${minVotes} ratings before it can take a spot.</div>
      ${entered ? "" : `<div class="lookup"><div><b>Enter your look</b><div class="muted">Pick a screenshot of your character, then crop it the way you want it shown. Any size is fine.</div></div>
        <label class="btn primary" id="lkpick">Choose photo<input type="file" id="lkfile" accept="image/*" hidden></label></div>`}
      ${looks.length ? `<div class="lookgrid">${looks.map((x) => `<div class="look ${x.winner ? "win" : ""}" data-id="${esc(x.id)}">
        <img src="/api/looks/${encodeURIComponent(x.id)}/photo?v=${x.v}" alt="${esc(x.name)}" loading="lazy">
        <div class="lname ${x.winner ? "gname2" : ""}">${esc(x.name)}</div>
        ${x.winner ? `<div class="lbadge">Best Look #${x.rank}</div>` : ""}
        ${x.isMe ? "" : `<div class="lrate">${[5, 4, 3, 2, 1].map((n) => `<button type="button" class="${x.myVote === n ? "on" : ""}" data-v="${n}" aria-label="Rate ${n}">${n}</button>`).join("")}</div>`}
        <div class="lfoot"><span><b>${avg(x)}</b> <span class="muted">${x.count ? `from ${x.count} rating${x.count === 1 ? "" : "s"}` : "no ratings yet"}${x.count < minVotes ? ` &middot; needs ${minVotes - x.count} more to qualify` : ""}</span></span>${admin ? `<button type="button" class="lrm" data-rm="1">Remove</button>` : ""}</div>
      </div>`).join("")}</div>` : '<div class="muted" style="margin-top:18px">Nobody has entered yet. Be the first.</div>'}`;
    const f = el.querySelector("#lkfile");
    if (f) f.onchange = async () => {
      const file = f.files[0]; f.value = ""; if (!file) return;
      if (file.size > 40 * 1024 * 1024) { toast("That file is over 40 MB. Pick a smaller one."); return; }
      const blob = await cropPhoto(file); if (!blob) return;
      const btn = el.querySelector("#lkpick"); btn.classList.add("busy"); btn.firstChild.textContent = "Uploading...";
      const fd = new FormData(); fd.append("photo", blob, "look.jpg");
      let r; try { const resp = await fetch("/api/looks", { method: "POST", headers: { "X-Requested-With": "twice-hub" }, body: fd }); r = { ok: resp.ok, data: await resp.json().catch(() => ({})) }; } catch (e) { r = { ok: false, data: { error: "Upload failed. Check your connection." } }; }
      if (!r.ok) { toast(r.data.error || "Upload failed"); draw(); return; }
      toast("You're in. Good luck!"); await load(); draw();
    };
    el.querySelectorAll(".look").forEach((card) => {
      const id = card.dataset.id;
      card.querySelectorAll(".lrate button").forEach((b) => (b.onclick = async () => {
        const r = await api(`/api/looks/${encodeURIComponent(id)}/vote`, { method: "POST", body: { score: +b.dataset.v } });
        if (!r.ok) { toast(r.data.error || "Could not save your rating"); return; }
        const y = window.scrollY; await load(); draw(); window.scrollTo(0, y);
      }));
      const rm = card.querySelector("[data-rm]");
      if (rm) rm.onclick = async () => {
        const who = looks.find((x) => x.id === id);
        if (!confirm(`Remove ${who ? who.name : "this"}'s photo and its ratings? They will be able to upload a new one.`)) return;
        const r = await api(`/api/looks/${encodeURIComponent(id)}`, { method: "DELETE" });
        if (r.ok) { toast("Photo removed"); await load(); draw(); } else toast(r.data.error || "Could not remove");
      };
    });
  };
  await load(); draw();
}


/* Opens a 3:4 crop window (drag to move, slider or wheel to zoom) and resolves with a JPEG blob, or null if cancelled. */
function cropPhoto(file) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onerror = () => { URL.revokeObjectURL(url); toast("That file is not an image we can read."); resolve(null); };
    img.onload = () => {
      const FW = Math.max(200, Math.min(360, window.innerWidth - 72, Math.round((window.innerHeight - 280) * 3 / 4))), FH = Math.round(FW * 4 / 3);
      const iw = img.naturalWidth, ih = img.naturalHeight;
      const fit = Math.min(FW / iw, FH / ih), cover = Math.max(FW / iw, FH / ih), max = Math.max(cover * 4, fit * 2);
      let s = cover, ox = (FW - iw * s) / 2, oy = (FH - ih * s) / 2;
      const m = document.createElement("div"); m.className = "cropmodal";
      m.innerHTML = `<div class="croppanel"><h3>Crop your look</h3><div class="muted">Drag to move. Use the slider or scroll to zoom. Zoom all the way out to fit the whole screenshot.</div>
        <div class="cropframe" style="width:${FW}px;height:${FH}px"><img src="${url}" alt="" draggable="false"></div>
        <input type="range" class="cropzoom" min="0" max="1000" aria-label="Zoom">
        <div class="row" style="justify-content:flex-end"><button class="btn" id="crcancel" type="button">Cancel</button><button class="btn primary" id="crok" type="button">Use this crop</button></div></div>`;
      document.body.appendChild(m);
      const frame = m.querySelector(".cropframe"), im = frame.querySelector("img"), zoom = m.querySelector(".cropzoom");
      const clamp = () => {
        const w = iw * s, h = ih * s;
        ox = w <= FW ? (FW - w) / 2 : Math.min(0, Math.max(FW - w, ox));
        oy = h <= FH ? (FH - h) / 2 : Math.min(0, Math.max(FH - h, oy));
      };
      const apply = () => {
        clamp();
        im.style.cssText = `position:absolute;left:0;top:0;max-width:none;width:${iw * s}px;height:${ih * s}px;transform:translate(${ox}px,${oy}px)`;
        zoom.value = Math.round(Math.log(s / fit) / Math.log(max / fit) * 1000);
      };
      const zoomTo = (ns, px, py) => { ns = Math.min(max, Math.max(fit, ns)); ox = px - (px - ox) * (ns / s); oy = py - (py - oy) * (ns / s); s = ns; apply(); };
      zoom.oninput = () => zoomTo(fit * Math.pow(max / fit, zoom.value / 1000), FW / 2, FH / 2);
      frame.addEventListener("wheel", (e) => { e.preventDefault(); const r = frame.getBoundingClientRect(); zoomTo(s * (e.deltaY < 0 ? 1.1 : 1 / 1.1), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
      let drag = null;
      frame.onpointerdown = (e) => { drag = { x: e.clientX, y: e.clientY, ox, oy }; frame.setPointerCapture(e.pointerId); };
      frame.onpointermove = (e) => { if (!drag) return; ox = drag.ox + e.clientX - drag.x; oy = drag.oy + e.clientY - drag.y; apply(); };
      frame.onpointerup = frame.onpointercancel = () => { drag = null; };
      const done = (blob) => { document.removeEventListener("keydown", onKey); m.remove(); URL.revokeObjectURL(url); resolve(blob); };
      const onKey = (e) => { if (e.key === "Escape") done(null); };
      document.addEventListener("keydown", onKey);
      m.querySelector("#crcancel").onclick = () => done(null);
      m.querySelector("#crok").onclick = () => {
        const k = 900 / FW, cv = document.createElement("canvas"); cv.width = 900; cv.height = 1200;
        const x = cv.getContext("2d"); x.fillStyle = "#0a0a0b"; x.fillRect(0, 0, 900, 1200); x.imageSmoothingQuality = "high";
        x.drawImage(img, ox * k, oy * k, iw * s * k, ih * s * k);
        cv.toBlob((b) => done(b), "image/jpeg", 0.9);
      };
      apply();
    };
    img.src = url;
  });
}


/* ------------------------------------------------------------ officers: extra characters on My Profile */
async function mountAlts(box) {
  const draw = async () => {
    const alts = (await api("/api/me/alts")).data.alts || [];
    box.innerHTML = `<h3 class="sec">Other characters</h3><div class="muted">Officers only. Add another one of your characters to the roster. It shows as its own card on the roster, and in the Members list under this Discord account.</div>
      ${alts.length ? `<div class="panel" style="margin-top:10px">${alts.map((a) => `<div class="vrow"><div><b>${esc(a.name)}</b> <span class="muted">${esc(a.className)} &middot; ${esc(a.itemLevel ?? "?")} IL</span> ${a.legionOk ? "" : `<span class="chip bad">Left ${esc(brand())}</span>`}</div><div class="acts"><button class="btn small" data-main="${esc(a.id)}" data-nm="${esc(a.name)}">Make main</button><button class="btn small" data-rm="${esc(a.id)}">Remove</button></div></div>`).join("")}</div>` : ""}
      <form class="search" id="asf" style="margin-top:12px"><input id="aq" placeholder="Character name" autocomplete="off" aria-label="Character name"><button class="btn" type="submit">Search</button></form>
      <div id="ares" class="picker"></div><div id="apv"></div>`;
    box.querySelectorAll("[data-main]").forEach((b) => (b.onclick = async () => {
      if (!confirm(`Make ${b.dataset.nm} your main? Your current main becomes an alt.`)) return;
      const r = await api(`/api/alts/${encodeURIComponent(b.dataset.main)}/main`, { method: "POST", body: {} });
      if (!r.ok) { toast(r.data.error || "Failed"); return; }
      toast(`${b.dataset.nm} is now your main`);
      const me = await api("/api/me"); if (me.ok && me.data.user) state.me = me.data.user;
      route();
    }));
    box.querySelectorAll("[data-rm]").forEach((b) => (b.onclick = async () => {
      if (!confirm("Remove this character from the roster?")) return;
      const r = await api(`/api/alts/${encodeURIComponent(b.dataset.rm)}`, { method: "DELETE" });
      toast(r.ok ? "Removed" : r.data.error || "Failed"); draw();
    }));
    box.querySelector("#asf").onsubmit = async (ev) => {
      ev.preventDefault();
      const q = box.querySelector("#aq").value.trim(), res = box.querySelector("#ares"), pv = box.querySelector("#apv");
      pv.innerHTML = ""; if (!q) return;
      res.innerHTML = '<div class="muted">Searching...</div>';
      const r = await api("/api/characters/search?q=" + encodeURIComponent(q));
      if (!r.ok) { res.innerHTML = `<div class="err">${esc(r.data.error || "Search failed.")}</div>`; return; }
      if (!r.data.results.length) { res.innerHTML = '<div class="muted">No Asmodian characters with that name on Israphel.</div>'; return; }
      res.innerHTML = r.data.results.map((c, i) => `<button class="pick" type="button" data-i="${i}">${c.image ? `<img src="${esc(c.image)}" alt="" referrerpolicy="no-referrer" onerror="this.style.visibility='hidden'">` : "<span></span>"}<span><b>${esc(c.name)}</b><br><span class="muted">Level ${esc(c.level)}</span></span></button>`).join("");
      res.querySelectorAll(".pick").forEach((b) => (b.onclick = async () => {
        const c = r.data.results[+b.dataset.i];
        pv.innerHTML = `<div class="muted" style="margin-top:12px">Loading ${esc(c.name)}...</div>`;
        const p = await api("/api/characters/preview?characterId=" + encodeURIComponent(c.characterId));
        if (!p.ok) { pv.innerHTML = `<div class="err">${esc(p.data.error || "Could not load that character.")}</div>`; return; }
        const d = p.data, can = d.inLegion && !d.claimed;
        pv.innerHTML = `<div style="margin-top:14px">${cardHtml(d.card, { big: true })}<div class="verdict ${can ? "" : "bad"}">${can ? '<div class="muted">Add this character to the roster?</div>'
          : !d.inLegion ? `<h2>Not part of ${esc(brand())}</h2><div class="muted">${d.card.legion ? "This character is in " + esc(d.card.legion) + "." : "This character is not in a legion."}</div>`
          : '<h2>Already on the site</h2><div class="muted">This character is already claimed.</div>'}</div>
          ${can ? '<p style="text-align:center"><button class="btn primary" id="aadd" type="button">Add to roster</button></p>' : ""}</div>`;
        const add = pv.querySelector("#aadd");
        if (add) add.onclick = async () => {
          add.disabled = true;
          const x = await api("/api/me/alts", { method: "POST", body: { characterId: c.characterId } });
          if (x.ok && x.data.ok) { toast(`${d.card.name} added to the roster`); draw(); return; }
          toast(x.data.reason === "not_in_legion" ? "Not part of " + brand() : x.data.reason === "already_claimed" ? "Already claimed" : (x.data.error || "Could not add"));
          add.disabled = false;
        };
      }));
    };
  };
  draw();
}
