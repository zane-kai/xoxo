# TWICE Legion Hub

Discord sign-in, Aion 2 main-character claim (checked against the official character search), weekly availability (Pacific, 5-11 PM),
dungeon needs, auto-built parties of 5, and a vacation calendar. Asmodian / Israphel / North America West.

## Run it on your PC (no Discord needed to look around)
1. Double-click `run.bat` (installs Flask the first time, then starts the site).
2. Open http://localhost:5000
3. `DEV_LOGIN=1` in `.env` shows a "Dev login" box. Type `admin` for the officer view, or any other name to test as a member.

## Turn on real Discord sign-in
1. Go to https://discord.com/developers/applications and click **New Application** (name it e.g. "TWICE Hub").
2. Open **OAuth2**. Copy the **Client ID** and **Client Secret** into `.env`.
3. Under **Redirects** add exactly `http://localhost:5000/auth/callback` (add your real site address later, e.g. `https://yoursite.com/auth/callback`).
4. In Discord, turn on Settings > Advanced > Developer Mode, right-click your own name, **Copy User ID**, and put it in `ADMIN_DISCORD_IDS` in `.env`. You become an officer automatically.
5. Set `DEV_LOGIN=0` and restart. Keep `.env` private. Never upload it or share the Client Secret.

## Rules the site enforces
- Character must be on Israphel, Asmodian, and in the legion named in `LEGION_NAME` (TWICE). Otherwise: "Not part of TWICE".
- One Discord account claims one character, and one character can be claimed by only one Discord account.
- New members wait for officer approval (`REQUIRE_APPROVAL=1`). Officers approve on the **Members** tab.
- Parties of 5 are built as 1 Gladiator/Templar + 1 Cleric + 3 DPS (Chanter counts as DPS), highest item level first.

## Going live (so everyone can use it)
Needs a Python host such as Render, Railway or a small VPS. Start command: `gunicorn app:app`. Set the values from `.env` as environment
variables on the host, set `DISCORD_REDIRECT_URI` to your https address, keep `DEV_LOGIN=0`, and keep `data.db` on persistent storage
(it holds everyone's signups). Back it up now and then.

## Known limits
- Character data comes from NC's own character pages (unofficial, undocumented endpoints). NC can change them without notice.
- The site cannot prove someone owns a character, only that it exists in TWICE. That is why officers approve each person; check the Discord name against the character.
- Minimum item levels for dungeons are from guides and your legion's progression notes. Edit them in `app.py` (`CONTENT`).
