(() => {
'use strict';
const C = window.XOXO, S = C.slides, GAMES = S.filter((s) => !s.board);
if (C.bottomBar === false) document.documentElement.classList.add('nobar');
const $ = (q, r = document) => r.querySelector(q), $$ = (q, r = document) => [...r.querySelectorAll(q)];
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pad = (n) => String(n).padStart(2, '0');
const mem = (() => { let d = {}; try { d = JSON.parse(localStorage.getItem('xoxo.club') || '{}') || {}; } catch { d = {}; } return { get: (k, f) => (k in d ? d[k] : f), set: (k, v) => { d[k] = v; try { localStorage.setItem('xoxo.club', JSON.stringify(d)); } catch { /* private window */ } } }; })();
const flip = (k) => { const v = !mem.get(k, false); mem.set(k, v); return v; };
let toastT;
const toast = (t) => { const n = $('#toast'); n.textContent = t; n.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => n.classList.remove('on'), 2600); };
const join = () => C.invite ? window.open(C.invite, '_blank', 'noopener') : toast('The Discord invite is coming soon.');

const I = {
  play: '<svg viewBox="0 0 10 12" aria-hidden="true"><path d="M0 0 10 6 0 12Z"/></svg>',
  check: '<svg class="line" viewBox="0 0 12 10" aria-hidden="true"><path d="M.6 5.5 4 9.2 11.4.6"/></svg>',
  heart: '<svg viewBox="0 0 26 24" stroke-width="1.5" aria-hidden="true"><path d="M13 22.5C6 16.5 1 12.500 1 7.500 1 3.800 3.800 1 7.200 1 9.800 1 12 2.600 13 5 14 2.600 16.200 1 18.800 1 22.200 1 25 3.800 25 7.500 25 12.500 20 16.500 13 22.500Z"/></svg>',
  arrow: '<svg class="line" viewBox="0 0 31 14" aria-hidden="true"><path d="M0 7h30M23.5.5 30 7l-6.5 6.5"/></svg>',
  left: '<svg class="line" viewBox="0 0 8 14" aria-hidden="true"><path d="M7 1 1 7l6 6"/></svg>',
  right: '<svg class="line" viewBox="0 0 8 14" aria-hidden="true"><path d="m1 1 6 6-6 6"/></svg>',
  star: '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M5 .2 6.200 3.700 9.900 3.800 6.900 6 8 9.600 5 7.500 2 9.600 3.100 6 .1 3.800 3.800 3.700Z"/></svg>',
  pen: '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M8.600.6 11.400 3.400 4 10.800.4 11.600 1.200 8Z"/></svg>',
  house: '<svg viewBox="0 0 30 26" aria-hidden="true"><path d="M15 0 30 13.2 28.2 15.2 15 3.8 1.8 15.2 0 13.2ZM21.5 1.5h4v6.2l-4-3.5ZM15 6.2 25.5 15.2V26h-7.7v-7.5h-5.600V26H4.500V15.2Z"/></svg>'
};
const art = (s) => s.board ? 'assets/board.webp' : 'assets/' + s.art;
const thumb = (s, cls = '') => s.board ? `<span class="pic ${cls}" style="background-image:url(assets/board.webp)"></span>` : `<span class="pic obj ${cls}" style="background-image:url(assets/${s.col || s.art})"></span>`;
const credit = '<p class="credit"><b>by:</b>zane</p>';


/* ---------- the whiteboard on the first slide ---------- */
const DOOD = {
  sparkle: '<path class="f" d="M50 2C54 38 62 46 98 50 62 54 54 62 50 98 46 62 38 54 2 50 38 46 46 38 50 2Z"/>',
  heart: '<path d="M50 88C22 66 8 48 13 30 18 13 41 12 50 32 58 12 82 13 87 30 92 48 78 66 50 88ZM49 86l-5 8"/>',
  flower: '<g transform="translate(50 50)">' + [0, 72, 144, 216, 288].map((a) => `<ellipse rx="13" ry="22" transform="rotate(${a}) translate(0 -24)"/>`).join('') + '<circle r="8"/></g>',
  crown: '<path d="M10 74 16 28 34 52 50 18 66 52 84 28 90 74ZM12 88h76"/><circle class="f" cx="50" cy="14" r="4"/>',
  pad: '<path d="M24 34h52c13 0 19 11 21 26s-4 24-12 24c-9 0-12-10-19-15H34c-7 5-10 15-19 15-8 0-14-9-12-24s8-26 21-26Z"/><path d="M22 50h14M29 43v14"/><circle class="f" cx="68" cy="47" r="4"/><circle class="f" cx="77" cy="56" r="4"/>',
  girl: '<circle cx="50" cy="28" r="17"/><path d="M36 18c-10-8-4-20 6-14M64 18c10-8 4-20-6-14"/><circle class="f" cx="44" cy="27" r="2.5"/><circle class="f" cx="56" cy="27" r="2.5"/><path d="M44 35q6 5 12 0M50 45 30 100h40ZM38 64 18 52M62 64l20-14M42 100l-4 30M58 100l4 30"/>',
  arrow: '<path d="M8 72C28 30 58 18 90 28M74 14l16 14-14 16"/>',
  line: '<path d="M2 50C30 42 62 56 98 46"/>',
  sword: '<path d="M14 86 70 30M64 24l12 12M60 20l20 20M76 24l10-10M10 80l10 10"/>',
  star: '<path d="M50 6 61 38H95L67 58 78 92 50 71 22 92 33 58 5 38H39Z"/>',
  loop: '<path d="M10 50C10 20 90 14 92 46S20 84 14 54 60 14 84 30"/>'
};
const BOXES = { girl: '0 0 100 140', line: '0 40 100 20', loop: '0 0 100 80' };
const FONTS = ['pm', 'cv', 'gh', 'kl', 'rb'];
const noteHTML = (n, cls = '') => `<p class="nt f-${n.f} c-${n.c}${n.box ? ' box' : ''}${n.hollow ? ' hollow' : ''}${cls}" style="left:${n.x}%;top:${n.y}%;--s:${n.s};--r:${n.r || 0}deg">${esc(n.t).replace(/\n/g, '<br>')}</p>`;
const mine = () => mem.get('board.mine', []).slice(-C.board.spots.length);
const myNote = (m, k) => ({ t: m, ...C.board.spots[k], s: 3, f: FONTS[(m.length + k) % FONTS.length], c: k % 2 ? 'r' : 'k', r: [-4, 3, -2][k % 3] });
const boardHTML = () => {
  const B = C.board;
  return `<div class="wb" aria-hidden="true"><div class="board">
    <div class="frame"><i></i><i></i><i></i><i></i><div class="surface">
      <svg width="0" height="0" style="position:absolute"><filter id="mk" x="-2%" y="-2%" width="104%" height="104%"><feTurbulence type="fractalNoise" baseFrequency=".03 .5" numOctaves="2" seed="4" result="n"/><feColorMatrix in="n" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -1.5 1.62" result="a"/><feComposite in="SourceGraphic" in2="a" operator="in" result="s"/><feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves="1" seed="9" result="g"/><feDisplacementMap in="s" in2="g" scale="1.8" xChannelSelector="R" yChannelSelector="G"/></filter></svg>
      <div class="ink">${B.notes.map((n) => noteHTML(n)).join('')}
      ${B.doodles.map((d) => `<svg class="dd c-${d.c}" viewBox="${BOXES[d.d] || '0 0 100 100'}" style="left:${d.x}%;top:${d.y}%;width:${d.w}%;--r:${d.r || 0}deg">${DOOD[d.d] || ''}</svg>`).join('')}
      ${mine().map((m, k) => noteHTML(myNote(m, k), ' you')).join('')}</div>
      <div class="sheen"></div></div></div>
    <div class="side"></div><div class="tray"></div>
    <svg class="pens" viewBox="0 0 400 40"><defs><linearGradient id="pb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5a5a5a"/><stop offset=".3" stop-color="#151515"/><stop offset=".75" stop-color="#050505"/><stop offset="1" stop-color="#2a2a2a"/></linearGradient><linearGradient id="pr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d7737a"/><stop offset=".35" stop-color="#a8343c"/><stop offset="1" stop-color="#4f171b"/></linearGradient><linearGradient id="er" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3b3b3b"/><stop offset=".5" stop-color="#0c0c0c"/><stop offset="1" stop-color="#1e1e1e"/></linearGradient></defs>
      <g transform="translate(10 18)"><rect width="104" height="16" rx="8" fill="url(#pb)"/><rect x="78" width="30" height="16" rx="7" fill="url(#pr)"/><rect x="6" y="3" width="64" height="2.500" rx="1.200" fill="#fff" opacity=".35"/></g>
      <g transform="translate(126 22) rotate(-3)"><rect width="104" height="15" rx="7.500" fill="url(#pb)"/><rect x="-4" width="28" height="15" rx="7" fill="url(#pb)"/><rect x="24" y="0" width="3" height="15" fill="#a8343c"/><rect x="10" y="3" width="70" height="2.300" rx="1.100" fill="#fff" opacity=".3"/></g>
      <g transform="translate(262 6)"><rect width="104" height="30" rx="5" fill="url(#er)"/><rect y="22" width="104" height="8" rx="3" fill="#d9d9d9"/><rect x="8" y="5" width="70" height="3" rx="1.500" fill="#fff" opacity=".3"/></g></svg>
  </div></div>`;
};

/* ---------- big art behind the page ---------- */
const stage = $('#stage');
let shown = null, dir = 1;
const layer = (key, html) => {
  if (shown === key) return; shown = key;
  const old = [...stage.children], n = document.createElement('div');
  n.className = 'layer' + (dir < 0 ? ' back' : ''); n.innerHTML = html; stage.append(n);
  void n.offsetWidth; n.classList.add('in');
  old.forEach((o) => { o.style.transition = ''; o.style.transform = ''; o.classList.toggle('back', dir < 0); o.classList.add('out'); setTimeout(() => o.remove(), 650); });
};
const tiltHTML = (s) => `<img class="hero ribbon" src="assets/ribbon.webp" alt="" decoding="async"><div class="hero tiltwrap"><div class="tiltin">${[4, 3, 2, 1].map((k) => `<img class="tside" style="--k:${k}" src="assets/${s.tilt}" alt="">`).join('')}<img class="tfront" src="${art(s)}" alt=""></div></div>`;
const showArt = (s) => layer(s.id, s.board ? '<img class="hero ribbon" src="assets/ribbon.webp" alt="">' + boardHTML() : s.tilt ? tiltHTML(s) : `<img class="hero obj" style="--dx:${s.shift || 0}" src="${art(s)}" alt=""><img class="hero ribbon" src="assets/ribbon.webp" alt="">`);
const onlyRibbon = () => layer('ribbon', '<img class="hero ribbon" src="assets/ribbon.webp" alt="">');

/* ---------- live numbers in the strip ---------- */
let members = Number.isFinite(C.members) ? C.members : null;
const num = (n) => Number.isFinite(n) ? n.toLocaleString('en-US') : '&mdash;';
const stat = (label, val, attrs = '') => `<div class="stat"><h2>${esc(label)}</h2><b ${attrs}>${val}</b></div>`;
const since = Date.parse(C.together || '') || Date.now();
const clock = () => { const t = Math.max(0, Math.floor((Date.now() - since) / 1000)); return `${Math.floor(t / 3600).toLocaleString('en-US')}<small>h</small> ${pad(Math.floor(t / 60) % 60)}<small>m</small> ${pad(t % 60)}<small>s</small>`; };
const etToday = () => { const [y, m, d] = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()).split('-').map(Number); return Date.UTC(y, m - 1, d); };
const daysSince = (iso) => { const [y, m, d] = iso.split('-').map(Number); return Math.round((etToday() - Date.UTC(y, m - 1, d)) / 864e5); };
setInterval(() => {
  const k = $('#view .clock'); if (k) k.innerHTML = clock();
  const dd = $('#view .days'); if (dd) dd.innerHTML = num(daysSince(dd.dataset.launch));
}, 1000);
const code = (C.invite || '').split('/').filter(Boolean).pop();
if (code) fetch(`https://discord.com/api/v10/invites/${encodeURIComponent(code)}?with_counts=true`).then((r) => r.ok ? r.json() : Promise.reject()).then((d) => { if (Number.isFinite(d.approximate_member_count)) { members = d.approximate_member_count; const m = $('#view .members'); if (m) m.innerHTML = num(members); } }).catch(() => { /* keep the typed number */ });

/* ---------- home ---------- */
let cur = Math.max(0, S.findIndex((s) => s.id === new URLSearchParams(location.search).get('game')));
const stars = (s) => { const v = mem.get('stars.' + s.id, 5); return `<span class="stars" role="group" aria-label="Rate the hype">${[1, 2, 3, 4, 5].map((k) => `<button type="button" data-star="${k}" class="${k <= v ? 'on' : ''}" aria-label="${k} of 5" aria-pressed="${k === v}">${I.star}</button>`).join('')}</span>`; };
const home = () => {
  const s = S[cur], nx = S[(cur + 1) % S.length];
  showArt(s);
  const two = s.name.includes('\n');
  $('#view').innerHTML = `
  <section class="title swap" aria-label="Featured">
    <div class="dots">${S.map((x, i) => `<button type="button" data-go="${i}" class="${i === cur ? 'on' : ''}" aria-label="${esc(x.short)}" ${i === cur ? 'aria-current="true"' : ''}></button>`).join('')}</div>
    <div class="rank"><b>#${cur + 1}</b><span>${esc(s.kind)}</span>${stars(s)}</div>
    <h1 class="${two ? 'two' : ''}">${s.name.split('\n').map((l) => `<span><i>${esc(l)}</i></span>`).join('')}</h1>
    ${s.tag ? `<p class="tag">${esc(s.tag)}</p>` : ''}
    <div class="acts">
      <button class="play" type="button">${I.play}${s.link ? 'PLAY' : 'JOIN'}</button>
      ${s.board ? `<button class="list pen" type="button" aria-expanded="false">${I.pen}WRITE ONE</button>` : `<button class="list" type="button" aria-pressed="${mem.get('list.' + s.id, false)}">${I.check}MY LIST</button>`}
      <button class="love" type="button" aria-label="Like ${esc(s.short)}" aria-pressed="${mem.get('love.' + s.id, false)}">${I.heart}</button>
    </div>
    ${s.board ? '<form class="write" hidden><input name="t" maxlength="28" autocomplete="off" placeholder="Your goal, in marker" aria-label="Your goal"><button type="submit">ADD</button><small>Only you can see yours for now.</small></form>' : ''}
  </section>
  <div class="count"><b>${pad(cur + 1)}</b><em aria-hidden="true"></em><small><span class="sr">of </span>${pad(S.length)}</small></div>
  ${credit}
  <section class="strip home" aria-label="${esc(s.short)}">
    <div class="ep glass"><button class="go" type="button" aria-label="See the games">${I.play}</button></div>
    <div class="txt about"><p>${esc(s.plan)}</p><a class="more" href="${s.link ? esc(s.link) : s.board ? '#games' : '#events'}" ${s.link ? 'target="_blank" rel="noopener"' : ''} aria-label="${s.link ? 'Open the XOXO legion hub' : 'See events'}">${I.arrow}</a></div>
    <div class="txt cast stats">${s.board ? stat('Community Members:', num(members), 'class="members"') + stat('Hours Played Together:', clock(), 'class="clock"')
      : stat(`${s.game} Players:`, num(s.players)) + (s.launch ? stat('Days Since Launch:', num(daysSince(s.launch)), `class="days" data-launch="${esc(s.launch)}"`) : stat('Launch:', esc(s.soon)))}
      <div class="arrows"><button class="prev" type="button" aria-label="Previous game">${I.left}</button><button class="next" type="button" aria-label="Next game">${I.right}</button></div></div>
    <button class="watch" type="button"><i class="plus" aria-hidden="true"></i><span class="v">Join the Discord</span></button>
    <div class="season">${thumb(nx)}<button class="go" type="button" aria-label="Next: ${esc(nx.short)}">${I.right}</button><p class="cap">Up next</p></div>
    <button class="nexts" type="button"><span>NEXT GAME</span></button>
  </section>`;
  const v = $('#view'), on = (q, f) => $(q, v).addEventListener('click', f);
  $$('[data-go]', v).forEach((b) => b.addEventListener('click', () => go(+b.dataset.go, +b.dataset.go < cur ? -1 : 1)));
  $$('[data-star]', v).forEach((b) => b.addEventListener('click', () => { const st = +b.dataset.star; mem.set('stars.' + s.id, st); $$('[data-star]', v).forEach((x) => { x.classList.toggle('on', +x.dataset.star <= st); x.setAttribute('aria-pressed', +x.dataset.star === st); }); }));
  const tog = (q, k, yes, no) => on(q, (e) => { const b = e.currentTarget, x = flip(k + s.id); b.setAttribute('aria-pressed', x); toast(x ? yes : no); });
  if (s.board) {
    const f = $('.write', v), inp = $('input', f), pen = $('.pen', v);
    pen.addEventListener('click', () => { f.hidden = !f.hidden; pen.setAttribute('aria-expanded', !f.hidden); if (!f.hidden) inp.focus(); });
    f.addEventListener('submit', (e) => { e.preventDefault(); const t = inp.value.replace(/\s+/g, ' ').trim(); if (!t) return; const all = [...mine(), t].slice(-C.board.spots.length); mem.set('board.mine', all); const ink = $('#stage .layer:last-child .ink'); if (ink) { $$('.you', ink).forEach((x) => x.remove()); ink.insertAdjacentHTML('beforeend', all.map((m, k) => noteHTML(myNote(m, k), ' you' + (k === all.length - 1 ? ' fresh' : ''))).join('')); } inp.value = ''; toast('On the board.'); });
  } else tog('.list', 'list.', `${s.short} is on your list.`, `${s.short} is off your list.`);
  tog('.love', 'love.', 'XOXO', 'Ouch.');
  on('.play', () => s.link ? window.open(s.link, '_blank', 'noopener') : join());
  on('.ep .go', () => { location.hash = 'games'; });
  on('.prev', () => go(cur - 1, -1)); on('.next', () => go(cur + 1)); on('.season .go', () => go(cur + 1)); on('.nexts', () => go(cur + 1)); on('.watch', join);
};
const go = (i, d = 1) => { dir = d; cur = (i + S.length) % S.length; home(); dir = 1; };

/* ---------- games ---------- */
const games = () => {
  onlyRibbon();
  $('#view').innerHTML = `<section class="cols" aria-label="Games">${GAMES.map((s, i) => `
    <article class="col ${i === 0 ? 'on' : ''}" data-i="${S.indexOf(s)}">
      <img src="${s.col ? 'assets/' + s.col : art(s)}" alt="" loading="lazy">
      <button class="open" type="button" aria-label="Open ${esc(s.short)}"></button>
      <div class="foot"><div class="info"><h2>${esc(s.name.replace('\n', ' '))}</h2></div><span class="side">${esc(s.short)}</span></div>
    </article>`).join('')}</section>${credit}`;
  const cols = $$('.col');
  cols.forEach((c) => {
    const pick = () => cols.forEach((x) => x.classList.toggle('on', x === c));
    c.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') pick(); }); $('.open', c).addEventListener('focus', pick);
    $('.open', c).addEventListener('click', () => { cur = +c.dataset.i; location.hash = 'home'; });
  });
};

/* ---------- events ---------- */
const events = () => {
  showArt(S[cur]);   // Events keeps whatever art you were looking at
  $('#view').innerHTML = `<section class="sheet right"><h1><span><i>EVENTS</i></span></h1>
    <ul class="rows">${C.events.map((e, i) => `<li><span class="num">${pad(i + 1)}</span><div><h2>${esc(e.name)}</h2>${e.game ? `<p>${esc(e.game)}</p>` : ''}</div><span class="when">${esc(e.when)}</span><button class="rsvp" type="button" data-e="${esc(e.name)}" aria-pressed="${mem.get('ev.' + e.name, false)}">${I.check}<span>I’M IN</span></button></li>`).join('')}</ul></section>${credit}${shelfStrip('Next up:', `${C.events[0].name}${C.events[0].game ? ', ' + C.events[0].game : ''}.`, 'How it works:', 'Times get posted here and in the Discord.')}`;
  $$('.rsvp').forEach((b) => b.addEventListener('click', () => { const x = flip('ev.' + b.dataset.e); b.setAttribute('aria-pressed', x); toast(x ? 'See you there.' : 'Maybe next time.'); }));
  wireStrip();
};

/* ---------- manga ---------- */
const manga = () => {
  onlyRibbon();
  const K = C.manga, i = Math.min(mem.get('book', 2), K.items.length - 1), b = K.items[i];
  const hs = [92, 84, 97, 88, 80, 94, 86, 90], ws = [1.1, .9, 1, 1.2, .85, 1, 1.1, .9], tone = ['#0d0d0d', '#f2f2f2', '#8c3a40', '#262626', '#bdbdbd', '#111', '#5a5a5a', '#e4e4e4'];
  const no = (k) => String(k + 1).padStart(3, '0');
  $('#view').innerHTML = `<section class="title manga swap"><h1><span><i>MANGA</i></span></h1><div class="card"><h2>Coming Soon</h2></div></section>
  <section class="shelf" aria-label="Shelf">${K.items.map((m, k) => `<button type="button" data-b="${k}" class="${k === i ? 'on' : ''}" aria-pressed="${k === i}" aria-label="Book ${no(k)}" style="--h:${hs[k % 8]}%;--w:${ws[k % 8]};--c:${tone[k % 8]};--t:${['#f2f2f2', '#e4e4e4', '#bdbdbd'].includes(tone[k % 8]) ? '#111' : '#fff'}"><span class="sp">${no(k)}</span><i></i></button>`).join('')}</section>${credit}
  ${shelfStrip('Name:', 'Coming soon', 'By:', 'Coming soon', 'NEXT BOOK', 'Want to read')}`;
  const set = (k) => { mem.set('book', (k + K.items.length) % K.items.length); manga(); };
  $$('[data-b]').forEach((x) => x.addEventListener('click', () => { set(+x.dataset.b); $(`[data-b="${x.dataset.b}"]`).focus({ preventScroll: true }); }));
  wireStrip(() => set(i + 1), () => { const x = flip('want.' + no(i)); toast(x ? `${no(i)} is on your list.` : `${no(i)} is off your list.`); manga(); }, mem.get('want.' + no(i), false));
};

/* a plain bottom strip for the inner pages */
const shelfStrip = (h1, t1, h2, t2, nextText = 'GAMES', watch = 'Join the Discord') => `<section class="strip three"><div class="txt"><h2>${esc(h1)}</h2><p>${esc(t1)}</p></div><div class="txt cast"><h2>${esc(h2)}</h2><p>${esc(t2)}</p></div><button class="watch" type="button"><i class="plus" aria-hidden="true"></i><span class="v">${esc(watch)}</span></button><button class="nexts" type="button"><span>${esc(nextText)}</span></button></section>`;
const wireStrip = (nx, wt, pressed) => { $('.nexts').addEventListener('click', nx || (() => { location.hash = 'games'; })); const w = $('.watch'); if (wt) w.setAttribute('aria-pressed', pressed); w.addEventListener('click', wt || join); };

/* ---------- routes ---------- */
const VIEWS = { games, events, manga, home };
const NAV = [['games', 'Games'], ['events', 'Events'], ['manga', 'Manga'], ['home', 'Home']];
$('#nav').innerHTML = NAV.map(([id, t]) => `<a href="#${id}" data-n="${id}">${t}</a>`).join('') + `<a class="house" href="#home" aria-label="Home page">${I.house}</a>`;
const route = () => {
  const id = VIEWS[location.hash.slice(1)] ? location.hash.slice(1) : 'home';
  document.body.dataset.view = id;
  $$('#nav [data-n]').forEach((a) => { const on = a.dataset.n === id; a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  document.title = id === 'home' ? 'XOXO' : 'XOXO ' + id[0].toUpperCase() + id.slice(1);
  scrollTo(0, 0); VIEWS[id]();
};
addEventListener('hashchange', route);
addEventListener('keydown', (e) => { if (document.body.dataset.view !== 'home' || e.target.closest('input,textarea') || e.altKey || e.ctrlKey || e.metaKey) return; if (e.key === 'ArrowRight') go(cur + 1); if (e.key === 'ArrowLeft') go(cur - 1, -1); });
/* one smooth loop eases the art toward the mouse (and the pull) every frame */
const aim = { mx: 0, my: 0, dg: 0 }, now = { mx: 0, my: 0, dg: 0 };
let spinning = false, last = 0;
const paint = () => { stage.style.setProperty('--mx', now.mx.toFixed(4)); stage.style.setProperty('--my', now.my.toFixed(4)); stage.style.setProperty('--dg', now.dg.toFixed(3)); };
const step = (t) => {
  const dt = Math.min(64, t - (last || t)); last = t;
  const k = 1 - Math.exp(-dt / 140), kd = 1 - Math.exp(-dt / 45);
  let moving = false;
  for (const key of ['mx', 'my', 'dg']) { const d = aim[key] - now[key]; now[key] += d * (key === 'dg' ? kd : k); if (Math.abs(d) > (key === 'dg' ? .01 : .0004)) moving = true; else now[key] = aim[key]; }
  paint();
  if (moving) requestAnimationFrame(step); else { spinning = false; last = 0; }
};
const spin = () => { if (!spinning) { spinning = true; requestAnimationFrame(step); } };

/* grab the home page and pull it left or right, with a mouse or a finger */
const page = $('#page');
let drag = null;
const pull = (dx) => {
  const L = stage.lastElementChild, t = $('#view .title'), live = dx !== 0;
  if (L) { L.style.transition = live ? 'none' : ''; L.style.transform = live ? `translateX(${(dx * .5).toFixed(1)}px)` : ''; }
  aim.dg = dx / innerWidth * 46; spin();
  stage.classList.toggle('pulling', live);
  if (t) { t.style.transition = live ? 'none' : 'transform .45s cubic-bezier(.2,.8,.2,1),opacity .45s'; t.style.transform = live ? `translateX(${(dx * .22).toFixed(1)}px)` : ''; t.style.opacity = live ? (1 - Math.min(.7, Math.abs(dx) / innerWidth * 1.6)).toFixed(2) : ''; }
};
page.addEventListener('pointerdown', (e) => {
  if (document.body.dataset.view !== 'home' || e.button !== 0 || e.target.closest('button,a,input,form,#nav')) return;
  drag = { x: e.clientX, y: e.clientY, id: e.pointerId, dx: 0, on: false };
});
addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (!drag.on) {
    if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
    if (Math.abs(dy) > Math.abs(dx)) { drag = null; return; }
    drag.on = true; document.body.classList.add('grabbing');
    try { page.setPointerCapture(e.pointerId); } catch { /* fine */ }
  }
  drag.dx = dx; pull(dx);
});
const letGo = (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  const d = drag; drag = null; document.body.classList.remove('grabbing');
  if (!d.on) return;
  if (Math.abs(d.dx) > Math.min(innerWidth, 1000) * .1) { aim.dg = now.dg = 0; paint(); stage.classList.remove('pulling'); go(cur + (d.dx < 0 ? 1 : -1), d.dx < 0 ? 1 : -1); } else pull(0);
};
addEventListener('pointerup', letGo); addEventListener('pointercancel', letGo);
/* the logo, Home and the house always go back to the first slide */
$$('.logo,#nav [data-n=home],#nav .house').forEach((a) => a.addEventListener('click', (e) => { if (document.body.dataset.view === 'home') { e.preventDefault(); if (cur !== 0) go(0, -1); } else cur = 0; }));
/* the art leans a little with the mouse */
if (!matchMedia('(prefers-reduced-motion:reduce)').matches) addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse') return; aim.mx = e.clientX / innerWidth - .5; aim.my = e.clientY / innerHeight - .5; spin(); }, { passive: true });
/* decode every picture up front, in the background, so a slide never waits on it */
const warm = [...new Set(S.flatMap((s) => [s.art && art(s), s.tilt && 'assets/' + s.tilt, s.col && 'assets/' + s.col]).concat('assets/ribbon.webp', 'assets/board.webp').filter(Boolean))];
const decode = (i) => { if (i >= warm.length) return; const im = new Image(); im.decoding = 'async'; im.src = warm[i]; (im.decode ? im.decode() : Promise.resolve()).catch(() => {}).then(() => setTimeout(() => decode(i + 1), 0)); };
(window.requestIdleCallback || ((f) => setTimeout(f, 200)))(() => decode(0));
route();
})();
