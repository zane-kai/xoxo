/* Ludra dragon emblems: a round medallion with a snarling dragon head that grows with every clear,
   from stage 1 (first clear) to stage 10 (final form).
   Normal mode is the Sky dragon: a blue disc, a blue and silver face, cool white eyes, rounded cloud mane.
   Hard mode is the Infernal dragon: a red disc, a red face, fiery eyes, sharp flame mane.
   Metal: bronze for stages 1-3, silver for 4-6, gold for 7-10. Effects start at 7.
   xoDragon(mode, tier) returns an SVG string. Used by the profile page, the legion hub and the badge preview. */
(function () {
  var METAL = [   // [light, mid, dark] by stage group
    ['#e8c08e', '#b07a45', '#5a3618'],
    ['#ffffff', '#c9d2de', '#59636f'],
    ['#fff3c4', '#e8b84a', '#7a4a0c']
  ];
  var MODE = {
    normal: {
      disc: [['#2a2f38', '#101317'], ['#1d4f8f', '#081a33'], ['#1d4f9e', '#050f22']],
      face: [['#7b8492', '#2b3038'], ['#4f86c9', '#16325c'], ['#5aa0ef', '#123063']],
      eye: '#d8fbff', glow: '#6fd6ff', mouth: '#0b1f3d', tongue: '#5b8fd6', name: 'Sky'
    },
    hard: {
      disc: [['#2c2626', '#121010'], ['#8c1015', '#2a0406'], ['#8c0d13', '#200204']],
      face: [['#7d6f6c', '#2e2726'], ['#c8262c', '#5a080c'], ['#e3342c', '#6d0a0e']],
      eye: '#fff4c0', glow: '#ff5a2a', mouth: '#3a0406', tongue: '#e0484c', name: 'Infernal'
    }
  };
  var ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
  var mir = function (d, extra) { return '<path d="' + d + '"' + (extra || '') + '/><path d="' + d + '" transform="matrix(-1 0 0 1 100 0)"' + (extra || '') + '/>'; };
  var f = function (n) { return n.toFixed(1); };

  window.xoDragon = function (mode, tier) {
    mode = mode === 'hard' ? 'hard' : 'normal';
    tier = Math.max(1, Math.min(10, tier | 0 || 1));
    var P = MODE[mode], hard = mode === 'hard', grp = tier >= 7 ? 2 : tier >= 4 ? 1 : 0, G = METAL[grp];
    var id = 'xd' + mode.charAt(0) + tier;
    var calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    var anim = function (s) { return calm ? '' : s; };
    var gold = 'url(#' + id + 'g)', face = 'url(#' + id + 'f)';
    var o = '<svg class="xo-dragon ' + mode + ' t' + tier + '" viewBox="-8 -8 116 116" role="img" aria-label="' + P.name + ' Ludra dragon, stage ' + tier + ' of 10">';
    o += '<defs>'
      + '<linearGradient id="' + id + 'g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + G[0] + '"/><stop offset=".5" stop-color="' + G[1] + '"/><stop offset="1" stop-color="' + G[2] + '"/></linearGradient>'
      + '<radialGradient id="' + id + 'd" cx="50%" cy="45%" r="55%"><stop offset="0" stop-color="' + P.disc[grp][0] + '"/><stop offset="1" stop-color="' + P.disc[grp][1] + '"/></radialGradient>'
      + '<linearGradient id="' + id + 'f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + P.face[grp][0] + '"/><stop offset="1" stop-color="' + P.face[grp][1] + '"/></linearGradient>'
      + '<filter id="' + id + 'b" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="1.8"/></filter>'
      + '</defs>';

    // 10: slow light rays and a turning ring of runes behind the medallion
    if (tier >= 10) {
      var rays = '';
      for (var i = 0; i < 24; i++) { var a = i * Math.PI / 12, L = i % 2 ? 56 : 62; rays += '<path d="M50 50L' + f(50 + L * Math.cos(a - .03)) + ' ' + f(50 + L * Math.sin(a - .03)) + 'L' + f(50 + L * Math.cos(a + .03)) + ' ' + f(50 + L * Math.sin(a + .03)) + 'Z"/>'; }
      o += '<g fill="' + P.glow + '" opacity=".45" filter="url(#' + id + 'b)">' + rays + anim('<animateTransform attributeName="transform" type="rotate" from="0 50 50" to="360 50 50" dur="40s" repeatCount="indefinite"/>') + '</g>';
      o += '<circle cx="50" cy="50" r="52" fill="none" stroke="' + G[1] + '" stroke-width="1.4" stroke-dasharray="2 3 7 3">' + anim('<animateTransform attributeName="transform" type="rotate" from="360 50 50" to="0 50 50" dur="26s" repeatCount="indefinite"/>') + '</circle>';
    }
    // 7+: a glow around the ring that breathes
    if (tier >= 7) o += '<circle cx="50" cy="50" r="47" fill="none" stroke="' + P.glow + '" stroke-width="5" filter="url(#' + id + 'b)" opacity=".7">' + anim('<animate attributeName="opacity" values=".35;.9;.35" dur="' + (tier >= 10 ? 2 : 3) + 's" repeatCount="indefinite"/>') + '</circle>';

    // the medallion: an outer ring, a band, and the disc
    o += '<circle cx="50" cy="50" r="46" fill="' + gold + '" stroke="' + G[2] + '" stroke-width="1"/>';
    o += '<circle cx="50" cy="50" r="42.5" fill="' + (tier >= 4 ? '#140d06' : G[2]) + '" stroke="' + G[2] + '" stroke-width=".6"/>';
    if (tier >= 7) {   // gold vine in the band
      var vine = '', leaves = '';
      for (var k = 0; k <= 144; k++) { var th = k / 144 * 2 * Math.PI, r = 44.3 + 1.3 * Math.sin(th * 18); vine += (k ? 'L' : 'M') + f(50 + r * Math.cos(th)) + ' ' + f(50 + r * Math.sin(th)); }
      for (var q = 0; q < 36; q++) { var tq = (q + .25) / 36 * 2 * Math.PI, rq = q % 2 ? 43.4 : 45.3; leaves += '<circle cx="' + f(50 + rq * Math.cos(tq)) + '" cy="' + f(50 + rq * Math.sin(tq)) + '" r=".75"/>'; }
      o += '<path d="' + vine + '" fill="none" stroke="' + gold + '" stroke-width=".7"/><g fill="' + G[0] + '">' + leaves + '</g>';
    } else if (tier >= 4) {   // a row of studs
      var dots = '';
      for (var s = 0; s < 28; s++) { var ts = s / 28 * 2 * Math.PI; dots += '<circle cx="' + f(50 + 44.3 * Math.cos(ts)) + '" cy="' + f(50 + 44.3 * Math.sin(ts)) + '" r=".9"/>'; }
      o += '<g fill="' + G[0] + '">' + dots + '</g>';
    }
    o += '<circle cx="50" cy="50" r="40" fill="url(#' + id + 'd)" stroke="' + gold + '" stroke-width="1.6"/>';
    if (tier >= 7) o += '<circle cx="50" cy="50" r="40" fill="none" stroke="' + P.glow + '" stroke-width="6" opacity=".18"/>';

    // ---- the head, drawn front on. Parts behind the head first (mane, horns), then the face, then what sits on top.
    var poly = function (pts) { return 'M' + pts.map(function (p) { return p[0] + ' ' + p[1]; }).join('L') + 'Z'; };
    var both = function (pts) { return pts.concat(pts.slice(0).reverse().map(function (p) { return [100 - p[0], p[1]]; })); };
    var ink = G[2], line = ' stroke="' + ink + '" stroke-width=".6" stroke-linejoin="round"';
    // the mane: blades fanning out from the cheeks from 6 (Sky: curved, Infernal: jagged flames), bigger from 8
    if (tier >= 6) {
      var big = tier >= 8, mane = hard
        ? 'M33 39L15 29L30 44ZM31 46L10 46L31 51ZM34 53L14 62L36 57ZM38 59L24 74L41 62Z' + (big ? 'M37 32L24 15L34 36ZM31 42L6 35L29 47ZM36 56L16 74L38 60Z' : '')
        : 'M33 39C26 33 20 31 14 31C20 35 25 40 30 44ZM31 46C24 44 17 45 11 48C18 49 25 50 31 51ZM34 53C27 55 21 59 16 65C23 62 30 59 36 57ZM38 59C33 63 29 68 26 74C31 70 36 66 41 62Z' + (big ? 'M37 32C32 26 28 21 25 14C30 19 34 24 38 28ZM36 56C29 61 23 67 19 75C26 70 32 65 38 60Z' : '');
      o += '<g fill="' + gold + '"' + line + '>' + mir(mane) + '</g>';
    }
    // a second pair of horns at 10
    if (tier >= 10) o += '<g fill="' + gold + '"' + line + '>' + mir(hard ? 'M36 34L26 28L28 27L9 19L28 31L26 32L34 38Z' : 'M36 34C28 28 20 23 8 21C18 26 27 31 34 38Z') + '</g>';
    // horns: short from 3, long and ridged from 7
    if (tier >= 3) {
      var long = tier >= 7, horn = hard
        ? (long ? 'M43 28L37 19L39.5 18.5L31 9L34 9.5L24 0L38 13L36 14L43 21L41 22L47 27Z' : 'M43 28L38 21L40 20.5L33 12L43 21L41.5 22L47 27Z')
        : (long ? 'M43 28C38 18 31 9 22 1C29 11 36 20 47 27Z' : 'M43 28C40 22 36 17 31 12C35 18 39 24 47 27Z');
      o += '<g fill="' + gold + '"' + line + '>' + mir(horn) + '</g>';
      if (long && !hard) o += '<g fill="none" stroke="' + ink + '" stroke-width=".6" opacity=".8">' + mir('M40.5 22.6L43.5 21.4M37.5 18L40.2 17M34.3 13.7L36.6 12.9M31 10L33 9.4') + '</g>';
    }
    // the lower jaw: closed until 4, then dropped open in a roar
    var open = tier >= 4;
    if (open) {
      o += '<path d="' + poly([[40, 62], [60, 62], [61, 70], [56, 78], [50, 81], [44, 78], [39, 70]]) + '" fill="' + P.mouth + '"/>';
      if (tier >= 9) o += '<path d="' + poly([[42, 63], [58, 63], [58.5, 70], [55, 76], [50, 78.5], [45, 76], [41.5, 70]]) + '" fill="' + P.glow + '" filter="url(#' + id + 'b)">' + anim('<animate attributeName="opacity" values=".35;.9;.35" dur="1.3s" repeatCount="indefinite"/>') + '</path>';
      o += '<path d="M45.5 77Q50 73.5 54.5 77L52.5 81.5Q50 83.5 47.5 81.5Z" fill="' + P.tongue + '"/>';
    } else {
      o += '<path d="' + poly([[41, 62], [59, 62], [58, 70], [50, 75.5], [42, 70]]) + '" fill="' + face + '" stroke="' + gold + '" stroke-width="1.1" stroke-linejoin="round"/>';
      o += '<path d="M42.8 68.5L50 72L57.2 68.5" fill="none" stroke="' + ink + '" stroke-width="1"/>';
    }
    // the face: a soft shadow on the disc, then the head with its cheek spikes
    var head = poly(both([[50, 25], [42, 27.5], [35, 33], [31, 39], [24, 43], [33, 47], [35, 55], [41, 59], [42.5, 66], [50, 68]]));
    o += '<path d="' + head + '" fill="#000" opacity=".55" transform="translate(0 2.2)" filter="url(#' + id + 'b)"/>';
    o += '<path d="' + head + '" fill="' + face + '" stroke="' + gold + '" stroke-width="1.3" stroke-linejoin="round"/>';
    // light on the forehead ridge, shadow in the cheeks, dark sockets under the brows
    o += '<path d="' + poly([[50, 26.5], [55, 29.5], [50, 45], [45, 29.5]]) + '" fill="#fff" opacity=".16"/>';
    o += '<g fill="#000" opacity=".3">' + mir(poly([[33, 47], [35, 55], [41, 59], [40, 52]])) + '</g>';
    o += '<g fill="#000" opacity=".5">' + mir(poly([[31.5, 42], [47.5, 46.5], [46.5, 52], [37.5, 51.5]])) + '</g>';
    // the snout: a raised plate down the middle with scale lines and flared nostrils
    o += '<path d="' + poly([[46.5, 49], [53.5, 49], [55.5, 64], [50, 66.5], [44.5, 64]]) + '" fill="#fff" opacity=".1" stroke="' + gold + '" stroke-width=".6"/>';
    o += '<path d="M47.2 54H52.8M46.8 58.5H53.2" stroke="' + gold + '" stroke-width=".55" opacity=".7"/>';
    o += '<g fill="none" stroke="' + gold + '" stroke-width="1.1" stroke-linecap="round">' + mir('M45 63.6C43.2 62 44 59.4 46.8 60.4') + '</g>';
    o += '<g fill="none" stroke="' + gold + '" stroke-width=".9" stroke-linecap="round" opacity=".85">' + mir('M33.5 48C35.5 51 36 54 38.8 56.6') + '</g>';
    // the eyes: narrow slits under the brows; dull at 1, lit from 2, flaring from 8
    var eye = 'M36 46.8L46.6 49.2L39.6 51.8Z';
    if (tier >= 2) o += '<g fill="' + P.glow + '" filter="url(#' + id + 'b)">' + mir(eye) + (tier >= 8 ? anim('<animate attributeName="opacity" values=".5;1;.5" dur="1.6s" repeatCount="indefinite"/>') : '') + '</g>';
    o += '<g fill="' + (tier >= 2 ? P.eye : '#77777a') + '">' + mir(eye) + '</g>';
    o += '<g stroke="#000" stroke-width="1" stroke-linecap="round" opacity=".85">' + mir('M41.6 48.2L41.3 50.9') + '</g>';
    // heavy brows that jut out past the head
    o += '<g fill="' + gold + '"' + line + '>' + mir(poly([[28.5, 40.5], [48.5, 45.2], [47.6, 48], [35.5, 46.2]])) + '</g>';
    // fangs over the lip, and the open lower jaw with its own teeth
    if (open) {
      o += '<g fill="#f6eedd" stroke="' + ink + '" stroke-width=".3">' + mir('M41.8 63.8L43.4 74.2L45.6 65.4Z') + mir('M46.4 66L47.5 70.6L48.7 66.5Z') + '</g>';
      o += '<path d="' + poly([[37, 63.5], [39, 71], [44, 79], [50, 84.5], [56, 79], [61, 71], [63, 63.5], [60.4, 64.4], [59.2, 71], [55, 77], [50, 80.4], [45, 77], [40.8, 71], [39.6, 64.4]]) + '" fill="' + face + '" stroke="' + gold + '" stroke-width="1.1" stroke-linejoin="round"/>';
      o += '<g fill="#f6eedd" stroke="' + ink + '" stroke-width=".3">' + mir('M43.6 76.4L44.6 69.6L46.6 77.9Z') + '</g>';
    } else {
      o += '<g fill="#f6eedd" stroke="' + ink + '" stroke-width=".3">' + mir('M42.6 64.4L43.8 70.2L45.4 65.4Z') + '</g>';
    }
    // 5+: whiskers that sweep down and out; 9+: a second pair that sweeps up
    if (tier >= 5) o += '<g fill="none" stroke="' + gold + '" stroke-width="1.3" stroke-linecap="round">' + mir('M41.5 61C32 63 26 71 22 86') + (tier >= 9 ? mir('M34 52C25 49 19 41 15 27') : '') + '</g>';
    // 8+: a blade crest on the forehead and a beard under the jaw
    if (tier >= 8) {
      o += '<path d="' + (hard ? 'M50 37L47 27L48.8 27.4L50 9L51.2 27.4L53 27Z' : 'M50 37C46.5 29 46.8 19 50 9C53.2 19 53.5 29 50 37Z') + '" fill="' + gold + '"' + line + '/>';
      o += '<path d="' + (hard ? 'M44.5 81.5L47 90L50 86L53 90L55.5 81.5L50 85Z' : 'M44.5 81.5C45 87 47 90 50 92C53 90 55 87 55.5 81.5C53 84 47 84 44.5 81.5Z') + '" fill="' + gold + '"' + line + '/>';
    }
    // 9+: embers rising off the medallion
    if (tier >= 9) {
      var em = '';
      for (var e = 0; e < (tier >= 10 ? 10 : 6); e++) {
        var x = 18 + (e * 41 % 64), dur = (1.8 + (e % 4) * .4).toFixed(2), dl = (e * .37).toFixed(2), rr = (.8 + (e % 3) * .45).toFixed(2);
        em += '<circle cx="' + x + '" cy="86" r="' + rr + '" fill="' + (e % 2 ? P.glow : G[0]) + '">' + anim('<animate attributeName="cy" values="88;14" dur="' + dur + 's" begin="-' + dl + 's" repeatCount="indefinite"/><animate attributeName="opacity" values="0;1;0" dur="' + dur + 's" begin="-' + dl + 's" repeatCount="indefinite"/>') + '</circle>';
      }
      o += '<g>' + em + '</g>';
    }
    // the stage on a plate at the bottom
    o += '<path d="M38 94L62 94L59 104L41 104Z" fill="#140d06" stroke="' + gold + '" stroke-width="1.2" stroke-linejoin="round"/>'
      + '<text x="50" y="101.6" text-anchor="middle" font-family="Georgia,serif" font-weight="700" font-size="7.5" fill="' + G[0] + '">' + ROMAN[tier - 1] + '</text>';
    return o + '</svg>';
  };
  window.xoDragonName = function (mode) { return MODE[mode === 'hard' ? 'hard' : 'normal'].name; };
})();
