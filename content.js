/* Everything you would want to reword or change lives in this file. */
window.XOXO = {
  invite: '',      // Discord invite link
  serverId: '',    // Discord server ID (turn on Server Settings, Widget) for the live member list
  bottomBar: true,  // the dark bar along the bottom of every page. Change to false to hide it.
  members: 10,     // Community Members. Read live from the invite link once it is set; until then this number shows.
  together: '2026-12-04T00:00:00-05:00', // Hours Played Together counts up from this moment (Eastern). Set it to the day XOXO started.
  // Each game: players = how many of us play it (null shows a dash), launch = release date (days count rolls over at midnight Eastern),
  // soon = shown instead when the game is not out yet.

  slides: [
    { id: 'xoxo', name: 'GG', short: 'XOXO', kind: 'community', board: true,
      plan: 'XOXO is a Discord for people who play together. Pick a game, find your people, stay for the bad jokes.' },
    { id: 'aion2', name: 'AION 2', short: 'AION 2', kind: 'MMORPG', tag: 'TWICE', art: 'art-aion3.webp', tilt: 'art-aion3-side.webp', col: 'art-aion3-col.webp',
      plan: 'We play as the TWICE legion. Sieges, dungeons and a roster that knows your gear score better than you do.',
      game: 'Aion 2', players: 210, launch: '2026-10-05',
      link: 'https://twice-legion-hub.onrender.com' },
    { id: 'warcraft', name: 'WORLD OF\nWARCRAFT', short: 'WARCRAFT', kind: 'MMORPG', tag: 'Forever', art: 'art-wow.webp', tilt: 'art-wow-side.webp', col: 'art-wow-col.webp',
      plan: 'Keys on weeknights, raids when the calendar behaves. Alts welcome, repairs on you.',
      game: 'World of Warcraft', players: null, launch: '2004-11-23' },
    { id: 'overwatch', name: 'OVERWATCH', short: 'OVERWATCH', kind: 'hero shooter', tag: 'Group up, please', art: 'art-ow3.webp', tilt: 'art-ow3-side.webp', col: 'art-ow3-col.webp',
      plan: 'Stacks for ranked, quick play for warming up, and somebody always calling for heals.',
      game: 'Overwatch', players: null, launch: '2016-05-24' },
    { id: 'minecraft', name: 'MINECRAFT', short: 'MINECRAFT', kind: 'sandbox', tag: 'Cobblemon', art: 'art-mc2.webp', tilt: 'art-mc2-side.webp', col: 'art-mc2-col.webp',
      plan: 'A slow server for building, caving and wandering off. Nobody asks what you did with the diamonds.',
      game: 'Minecraft', players: null, launch: '2011-11-18' },
    { id: 'chrono', name: 'CHRONO\nODYSSEY', short: 'CHRONO', kind: 'MMORPG', tag: 'Coming soon, Q2 2027', art: 'art-chrono3.webp', tilt: 'art-chrono3-side.webp', col: 'art-chrono2-col.webp',
      plan: 'Not out yet. We are putting a group together before launch so nobody has to start alone.',
      game: 'Chrono Odyssey', players: null, soon: 'Q2 2027' },
    { id: 'guildwars', name: 'GUILD\nWARS 3', short: 'GUILD WARS 3', kind: 'MMORPG', tag: 'Coming soon, Q3 2027', art: 'art-gw4.webp', tilt: 'art-gw4-side.webp', col: 'art-gw3-col.webp',
      plan: 'Not out yet. Say you are in and we will plan launch week together.',
      game: 'Guild Wars 3', players: null, soon: 'Q3 2027' }
  ],

  // The whiteboard on the first slide. x and y are % from the board's top left, s is the size,
  // r is the tilt in degrees. f is the handwriting: pm marker caps, cv, gh, kl, rb, rs, jp (Japanese).
  // c is the ink: k black, r red, g a faint old smudge that was wiped off.
  board: {
    notes: [
      { t: '夢', x: 41, y: 21, s: 25, f: 'jp', c: 'r', r: -3 },
      { t: '= dream', x: 62, y: 61, s: 2.6, f: 'cv', c: 'k', r: -8 },
      { t: '目標', x: 68, y: 6, s: 4.4, f: 'jp', c: 'r', r: -2, box: 1 },
      { t: '1. clear hard mode\n2. 100 days on the server\n3. learn to heal (for real)', x: 68, y: 20, s: 2.5, f: 'kl', c: 'k', r: -2 },
      { t: 'がんばる!', x: 85, y: 3, s: 2.3, f: 'jp2', c: 'k', r: 9 },
      { t: 'Legion rank #1!!', x: 4, y: 5, s: 3.3, f: 'pm', c: 'k', r: -5 },
      { t: 'by M', x: 27, y: 12, s: 1.9, f: 'cv', c: 'k', r: 6 },
      { t: 'Diamond by\nsummer!!', x: 5, y: 19, s: 4.3, f: 'cv', c: 'r', r: -7 },
      { t: '最強', x: 5, y: 43, s: 6.2, f: 'jp', c: 'k', r: -4 },
      { t: 'Kai', x: 9, y: 56, s: 2.2, f: 'cv', c: 'k', r: -4 },
      { t: 'beat the dragon\nwith the squad', x: 4, y: 64, s: 2.5, f: 'kl', c: 'k', r: 3 },
      { t: 'GG EZ (jk)', x: 5, y: 81, s: 2.1, f: 'rs', c: 'r', r: -6 },
      { t: 'no feeding pls', x: 22, y: 88, s: 3.5, f: 'rb', c: 'k', r: 2 },
      { t: 'time a +15 key', x: 31, y: 5, s: 3.1, f: 'pm', c: 'k', r: -2 },
      { t: 'Plat by June', x: 33, y: 14, s: 3.4, f: 'gh', c: 'r', r: 4 },
      { t: 'R ♡', x: 55, y: 14, s: 2, f: 'cv', c: 'k', r: 8 },
      { t: '優勝!!', x: 87, y: 38, s: 4.2, f: 'jp', c: 'k', r: 7 },
      { t: 'build a whole\ncity in MC', x: 67, y: 40, s: 3.2, f: 'cv', c: 'k', r: 3 },
      { t: 'meet everyone IRL ♡', x: 68, y: 56, s: 2.9, f: 'gh', c: 'r', r: -3 },
      { t: 'be the healer\npeople trust', x: 62, y: 68, s: 2.6, f: 'kl', c: 'k', r: 2 },
      { t: 'XOXO merch\nwhen??', x: 86, y: 64, s: 2.2, f: 'kl', c: 'r', r: -8 },
      { t: 'read all of Frieren', x: 33, y: 72, s: 3.3, f: 'rb', c: 'k', r: -3 },
      { t: 'First raid clear!!', x: 42, y: 87, s: 2.8, f: 'pm', c: 'k', r: -1 },
      { t: 'GG!', x: 31, y: 37, s: 2.3, f: 'gh', c: 'k', r: -6 },
      { t: 'MY GOAL', x: 69, y: 85, s: 4.2, f: 'pm', c: 'k', r: -2, hollow: 1 },
      { t: 'plat??', x: 47, y: 44, s: 6, f: 'cv', c: 'g', r: -10 },
      { t: 'ranked 9pm', x: 70, y: 29, s: 5, f: 'pm', c: 'g', r: 4 }
    ],
    doodles: [
      { d: 'sparkle', x: 37, y: 27, w: 3.6, c: 'k' },
      { d: 'sparkle', x: 63, y: 24, w: 4.6, c: 'k', r: 10 },
      { d: 'sparkle', x: 61, y: 47, w: 2.4, c: 'k' },
      { d: 'sparkle', x: 92, y: 84, w: 3, c: 'r', r: 12 },
      { d: 'heart', x: 27, y: 29, w: 3, c: 'r', r: -12 },
      { d: 'heart', x: 93, y: 52, w: 3.2, c: 'r', r: 10 },
      { d: 'heart', x: 59, y: 4, w: 2.6, c: 'r', r: 8 },
      { d: 'heart', x: 36, y: 90, w: 2.4, c: 'r', r: -8 },
      { d: 'flower', x: 25, y: 73, w: 4.4, c: 'r' },
      { d: 'flower', x: 58, y: 78, w: 3.6, c: 'r', r: 20 },
      { d: 'crown', x: 6, y: 35, w: 5.5, c: 'k', r: -6 },
      { d: 'pad', x: 20, y: 45, w: 7.5, c: 'k', r: 6 },
      { d: 'girl', x: 31, y: 44, w: 7, c: 'k' },
      { d: 'arrow', x: 44, y: 19, w: 6, c: 'k', r: 38 },
      { d: 'line', x: 4, y: 10.5, w: 22, c: 'k' },
      { d: 'star', x: 89, y: 77, w: 2.6, c: 'k', r: -10 },
      { d: 'loop', x: 44, y: 38, w: 16, c: 'g' }
    ],
    // where notes written on the page land (each visitor only sees their own for now)
    spots: [{ x: 4, y: 93 }, { x: 46, y: 64 }, { x: 62, y: 93 }]
  },

  // when: shown on the right. Leave 'Time to be set' until you pick one.
  events: [
    { name: 'Community Meeting', game: '', when: 'Time to be set' }
  ],


  // Manga: titles are hidden for now (the shelf shows 001, 002...). Order stays as listed.
  manga: {
    items: [
      { name: 'Berserk', by: 'Kentaro Miura', why: 'For when the raid boss is not dramatic enough.' },
      { name: 'Chainsaw Man', by: 'Tatsuki Fujimoto', why: 'Reads like a solo queue with a chainsaw.' },
      { name: 'Frieren', by: 'Kanehito Yamada, Tsukasa Abe', why: 'What happens after the final boss. Bring tissues.' },
      { name: 'Vagabond', by: 'Takehiko Inoue', why: 'Every page could be a loading screen.' },
      { name: 'Blue Lock', by: 'Muneyuki Kaneshiro, Yusuke Nomura', why: 'Ranked anxiety, but soccer.' },
      { name: 'NANA', by: 'Ai Yazawa', why: 'Two main characters, zero healers.' },
      { name: 'Solo Leveling', by: 'Chugong, DUBU', why: 'The power fantasy every grinder deserves.' },
      { name: 'Tokyo Ghoul', by: 'Sui Ishida', why: 'Mask on, like our front page.' }
    ]
  },

  rules: ['Be nice. Jokes are for everyone in the room.', 'No spam, no scams.', 'Ask before you stream or post someone else.', 'If something feels off, tell a mod.']
};
