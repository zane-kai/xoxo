# Putting the one-server XO site live

The XO site and the XOXO Legion Hub now run as one Flask app:

| Address | What it shows |
|---|---|
| `/` | the current XO homepage (root `index.html`) |
| `/new/` | the redesign in progress |
| `/aion2` | the legion hub (Discord sign-in, roster, Ludra, siege and the rest) |
| `/api/...`, `/auth/...` | the hub's data and Discord sign-in, shared by every page |

Signing in with the SIGN IN button on any XO page also signs you in to the hub, because it is one site.

Only page and image files from the repo are served. This `server` folder, hidden files (`.env`, `.git`) and
the database are never served.

## Who does this

It needs the Render account that owns `xoxo-gg` and `twice-legion-hub`, and the Discord developer
application used by the hub. Keep every secret in Render's Environment tab. Never put it in the repo
(the repo is public).

## Steps (about 20 minutes)

1. **Create the web service.** In Render: New > Web Service > connect `zane-kai/xoxo`, branch `main`.
   - Runtime: Python
   - Build command: `pip install -r server/requirements.txt`
   - Start command: `gunicorn --chdir server app:app --workers 1 --bind 0.0.0.0:$PORT`

   (Or New > Blueprint, which reads `render.yaml` in the repo root.)
2. **Environment.** Copy these from the `twice-legion-hub` service's Environment tab:
   - `DATABASE_URL`: the **same** Neon address, so every member, roster, plan and vote carries over.
   - `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, `ADMIN_DISCORD_IDS`
   - `REQUIRE_APPROVAL=1`, `DEV_LOGIN=0` (never 1 on a live site), `LEGION_NAME=XOXO` (do not copy an older legion name)
   - `SECRET_KEY`: any long random value (Render can generate one).
   - `DISCORD_REDIRECT_URI`: `https://<the new service's address>/auth/callback`
3. **Discord.** At https://discord.com/developers/applications > the hub's app > OAuth2 > Redirects, **add**
   the same `https://<new address>/auth/callback`. Keep the old one until the old hub is retired.
4. **Test on the new address:** `/`, `/new/`, `/aion2`, then SIGN IN with Discord and check that
   the roster shows your members. Open **Leadership** (officers only): every row in **Site check** should be green
   except Badges (coming soon).
5. **Switch over.**
   - Best: attach a custom domain to the new service (Settings > Custom Domains), and update
     `DISCORD_REDIRECT_URI` and the Discord redirect to use it.
   - Then retire the old static site `xoxo-gg` and, once nobody uses it, the old `twice-legion-hub`
     service. Both old and new can run side by side for a while because they share the database,
     but run only one version of the hub code long term.

## Good to know

- **Free plan sleep.** A free Render web service sleeps after a while with no visitors; the next visitor
  waits about a minute. The homepage now shares that wait. A paid instance (about $7 a month) stays awake.
- **Public repo.** The hub's server code now lives in a public repo. It holds no secrets, but anyone can
  read how it works. Render deploys fine from a private repo if you would rather make it private.
- **Updates.** After the switch, every push to `main` on `zane-kai/xoxo` redeploys the whole site, hub
  included. The old `ace4590-byte/twice-legion-hub` repo is then only a backup.

## Run it on this PC

Double-click `run-demo.bat` in this folder (test sign-in, throwaway test database), or from the repo root:
`python server/app.py`, then open http://localhost:5000. A `server/.env` with `DEV_LOGIN=1` turns on
the test sign-in; it is never uploaded.
