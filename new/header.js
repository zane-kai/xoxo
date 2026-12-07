/* XO site header: the GAMES drop-down and the Discord SIGN IN button. Shared by every page. */
/* GAMES and CONTENT drop-downs: press the word to open or close its menu.
   A menu also closes when you press a link in it, click anywhere else, press Esc, or open the other menu. */
(function () {
  var top = document.querySelector('.top'), dim = document.querySelector('.menu-dim');
  var all = [];
  document.querySelectorAll('.nav-link[aria-controls]').forEach(function (btn) {
    var menu = document.getElementById(btn.getAttribute('aria-controls'));
    if (!menu) return;
    /* preview: hovering (or tabbing to) a line shows its art on the right */
    var shots = menu.querySelectorAll('.mp'), picks = menu.querySelectorAll('[data-game]');
    var preview = menu.querySelector('.mega-preview');
    function show(i) {
      shots.forEach(function (s, j) { s.classList.toggle('on', j === i); });
      picks.forEach(function (a) {
        var on = +a.dataset.game === i;
        a.classList.toggle('cur', on);
        if (on && preview) preview.href = a.getAttribute('href');   /* clicking the art goes where that line's link goes */
      });
    }
    picks.forEach(function (a) {
      a.addEventListener('pointerenter', function () { show(+a.dataset.game); });
      a.addEventListener('focus', function () { show(+a.dataset.game); });
    });
    /* number each line so they slide in one after another */
    menu.querySelectorAll('.mega-col').forEach(function (col) {
      Array.prototype.forEach.call(col.children, function (el, i) { el.style.setProperty('--i', i); });
    });
    var m = { btn: btn, menu: menu, set: function (open) {
      if (open) { show(0); all.forEach(function (o) { if (o !== m) o.set(false); }); }   /* each time it opens, start on the first line */
      btn.setAttribute('aria-expanded', open); menu.classList.toggle('open', open);
      var any = all.some(function (o) { return o.menu.classList.contains('open'); });
      top.classList.toggle('menu-open', any);   /* header goes solid */
      if (dim) dim.classList.toggle('on', any);  /* page behind darkens */
    } };
    all.push(m);
    btn.addEventListener('click', function () { m.set(btn.getAttribute('aria-expanded') !== 'true'); });
    menu.addEventListener('click', function (e) { if (e.target.closest('a')) m.set(false); });
  });
  document.addEventListener('click', function (e) {
    all.forEach(function (m) { if (!m.menu.contains(e.target) && !m.btn.contains(e.target)) m.set(false); });
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    all.forEach(function (m) { if (m.btn.getAttribute('aria-expanded') === 'true') { m.set(false); m.btn.focus(); } });
  });
})();

/* EVENTS: the legion calendar's upcoming events (from /api/public/events), shared by the
   Games menu's red "live" dot and the home page's Event Schedule, so they are fetched once.
   Officers set a date and start time in Pacific; there is no end time, so an event counts
   as live for 2 hours from its start. window.xoEvents is a promise of
   [{ title, kind (event, siege or raid), game, content, start: Date, live: true/false }], soonest first, finished ones left out,
   or null when the server can't be reached (a plain file preview). */
window.xoEvents = (function () {
  var LIVE_MS = 2 * 3600 * 1000;
  function zoneOffset(ts) {   /* how far Pacific time is from UTC at that moment, daylight saving included */
    var p = {};
    new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' })
      .formatToParts(new Date(ts)).forEach(function (x) { p[x.type] = x.value; });
    return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - Math.floor(ts / 1000) * 1000;
  }
  function pacific(day, time) {   /* "2026-12-12" + "20:00" Pacific -> the real moment */
    var d = day.split('-').map(Number), t = time.split(':').map(Number);
    var base = Date.UTC(d[0], d[1] - 1, d[2], t[0], t[1]), ts = base;
    for (var i = 0; i < 3; i++) ts = base - zoneOffset(ts);
    return new Date(ts);
  }
  var got = fetch('/api/public/events', { credentials: 'same-origin' })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (d) {
      if (!d || !d.events) return null;
      var now = Date.now();
      return d.events.map(function (e) {
        var start = pacific(e.day, e.time);
        return { title: e.title, kind: e.kind || "event", mine: !!e.mine, game: e.game, content: e.content, start: start, live: start.getTime() <= now && now < start.getTime() + LIVE_MS };
      }).filter(function (e) { return e.start.getTime() + LIVE_MS > now; })
        .sort(function (a, b) { return a.start - b.start; });
    })
    .catch(function () { return null; });

  /* Games menu: the red dot next to Aion 2 shows only while one of its events is live */
  got.then(function (list) {
    var live = !!(list && list.some(function (e) { return e.live && e.game === 'Aion 2'; }));
    document.querySelectorAll('#menu-games .mega-col a[data-game="0"]').forEach(function (a) { a.classList.toggle('live', live); });
  });
  return got;
})();

/* SIGN IN: signs in with Discord, then comes back to this page.
   When already signed in, the button shows your Discord picture (ringed in the colour of your role and title) and name,
   and opens a small menu: Sign out, and for officers how many members are waiting for approval.
   (Needs the site's own server; on a plain file preview it just stays "Sign in".) */
(function () {
  var btn = document.querySelector('.signin');
  if (!btn) return;
  var cfg = {}, user = null, menu = null;
  /* the button stays hidden until we know who you are, so signed-in people never see "Sign in" flash first */
  function ready() { btn.classList.add('ready'); }
  setTimeout(ready, 2500);   /* slow server: show it anyway */

  /* a sign-in that failed or was cancelled comes back here with ?signin_err=...: say why under the button */
  var why = { denied: 'Sign-in was cancelled.', state: 'Sign-in expired. Please try again.', token: 'Discord did not accept the sign-in. Please try again.',
              profile: 'Could not read your Discord profile. Please try again.', discord_not_configured: 'Discord sign-in is not set up yet.' };
  var q = new URLSearchParams(location.search), err = q.get('signin_err');
  if (err) {
    q.delete('signin_err');
    history.replaceState(history.state, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash);
    var note = document.createElement('div');
    note.className = 'signin-note'; note.setAttribute('role', 'alert');
    note.textContent = why[err] || 'Sign-in did not work. Please try again.';
    btn.insertAdjacentElement('afterend', note);
    setTimeout(function () { note.classList.add('gone'); }, 6000);
    setTimeout(function () { note.remove(); }, 6600);
  }
  function setMenu(open) {
    if (!menu) return;
    menu.classList.toggle('open', open);
    btn.setAttribute('aria-expanded', open);
  }
  btn.addEventListener('click', function () {
    if (user) { setMenu(!menu.classList.contains('open')); return; }
    var here = location.pathname + location.search;
    /* local testing only: when Discord isn't set up on this PC, use the hub's test sign-in */
    if (!cfg.discordConfigured && cfg.devLogin) {
      location.href = '/auth/dev?name=admin&next=' + encodeURIComponent(here);
      return;
    }
    location.href = '/auth/login?next=' + encodeURIComponent(here);
  });
  fetch('/api/session', { credentials: 'same-origin' })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (d) {
      if (!d) { ready(); return; }
      cfg = d.config || {}; user = d.user;
      if (!user) { ready(); return; }
      var name = user.username || 'Member';
      btn.classList.add('in');
      btn.setAttribute('aria-label', 'Signed in as ' + name + '. Account menu');
      btn.setAttribute('aria-haspopup', 'true'); btn.setAttribute('aria-expanded', 'false');
      btn.textContent = '';
      /* ring colour around the picture comes from their role and title: leader, officer, Top 10, member */
      if (user.rank) btn.classList.add('rank-' + user.rank);

      /* the Discord picture. No picture, or an old one Discord no longer has: Discord's own default avatar.
         If even that can't load, the first letter of the name. */
      var cdn = 'https://cdn.discordapp.com/';
      var def;
      try { def = cdn + 'embed/avatars/' + Number((BigInt(user.discordId) >> BigInt(22)) % BigInt(6)) + '.png'; }
      catch (e) { def = cdn + 'embed/avatars/0.png'; }   /* test accounts have no real Discord id */
      var still = user.avatar ? cdn + 'avatars/' + encodeURIComponent(user.discordId) + '/' + encodeURIComponent(user.avatar) + '.png?size=64' : def;
      var pic = document.createElement('img');
      pic.className = 'me-pic'; pic.alt = ''; pic.src = still;
      pic.addEventListener('error', function () {
        if (pic.src !== def) { pic.src = def; return; }
        var letter = document.createElement('span');
        letter.className = 'me-pic'; letter.textContent = name.charAt(0).toUpperCase();
        pic.replaceWith(letter);
      });
      /* animated Discord pictures (Nitro) play while you hover the button */
      if (user.avatar && user.avatar.indexOf('a_') === 0) {
        var moving = cdn + 'avatars/' + encodeURIComponent(user.discordId) + '/' + encodeURIComponent(user.avatar) + '.gif?size=64';
        btn.addEventListener('pointerenter', function () { if (pic.isConnected && pic.src === still) pic.src = moving; });
        btn.addEventListener('pointerleave', function () { if (pic.isConnected && pic.src === moving) pic.src = still; });
      }
      var label = document.createElement('span');
      label.className = 'me-name';
      label.textContent = name;
      btn.appendChild(pic); btn.appendChild(label);

      /* officers: a red number on the picture when members are waiting for approval */
      var waiting = user.waiting || 0;
      if (waiting) {
        var badge = document.createElement('span');
        badge.className = 'me-badge'; badge.textContent = waiting > 9 ? '9+' : waiting;
        btn.appendChild(badge);
        btn.setAttribute('aria-label', 'Signed in as ' + name + '. ' + waiting + ' waiting for approval. Account menu');
      }

      /* the account menu under the button: just Sign out, plus the approval queue for officers */
      menu = document.createElement('div');
      menu.className = 'me-menu';
      if (waiting) {
        var wait = document.createElement('a'); wait.href = '/aion2#members'; wait.className = 'me-wait';
        wait.textContent = waiting + ' waiting for approval';
        menu.appendChild(wait);
      }
      var prof = document.createElement('a');   // their own profile page, which they design
      prof.className = 'me-prof'; prof.href = '/u/' + encodeURIComponent(user.profile || 'me'); prof.textContent = 'My profile';
      menu.appendChild(prof);
      var out = document.createElement('button'); out.type = 'button'; out.textContent = 'Sign out';
      out.addEventListener('click', function () {
        out.disabled = true;
        fetch('/auth/logout', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: '{}' })
          .then(function () { location.href = location.pathname.indexOf('/aion2') === 0 ? '/aion2' : location.pathname + location.search; })
          .catch(function () { out.disabled = false; });
      });
      menu.appendChild(out);
      btn.insertAdjacentElement('afterend', menu);
      ready();
      document.addEventListener('click', function (e) { if (!menu.contains(e.target) && !btn.contains(e.target)) setMenu(false); });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && menu.classList.contains('open')) { setMenu(false); btn.focus(); } });
    })
    .catch(function () { ready(); /* no server (plain preview): keep "Sign in" */ });
})();
