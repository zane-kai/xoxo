/* LANGUAGE: the globe button next to SIGN IN opens a list of languages, like Riot's.
   Picking one translates the header, the Games menu, the home page and the footer right away,
   and the site remembers it next time (saved in this browser only, no cookie).
   - Only text inside the header, the footer and anything marked data-i18n is translated.
     Things members or officers write (event names, profiles) and the legal pages stay as they are.
   - "Let's Go XO!" and "Dream × Deliver" are the XO slogan, so they stay in English.
   - To add a line: add the English to K, then its translation at the same place in every language below.
   - To add a language: add it to LANGS and give it a list the same length as K. */
(function () {
  var LANGS = [
    ['en', 'English'], ['es', 'Español'], ['pt-BR', 'Português (Brasil)'], ['fr', 'Français'], ['de', 'Deutsch'],
    ['it', 'Italiano'], ['pl', 'Polski'], ['ru', 'Русский'], ['tr', 'Türkçe'], ['ja', '日本語'], ['ko', '한국어'], ['zh-TW', '繁體中文']
  ];

  var K = [
    /* header and Games menu */
    'Games', 'Who we are', 'Content', 'Sign in', 'Language', 'Friends online', 'Our games', 'Coming soon', 'View all games', '(live now)',
    'MMORPG · XOXO legion', 'MMORPG · Forever', 'Hero shooter', 'Coming soon · Cobblemon', 'Coming Q2 2027', 'Coming Q3 2027',
    /* Event Schedule */
    'Event Schedule', 'Upcoming events', 'View all', 'Loading events…', 'Events could not be loaded right now.', 'Nothing scheduled right now. Check back soon.', 'XOXO legion event', 'Live', 'Details',
    /* About XO */
    'About XO', 'Culture', 'Manga', 'Championship Teams',
    'Good people, good games, bad jokes. XO is a place where everyone is welcome, nobody plays alone, and respect always comes first.',
    'Our other obsession. From the classics to hidden gems, we read, rank and argue about manga and anime together.',
    'When it is time to compete, we lock in. Our teams train, scrim and chase titles in the games we love most.',
    'Explore culture', 'Explore manga', 'View teams',
    /* footer */
    'About', 'Teams', 'Social', 'Community', 'XOXO Legion', 'Events', 'Support', 'FAQ', 'Contact Us', 'Community Rules', 'Accessibility',
    'Get the latest updates and news from XO.', 'Email address', 'Privacy Policy', 'Terms of Service',
    /* account menu, and the note on pages that are English only */
    'My profile', 'Sign out', 'This page is only in English for now.',
    /* Content menu */
    'XO originals', 'Manga · Work in progress', 'Meet the cast', 'Sketchbook', 'Seven characters', 'Every pass so far',
    /* home page: Project X card */
    'Our own manga, starring our guild. The cast is drawn, the story is in the works, and animators and artists are helping us bring it to life. Stick around and you could end up in it.', 'Explore Project X'
  ];

  var T = {
    es: [
      'Juegos', 'Quiénes somos', 'Contenido', 'Iniciar sesión', 'Idioma', 'Amigos en línea', 'Nuestros juegos', 'Próximamente', 'Ver todos los juegos', '(en directo ahora)',
      'MMORPG · Legión XOXO', 'MMORPG · Para siempre', 'Shooter de héroes', 'Próximamente · Cobblemon', 'Llega en el T2 de 2027', 'Llega en el T3 de 2027',
      'Calendario de eventos', 'Próximos eventos', 'Ver todo', 'Cargando eventos…', 'No se pudieron cargar los eventos ahora.', 'No hay nada programado por ahora. Vuelve pronto.', 'Evento de la legión XOXO', 'En directo', 'Detalles',
      'Sobre XO', 'Cultura', 'Manga', 'Equipos de campeonato',
      'Buena gente, buenos juegos, malos chistes. XO es un lugar donde todos son bienvenidos, nadie juega solo y el respeto siempre va primero.',
      'Nuestra otra obsesión. De los clásicos a las joyas ocultas, leemos, clasificamos y discutimos sobre manga y anime juntos.',
      'Cuando toca competir, vamos con todo. Nuestros equipos entrenan, hacen scrims y persiguen títulos en los juegos que más amamos.',
      'Explorar la cultura', 'Explorar el manga', 'Ver equipos',
      'Acerca de', 'Equipos', 'Redes sociales', 'Comunidad', 'Legión XOXO', 'Eventos', 'Soporte', 'Preguntas frecuentes', 'Contáctanos', 'Normas de la comunidad', 'Accesibilidad',
      'Recibe las últimas novedades y noticias de XO.', 'Correo electrónico', 'Política de privacidad', 'Términos del servicio',
      'Mi perfil', 'Cerrar sesión', 'Por ahora, esta página solo está en inglés.',
      'Originales de XO', 'Manga · En proceso', 'Conoce al elenco', 'Cuaderno de bocetos', 'Siete personajes', 'Cada versión hasta ahora',
      'Nuestro propio manga, protagonizado por nuestra guild. El elenco ya está dibujado, la historia está en marcha y animadores y artistas nos ayudan a darle vida. Quédate cerca y podrías acabar en él.', 'Explorar Project X'
    ],
    'pt-BR': [
      'Jogos', 'Quem somos', 'Conteúdo', 'Entrar', 'Idioma', 'Amigos online', 'Nossos jogos', 'Em breve', 'Ver todos os jogos', '(ao vivo agora)',
      'MMORPG · Legião XOXO', 'MMORPG · Para sempre', 'Hero shooter', 'Em breve · Cobblemon', 'Chega no 2º tri de 2027', 'Chega no 3º tri de 2027',
      'Agenda de eventos', 'Próximos eventos', 'Ver tudo', 'Carregando eventos…', 'Não foi possível carregar os eventos agora.', 'Nada agendado no momento. Volte em breve.', 'Evento da legião XOXO', 'Ao vivo', 'Detalhes',
      'Sobre a XO', 'Cultura', 'Mangá', 'Times campeões',
      'Gente boa, jogos bons, piadas ruins. A XO é um lugar onde todos são bem-vindos, ninguém joga sozinho e o respeito vem sempre em primeiro lugar.',
      'Nossa outra obsessão. Dos clássicos às joias escondidas, lemos, ranqueamos e discutimos mangá e anime juntos.',
      'Quando é hora de competir, a gente foca. Nossos times treinam, fazem scrims e correm atrás de títulos nos jogos que mais amamos.',
      'Explorar a cultura', 'Explorar mangá', 'Ver times',
      'Sobre', 'Times', 'Redes sociais', 'Comunidade', 'Legião XOXO', 'Eventos', 'Suporte', 'Perguntas frequentes', 'Fale conosco', 'Regras da comunidade', 'Acessibilidade',
      'Receba as últimas novidades e notícias da XO.', 'Endereço de e-mail', 'Política de Privacidade', 'Termos de Serviço',
      'Meu perfil', 'Sair', 'Por enquanto, esta página está só em inglês.',
      'Originais da XO', 'Mangá · Em produção', 'Conheça o elenco', 'Caderno de esboços', 'Sete personagens', 'Cada versão até agora',
      'Nosso próprio mangá, estrelado pela nossa guild. O elenco já foi desenhado, a história está sendo criada, e animadores e artistas estão nos ajudando a dar vida a ele. Fique por perto e você pode acabar nele.', 'Explorar Project X'
    ],
    fr: [
      'Jeux', 'Qui sommes-nous', 'Contenu', 'Se connecter', 'Langue', 'Amis en ligne', 'Nos jeux', 'Bientôt', 'Voir tous les jeux', '(en direct)',
      'MMORPG · Légion XOXO', 'MMORPG · Pour toujours', 'Hero shooter', 'Bientôt · Cobblemon', 'Prévu au T2 2027', 'Prévu au T3 2027',
      'Calendrier des événements', 'Événements à venir', 'Tout voir', 'Chargement des événements…', 'Impossible de charger les événements pour le moment.', 'Rien de prévu pour le moment. Revenez bientôt.', 'Événement de la légion XOXO', 'En direct', 'Détails',
      'À propos de XO', 'Culture', 'Manga', 'Équipes de compétition',
      "De bonnes personnes, de bons jeux, de mauvaises blagues. XO est un endroit où tout le monde est bienvenu, où personne ne joue seul et où le respect passe toujours en premier.",
      "Notre autre obsession. Des classiques aux pépites méconnues, nous lisons, classons et débattons de mangas et d'animes ensemble.",
      "Quand vient l'heure de la compétition, on se concentre. Nos équipes s'entraînent, font des scrims et visent les titres dans les jeux que nous aimons le plus.",
      'Découvrir la culture', 'Découvrir le manga', 'Voir les équipes',
      'À propos', 'Équipes', 'Réseaux sociaux', 'Communauté', 'Légion XOXO', 'Événements', 'Assistance', 'FAQ', 'Nous contacter', 'Règles de la communauté', 'Accessibilité',
      'Recevez les dernières actualités de XO.', 'Adresse e-mail', 'Politique de confidentialité', "Conditions d'utilisation",
      'Mon profil', 'Se déconnecter', "Cette page n'est disponible qu'en anglais pour le moment.",
      'Créations XO', 'Manga · En cours', 'Découvrir les personnages', 'Carnet de croquis', 'Sept personnages', 'Chaque version à ce jour',
      "Notre propre manga, avec notre guilde en vedette. Les personnages sont dessinés, l'histoire est en préparation, et des animateurs et artistes nous aident à lui donner vie. Restez dans le coin et vous pourriez y apparaître.", 'Découvrir Project X'
    ],
    de: [
      'Spiele', 'Über uns', 'Inhalte', 'Anmelden', 'Sprache', 'Freunde online', 'Unsere Spiele', 'Demnächst', 'Alle Spiele ansehen', '(jetzt live)',
      'MMORPG · XOXO-Legion', 'MMORPG · Für immer', 'Hero-Shooter', 'Demnächst · Cobblemon', 'Erscheint Q2 2027', 'Erscheint Q3 2027',
      'Eventplan', 'Kommende Events', 'Alle ansehen', 'Events werden geladen…', 'Die Events konnten gerade nicht geladen werden.', 'Gerade ist nichts geplant. Schau bald wieder vorbei.', 'Event der XOXO-Legion', 'Live', 'Details',
      'Über XO', 'Kultur', 'Manga', 'Meisterteams',
      'Gute Leute, gute Spiele, schlechte Witze. XO ist ein Ort, an dem alle willkommen sind, niemand allein spielt und Respekt immer an erster Stelle steht.',
      'Unsere andere Leidenschaft. Von Klassikern bis zu Geheimtipps: Wir lesen, bewerten und diskutieren gemeinsam über Manga und Anime.',
      'Wenn es um den Wettkampf geht, sind wir voll fokussiert. Unsere Teams trainieren, spielen Scrims und jagen Titel in unseren Lieblingsspielen.',
      'Kultur entdecken', 'Manga entdecken', 'Teams ansehen',
      'Über uns', 'Teams', 'Social Media', 'Community', 'XOXO-Legion', 'Events', 'Support', 'FAQ', 'Kontakt', 'Community-Regeln', 'Barrierefreiheit',
      'Erhalte die neuesten Updates und News von XO.', 'E-Mail-Adresse', 'Datenschutzerklärung', 'Nutzungsbedingungen',
      'Mein Profil', 'Abmelden', 'Diese Seite gibt es vorerst nur auf Englisch.',
      'XO-Originale', 'Manga · In Arbeit', 'Die Figuren', 'Skizzenbuch', 'Sieben Figuren', 'Jeder Entwurf bisher',
      'Unser eigener Manga, mit unserer Gilde in den Hauptrollen. Die Figuren sind gezeichnet, die Story entsteht gerade, und Animatoren und Künstler helfen uns, ihn zum Leben zu erwecken. Bleib dabei, vielleicht landest du auch darin.', 'Project X entdecken'
    ],
    it: [
      'Giochi', 'Chi siamo', 'Contenuti', 'Accedi', 'Lingua', 'Amici online', 'I nostri giochi', 'In arrivo', 'Vedi tutti i giochi', '(in diretta ora)',
      'MMORPG · Legione XOXO', 'MMORPG · Per sempre', 'Hero shooter', 'In arrivo · Cobblemon', 'In arrivo nel Q2 2027', 'In arrivo nel Q3 2027',
      'Calendario eventi', 'Prossimi eventi', 'Vedi tutto', 'Caricamento eventi…', 'Impossibile caricare gli eventi in questo momento.', "Al momento non c'è nulla in programma. Torna presto.", 'Evento della legione XOXO', 'In diretta', 'Dettagli',
      'Su XO', 'Cultura', 'Manga', 'Squadre da campionato',
      'Brava gente, bei giochi, battute pessime. XO è un posto dove tutti sono i benvenuti, nessuno gioca da solo e il rispetto viene sempre prima di tutto.',
      'La nostra altra ossessione. Dai classici alle perle nascoste, leggiamo, classifichiamo e discutiamo insieme di manga e anime.',
      'Quando è il momento di competere, ci concentriamo al massimo. Le nostre squadre si allenano, fanno scrim e inseguono titoli nei giochi che amiamo di più.',
      'Scopri la cultura', 'Scopri i manga', 'Vedi le squadre',
      'Chi siamo', 'Squadre', 'Social', 'Community', 'Legione XOXO', 'Eventi', 'Assistenza', 'FAQ', 'Contattaci', 'Regole della community', 'Accessibilità',
      'Ricevi gli ultimi aggiornamenti e le novità di XO.', 'Indirizzo email', 'Informativa sulla privacy', 'Termini di servizio',
      'Il mio profilo', 'Esci', 'Per ora questa pagina è disponibile solo in inglese.',
      'Originali XO', 'Manga · In lavorazione', 'Scopri il cast', 'Album degli schizzi', 'Sette personaggi', 'Ogni passaggio finora',
      'Il nostro manga, con la nostra gilda come protagonista. Il cast è disegnato, la storia è in lavorazione, e animatori e artisti ci aiutano a dargli vita. Resta nei paraggi e potresti finirci dentro.', 'Scopri Project X'
    ],
    pl: [
      'Gry', 'Kim jesteśmy', 'Treści', 'Zaloguj się', 'Język', 'Znajomi online', 'Nasze gry', 'Wkrótce', 'Zobacz wszystkie gry', '(teraz na żywo)',
      'MMORPG · Legion XOXO', 'MMORPG · Na zawsze', 'Hero shooter', 'Wkrótce · Cobblemon', 'Premiera: II kw. 2027', 'Premiera: III kw. 2027',
      'Harmonogram wydarzeń', 'Nadchodzące wydarzenia', 'Zobacz wszystko', 'Wczytywanie wydarzeń…', 'Nie udało się teraz wczytać wydarzeń.', 'Na razie nic nie zaplanowano. Zajrzyj wkrótce.', 'Wydarzenie legionu XOXO', 'Na żywo', 'Szczegóły',
      'O XO', 'Kultura', 'Manga', 'Drużyny mistrzowskie',
      'Dobrzy ludzie, dobre gry, słabe żarty. XO to miejsce, gdzie każdy jest mile widziany, nikt nie gra sam, a szacunek zawsze jest na pierwszym miejscu.',
      'Nasza druga obsesja. Od klasyki po ukryte perełki: razem czytamy, oceniamy i kłócimy się o mangę i anime.',
      'Kiedy przychodzi czas rywalizacji, skupiamy się w pełni. Nasze drużyny trenują, grają scrimy i walczą o tytuły w grach, które kochamy najbardziej.',
      'Poznaj kulturę', 'Poznaj mangę', 'Zobacz drużyny',
      'O nas', 'Drużyny', 'Social media', 'Społeczność', 'Legion XOXO', 'Wydarzenia', 'Pomoc', 'FAQ', 'Kontakt', 'Zasady społeczności', 'Dostępność',
      'Otrzymuj najnowsze informacje i wiadomości od XO.', 'Adres e-mail', 'Polityka prywatności', 'Warunki korzystania',
      'Mój profil', 'Wyloguj się', 'Na razie ta strona jest dostępna tylko po angielsku.',
      'Oryginalne projekty XO', 'Manga · W trakcie', 'Poznaj postacie', 'Szkicownik', 'Siedem postaci', 'Każda wersja do tej pory',
      'Nasza własna manga z naszą gildią w rolach głównych. Postacie są narysowane, historia powstaje, a animatorzy i artyści pomagają nam ją ożywić. Bądź z nami, a możesz w niej wylądować.', 'Poznaj Project X'
    ],
    ru: [
      'Игры', 'О нас', 'Контент', 'Войти', 'Язык', 'Друзья в сети', 'Наши игры', 'Скоро', 'Все игры', '(сейчас в эфире)',
      'MMORPG · Легион XOXO', 'MMORPG · Навсегда', 'Геройский шутер', 'Скоро · Cobblemon', 'Выход во II кв. 2027', 'Выход в III кв. 2027',
      'Расписание событий', 'Ближайшие события', 'Смотреть все', 'Загрузка событий…', 'Сейчас не удалось загрузить события.', 'Пока ничего не запланировано. Загляните позже.', 'Событие легиона XOXO', 'В эфире', 'Подробнее',
      'Об XO', 'Культура', 'Манга', 'Команды-чемпионы',
      'Хорошие люди, хорошие игры, плохие шутки. В XO рады всем, никто не играет в одиночку, а уважение всегда на первом месте.',
      'Наше второе увлечение. От классики до малоизвестных жемчужин: мы вместе читаем, оцениваем и спорим о манге и аниме.',
      'Когда приходит время соревноваться, мы полностью собираемся. Наши команды тренируются, играют скримы и борются за титулы в любимых играх.',
      'Узнать о культуре', 'Узнать о манге', 'Смотреть команды',
      'О нас', 'Команды', 'Соцсети', 'Сообщество', 'Легион XOXO', 'События', 'Поддержка', 'Вопросы и ответы', 'Связаться с нами', 'Правила сообщества', 'Доступность',
      'Получайте последние обновления и новости XO.', 'Электронная почта', 'Политика конфиденциальности', 'Условия использования',
      'Мой профиль', 'Выйти', 'Пока эта страница доступна только на английском.',
      'Проекты XO', 'Манга · В работе', 'Знакомьтесь, персонажи', 'Скетчбук', 'Семь персонажей', 'Все наброски на сегодня',
      'Наша собственная манга, где главные герои это наша гильдия. Персонажи нарисованы, сюжет в работе, а аниматоры и художники помогают нам оживить её. Будьте рядом, и, возможно, вы в неё попадёте.', 'Узнать о Project X'
    ],
    tr: [
      'Oyunlar', 'Biz kimiz', 'İçerik', 'Giriş yap', 'Dil', 'Çevrimiçi arkadaşlar', 'Oyunlarımız', 'Yakında', 'Tüm oyunları gör', '(şu an canlı)',
      'MMORPG · XOXO lejyonu', 'MMORPG · Sonsuza dek', 'Kahraman nişancı', 'Yakında · Cobblemon', '2027 2. çeyrekte geliyor', '2027 3. çeyrekte geliyor',
      'Etkinlik takvimi', 'Yaklaşan etkinlikler', 'Tümünü gör', 'Etkinlikler yükleniyor…', 'Etkinlikler şu anda yüklenemedi.', 'Şu an planlanmış bir şey yok. Yakında tekrar bak.', 'XOXO lejyonu etkinliği', 'Canlı', 'Ayrıntılar',
      'XO hakkında', 'Kültür', 'Manga', 'Şampiyon takımlar',
      'İyi insanlar, iyi oyunlar, kötü şakalar. XO herkesin hoş karşılandığı, kimsenin yalnız oynamadığı ve saygının her zaman önce geldiği bir yer.',
      'Diğer tutkumuz. Klasiklerden gizli cevherlere kadar mangaları ve animeleri birlikte okuyor, sıralıyor ve tartışıyoruz.',
      'Rekabet zamanı geldiğinde tamamen odaklanırız. Takımlarımız en sevdiğimiz oyunlarda antrenman yapar, scrim oynar ve şampiyonluk peşinde koşar.',
      'Kültürü keşfet', 'Mangayı keşfet', 'Takımları gör',
      'Hakkında', 'Takımlar', 'Sosyal medya', 'Topluluk', 'XOXO Lejyonu', 'Etkinlikler', 'Destek', 'SSS', 'Bize ulaşın', 'Topluluk kuralları', 'Erişilebilirlik',
      "XO'dan en son güncellemeleri ve haberleri al.", 'E-posta adresi', 'Gizlilik Politikası', 'Hizmet Şartları',
      'Profilim', 'Çıkış yap', 'Bu sayfa şimdilik yalnızca İngilizce.',
      'XO yapımları', 'Manga · Yapım aşamasında', 'Karakterlerle tanış', 'Eskiz defteri', 'Yedi karakter', 'Şimdiye kadarki her taslak',
      'Loncamızın başrolde olduğu kendi mangamız. Karakterler çizildi, hikâye üzerinde çalışılıyor ve animatörler ile sanatçılar onu hayata geçirmemize yardım ediyor. Aramızda ol, belki sen de içinde yer alırsın.', "Project X'i keşfet"
    ],
    ja: [
      'ゲーム', 'XOについて', 'コンテンツ', 'ログイン', '言語', 'オンラインのフレンド', 'XOのゲーム', '近日公開', 'すべてのゲームを見る', '(ライブ中)',
      'MMORPG · XOXOレギオン', 'MMORPG · ずっと', 'ヒーローシューター', '近日公開 · Cobblemon', '2027年第2四半期予定', '2027年第3四半期予定',
      'イベントスケジュール', '今後のイベント', 'すべて見る', 'イベントを読み込み中…', '現在イベントを読み込めません。', '現在予定されているイベントはありません。また後でチェックしてください。', 'XOXOレギオンのイベント', 'ライブ中', '詳細',
      'XOについて', 'カルチャー', 'マンガ', 'チャンピオンシップチーム',
      'いい仲間、いいゲーム、くだらないジョーク。XOは誰もが歓迎され、誰もひとりで遊ばず、いつもリスペクトを大切にする場所です。',
      'もうひとつの夢中なもの。名作から隠れた傑作まで、みんなでマンガやアニメを読み、ランク付けし、語り合います。',
      '競う時が来たら本気モード。XOのチームは、大好きなゲームで練習し、スクリムを重ね、タイトルを目指します。',
      'カルチャーを見る', 'マンガを見る', 'チームを見る',
      '概要', 'チーム', 'ソーシャル', 'コミュニティ', 'XOXOレギオン', 'イベント', 'サポート', 'よくある質問', 'お問い合わせ', 'コミュニティルール', 'アクセシビリティ',
      'XOの最新情報やニュースをお届けします。', 'メールアドレス', 'プライバシーポリシー', '利用規約',
      'マイプロフィール', 'ログアウト', 'このページは現在英語のみです。',
      'XOオリジナル', 'マンガ · 制作中', 'キャラクター紹介', 'スケッチブック', '7人のキャラクター', 'これまでのすべての下描き',
      '私たちのギルドが主役の、オリジナルマンガ。キャラクターは描き上がり、ストーリーは制作中。アニメーターやアーティストも参加しています。一緒に過ごしていれば、あなたも登場するかも。', 'Project Xを見る'
    ],
    ko: [
      '게임', 'XO 소개', '콘텐츠', '로그인', '언어', '접속 중인 친구', '우리의 게임', '출시 예정', '모든 게임 보기', '(지금 라이브)',
      'MMORPG · XOXO 레기온', 'MMORPG · 영원히', '히어로 슈터', '출시 예정 · Cobblemon', '2027년 2분기 출시 예정', '2027년 3분기 출시 예정',
      '이벤트 일정', '다가오는 이벤트', '모두 보기', '이벤트 불러오는 중…', '지금은 이벤트를 불러올 수 없습니다.', '현재 예정된 일정이 없습니다. 곧 다시 확인해 주세요.', 'XOXO 레기온 이벤트', '라이브', '자세히',
      'XO 소개', '문화', '만화', '챔피언십 팀',
      '좋은 사람들, 좋은 게임, 썰렁한 농담. XO는 누구나 환영받고, 아무도 혼자 플레이하지 않으며, 언제나 존중이 먼저인 곳입니다.',
      '우리의 또 다른 열정. 명작부터 숨은 보석까지, 함께 만화와 애니메이션을 읽고, 순위를 매기고, 토론합니다.',
      '경쟁할 때가 오면 우리는 집중합니다. 우리 팀은 가장 사랑하는 게임에서 훈련하고, 스크림을 하고, 우승을 향해 달립니다.',
      '문화 알아보기', '만화 알아보기', '팀 보기',
      '소개', '팀', '소셜', '커뮤니티', 'XOXO 레기온', '이벤트', '지원', '자주 묻는 질문', '문의하기', '커뮤니티 규칙', '접근성',
      'XO의 최신 소식과 뉴스를 받아보세요.', '이메일 주소', '개인정보 처리방침', '서비스 약관',
      '내 프로필', '로그아웃', '이 페이지는 현재 영어로만 제공됩니다.',
      'XO 오리지널', '만화 · 작업 중', '캐릭터 소개', '스케치북', '일곱 명의 캐릭터', '지금까지의 모든 스케치',
      '우리 길드가 주인공인 우리만의 만화. 캐릭터는 완성됐고, 스토리는 작업 중이며, 애니메이터와 아티스트들이 함께하고 있습니다. 함께 어울리다 보면 당신도 등장할지 몰라요.', 'Project X 알아보기'
    ],
    'zh-TW': [
      '遊戲', '關於我們', '內容', '登入', '語言', '線上好友', '我們的遊戲', '即將推出', '查看所有遊戲', '(正在直播)',
      'MMORPG · XOXO 軍團', 'MMORPG · 永遠', '英雄射擊', '即將推出 · Cobblemon', '預計 2027 年第二季推出', '預計 2027 年第三季推出',
      '活動時間表', '即將舉行的活動', '查看全部', '正在載入活動…', '目前無法載入活動。', '目前沒有排定的活動，請稍後再來看看。', 'XOXO 軍團活動', '直播中', '詳情',
      '關於 XO', '文化', '漫畫', '冠軍戰隊',
      '好夥伴、好遊戲、爛笑話。XO 是一個人人都受歡迎、沒有人孤單遊戲、永遠尊重第一的地方。',
      '我們的另一個愛好。從經典到遺珠，我們一起閱讀、評比、爭論漫畫和動畫。',
      '比賽的時候，我們全力以赴。我們的戰隊在最愛的遊戲裡訓練、打練習賽、爭奪冠軍。',
      '探索文化', '探索漫畫', '查看戰隊',
      '關於', '戰隊', '社群媒體', '社群', 'XOXO 軍團', '活動', '支援', '常見問題', '聯絡我們', '社群守則', '無障礙',
      '取得 XO 的最新消息與動態。', '電子郵件地址', '隱私權政策', '服務條款',
      '我的個人檔案', '登出', '此頁面目前僅提供英文版。',
      'XO 原創', '漫畫 · 製作中', '認識角色', '素描本', '七位角色', '目前為止的每一版草稿',
      '由我們公會成員擔綱主角的原創漫畫。角色已經畫好，故事正在規劃中，還有動畫師和藝術家一起幫忙。常來玩，你也可能出現在故事裡。', '探索 Project X'
    ]
  };

  var SAVE = 'xo-lang';
  var codes = LANGS.map(function (l) { return l[0]; });
  var lang = 'en';
  try { var saved = localStorage.getItem(SAVE); if (codes.indexOf(saved) > -1) lang = saved; } catch (e) {}

  function t(en) {
    var i = K.indexOf(en);
    return lang === 'en' || i < 0 || !T[lang] ? en : T[lang][i];
  }
  /* the language for dates and times (the home page's Event Schedule uses it) */
  window.xoLocale = function () { return lang === 'en' ? 'en-US' : lang; };
  window.xoT = t;

  var SCOPE = 'header.top, footer.foot, [data-i18n]';
  function inScope(el) { return el && el.closest && el.closest(SCOPE) && !el.closest('script, style, [translate="no"]'); }

  /* each translated bit of text remembers its English, so switching again starts from the English */
  function doText(node) {
    if (node.__xoEn === undefined) {
      var raw = node.nodeValue, key = raw.trim();
      if (!key || K.indexOf(key) < 0) return;
      node.__xoEn = key; node.__xoPad = [raw.slice(0, raw.indexOf(key)), raw.slice(raw.indexOf(key) + key.length)];
    }
    var want = node.__xoPad[0] + t(node.__xoEn) + node.__xoPad[1];
    if (node.nodeValue !== want) node.nodeValue = want;
  }
  function doAttrs(el) {
    ['aria-label', 'placeholder'].forEach(function (a) {
      var store = 'data-en-' + a;
      var en = el.getAttribute(store);
      if (en === null) {
        en = el.getAttribute(a);
        if (en === null || K.indexOf(en) < 0) return;
        el.setAttribute(store, en);
      }
      el.setAttribute(a, t(en));
    });
  }
  function run(root) {
    if (root.nodeType === 3) { if (inScope(root.parentElement)) doText(root); return; }
    if (root.nodeType !== 1) return;
    if (inScope(root)) doAttrs(root);
    root.querySelectorAll('[aria-label], [placeholder]').forEach(function (el) { if (inScope(el)) doAttrs(el); });
    var walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), n;
    while ((n = walk.nextNode())) if (inScope(n.parentElement)) doText(n);
  }

  /* pages that are written in English only (Privacy Policy, Terms of Service) say so under the title */
  function note() {
    var head = document.querySelector('.legal-head');
    if (!head) return;
    var p = head.querySelector('.lang-note');
    if (lang === 'en') { if (p) p.remove(); return; }
    if (!p) { p = document.createElement('p'); p.className = 'lang-note'; (head.querySelector('.legal-date') || head.lastElementChild).insertAdjacentElement('afterend', p); }
    p.textContent = t('This page is only in English for now.');
  }

  function apply() {
    document.documentElement.lang = lang;
    run(document.body);
    note();
    if (menu) menu.querySelectorAll('button').forEach(function (b) {
      var on = b.dataset.lang === lang;
      b.classList.toggle('cur', on); b.setAttribute('aria-checked', on);
    });
  }

  /* the menu under the globe */
  var globe = document.querySelector('.actions .icon[aria-label="Language"]'), menu = null;
  function setOpen(open) {
    if (!menu) return;
    menu.classList.toggle('open', open);
    globe.setAttribute('aria-expanded', open);
    if (open) { var cur = menu.querySelector('.cur'); if (cur) { cur.scrollIntoView({ block: 'nearest' }); cur.focus({ preventScroll: true }); } }
  }
  if (globe) {
    menu = document.createElement('div');
    menu.className = 'lang-menu'; menu.id = 'lang-menu'; menu.setAttribute('role', 'menu');
    menu.innerHTML = LANGS.map(function (l) {
      return '<button type="button" role="menuitemradio" data-lang="' + l[0] + '" lang="' + l[0] + '">' + l[1] +
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg></button>';
    }).join('');
    globe.setAttribute('aria-haspopup', 'true'); globe.setAttribute('aria-expanded', 'false'); globe.setAttribute('aria-controls', 'lang-menu');
    globe.insertAdjacentElement('afterend', menu);
    globe.addEventListener('click', function () { setOpen(!menu.classList.contains('open')); });
    menu.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-lang]');
      if (!b) return;
      setOpen(false); globe.focus();
      if (b.dataset.lang === lang) return;
      lang = b.dataset.lang;
      try { localStorage.setItem(SAVE, lang); } catch (err) {}
      apply();
      document.dispatchEvent(new CustomEvent('xo:lang', { detail: lang }));
    });
    menu.addEventListener('keydown', function (e) {   /* arrow keys move through the list */
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      e.preventDefault();
      var items = Array.prototype.slice.call(menu.querySelectorAll('button')), i = items.indexOf(document.activeElement);
      items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length].focus();
    });
    document.addEventListener('click', function (e) { if (!menu.contains(e.target) && !globe.contains(e.target)) setOpen(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && menu.classList.contains('open')) { setOpen(false); globe.focus(); } });
  }

  apply();
  /* text added later (the event list, the account menu after signing in) gets translated as it appears */
  new MutationObserver(function (list) {
    if (lang === 'en') return;
    list.forEach(function (m) { m.addedNodes.forEach(run); });
  }).observe(document.body, { childList: true, subtree: true });
})();
