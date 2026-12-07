"""XOXO Aion 2 legion hub - Discord sign-in, Aion 2 main-character claim, availability, needs, teams, vacations.

Run locally:  python app.py   (see README.md for Discord setup)
"""
import base64
import io
import json
import mimetypes
import os
import re
import secrets
import sqlite3
import time
from datetime import date, datetime, timedelta, timezone
from urllib.parse import unquote, urlencode

import requests
from werkzeug.middleware.proxy_fix import ProxyFix
from flask import Flask, Response, g, jsonify, redirect, request, send_from_directory, session
from PIL import Image, ImageOps, UnidentifiedImageError

BASE = os.path.dirname(os.path.abspath(__file__))


def load_env(path):
    if not os.path.exists(path):
        return
    for line in open(path, encoding="utf-8"):
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))


load_env(os.path.join(BASE, ".env"))

DISCORD_CLIENT_ID = os.environ.get("DISCORD_CLIENT_ID", "")
DISCORD_CLIENT_SECRET = os.environ.get("DISCORD_CLIENT_SECRET", "")
REDIRECT_URI = os.environ.get("DISCORD_REDIRECT_URI", "http://localhost:5000/auth/callback")
ADMIN_IDS = {x.strip() for x in os.environ.get("ADMIN_DISCORD_IDS", "").split(",") if x.strip()}
LEGION_NAME = os.environ.get("LEGION_NAME", "XOXO")   # the legion's in-game name, used to check membership
DISCORD_INVITE = os.environ.get("DISCORD_INVITE", "")       # the XOXO Discord invite link, for "Join our Discord" on the Aion 2 page
BRAND = os.environ.get("SITE_BRAND", "XOXO")              # the name people see on the site
SERVER_ID = int(os.environ.get("AION_SERVER_ID", "2201"))      # Israphel
RACE_ID = int(os.environ.get("AION_RACE_ID", "2"))              # 2 = Asmodian
REGION = os.environ.get("AION_REGION", "naw")
REQUIRE_APPROVAL = os.environ.get("REQUIRE_APPROVAL", "1") == "1"
DEV_LOGIN = os.environ.get("DEV_LOGIN", "0") == "1"
DB_PATH = os.environ.get("DB_PATH", os.path.join(BASE, "data.db"))

NC_SEARCH = "https://api-search.plaync.com/aion2global/search/v2/character"
NC_INFO = "https://aion2.plaync.com/api/character/info"
NC_HEADERS = {"User-Agent": "XOXO-Legion-Hub/0.1 (legion roster tool)"}

DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
LUDRA_MIN_IL = int(os.environ.get("LUDRA_MIN_IL", "2800"))          # the raid requirement shown to members
LUDRA_SELECT_IL = int(os.environ.get("LUDRA_SELECT_IL", "2100"))    # lowest gear score officers can place
HOURS = list(range(24))  # every hour of the day, in Pacific time  # slot starts 5 PM .. 11 PM (Pacific)

CONTENT = [
    {"key": "vakron", "name": "Vakron Sky Island", "kind": "conquest", "min": 1400},
    {"key": "urugugu", "name": "Urugugu Canyon", "kind": "conquest", "min": 1400},
    {"key": "fire", "name": "Fire Temple", "kind": "conquest", "min": 2100},
    {"key": "ferocious", "name": "Ferocious Horn Den", "kind": "conquest", "min": 2100},
    {"key": "krao_hm", "name": "Krao Cave (Hard Mode)", "kind": "conquest_hm", "min": 2600},
    {"key": "draupnir_hm", "name": "Draupnir (Hard Mode)", "kind": "conquest_hm", "min": 2600},
    {"key": "t1", "name": "Transcendence Stage 1", "kind": "transcendence", "min": 1600},
    {"key": "t2", "name": "Transcendence Stage 2", "kind": "transcendence", "min": 1900},
    {"key": "t3_arkanis", "name": "Transcendence Stage 3 (Arkanis)", "kind": "transcendence", "min": 2200, "group": "Transcendence Stage 3", "sub": "Arkanis"},
    {"key": "t3_deus", "name": "Transcendence Stage 3 (Deus)", "kind": "transcendence", "min": 2200, "group": "Transcendence Stage 3", "sub": "Deus"},
    {"key": "t4_arkanis", "name": "Transcendence Stage 4 (Arkanis)", "kind": "transcendence", "min": 2500, "group": "Transcendence Stage 4", "sub": "Arkanis"},
    {"key": "t4_deus", "name": "Transcendence Stage 4 (Deus)", "kind": "transcendence", "min": 2500, "group": "Transcendence Stage 4", "sub": "Deus"},
    {"key": "ludra_normal", "name": "Ludra Raid (Normal)", "kind": "raid", "min": 2800},
    {"key": "ludra_hard", "name": "Ludra Raid (Hard Mode)", "kind": "raid", "min": 3000, "cls": "hm"},
]
CONTENT_KEYS = {c["key"] for c in CONTENT}
CLASS_ORDER = ["Gladiator", "Templar", "Assassin", "Ranger", "Sorcerer", "Spiritmaster", "Cleric", "Chanter"]
TANKS = {"Gladiator", "Templar"}
HEALERS = {"Cleric"}

# One server for the whole XO site: the XO pages are the plain files one folder up (the repo root),
# and the legion hub lives at /aion2 with its own files under /aion2/static. /api and /auth stay shared,
# so a Discord sign-in on any XO page also signs you in to the hub.
ROOT = os.path.dirname(BASE)
HUB = "/aion2"
mimetypes.add_type("image/webp", ".webp")   # some systems (Windows) don't know .webp, which would send the site's images with the wrong type
app = Flask(__name__, static_folder=os.path.join(BASE, "static"), static_url_path=HUB + "/static")
app.wsgi_app = ProxyFix(app.wsgi_app, x_proto=1, x_host=1)  # correct https/host behind a host like Render
_secret_file = os.path.join(BASE, ".secret_key")
if os.environ.get("SECRET_KEY"):
    app.secret_key = os.environ["SECRET_KEY"]
else:
    if not os.path.exists(_secret_file):
        open(_secret_file, "w").write(secrets.token_hex(32))
    app.secret_key = open(_secret_file).read().strip()
app.config["MAX_CONTENT_LENGTH"] = 12 * 1024 * 1024   # raw upload cap; photos are shrunk before saving
app.config.update(
    SESSION_COOKIE_HTTPONLY=True,
    SESSION_COOKIE_SAMESITE="Lax",
    SESSION_COOKIE_SECURE=REDIRECT_URI.startswith("https://"),
    PERMANENT_SESSION_LIFETIME=60 * 60 * 24 * 30,
)

# ---------------------------------------------------------------- database
SCHEMA = """
CREATE TABLE IF NOT EXISTS users(
  discord_id TEXT PRIMARY KEY, username TEXT, avatar TEXT,
  is_admin INTEGER DEFAULT 0, status TEXT DEFAULT 'none',
  char_id TEXT UNIQUE, char_name TEXT, class_name TEXT, item_level INTEGER,
  combat_power INTEGER, legion TEXT, level INTEGER, profile_image TEXT,
  refreshed_at INTEGER, created_at INTEGER, top10 INTEGER DEFAULT 0, alliance INTEGER DEFAULT 0, hide_officer INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS availability(
  discord_id TEXT, day INTEGER, hour INTEGER, PRIMARY KEY(discord_id, day, hour));
CREATE TABLE IF NOT EXISTS needs(
  discord_id TEXT, content TEXT, runs INTEGER, PRIMARY KEY(discord_id, content));
CREATE TABLE IF NOT EXISTS events(
  id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT, day TEXT, start_time TEXT, content TEXT, note TEXT, created_by TEXT);
CREATE TABLE IF NOT EXISTS team_plans(
  day INTEGER, hour INTEGER, content TEXT, plan TEXT, updated_by TEXT, PRIMARY KEY(day, hour, content));
CREATE TABLE IF NOT EXISTS ludra_slots(
  raid INTEGER, team INTEGER, slot INTEGER, discord_id TEXT, PRIMARY KEY(raid, team, slot));
CREATE TABLE IF NOT EXISTS ludra_raids(
  raid INTEGER PRIMARY KEY, mode TEXT, locked INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS class_masters(
  class_name TEXT, kind TEXT, discord_id TEXT, PRIMARY KEY(class_name, kind));
CREATE TABLE IF NOT EXISTS ludra_optout(
  discord_id TEXT PRIMARY KEY);
CREATE TABLE IF NOT EXISTS siege_kv(
  k TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS siege_signups(
  discord_id TEXT PRIMARY KEY, created_at INTEGER);
CREATE TABLE IF NOT EXISTS alts(
  char_id TEXT PRIMARY KEY, discord_id TEXT, char_name TEXT, class_name TEXT, item_level INTEGER, combat_power INTEGER,
  legion TEXT, level INTEGER, profile_image TEXT, refreshed_at INTEGER, created_at INTEGER);
CREATE TABLE IF NOT EXISTS looks(
  discord_id TEXT PRIMARY KEY, photo TEXT, created_at INTEGER);
CREATE TABLE IF NOT EXISTS look_votes(
  voter TEXT, target TEXT, score INTEGER, PRIMARY KEY(voter, target));
CREATE TABLE IF NOT EXISTS officer_log(
  id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER, actor TEXT, actor_name TEXT, what TEXT);
CREATE TABLE IF NOT EXISTS look_rounds(
  round_end TEXT, place INTEGER, discord_id TEXT, name TEXT, avg REAL, votes INTEGER, photo TEXT, PRIMARY KEY(round_end, place));
CREATE TABLE IF NOT EXISTS vacations(
  id INTEGER PRIMARY KEY AUTOINCREMENT, discord_id TEXT, start_date TEXT, end_date TEXT, note TEXT);
CREATE TABLE IF NOT EXISTS profiles(
  discord_id TEXT PRIMARY KEY, slug TEXT UNIQUE, data TEXT, updated_at INTEGER);
CREATE TABLE IF NOT EXISTS profile_likes(
  liker TEXT, target TEXT, created_at INTEGER, PRIMARY KEY(liker, target));
CREATE TABLE IF NOT EXISTS badges(
  discord_id TEXT, badge TEXT, awarded_at INTEGER, awarded_by TEXT, PRIMARY KEY(discord_id, badge));
CREATE TABLE IF NOT EXISTS profile_banners(
  discord_id TEXT PRIMARY KEY, photo TEXT, created_at INTEGER);
CREATE TABLE IF NOT EXISTS profile_photos(
  id INTEGER PRIMARY KEY AUTOINCREMENT, discord_id TEXT, pos INTEGER, photo TEXT, created_at INTEGER);
CREATE TABLE IF NOT EXISTS ludra_runs(
  id TEXT PRIMARY KEY, mode TEXT, day TEXT, start_time TEXT, note TEXT, weekly INTEGER DEFAULT 0, lay TEXT,
  created_by TEXT, result TEXT, repeated INTEGER DEFAULT 0, tbd INTEGER DEFAULT 0, created_at INTEGER);
CREATE TABLE IF NOT EXISTS ludra_signups(
  run_id TEXT, discord_id TEXT, team INTEGER, joined_at INTEGER, PRIMARY KEY(run_id, discord_id));
CREATE TABLE IF NOT EXISTS ludra_proofs(
  run_id TEXT PRIMARY KEY, photo TEXT, note TEXT, submitted_by TEXT, created_at INTEGER, status TEXT,
  reviewed_by TEXT, reviewed_at INTEGER, reason TEXT);
CREATE TABLE IF NOT EXISTS siege_entries(
  siege TEXT, discord_id TEXT, status TEXT, created_at INTEGER, PRIMARY KEY(siege, discord_id));
CREATE TABLE IF NOT EXISTS siege_plans(
  siege TEXT PRIMARY KEY, plan TEXT);
CREATE TABLE IF NOT EXISTS siege_prefs(
  discord_id TEXT PRIMARY KEY, auto INTEGER DEFAULT 0, buddies TEXT);
"""


DATABASE_URL = os.environ.get("DATABASE_URL", "")
USE_PG = DATABASE_URL.startswith("postgres")
if USE_PG:
    import psycopg2
    import psycopg2.extras
    INTEGRITY_ERRORS = (sqlite3.IntegrityError, psycopg2.IntegrityError)
else:
    INTEGRITY_ERRORS = (sqlite3.IntegrityError,)


class PgConn:
    """Small sqlite-style wrapper so the same queries run on Postgres (used on free hosting)."""

    def __init__(self):
        self.conn = psycopg2.connect(DATABASE_URL)
        self.conn.autocommit = False

    def _cur(self):
        return self.conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor)

    def execute(self, sql, params=()):
        cur = self._cur()
        cur.execute(sql.replace("?", "%s"), params)
        return cur

    def executemany(self, sql, seq):
        cur = self._cur()
        cur.executemany(sql.replace("?", "%s"), seq)
        return cur

    def commit(self):
        self.conn.commit()

    def rollback(self):
        self.conn.rollback()

    def close(self):
        self.conn.close()


def db():
    if "db" not in g:
        if USE_PG:
            g.db = PgConn()
        else:
            g.db = sqlite3.connect(DB_PATH)
            g.db.row_factory = sqlite3.Row
    return g.db


@app.teardown_appcontext
def close_db(_):
    d = g.pop("db", None)
    if d:
        d.close()


def migrate_stage_keys(c):
    """Stage 3 and 4 now have an Arkanis and a Deus option. Older picks carry over to both so nobody loses a need."""
    for old in ("t3", "t4"):
        for new in (old + "_arkanis", old + "_deus"):
            c.execute("INSERT INTO needs(discord_id, content, runs) SELECT discord_id, ?, runs FROM needs n WHERE n.content=? "
                      "AND NOT EXISTS (SELECT 1 FROM needs x WHERE x.discord_id=n.discord_id AND x.content=?)", (new, old, new))
    c.execute("DELETE FROM needs WHERE content IN ('t3','t4')")
    c.execute("UPDATE events SET content='' WHERE content IN ('t3','t4')")
    c.execute("DELETE FROM team_plans WHERE content IN ('t3','t4')")
    c.commit()


def migrate_top10(c):
    """Officers can mark someone as top 10 in a category (gold border). Adds the column to older databases and
    flags zessai and xane once, when the column is first created."""
    if USE_PG:
        exists = c.execute("SELECT 1 FROM information_schema.columns WHERE table_name='users' AND column_name='top10'").fetchone()
    else:
        exists = "top10" in [r[1] for r in c.execute("PRAGMA table_info(users)").fetchall()]
    if exists:
        return
    c.execute("ALTER TABLE users ADD COLUMN top10 INTEGER DEFAULT 0")
    c.execute("UPDATE users SET top10=1 WHERE lower(char_name) IN ('zessai','xane')")
    c.commit()


def migrate_alliance(c):
    """Members whose character is not in the legion can join as alliance. Adds the flag to older databases."""
    if USE_PG:
        exists = c.execute("SELECT 1 FROM information_schema.columns WHERE table_name='users' AND column_name='alliance'").fetchone()
    else:
        exists = "alliance" in [r[1] for r in c.execute("PRAGMA table_info(users)").fetchall()]
    if exists:
        return
    c.execute("ALTER TABLE users ADD COLUMN alliance INTEGER DEFAULT 0")
    c.commit()


def migrate_hide_officer(c):
    """Someone can have officer powers on the site without showing up as an officer on the roster. Adds the flag to older databases."""
    if USE_PG:
        exists = c.execute("SELECT 1 FROM information_schema.columns WHERE table_name='users' AND column_name='hide_officer'").fetchone()
    else:
        exists = "hide_officer" in [r[1] for r in c.execute("PRAGMA table_info(users)").fetchall()]
    if exists:
        return
    c.execute("ALTER TABLE users ADD COLUMN hide_officer INTEGER DEFAULT 0")
    c.commit()


def migrate_ludra_lock(c):
    """Officers can lock a Ludra raid so only officers can change it. Adds the flag to older databases."""
    if USE_PG:
        exists = c.execute("SELECT 1 FROM information_schema.columns WHERE table_name='ludra_raids' AND column_name='locked'").fetchone()
    else:
        exists = "locked" in [r[1] for r in c.execute("PRAGMA table_info(ludra_raids)").fetchall()]
    if exists:
        return
    c.execute("ALTER TABLE ludra_raids ADD COLUMN locked INTEGER DEFAULT 0")
    c.commit()


def init_db():
    if USE_PG:
        c = PgConn()
        schema = SCHEMA.replace("INTEGER PRIMARY KEY AUTOINCREMENT", "SERIAL PRIMARY KEY").replace("INTEGER", "BIGINT")
        for stmt in [x.strip() for x in schema.split(";") if x.strip()]:
            c.execute(stmt)
        c.commit()
        migrate_top10(c)
        migrate_alliance(c)
        migrate_ludra_lock(c)
        migrate_hide_officer(c)
        migrate_stage_keys(c)
        c.close()
        return
    c = sqlite3.connect(DB_PATH)
    c.executescript(SCHEMA)
    c.commit()
    migrate_top10(c)
    migrate_alliance(c)
    migrate_ludra_lock(c)
    migrate_hide_officer(c)
    migrate_stage_keys(c)
    c.close()


# ---------------------------------------------------------------- helpers
def current_user():
    did = session.get("discord_id")
    if not did:
        return None
    row = db().execute("SELECT * FROM users WHERE discord_id=?", (did,)).fetchone()
    if row and row["discord_id"] in ADMIN_IDS and not row["is_admin"]:
        db().execute("UPDATE users SET is_admin=1 WHERE discord_id=?", (did,))
        db().commit()
        row = db().execute("SELECT * FROM users WHERE discord_id=?", (did,)).fetchone()
    return row


def clean_name(html):
    return re.sub(r"<[^>]+>", "", html or "")


@app.before_request
def csrf_guard():
    if request.method in ("POST", "PUT", "DELETE") and request.path.startswith("/api/"):
        origin = request.headers.get("Origin")
        if origin and origin.rstrip("/") != request.host_url.rstrip("/"):
            return jsonify(error="bad origin"), 403
        if request.method != "DELETE" and not request.is_json and request.content_length:
            # photo uploads are multipart; a custom header cannot be sent by a cross-site form, so it stands in for JSON
            if (request.path in ("/api/looks", "/api/profile/photos", "/api/profile/banner") or re.fullmatch(r"/api/ludra/runs/[0-9a-f]{1,32}/proof", request.path)) \
                    and request.headers.get("X-Requested-With") == "xoxo-hub":
                return None
            return jsonify(error="json required"), 415


def need_login(fn):
    def wrapper(*a, **k):
        u = current_user()
        if not u:
            return jsonify(error="not signed in"), 401
        g.user = u
        return fn(*a, **k)
    wrapper.__name__ = fn.__name__
    return wrapper


def is_member(u):
    """Signed in, character claimed and (if required) approved."""
    if u["is_admin"]:
        return True
    return bool(u["char_id"]) and (u["status"] == "approved" or not REQUIRE_APPROVAL)


def need_member(fn):
    @need_login
    def wrapper(*a, **k):
        if not is_member(g.user):
            return jsonify(error="not approved"), 403
        return fn(*a, **k)
    wrapper.__name__ = fn.__name__
    return wrapper


def need_admin(fn):
    @need_login
    def wrapper(*a, **k):
        if not g.user["is_admin"]:
            return jsonify(error="officers only"), 403
        return fn(*a, **k)
    wrapper.__name__ = fn.__name__
    return wrapper


def who_name(did):
    """Character name for a Discord id (Discord name if they have no character), for the officer log."""
    r = db().execute("SELECT char_name, username FROM users WHERE discord_id=?", (did,)).fetchone()
    return (r["char_name"] or r["username"] or "someone") if r else "someone"


OFFICER_LOG_DAYS = 90


def olog(what):
    """Writes one line to the officer activity log on the Leadership tab ("<officer> <what>"). Kept for OFFICER_LOG_DAYS.
    The caller commits."""
    c, now = db(), int(time.time())
    c.execute("INSERT INTO officer_log(at, actor, actor_name, what) VALUES(?,?,?,?)",
              (now, g.user["discord_id"], g.user["char_name"] or g.user["username"] or "An officer", what))
    c.execute("DELETE FROM officer_log WHERE at<?", (now - OFFICER_LOG_DAYS * 86400,))


_throttle = {}


def throttle(key, seconds):
    now = time.time()
    if now - _throttle.get(key, 0) < seconds:
        return False
    _throttle[key] = now
    return True


# ---------------------------------------------------------------- NC lookups
def nc_search(keyword):
    r = requests.get(
        NC_SEARCH,
        params={"keyword": keyword, "serverId": SERVER_ID, "region": REGION, "localeInfo": "en-US", "page": 1, "size": 20},
        headers=NC_HEADERS, timeout=10,
    )
    r.raise_for_status()
    out = []
    for c in r.json().get("list", []):
        if c.get("serverId") != SERVER_ID or c.get("race") != RACE_ID:
            continue
        img = c.get("profileImageUrl") or ""
        if img.startswith("/"):
            img = "https://profileimg.plaync.com" + img
        out.append({"characterId": c["characterId"], "name": clean_name(c["name"]), "level": c.get("level"), "pcId": c.get("pcId"), "image": img})
    return out


def nc_info(character_id):
    """Authoritative profile from NC. Returns dict or None."""
    r = requests.get(
        NC_INFO,
        params={"lang": "en-US", "region": REGION, "characterId": unquote(character_id), "serverId": SERVER_ID},
        headers=NC_HEADERS, timeout=10,
    )
    if r.status_code != 200:
        return None
    d = r.json()
    p = d.get("profile") or {}
    il = None
    for s in (d.get("stat") or {}).get("statList", []):
        nm = (s.get("name") or "").lower()
        if "item level" in nm or "아이템레벨" in nm.replace(" ", ""):
            il = s.get("value")
    return {
        "char_id": p.get("characterId"), "char_name": p.get("characterName"), "class_name": p.get("className"),
        "level": p.get("characterLevel"), "combat_power": p.get("combatPower"), "legion": p.get("regionName") or "",
        "race_id": p.get("raceId"), "server_id": p.get("serverId"), "profile_image": p.get("profileImage"), "item_level": il,
    }


NC_EQUIP = "https://aion2.plaync.com/api/character/equipment"
NC_ICON = "https://assets.playnccdn.com/"
GEAR_TTL = 1800             # a character's gear is fetched from Aion 2 at most every 30 minutes
_gear_cache = {}
_gear_asks = {}             # member id -> times of their recent fresh lookups


def nc_gear(character_id):
    """Equipped gear, skins, wings and pet from Aion 2, trimmed to what the roster shows. Returns dict or None."""
    hit = _gear_cache.get(character_id)
    if hit and time.time() - hit[0] < GEAR_TTL:
        return hit[1]
    r = requests.get(NC_EQUIP, params={"lang": "en-US", "region": REGION, "characterId": unquote(character_id), "serverId": SERVER_ID},
                     headers=NC_HEADERS, timeout=10)
    if r.status_code != 200:
        return None
    d = r.json()

    def item(x):
        if not isinstance(x, dict) or not x.get("name"):
            return None
        icon = x.get("icon") or ""
        return {"name": x.get("name"), "grade": x.get("grade") or "", "icon": icon if icon.startswith(NC_ICON) else "",
                "slot": x.get("slotPosName") or "", "pos": x.get("slotPos") or 0,
                "enchant": x.get("enchantLevel") or 0, "exceed": x.get("exceedLevel") or 0, "level": x.get("level") or 0}
    eq, pw = d.get("equipment") or {}, d.get("petwing") or {}
    out = {"gear": sorted(filter(None, map(item, eq.get("equipmentList") or [])), key=lambda x: x["pos"]),
           "skins": sorted(filter(None, map(item, eq.get("skinList") or [])), key=lambda x: x["pos"]),
           "wing": item(pw.get("wing")), "wingSkin": item(pw.get("wingSkin")), "pet": item(pw.get("pet"))}
    _gear_cache[character_id] = (time.time(), out)
    if len(_gear_cache) > 500:          # keep the cache small: drop the oldest half
        for k in sorted(_gear_cache, key=lambda k: _gear_cache[k][0])[:250]:
            _gear_cache.pop(k, None)
    return out


def legion_ok(info):
    return (
        info and info["server_id"] == SERVER_ID and info["race_id"] == RACE_ID
        and (info["legion"] or "").strip().lower() == LEGION_NAME.lower()
    )


# ---------------------------------------------------------------- auth
def discord_configured():
    return bool(DISCORD_CLIENT_ID and DISCORD_CLIENT_SECRET)


def safe_next(v):
    """Where to land after signing in: only a page on this site (a path like /new/), never another website."""
    v = (v or "").strip()
    if not v.startswith("/") or v.startswith("//") or v.startswith("/\\") or any(ch in v for ch in "\r\n"):
        return HUB
    return v


def back_with_error(dest, code):
    """Send someone back to the page they started signing in from, with a short reason the header shows under SIGN IN."""
    dest = safe_next(dest)
    return redirect(dest + ("&" if "?" in dest else "?") + "signin_err=" + code)


@app.route("/auth/login")
def auth_login():
    if not discord_configured():
        return back_with_error(request.args.get("next"), "discord_not_configured")
    session["next"] = safe_next(request.args.get("next"))
    state = secrets.token_urlsafe(24)
    session["oauth_state"] = state
    q = urlencode({"client_id": DISCORD_CLIENT_ID, "redirect_uri": REDIRECT_URI, "response_type": "code",
                   "scope": "identify", "state": state, "prompt": "none"})
    return redirect("https://discord.com/oauth2/authorize?" + q)


@app.route("/auth/callback")
def auth_callback():
    if request.args.get("error"):
        return back_with_error(session.pop("next", HUB), "denied")
    if not request.args.get("state") or request.args.get("state") != session.pop("oauth_state", None):
        return back_with_error(session.pop("next", HUB), "state")
    tok = requests.post(
        "https://discord.com/api/oauth2/token",
        data={"client_id": DISCORD_CLIENT_ID, "client_secret": DISCORD_CLIENT_SECRET, "grant_type": "authorization_code",
              "code": request.args.get("code", ""), "redirect_uri": REDIRECT_URI},
        headers={"Content-Type": "application/x-www-form-urlencoded"}, timeout=10,
    )
    if tok.status_code != 200:
        return back_with_error(session.pop("next", HUB), "token")
    me = requests.get("https://discord.com/api/users/@me",
                      headers={"Authorization": "Bearer " + tok.json()["access_token"]}, timeout=10)
    if me.status_code != 200:
        return back_with_error(session.pop("next", HUB), "profile")
    m = me.json()
    upsert_user(str(m["id"]), m.get("global_name") or m.get("username"), m.get("avatar"))
    session.permanent = True
    session["discord_id"] = str(m["id"])
    return redirect(safe_next(session.pop("next", HUB)))   # back to the page they signed in from


def upsert_user(did, username, avatar):
    d = db()
    if d.execute("SELECT 1 FROM users WHERE discord_id=?", (did,)).fetchone():
        d.execute("UPDATE users SET username=?, avatar=? WHERE discord_id=?", (username, avatar, did))
    else:
        d.execute("INSERT INTO users(discord_id, username, avatar, is_admin, created_at) VALUES(?,?,?,?,?)",
                  (did, username, avatar, 1 if did in ADMIN_IDS else 0, int(time.time())))
    d.commit()


@app.route("/auth/dev")
def auth_dev():
    """Local testing only (DEV_LOGIN=1, requests from this PC). Never enable on a public server."""
    if not DEV_LOGIN or request.remote_addr not in ("127.0.0.1", "::1"):
        return "disabled", 404
    name = re.sub(r"[^A-Za-z0-9_]", "", request.args.get("name", "tester"))[:24] or "tester"
    did = "dev_" + name.lower()
    upsert_user(did, name, None)
    if name.lower() == "admin":
        db().execute("UPDATE users SET is_admin=1 WHERE discord_id=?", (did,))
        db().commit()
    session.permanent = True
    session["discord_id"] = did
    return redirect(safe_next(request.args.get("next")))


@app.route("/auth/logout", methods=["POST"])
def auth_logout():
    session.clear()
    return jsonify(ok=True)


@app.route("/api/session")
def api_session():
    """Light sign-in check for the XO pages' header (no character refresh, unlike /api/me)."""
    row = current_user()
    cfg = {"discordConfigured": discord_configured(), "devLogin": DEV_LOGIN}
    if not row:
        return jsonify(user=None, config=cfg)
    out = {"discordId": row["discord_id"], "username": row["username"], "avatar": row["avatar"], "rank": rank_of(row),
           "profile": profile_slug(row)}
    if row["is_admin"]:
        # officers see how many people are waiting for approval
        out["waiting"] = db().execute("SELECT COUNT(*) AS n FROM users WHERE status='pending' AND char_id IS NOT NULL").fetchone()["n"]
    return jsonify(user=out, config=cfg)


@app.route("/api/legion-summary")
def api_legion_summary():
    """Public numbers for the Aion 2 intro screen: member count, Ludra raids, and the next event's title and time.
    Nothing personal: no names, no Discord details."""
    c = db()
    members = c.execute("SELECT COUNT(*) AS n FROM users WHERE char_id IS NOT NULL AND (status='approved' OR ?=0)",
                        (1 if REQUIRE_APPROVAL else 0,)).fetchone()["n"]
    raids = len(ludra_entries(pacific_now().date().isoformat()))   # Ludra runs planned from today on
    nxt = c.execute("SELECT title, day, start_time FROM events WHERE day >= ? ORDER BY day, start_time LIMIT 1",
                    (date.today().isoformat(),)).fetchone()
    return jsonify(members=members, ludraRaids=raids, invite=DISCORD_INVITE,
                   next={"title": nxt["title"], "day": nxt["day"], "time": nxt["start_time"]} if nxt else None)


# ---------------------------------------------------------------- pages
# the legion hub (Aion 2)
@app.route(HUB)
@app.route(HUB + "/")
def hub_page():
    return send_from_directory(os.path.join(BASE, "static"), "index.html")


# the XO site: plain files from the repo root. Only page and media files are served, never this server
# folder, hidden files (.env, .git) or anything else in the repo.
SITE_TYPES = {".html", ".css", ".js", ".webp", ".png", ".jpg", ".jpeg", ".gif", ".svg", ".ico", ".woff", ".woff2"}


@app.route("/")
def site_home():
    # the redesign is the homepage; its pages use links relative to /new/, so the main address forwards there
    return redirect("/new/")


@app.route("/<path:p>")
def site_file(p):
    parts = p.split("/")
    if parts[0] == "server" or parts[:2] == ["new", "mockups"] or any(s.startswith(".") for s in parts):   # mockups are local drafts
        return "Not found", 404
    full = os.path.join(ROOT, *parts)
    if os.path.isdir(full):
        if not p.endswith("/"):
            return redirect("/" + p + "/")           # so a folder page's relative links work (/new -> /new/)
        p, full = p + "index.html", os.path.join(full, "index.html")
    if os.path.splitext(p)[1].lower() not in SITE_TYPES or not os.path.isfile(full):
        return "Not found", 404
    return send_from_directory(ROOT, p)


def public_user(u):
    return {
        "discordId": u["discord_id"], "username": u["username"], "avatar": u["avatar"], "isAdmin": bool(u["is_admin"]),
        "status": u["status"], "alliance": bool(u["alliance"]),
        "character": None if not u["char_id"] else {
            "name": u["char_name"], "className": u["class_name"], "itemLevel": u["item_level"], "combatPower": u["combat_power"],
            "legion": u["legion"], "level": u["level"], "image": u["profile_image"], "top10": bool(u["top10"]),
            "bestLook": u["discord_id"] in look_winners(), "classMaster": class_master_map().get(u["discord_id"], []),
            "role": role_of_row(u), "refreshedAt": u["refreshed_at"],
        },
    }


@app.route("/api/me")
def api_me():
    u = current_user()
    cfg = {"legion": LEGION_NAME, "brand": BRAND, "days": DAYS, "hours": HOURS, "content": CONTENT, "requireApproval": REQUIRE_APPROVAL, "ludraMin": LUDRA_MIN_IL, "ludraSelect": LUDRA_SELECT_IL,
           "discordConfigured": discord_configured(), "devLogin": DEV_LOGIN, "server": "Israphel (Asmodian, North America West)"}
    if not u:
        return jsonify(user=None, config=cfg)
    if u["char_id"] and time.time() - (u["refreshed_at"] or 0) > 6 * 3600 and throttle(("auto", u["discord_id"]), 900):  # keep gear and battle power fresh for active members
        try:
            refresh_user(u["discord_id"])
            u = current_user() or u
        except Exception:
            pass
    out = public_user(u)
    out["member"] = is_member(u) and bool(u["char_id"] or u["is_admin"])
    return jsonify(user=out, config=cfg)


# ---------------------------------------------------------------- character claim
@app.route("/api/characters/search")
@need_login
def api_search():
    q = (request.args.get("q") or "").strip()
    if not q:
        return jsonify(results=[])
    if not throttle(("s", g.user["discord_id"]), 0.8):
        return jsonify(error="slow down"), 429
    try:
        found = nc_search(q)
        found.sort(key=lambda c: c["name"].lower() != q.lower())  # exact name first, so one-letter names are easy to find
        return jsonify(results=found)
    except requests.RequestException:
        return jsonify(error="The Aion 2 character service did not answer. Try again in a moment."), 502


def card_json(info):
    return {"name": info["char_name"], "className": info["class_name"], "level": info["level"], "itemLevel": info["item_level"],
            "combatPower": info["combat_power"], "legion": info["legion"] or "", "image": info["profile_image"]}


@app.route("/api/characters/preview")
@need_login
def api_preview():
    """The character card shown right after someone picks a character, before they claim it."""
    cid = request.args.get("characterId", "")
    if not cid:
        return jsonify(error="No character chosen."), 400
    if not throttle(("p", g.user["discord_id"]), 0.8):
        return jsonify(error="slow down"), 429
    try:
        info = nc_info(cid)
    except requests.RequestException:
        return jsonify(error="The Aion 2 character service did not answer. Try again in a moment."), 502
    if not info or not info["char_id"]:
        return jsonify(error="Character not found."), 404
    other = db().execute("SELECT discord_id FROM users WHERE char_id=?", (info["char_id"],)).fetchone() \
        or db().execute("SELECT discord_id FROM alts WHERE char_id=?", (info["char_id"],)).fetchone()
    same_world = info["server_id"] == SERVER_ID and info["race_id"] == RACE_ID
    return jsonify(card=card_json(info), inLegion=bool(legion_ok(info)), canAlliance=bool(same_world and not legion_ok(info)), claimed=bool(other),
                   mine=bool(other and other["discord_id"] == g.user["discord_id"]))


CM_KINDS = ("pvp", "pve")


def class_master_map():
    """discord id -> ['pvp', 'pve'] for the people an officer picked as a class master. A pick only counts while that person is
    still an approved XOXO member of the class they were picked for."""
    if "class_masters" not in g:
        rows = db().execute(
            "SELECT cm.kind, cm.discord_id FROM class_masters cm JOIN users u ON u.discord_id=cm.discord_id "
            "WHERE u.class_name=cm.class_name AND u.char_id IS NOT NULL AND COALESCE(u.alliance, 0)=0 AND (u.status='approved' OR ?=0)",
            (1 if REQUIRE_APPROVAL else 0,)).fetchall()
        out = {}
        for r in rows:
            out.setdefault(r["discord_id"], []).append(r["kind"])
        g.class_masters = {k: sorted(v, key=CM_KINDS.index) for k, v in out.items()}
    return g.class_masters


def class_masters_state():
    """Two spots per class, PvP and PvE. Officers also get each spot's member id and who can be picked for it."""
    people = approved_members()
    picks = {(r["class_name"], r["kind"]): r["discord_id"] for r in db().execute("SELECT class_name, kind, discord_id FROM class_masters").fetchall()}
    officer, me = bool(g.user["is_admin"]), g.user["discord_id"]
    out = []
    for cls in CLASS_ORDER:
        row = {"className": cls}
        for kind in CM_KINDS:
            m = people.get(picks.get((cls, kind)))
            held = bool(m) and not m["alliance"] and m["className"] == cls
            row[kind] = {**{k: v for k, v in m.items() if k != "id"}, "me": m["id"] == me} if held else None
            if officer:
                row[kind + "Id"] = m["id"] if held else None
        if officer:
            row["candidates"] = sorted(({"id": m["id"], "name": m["name"], "combatPower": m["combatPower"], "itemLevel": m["itemLevel"]}
                                        for m in people.values() if m["className"] == cls and not m["alliance"]), key=lambda x: -(x["combatPower"] or 0))
        out.append(row)
    return {"classes": out}


@app.route("/api/class-masters")
@need_member
def api_class_masters():
    return jsonify(class_masters_state())


@app.route("/api/class-masters", methods=["PUT"])
@need_admin
def api_class_masters_set():
    """Officers choose who fills a class's PvP or PvE spot, or empty it with id null. Only XOXO members of that class can be chosen."""
    b = request.get_json(silent=True) or {}
    cls, kind, did = b.get("className"), b.get("kind"), b.get("id")
    if cls not in CLASS_ORDER or kind not in CM_KINDS or (did is not None and not isinstance(did, str)):
        return jsonify(error="Bad request."), 400
    if did:
        m = approved_members().get(did)
        if not m or m["alliance"] or m["className"] != cls:
            return jsonify(error=f"Only {BRAND} members who play {cls} can fill this spot."), 400
    c = db()
    c.execute("DELETE FROM class_masters WHERE class_name=? AND kind=?", (cls, kind))
    if did:
        c.execute("INSERT INTO class_masters(class_name, kind, discord_id) VALUES(?,?,?)", (cls, kind, did))
    olog(f"made {who_name(did)} the {kind} Class Master for {cls}" if did else f"cleared the {kind} Class Master for {cls}")
    c.commit()
    g.pop("class_masters", None)
    return jsonify(class_masters_state())


# ---------------------------------------------------------------- leadership: the leader, then officers in the order officers set
def leadership():
    """(leader row or None, the other officers in order). Only officers with a claimed character count. Once an officer is chosen as
    leader, only that person can pass leadership on. Officers nobody has placed yet follow the placed ones, best gear score first."""
    if "leadership" not in g:
        rows = db().execute("SELECT * FROM users WHERE is_admin=1 AND COALESCE(hide_officer, 0)=0 AND char_id IS NOT NULL AND (status='approved' OR ?=0)",
                            (1 if REQUIRE_APPROVAL else 0,)).fetchall()
        chosen = kv_get("leader_id")
        try:
            order = [x for x in json.loads(kv_get("officer_order") or "[]") if isinstance(x, str)]
        except ValueError:
            order = []
        pos = {d: i for i, d in enumerate(order)}
        lead = next((r for r in rows if r["discord_id"] == chosen), None)
        rest = sorted((r for r in rows if not lead or r["discord_id"] != lead["discord_id"]),
                      key=lambda r: (pos.get(r["discord_id"], len(pos)), -(r["item_level"] or 0), r["char_name"] or ""))
        g.leadership = (lead, rest)
    return g.leadership


def leader_id():
    lead = leadership()[0]
    return lead["discord_id"] if lead else None


def role_of_row(r):
    """'leader', 'officer' or None for a users row; shown as a tag and an animated border on the person's card. An officer who chose
    to be hidden keeps every officer power on the site but shows up as a normal member."""
    if r["discord_id"] == leader_id():
        return "leader"
    return "officer" if r["is_admin"] and not r["hide_officer"] else None


def leadership_info():
    """What the roster page needs to offer the right controls: choose a leader (while there is none) or pass leadership (leader only)."""
    lead, rest = leadership()
    can_pass = bool(lead) and lead["discord_id"] == g.user["discord_id"]
    can_select = bool(g.user["is_admin"]) and not lead
    info = {"hasLeader": bool(lead), "canPass": can_pass, "canSelect": can_select}
    if can_pass or can_select:
        info["officers"] = [{"id": r["discord_id"], "name": r["char_name"]} for r in rest]
    return info


@app.route("/api/leader", methods=["POST"])
@need_admin
def api_leader_set():
    """Choose the leader while there is none (any officer can), or pass leadership on (only the leader can)."""
    did = (request.get_json(silent=True) or {}).get("id")
    lead, rest = leadership()
    if lead and g.user["discord_id"] != lead["discord_id"]:
        return jsonify(error="Only the leader can pass leadership."), 403
    if not isinstance(did, str) or not any(r["discord_id"] == did for r in rest):
        return jsonify(error="Pick an officer who has a character on the roster."), 400
    if lead:
        # the old leader goes to the front of the officers
        order = [lead["discord_id"]] + [r["discord_id"] for r in rest if r["discord_id"] != did]
        kv_set("officer_order", json.dumps(order))
    kv_set("leader_id", did)
    olog(f"made {who_name(did)} the legion leader")
    db().commit()
    g.pop("leadership", None)
    return jsonify(ok=True)


@app.route("/api/officers/move", methods=["POST"])
@need_admin
def api_officer_move():
    """Moves an officer one place earlier or later in the officer order. Any officer can do it; members cannot."""
    b = request.get_json(silent=True) or {}
    did, step = b.get("id"), b.get("dir")
    ids = [r["discord_id"] for r in leadership()[1]]
    if did not in ids or step not in (-1, 1):
        return jsonify(error="Bad request."), 400
    i = ids.index(did)
    j = i + step
    if 0 <= j < len(ids):
        ids[i], ids[j] = ids[j], ids[i]
        kv_set("officer_order", json.dumps(ids))
        olog(f"moved {who_name(did)} {'up' if step < 0 else 'down'} in the officer order")
        db().commit()
        g.pop("leadership", None)
    return jsonify(ok=True)


def roster_cards(everyone):
    """Approved members' cards: the leader, then the officers in the order officers set, then everyone else by item level (gear
    score), highest first. `everyone` adds the alliance members."""
    only_legion = "" if everyone else " AND COALESCE(alliance, 0)=0"
    rows = db().execute(
        "SELECT * FROM users WHERE char_id IS NOT NULL AND (status='approved' OR ?=0)" + only_legion +
        " ORDER BY COALESCE(item_level, 0) DESC, char_name", (1 if REQUIRE_APPROVAL else 0,)).fetchall()
    out = []
    for r in rows:
        c = {"name": r["char_name"], "className": r["class_name"], "level": r["level"], "itemLevel": r["item_level"],
             "combatPower": r["combat_power"], "legion": r["legion"] or "", "image": r["profile_image"], "me": r["discord_id"] == g.user["discord_id"],
             "top10": bool(r["top10"]), "bestLook": r["discord_id"] in look_winners(), "alliance": bool(r["alliance"]),
             "classMaster": class_master_map().get(r["discord_id"], []), "role": role_of_row(r), "_id": r["discord_id"],
             "profile": profile_slug(r), "cid": r["char_id"], "refreshedAt": r["refreshed_at"]}
        if g.user["is_admin"]:
            c["discord"] = r["username"]
            c["id"] = r["discord_id"]
        out.append(c)
    for r in db().execute("SELECT a.*, u.username FROM alts a JOIN users u ON u.discord_id=a.discord_id "
                          "WHERE u.char_id IS NOT NULL AND (u.status='approved' OR ?=0)", (1 if REQUIRE_APPROVAL else 0,)).fetchall():
        c = {"name": r["char_name"], "className": r["class_name"], "level": r["level"], "itemLevel": r["item_level"],
             "combatPower": r["combat_power"], "legion": r["legion"] or "", "image": r["profile_image"], "me": r["discord_id"] == g.user["discord_id"],
             "top10": False, "bestLook": False, "alt": True, "cid": r["char_id"], "refreshedAt": r["refreshed_at"]}
        if g.user["is_admin"]:
            c["discord"] = r["username"]
        out.append(c)
    place = {r["discord_id"]: i for i, r in enumerate(leadership()[1])}

    def order(c):
        if c.get("role") == "leader":
            return (0, 0, 0, "")
        if c.get("role") == "officer":
            return (1, place.get(c["_id"], len(place)), 0, "")
        return (2, 0, -(c["itemLevel"] or 0), c["name"] or "")
    out.sort(key=order)
    for c in out:
        c.pop("_id", None)
    return out


@app.route("/api/roster")
@need_member
def api_roster():
    return jsonify(roster=roster_cards(False), leadership=leadership_info())


@app.route("/api/alliance-roster")
@need_member
def api_alliance_roster():
    return jsonify(roster=roster_cards(True), leadership=leadership_info())


@app.route("/api/gear")
@need_member
def api_gear():
    """What a roster character has equipped and wears. Only characters on the roster (approved mains and their alts)."""
    cid = (request.args.get("cid") or "").strip()
    approved = 1 if REQUIRE_APPROVAL else 0
    known = cid and db().execute(
        "SELECT 1 FROM users WHERE char_id=? AND (status='approved' OR ?=0) UNION "
        "SELECT 1 FROM alts a JOIN users u ON u.discord_id=a.discord_id WHERE a.char_id=? AND (u.status='approved' OR ?=0)",
        (cid, approved, cid, approved)).fetchone()
    if not known:
        return jsonify(error="That character is not on the roster."), 404
    hit = _gear_cache.get(cid)
    if not (hit and time.time() - hit[0] < GEAR_TTL):
        # fresh lookups go to Aion 2: at most 20 a minute per member
        mine = [t for t in _gear_asks.get(g.user["discord_id"], []) if time.time() - t < 60]
        if len(mine) >= 20:
            return jsonify(error="Slow down a little. Try again in a minute."), 429
        _gear_asks[g.user["discord_id"]] = mine + [time.time()]
    try:
        out = nc_gear(cid)
    except (requests.RequestException, ValueError):
        out = None
    if out is None:
        return jsonify(error="Aion 2 didn't answer. Try again in a minute."), 502
    return jsonify(out)


@app.route("/api/claim", methods=["POST"])
@need_login
def api_claim():
    u = g.user
    if u["char_id"]:
        return jsonify(error="This Discord account already claimed a character."), 409
    body = request.get_json(silent=True) or {}
    cid = body.get("characterId", "")
    if not cid:
        return jsonify(error="No character chosen."), 400
    try:
        info = nc_info(cid)
    except requests.RequestException:
        return jsonify(error="The Aion 2 character service did not answer. Try again in a moment."), 502
    if not info or not info["char_id"]:
        return jsonify(error="Character not found."), 404
    if not legion_ok(info):
        # anyone on our server and faction can ask to join; the officer sees their legion and chooses alliance or XOXO when approving
        if not (info["server_id"] == SERVER_ID and info["race_id"] == RACE_ID) or not body.get("alliance"):
            return jsonify(ok=False, reason="not_in_legion", legion=info["legion"], name=info["char_name"])
    other = db().execute("SELECT discord_id FROM users WHERE char_id=?", (info["char_id"],)).fetchone() \
        or db().execute("SELECT discord_id FROM alts WHERE char_id=?", (info["char_id"],)).fetchone()
    if other:
        return jsonify(ok=False, reason="already_claimed"), 409
    status = "approved" if (u["is_admin"] or not REQUIRE_APPROVAL) else "pending"
    try:
        db().execute(
            "UPDATE users SET char_id=?, char_name=?, class_name=?, item_level=?, combat_power=?, legion=?, level=?, "
            "profile_image=?, refreshed_at=?, status=?, alliance=0 WHERE discord_id=?",
            (info["char_id"], info["char_name"], info["class_name"], info["item_level"], info["combat_power"], info["legion"],
             info["level"], info["profile_image"], int(time.time()), status, u["discord_id"]))
        db().commit()
    except INTEGRITY_ERRORS:
        db().rollback()
        return jsonify(ok=False, reason="already_claimed"), 409
    return jsonify(ok=True, status=status)


def refresh_user(did):
    row = db().execute("SELECT char_id FROM users WHERE discord_id=?", (did,)).fetchone()
    if not row or not row["char_id"]:
        return None
    info = nc_info(row["char_id"])
    if not info:
        return None
    db().execute("UPDATE users SET char_name=?, class_name=?, item_level=?, combat_power=?, legion=?, level=?, profile_image=?, "
                 "refreshed_at=? WHERE discord_id=?",
                 (info["char_name"], info["class_name"], info["item_level"], info["combat_power"], info["legion"], info["level"],
                  info["profile_image"], int(time.time()), did))
    db().commit()
    return info


def refresh_alt(char_id):
    info = nc_info(char_id)
    if not info:
        return None
    db().execute("UPDATE alts SET char_name=?, class_name=?, item_level=?, combat_power=?, legion=?, level=?, profile_image=?, refreshed_at=? "
                 "WHERE char_id=?", (info["char_name"], info["class_name"], info["item_level"], info["combat_power"], info["legion"],
                                      info["level"], info["profile_image"], int(time.time()), char_id))
    db().commit()
    return info


def refresh_alts_of(did):
    for r in db().execute("SELECT char_id FROM alts WHERE discord_id=?", (did,)).fetchall():
        refresh_alt(r["char_id"])


@app.route("/api/me/refresh", methods=["POST"])
@need_login
def api_refresh():
    if not throttle(("r", g.user["discord_id"]), 20):
        return jsonify(error="Please wait a few seconds between refreshes."), 429
    try:
        refresh_user(g.user["discord_id"])
        refresh_alts_of(g.user["discord_id"])
    except requests.RequestException:
        return jsonify(error="The Aion 2 character service did not answer."), 502
    return jsonify(ok=True)


# ---------------------------------------------------------------- officers: extra characters (alts)
def in_legion(r):
    return (r["legion"] or "").strip().lower() == LEGION_NAME.lower()


def alt_json(r):
    return {"id": r["char_id"], "name": r["char_name"], "className": r["class_name"], "level": r["level"], "itemLevel": r["item_level"],
            "combatPower": r["combat_power"], "legion": r["legion"] or "", "image": r["profile_image"], "legionOk": in_legion(r),
            "refreshedAt": r["refreshed_at"]}


@app.route("/api/me/alts", methods=["GET", "POST"])
@need_admin
def api_my_alts():
    me, c = g.user, db()
    if request.method == "GET":
        rows = c.execute("SELECT * FROM alts WHERE discord_id=? ORDER BY created_at", (me["discord_id"],)).fetchall()
        return jsonify(alts=[alt_json(r) for r in rows])
    if not me["char_id"]:
        return jsonify(error="Claim your main character first."), 400
    cid = (request.get_json(silent=True) or {}).get("characterId", "")
    if not cid:
        return jsonify(error="No character chosen."), 400
    try:
        info = nc_info(cid)
    except requests.RequestException:
        return jsonify(error="The Aion 2 character service did not answer. Try again in a moment."), 502
    if not info or not info["char_id"]:
        return jsonify(error="Character not found."), 404
    if not legion_ok(info):
        return jsonify(ok=False, reason="not_in_legion", legion=info["legion"], name=info["char_name"])
    if c.execute("SELECT 1 FROM users WHERE char_id=?", (info["char_id"],)).fetchone() or c.execute("SELECT 1 FROM alts WHERE char_id=?", (info["char_id"],)).fetchone():
        return jsonify(ok=False, reason="already_claimed"), 409
    now = int(time.time())
    try:
        c.execute("INSERT INTO alts(char_id, discord_id, char_name, class_name, item_level, combat_power, legion, level, profile_image, refreshed_at, created_at) "
                  "VALUES(?,?,?,?,?,?,?,?,?,?,?)",
                  (info["char_id"], me["discord_id"], info["char_name"], info["class_name"], info["item_level"], info["combat_power"],
                   info["legion"], info["level"], info["profile_image"], now, now))
        c.commit()
    except INTEGRITY_ERRORS:
        c.rollback()
        return jsonify(ok=False, reason="already_claimed"), 409
    return jsonify(ok=True)


@app.route("/api/alts/<path:cid>/main", methods=["POST"])
@need_admin
def api_alt_make_main(cid):
    """Swaps an alt with its owner's main: the alt becomes the main, the old main drops to an alt on the same Discord."""
    c, cid = db(), unquote(cid)
    alt = c.execute("SELECT * FROM alts WHERE char_id=?", (cid,)).fetchone()
    if not alt:
        return jsonify(error="That character is not an alt."), 404
    user = c.execute("SELECT * FROM users WHERE discord_id=?", (alt["discord_id"],)).fetchone()
    if not user:
        return jsonify(error="That Discord account is gone."), 404
    now = int(time.time())
    try:
        c.execute("DELETE FROM alts WHERE char_id=?", (cid,))
        c.execute("UPDATE users SET char_id=?, char_name=?, class_name=?, item_level=?, combat_power=?, legion=?, level=?, profile_image=?, "
                  "refreshed_at=? WHERE discord_id=?",
                  (alt["char_id"], alt["char_name"], alt["class_name"], alt["item_level"], alt["combat_power"], alt["legion"], alt["level"],
                   alt["profile_image"], alt["refreshed_at"], user["discord_id"]))
        if user["char_id"]:
            c.execute("INSERT INTO alts(char_id, discord_id, char_name, class_name, item_level, combat_power, legion, level, profile_image, refreshed_at, created_at) "
                      "VALUES(?,?,?,?,?,?,?,?,?,?,?)",
                      (user["char_id"], user["discord_id"], user["char_name"], user["class_name"], user["item_level"], user["combat_power"],
                       user["legion"], user["level"], user["profile_image"], user["refreshed_at"], now))
        c.commit()
    except INTEGRITY_ERRORS:
        c.rollback()
        return jsonify(error="Could not swap those characters."), 409
    return jsonify(ok=True)


@app.route("/api/alts/<path:cid>", methods=["DELETE"])
@need_admin
def api_alt_remove(cid):
    a = db().execute("SELECT char_name, discord_id FROM alts WHERE char_id=?", (unquote(cid),)).fetchone()
    db().execute("DELETE FROM alts WHERE char_id=?", (unquote(cid),))
    if a:
        olog(f"removed the alt {a['char_name']} from {who_name(a['discord_id'])}")
    db().commit()
    return jsonify(ok=True)


# ---------------------------------------------------------------- availability and needs
@app.route("/api/availability", methods=["GET", "PUT"])
@need_member
def api_availability():
    did = g.user["discord_id"]
    if request.method == "PUT":
        slots = (request.get_json(silent=True) or {}).get("slots", [])
        clean = {(int(d), int(h)) for d, h in slots if 0 <= int(d) <= 6 and int(h) in HOURS}
        c = db()
        c.execute("DELETE FROM availability WHERE discord_id=?", (did,))
        c.executemany("INSERT INTO availability VALUES(?,?,?)", [(did, d, h) for d, h in clean])
        c.commit()
    rows = db().execute("SELECT day, hour FROM availability WHERE discord_id=?", (did,)).fetchall()
    return jsonify(slots=[[r["day"], r["hour"]] for r in rows])


@app.route("/api/needs", methods=["GET", "PUT"])
@need_member
def api_needs():
    did = g.user["discord_id"]
    if request.method == "PUT":
        needs = (request.get_json(silent=True) or {}).get("needs", {})
        c = db()
        c.execute("DELETE FROM needs WHERE discord_id=?", (did,))
        for k, v in needs.items():
            if k in CONTENT_KEYS and int(v) > 0:
                runs = 99 if int(v) >= 99 else min(int(v), 14)   # 99 = as many runs as possible
                c.execute("INSERT INTO needs VALUES(?,?,?)", (did, k, runs))
        c.commit()
    rows = db().execute("SELECT content, runs FROM needs WHERE discord_id=?", (did,)).fetchall()
    return jsonify(needs={r["content"]: r["runs"] for r in rows})


# ---------------------------------------------------------------- vacations
def valid_date(s):
    try:
        return datetime.strptime(s, "%Y-%m-%d").date()
    except (TypeError, ValueError):
        return None


def vac_json(r):
    return {"id": r["id"], "discordId": r["discord_id"], "name": r["char_name"] or r["username"], "className": r["class_name"],
            "start": r["start_date"], "end": r["end_date"], "note": r["note"] or "", "top10": bool(r["top10"]),
            "bestLook": r["discord_id"] in look_winners()}


@app.route("/api/vacations", methods=["GET", "POST"])
@need_member
def api_vacations():
    u = g.user
    if request.method == "POST":
        b = request.get_json(silent=True) or {}
        s, e = valid_date(b.get("start")), valid_date(b.get("end") or b.get("start"))
        if not s or not e or e < s:
            return jsonify(error="Pick a valid start and end date."), 400
        db().execute("INSERT INTO vacations(discord_id, start_date, end_date, note) VALUES(?,?,?,?)",
                     (u["discord_id"], s.isoformat(), e.isoformat(), (b.get("note") or "")[:140]))
        db().commit()
    rows = db().execute(
        "SELECT v.*, u.char_name, u.username, u.class_name, u.top10 FROM vacations v JOIN users u USING(discord_id) "
        "WHERE v.end_date >= ?" + (" AND COALESCE(u.alliance, 0)=1" if u["alliance"] else "") + " ORDER BY v.start_date",
        (date.today().isoformat(),)).fetchall()      # alliance members never see XOXO members' vacations
    return jsonify(vacations=[vac_json(r) for r in rows])


@app.route("/api/vacations/<int:vid>", methods=["PUT", "DELETE"])
@need_member
def api_vacation_edit(vid):
    u = g.user
    row = db().execute("SELECT * FROM vacations WHERE id=?", (vid,)).fetchone()
    if not row:
        return jsonify(error="not found"), 404
    if row["discord_id"] != u["discord_id"] and not u["is_admin"]:
        return jsonify(error="You can only change your own vacation."), 403
    if request.method == "DELETE":
        db().execute("DELETE FROM vacations WHERE id=?", (vid,))
    else:
        b = request.get_json(silent=True) or {}
        s, e = valid_date(b.get("start")), valid_date(b.get("end"))
        if not s or not e or e < s:
            return jsonify(error="Pick a valid start and end date."), 400
        db().execute("UPDATE vacations SET start_date=?, end_date=?, note=? WHERE id=?",
                     (s.isoformat(), e.isoformat(), (b.get("note") or "")[:140], vid))
    db().commit()
    return jsonify(ok=True)


# ---------------------------------------------------------------- events (calendar)
def valid_time(t):
    try:
        datetime.strptime(t, "%H:%M")
        return True
    except (TypeError, ValueError):
        return False


def event_json(r):
    return {"id": r["id"], "title": r["title"], "day": r["day"], "time": r["start_time"], "content": r["content"] or "", "note": r["note"] or ""}


def event_fields(b):
    title = (b.get("title") or "").strip()[:80]
    day = valid_date(b.get("day"))
    t = b.get("time")
    content = b.get("content") or ""
    if not title or not day or not valid_time(t) or (content and content not in CONTENT_KEYS):
        return None
    return title, day.isoformat(), t, content, (b.get("note") or "")[:200]


@app.route("/api/events", methods=["GET", "POST"])
@need_member
def api_events():
    if request.method == "POST":
        if not g.user["is_admin"]:
            return jsonify(error="officers only"), 403
        f = event_fields(request.get_json(silent=True) or {})
        if not f:
            return jsonify(error="Add a title, date and time."), 400
        db().execute("INSERT INTO events(title, day, start_time, content, note, created_by) VALUES(?,?,?,?,?,?)", f + (g.user["discord_id"],))
        db().commit()
    since = pacific_now().date().replace(day=1).isoformat()
    rows = db().execute("SELECT * FROM events WHERE day >= ? ORDER BY day, start_time", (since,)).fetchall()
    # Ludra runs show to the people signed up for them, and to everyone while they still have open spots (a full run you're not in stays hidden).
    # They are changed on the Ludra page, so the Calendar can't edit them.
    me = g.user["discord_id"]
    mine = my_ludra_runs(me, since)
    runs = [{"id": "ludra-" + r["id"], "kind": "ludra", "runId": r["id"], "title": "Ludra · " + ("Hard mode" if r["mode"] == "hard" else "Normal mode"),
             "day": r["day"], "time": r["start_time"], "content": "ludra_hard" if r["mode"] == "hard" else "ludra_normal",
             "note": f"{len(placed)} of {LUDRA_SPOTS} signed up" + (f". {r['note']}" if r["note"] else ""), "mine": r["id"] in mine,
             "open": max(0, LUDRA_SPOTS - len(placed))}
            for r, placed in ludra_entries(since) if r["id"] in mine or len(placed) < LUDRA_SPOTS]
    # Abyss Siege every Thursday and Saturday. Changed on the Siege page.
    cur = siege_current()
    signed = siege_signed(cur, approved_members()) if cur else set()
    sieges = [{"id": "siege-" + k, "kind": "siege", "title": "Abyss Siege", "day": k, "time": siege_start(k).strftime("%H:%M"), "content": "",
               "note": f"{len(signed)} signed up" if k == cur else "Sign-ups open after the one before ends", "mine": k == cur and me in signed}
              for k in siege_upcoming(since=date.fromisoformat(since))]
    out = sorted([{**event_json(r), "kind": "event"} for r in rows] + runs + sieges, key=lambda e: (e["day"], e["time"]))
    return jsonify(events=out)


@app.route("/api/events/<int:eid>", methods=["PUT", "DELETE"])
@need_admin
def api_event_edit(eid):
    if request.method == "DELETE":
        db().execute("DELETE FROM events WHERE id=?", (eid,))
    else:
        f = event_fields(request.get_json(silent=True) or {})
        if not f:
            return jsonify(error="Add a title, date and time."), 400
        db().execute("UPDATE events SET title=?, day=?, start_time=?, content=?, note=? WHERE id=?", f + (eid,))
    db().commit()
    return jsonify(ok=True)


@app.route("/api/public/events")
def api_public_events():
    """Upcoming legion events for the main site's Event Schedule. Anyone can read it, so it
    carries only the title, the Pacific date and time, and the dungeon; never notes or who made it.
    Starts from yesterday so an event that began late last night can still show as live."""
    names = {c["key"]: c["name"] for c in CONTENT}
    since = (pacific_now().date() - timedelta(days=1)).isoformat()
    rows = db().execute("SELECT id, title, day, start_time, content FROM events WHERE day >= ? ORDER BY day, start_time LIMIT 12",
                        (since,)).fetchall()
    out = [{"id": r["id"], "kind": "event", "game": "Aion 2", "title": r["title"], "day": r["day"], "time": r["start_time"],
            "content": names.get(r["content"] or "", "")} for r in rows]
    # Ludra runs: ones with open spots, plus any the signed-in visitor is in. A full run they're not in stays hidden. Never who is in them.
    u = current_user()
    mine = my_ludra_runs(u["discord_id"] if u else None, since)
    out += [{"id": "ludra-" + r["id"], "kind": "raid", "mine": r["id"] in mine, "open": max(0, LUDRA_SPOTS - len(placed)), "game": "Aion 2", "title": "Ludra Raid",
             "day": r["day"], "time": r["start_time"], "content": ("Hard mode" if r["mode"] == "hard" else "Normal mode")
             + ("" if r["id"] in mine else f" · {LUDRA_SPOTS - len(placed)} spot{'s' if LUDRA_SPOTS - len(placed) != 1 else ''} left")}
            for r, placed in ludra_entries(since) if r["id"] in mine or len(placed) < LUDRA_SPOTS][:12]
    out += [{"id": "siege-" + k, "kind": "siege", "game": "Aion 2", "title": "Abyss Siege", "day": k, "time": siege_start(k).strftime("%H:%M"), "content": "Every Thu & Sat"}
            for k in [k for k in siege_upcoming(days=15, since=pacific_now().date() - timedelta(days=1))
                      if siege_start(k) + timedelta(hours=SIEGE_OPEN_HOURS) > pacific_now()][:2]]
    out.sort(key=lambda e: (e["day"], e["time"]))
    resp = jsonify(events=out[:12])
    resp.headers["Cache-Control"] = "no-store"   # a new or changed event shows on the main site straight away
    return resp


# ---------------------------------------------------------------- officers: members
@app.route("/api/admin/members")
@need_admin
def admin_members():
    rows = db().execute("SELECT * FROM users ORDER BY CASE status WHEN 'pending' THEN 0 ELSE 1 END, char_name").fetchall()
    alts = {}
    for a in db().execute("SELECT * FROM alts ORDER BY created_at").fetchall():
        alts.setdefault(a["discord_id"], []).append(alt_json(a))
    out = []
    for r in rows:
        d = public_user(r)
        d["legionOk"] = in_legion(r) or bool(r["alliance"])     # alliance members are expected to be in other legions
        d["refreshedAt"] = r["refreshed_at"]
        d["alts"] = alts.get(r["discord_id"], [])
        d["isLeader"] = r["discord_id"] == leader_id()
        d["hideOfficer"] = bool(r["hide_officer"])
        out.append(d)
    return jsonify(members=out)


@app.route("/api/admin/leadership")
@need_admin
def admin_leadership():
    """Everything the officers-only Leadership tab shows: what needs doing, the leader and officer order, Hall of Fame picks,
    whether the site is set up safely, and the officer activity log."""
    c, now = db(), int(time.time())
    lead, rest = leadership()
    rows = c.execute("SELECT * FROM users WHERE char_id IS NOT NULL AND (status='approved' OR ?=0) ORDER BY char_name",
                     (1 if REQUIRE_APPROVAL else 0,)).fetchall()
    alts = c.execute("SELECT * FROM alts").fetchall()
    stale = sum(1 for r in list(rows) + list(alts) if (r["refreshed_at"] or 0) < now - 14 * 86400)
    gone = [r["char_name"] for r in rows if not r["alliance"] and not in_legion(r)]
    pending = c.execute("SELECT COUNT(*) AS n FROM users WHERE status='pending' AND char_id IS NOT NULL").fetchone()["n"]
    log = [{"at": r["at"], "who": r["actor_name"], "what": r["what"]}
           for r in c.execute("SELECT at, actor_name, what FROM officer_log ORDER BY at DESC, id DESC LIMIT 80").fetchall()]
    return jsonify(
        todo={"pending": pending, "gone": gone, "stale": stale},
        leader={"id": lead["discord_id"], "name": lead["char_name"], "className": lead["class_name"]} if lead else None,
        officers=[{"id": r["discord_id"], "name": r["char_name"], "className": r["class_name"]} for r in rest],
        canSelectLeader=not lead,
        members=[{"id": r["discord_id"], "name": r["char_name"], "className": r["class_name"], "itemLevel": r["item_level"],
                  "top10": bool(r["top10"]), "alliance": bool(r["alliance"])} for r in rows],
        health={"discord": discord_configured(), "devLogin": DEV_LOGIN, "approval": REQUIRE_APPROVAL, "legion": LEGION_NAME,
                "database": "Postgres" if USE_PG else "SQLite file", "https": REDIRECT_URI.startswith("https://"),
                "secretKey": bool(os.environ.get("SECRET_KEY")), "badges": BADGES_LIVE},
        log=log, logDays=OFFICER_LOG_DAYS)


LEGION_CHECK_BATCH = 3      # a few lookups per request keeps each call well under the host's timeout


@app.route("/api/admin/legion-check", methods=["POST"])
@need_admin
def admin_legion_check():
    """Walks every claimed character (mains and alts), stalest first, and re-reads its legion from Aion 2. The page calls this
    again and again until `left` is 0, so the whole roster is checked without one long request."""
    body = request.get_json(silent=True) or {}
    since = int(body.get("since") or time.time())
    skip = set(body.get("skip") or [])
    c = db()
    todo = [("u", r["discord_id"], r["char_id"], r["refreshed_at"] or 0) for r in c.execute("SELECT discord_id, char_id, refreshed_at FROM users WHERE char_id IS NOT NULL").fetchall()]
    todo += [("a", r["char_id"], r["char_id"], r["refreshed_at"] or 0) for r in c.execute("SELECT char_id, refreshed_at FROM alts").fetchall()]
    todo = sorted((t for t in todo if t[3] < since and t[2] not in skip), key=lambda t: t[3])
    total = int(body.get("total") or len(todo))
    failed = []
    for kind, key, cid, _ in todo[:LEGION_CHECK_BATCH]:
        try:
            ok = refresh_user(key) if kind == "u" else refresh_alt(key)
        except requests.RequestException:
            ok = None
        if not ok:
            failed.append(cid)
    return jsonify(since=since, total=total, left=max(0, len(todo) - LEGION_CHECK_BATCH), failed=failed)


@app.route("/api/admin/members/<did>/<action>", methods=["POST"])
@need_admin
def admin_member_action(did, action):
    c = db()
    if not c.execute("SELECT 1 FROM users WHERE discord_id=?", (did,)).fetchone():
        return jsonify(error="not found"), 404
    name_before = who_name(did)     # unlink clears the character name
    if did == leader_id() and action in ("demote", "unlink", "reject", "alliance", "approve_alliance", "hide_officer"):
        return jsonify(error="That is the leader. Leadership has to be passed to another officer first."), 400
    if action == "approve":
        c.execute("UPDATE users SET status='approved' WHERE discord_id=? AND char_id IS NOT NULL", (did,))
    elif action == "approve_alliance":
        c.execute("UPDATE users SET status='approved', alliance=1 WHERE discord_id=? AND char_id IS NOT NULL", (did,))
    elif action == "reject":
        c.execute("UPDATE users SET status='rejected' WHERE discord_id=?", (did,))
    elif action == "unlink":
        c.execute("DELETE FROM alts WHERE discord_id=?", (did,))
        c.execute("UPDATE users SET char_id=NULL, char_name=NULL, class_name=NULL, item_level=NULL, combat_power=NULL, "
                  "legion=NULL, level=NULL, profile_image=NULL, status='none', alliance=0 WHERE discord_id=?", (did,))
    elif action == "promote":
        c.execute("UPDATE users SET is_admin=1 WHERE discord_id=?", (did,))
    elif action == "demote":
        if did in ADMIN_IDS:
            return jsonify(error="That account is set as an owner in the server config."), 400
        c.execute("UPDATE users SET is_admin=0 WHERE discord_id=?", (did,))
    elif action in ("alliance", "unalliance"):
        c.execute("UPDATE users SET alliance=? WHERE discord_id=?", (1 if action == "alliance" else 0, did))
    elif action in ("hide_officer", "show_officer"):
        c.execute("UPDATE users SET hide_officer=? WHERE discord_id=?", (1 if action == "hide_officer" else 0, did))
    elif action in ("top10", "untop10"):
        c.execute("UPDATE users SET top10=? WHERE discord_id=?", (1 if action == "top10" else 0, did))
    elif action == "refresh":
        try:
            refresh_user(did)
            refresh_alts_of(did)
        except requests.RequestException:
            return jsonify(error="The Aion 2 character service did not answer."), 502
    else:
        return jsonify(error="unknown action"), 400
    said = {"approve": "approved {}", "approve_alliance": "approved {} as alliance", "reject": "rejected {}", "unlink": "unlinked {}'s character",
            "promote": "made {} an officer", "demote": "removed {} as officer", "alliance": "moved {} to alliance", "unalliance": f"moved {{}} to {BRAND}",
            "hide_officer": "hid {} from the Officers list", "show_officer": "showed {} in the Officers list again",
            "top10": "added {} to the Hall of Fame Top 10", "untop10": "took {} out of the Hall of Fame Top 10"}.get(action)
    if said:
        olog(said.format(name_before or who_name(did)))
    c.commit()
    return jsonify(ok=True)


# ---------------------------------------------------------------- officers: heatmap and teams
def eligible_members(content):
    sql = ("SELECT u.* FROM users u WHERE u.char_id IS NOT NULL AND (u.status='approved' OR ?=0)")
    rows = db().execute(sql, (1 if REQUIRE_APPROVAL else 0,)).fetchall()
    avail = {}
    for r in db().execute("SELECT discord_id, day, hour FROM availability"):
        avail.setdefault(r["discord_id"], set()).add((r["day"], r["hour"]))
    needs = {}
    for r in db().execute("SELECT discord_id, content, runs FROM needs"):
        needs.setdefault(r["discord_id"], {})[r["content"]] = r["runs"]
    out = []
    for r in rows:
        if content and content not in needs.get(r["discord_id"], {}):
            continue
        out.append({"id": r["discord_id"], "name": r["char_name"], "className": r["class_name"], "itemLevel": r["item_level"] or 0,
                    "slots": avail.get(r["discord_id"], set()), "runs": needs.get(r["discord_id"], {}).get(content or "", 0)})
    return out


def slot_counts(members):
    grid = [[0] * len(HOURS) for _ in DAYS]
    for m in members:
        for d, h in m["slots"]:
            grid[d][h - HOURS[0]] += 1
    return grid


def clean_content():
    content = request.args.get("content") or None
    return (content, None) if not content or content in CONTENT_KEYS else (None, "bad content")


@app.route("/api/schedule/overview")
@need_member
def schedule_overview():
    content, bad = clean_content()
    if bad:
        return jsonify(error=bad), 400
    members = eligible_members(content)
    grid = slot_counts(members)
    ranked = []
    for d in range(7):
        for hi, h in enumerate(HOURS):
            if grid[d][hi] == 0:
                continue
            pool = [m for m in members if (d, h) in m["slots"]]
            teams, _, _ = build_teams(pool)
            ranked.append({"day": d, "hour": h, "free": grid[d][hi], "groups": len(teams)})
    ranked.sort(key=lambda r: (-r["free"], -r["groups"], r["day"], r["hour"]))
    return jsonify(grid=grid, total=len(members), top=ranked[:6], best=ranked[0] if ranked else None)


def strip_member(m):
    return {"id": m["id"], "name": m["name"], "className": m["className"], "itemLevel": m["itemLevel"], "runs": m["runs"]}


def approved_members():
    """id -> card-style dict for every approved member."""
    rows = db().execute("SELECT * FROM users WHERE char_id IS NOT NULL AND (status='approved' OR ?=0)",
                        (1 if REQUIRE_APPROVAL else 0,)).fetchall()
    return {r["discord_id"]: {"id": r["discord_id"], "name": r["char_name"], "className": r["class_name"], "itemLevel": r["item_level"] or 0,
                              "combatPower": r["combat_power"], "level": r["level"], "image": r["profile_image"], "legion": r["legion"] or "",
                              "top10": bool(r["top10"]), "bestLook": r["discord_id"] in look_winners(), "alliance": bool(r["alliance"]),
                              "classMaster": class_master_map().get(r["discord_id"], []), "role": role_of_row(r)}
            for r in rows}


def pad5(ids):
    ids = list(ids)[:5]
    return ids + [None] * (5 - len(ids))


def plan_for(day, hour, content):
    """Groups for one hour: the officers' saved plan if there is one, otherwise auto-built.
    Slot order in every group is tank, heal, dps, dps, dps."""
    people = approved_members()
    avail = {}
    for r in db().execute("SELECT discord_id, day, hour FROM availability"):
        avail.setdefault(r["discord_id"], set()).add((r["day"], r["hour"]))
    needs = {}
    for r in db().execute("SELECT discord_id, content, runs FROM needs"):
        needs.setdefault(r["discord_id"], {})[r["content"]] = r["runs"]

    def is_free(i):
        return (day, hour) in avail.get(i, ())

    def eligible(i):
        return is_free(i) and (not content or content in needs.get(i, {}))

    saved = db().execute("SELECT plan FROM team_plans WHERE day=? AND hour=? AND content=?", (day, hour, content or "")).fetchone()
    notes = []
    if saved:
        groups = [pad5(i if i in people else None for i in grp) for grp in json.loads(saved["plan"])]
    else:
        pool = [m for m in eligible_members(content) if (day, hour) in m["slots"]]
        teams, _, notes = build_teams(pool)
        groups = [pad5([t["tank"]["id"], t["heal"]["id"]] + [x["id"] for x in t["dps"]]) for t in teams]
    placed = {i for grp in groups for i in grp if i}

    def obj(i):
        m = dict(people[i]); m["free"] = is_free(i); m["runs"] = needs.get(i, {}).get(content or "", 0)
        return m

    pool = sorted((obj(i) for i in people if eligible(i) and i not in placed), key=lambda m: -m["itemLevel"])
    others = sorted((obj(i) for i in people if not eligible(i) and i not in placed), key=lambda m: -m["itemLevel"])
    return {
        "saved": bool(saved), "notes": notes, "free": sum(1 for i in people if eligible(i)),
        "groups": [[obj(i) if i else None for i in grp] for grp in groups], "pool": pool, "others": others,
    }


@app.route("/api/schedule/timeline")
@need_member
def schedule_timeline():
    """Groups for the chosen hour and every later hour that same day."""
    try:
        day, hour = int(request.args["day"]), int(request.args["hour"])
    except (KeyError, ValueError):
        return jsonify(error="day and hour required"), 400
    content, bad = clean_content()
    if bad or day not in range(7) or hour not in HOURS:
        return jsonify(error="bad request"), 400
    return jsonify(day=day, slots=[dict(hour=h, **plan_for(day, h, content)) for h in HOURS if h >= hour][:8])


def clean_groups(raw, size=5, max_groups=12):
    """Validate a list of groups of member ids against approved members. Returns (groups, error)."""
    people = approved_members()
    if not isinstance(raw, list) or len(raw) > max_groups:
        return None, "Bad group list."
    seen, out = set(), []
    for grp in raw:
        if not isinstance(grp, list) or len(grp) != size:
            return None, "Bad group."
        row = []
        for i in grp:
            if i is None:
                row.append(None)
                continue
            if i not in people:
                return None, "Someone in the plan is not an approved member."
            if i in seen:
                return None, "Someone is placed twice."
            seen.add(i)
            row.append(i)
        out.append(row)
    return out, None


@app.route("/api/plan", methods=["PUT", "DELETE"])
@need_admin
def api_plan():
    b = request.get_json(silent=True) or {} if request.method == "PUT" else request.args
    try:
        day, hour = int(b.get("day")), int(b.get("hour"))
    except (TypeError, ValueError):
        return jsonify(error="day and hour required"), 400
    content = b.get("content") or ""
    if day not in range(7) or hour not in HOURS or (content and content not in CONTENT_KEYS):
        return jsonify(error="bad request"), 400
    c = db()
    c.execute("DELETE FROM team_plans WHERE day=? AND hour=? AND content=?", (day, hour, content))
    if request.method == "PUT":
        groups, err = clean_groups(b.get("groups"))
        if err:
            c.rollback()
            return jsonify(error=err), 400
        c.execute("INSERT INTO team_plans(day, hour, content, plan, updated_by) VALUES(?,?,?,?,?)",
                  (day, hour, content, json.dumps(groups), g.user["discord_id"]))
    c.commit()
    return jsonify(ok=True, **plan_for(day, hour, content or None))


# ---------------------------------------------------------------- Abyss Siege
def kv_get(k):
    r = db().execute("SELECT value FROM siege_kv WHERE k=?", (k,)).fetchone()
    return r["value"] if r else None


def kv_set(k, v):
    c = db()
    c.execute("DELETE FROM siege_kv WHERE k=?", (k,))
    if v is not None:
        c.execute("INSERT INTO siege_kv(k, value) VALUES(?,?)", (k, v))
    c.commit()


# ---------------------------------------------------------------- Abyss Siege: every Thursday and Saturday at 9 PM Pacific
# Each siege posts itself. Sign-ups for one close an hour after it starts (10 PM Pacific); then the next one opens.
# Nothing runs on a timer: which siege is next is worked out whenever someone opens the page.
# Members can ask to be grouped with up to four people, and can choose to be signed up for every siege automatically.
# Officers can change one siege's time or skip one, and arrange the groups.
SIEGE_DAYS = (3, 5)          # Thursday and Saturday (Monday is 0)
SIEGE_TIME = "21:00"         # Pacific
SIEGE_OPEN_HOURS = 1         # a siege stays the current one until an hour after it starts
SIEGE_BUDDIES = 5            # people one member can ask to be grouped with
SIEGE_AHEAD_DAYS = 42        # how far ahead sieges show on the Calendar


def skv(k):
    """Officers' siege changes (a changed time, a skipped day), read once per request."""
    if "siege_kv" not in g:
        g.siege_kv = {r["k"]: r["value"] for r in db().execute("SELECT k, value FROM siege_kv WHERE substr(k, 1, 6)=?", ("siege_",)).fetchall()}
    return g.siege_kv.get(k)


def siege_start(key):
    """The start of the siege on this day (YYYY-MM-DD), with an officer's changed time if there is one."""
    return datetime.strptime(key + " " + (skv("siege_time:" + key) or SIEGE_TIME), "%Y-%m-%d %H:%M")


def siege_skipped(key):
    return bool(skv("siege_skip:" + key))


def siege_days(start_day, days):
    d = start_day
    for _ in range(days):
        if d.weekday() in SIEGE_DAYS:
            yield d.isoformat()
        d += timedelta(days=1)


def siege_current():
    """The siege people sign up for now: the first one, not skipped, that hasn't closed yet."""
    now = pacific_now()
    for key in siege_days(now.date() - timedelta(days=1), 60):
        if not siege_skipped(key) and siege_start(key) + timedelta(hours=SIEGE_OPEN_HOURS) > now:
            return key
    return None


def siege_upcoming(days=SIEGE_AHEAD_DAYS, since=None):
    """Sieges that aren't skipped, from 'since' (a date) on, for the Calendar."""
    now = pacific_now()
    start = since or now.date()
    return [k for k in siege_days(start, (now.date() - start).days + days) if not siege_skipped(k)]


def siege_move_old():
    """Once: the sign-ups and saved groups from before the automatic schedule move to the next siege."""
    if kv_get("siege_moved"):
        return
    key, c = siege_current(), db()
    if key:
        for r in c.execute("SELECT discord_id, created_at FROM siege_signups").fetchall():
            if not c.execute("SELECT 1 FROM siege_entries WHERE siege=? AND discord_id=?", (key, r["discord_id"])).fetchone():
                c.execute("INSERT INTO siege_entries(siege, discord_id, status, created_at) VALUES(?,?,?,?)", (key, r["discord_id"], "in", r["created_at"] or int(time.time())))
        old = kv_get("plan")
        if old and not c.execute("SELECT 1 FROM siege_plans WHERE siege=?", (key,)).fetchone():
            c.execute("INSERT INTO siege_plans(siege, plan) VALUES(?,?)", (key, old))
        c.commit()
    kv_set("siege_moved", "1")


def siege_prefs():
    """discord id -> {"auto": bool, "buddies": [ids]}"""
    out = {}
    for r in db().execute("SELECT discord_id, auto, buddies FROM siege_prefs").fetchall():
        try:
            b = json.loads(r["buddies"] or "[]")
        except ValueError:
            b = []
        out[r["discord_id"]] = {"auto": bool(r["auto"]), "buddies": [x for x in b if isinstance(x, str)][:SIEGE_BUDDIES]}
    return out


def siege_fill_auto(key, people, prefs):
    """Signs up everyone who chose 'always sign me up' and hasn't answered for this siege yet."""
    c = db()
    have = {r["discord_id"] for r in c.execute("SELECT discord_id FROM siege_entries WHERE siege=?", (key,)).fetchall()}
    added = False
    for did, p in prefs.items():
        if p["auto"] and did in people and did not in have:
            try:
                c.execute("INSERT INTO siege_entries(siege, discord_id, status, created_at) VALUES(?,?,?,?)", (key, did, "in", int(time.time())))
                added = True
            except INTEGRITY_ERRORS:   # two visits at once
                c.rollback()
    if added:
        c.commit()


def siege_signed(key, people):
    return {r["discord_id"] for r in db().execute("SELECT discord_id FROM siege_entries WHERE siege=? AND status='in'", (key,)).fetchall()} & set(people)


def siege_set(key, did, status):
    c = db()
    c.execute("DELETE FROM siege_entries WHERE siege=? AND discord_id=?", (key, did))
    c.execute("INSERT INTO siege_entries(siege, discord_id, status, created_at) VALUES(?,?,?,?)", (key, did, status, int(time.time())))
    c.commit()


def buddy_clusters(ids, want):
    """People who asked to be grouped together (either one asking is enough), as groups of ids. Only groups of 2 or more."""
    ids, parent = set(ids), {}

    def find(x):
        parent.setdefault(x, x)
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x
    for a in ids:
        for b in want.get(a, []):
            if b in ids and b != a:
                parent[find(a)] = find(b)
    groups = {}
    for x in ids:
        groups.setdefault(find(x), []).append(x)
    return [g for g in groups.values() if len(g) > 1]


def build_siege(members, notes, want=None):
    """Parties of 5: a Gladiator or Templar and a Cleric in every party, the rest filled so classes are spread out.
    People who asked to be grouped together go in the same party first. Assassins always go to Force 3 in parties
    of their own. Force 1 and 2 hold four parties each and anything beyond that goes to Force 4."""
    want = want or {}
    byid = {m["id"]: m for m in members}
    assassins = [m for m in members if m["className"] == "Assassin"]
    # assassins who asked for each other sit next to each other, so they land in the same party of five
    a_order, a_seen = [], set()
    for grp in sorted(buddy_clusters([m["id"] for m in assassins], want), key=lambda g: -len(g)):
        for i in sorted(grp, key=lambda i: -byid[i]["itemLevel"]):
            a_order.append(byid[i]); a_seen.add(i)
    a_order += sorted([m for m in assassins if m["id"] not in a_seen], key=lambda m: -m["itemLevel"])
    rest = [m for m in members if m["className"] != "Assassin"]
    n = len(rest)
    regular = []
    if n:
        count = -(-n // 5)
        base, extra = divmod(n, count)               # even parties, none left with one or two people, every party capped at 5
        caps = [base + 1] * extra + [base] * (count - extra)
        regular = [[] for _ in range(count)]
        room = lambda i: caps[i] - len(regular[i])
        placed = set()
        # people who asked to be together first, biggest groups first, each into the party with the most room
        for grp in sorted(buddy_clusters([m["id"] for m in rest], want), key=lambda g: -len(g)):
            todo = sorted((byid[i] for i in grp), key=lambda m: -m["itemLevel"])
            while todo:
                i = max(range(count), key=lambda k: (room(k), -k))
                if room(i) <= 0:
                    break
                take, todo = todo[:room(i)], todo[room(i):]
                regular[i] += take
                placed.update(m["id"] for m in take)
        left = [m for m in rest if m["id"] not in placed]
        tanks = sorted([m for m in left if m["className"] in TANKS], key=lambda m: -m["itemLevel"])
        clerics = sorted([m for m in left if m["className"] == "Cleric"], key=lambda m: -m["itemLevel"])
        others = [m for m in left if m["className"] not in TANKS and m["className"] != "Cleric"]
        for i in range(count):
            if tanks and room(i) > 0 and not any(m["className"] in TANKS for m in regular[i]):
                regular[i].append(tanks.pop(0))
        for i in range(count):
            if clerics and room(i) > 0 and not any(m["className"] == "Cleric" for m in regular[i]):
                regular[i].append(clerics.pop(0))
        # everyone left (extra tanks and clerics too): spread classes out, strongest gear first within a class
        by = {}
        for m in sorted(tanks + clerics + others, key=lambda m: -m["itemLevel"]):
            by.setdefault(m["className"] or "", []).append(m)
        order = []
        while by:
            for k in sorted(by, key=lambda k: -len(by[k])):
                order.append(by[k].pop(0))
                if not by[k]:
                    del by[k]
        gi = 0
        for m in order:
            for _ in range(count):
                if room(gi % count) > 0:
                    break
                gi += 1
            regular[gi % count].append(m)
            gi += 1
    out = []
    for i, grp in enumerate(regular[:8]):
        out.append({"force": 1 if i < 4 else 2, "ids": [m["id"] for m in grp]})
    for k in range(0, len(a_order), 5):
        out.append({"force": 3, "ids": [m["id"] for m in a_order[k:k + 5]]})
    for grp in regular[8:]:      # more than eight regular parties: the extras make Force 4
        out.append({"force": 4, "ids": [m["id"] for m in grp]})
    return out


def siege_notes(groups, people, want, notes):
    """Warnings for officers: parties with no tank or Cleric, and people who asked to be together but aren't."""
    where = {}
    for i, g in enumerate(groups, 1):
        for x in g["ids"]:
            where[x] = i
        cls = [people[x]["className"] for x in g["ids"]]
        if not cls or (g["force"] == 3 and all(c == "Assassin" for c in cls)):
            continue
        if not any(c in TANKS for c in cls):
            notes.append(f"Group {i} has no Gladiator or Templar.")
        if "Cleric" not in cls:
            notes.append(f"Group {i} has no Cleric.")
    done = set()
    for a, bs in want.items():
        for b in bs:
            pair = tuple(sorted((a, b)))
            if a in where and b in where and where[a] != where[b] and pair not in done:
                done.add(pair)
                notes.append(f"{people[a]['name']} asked to be grouped with {people[b]['name']}, but they're in groups {where[a]} and {where[b]}.")


def siege_state(user, **extra):
    siege_move_old()
    key = siege_current()
    people, prefs, me = approved_members(), siege_prefs(), user["discord_id"]
    siege_fill_auto(key, people, prefs)
    signed = siege_signed(key, people)
    want = {d: [b for b in p["buddies"] if b in people] for d, p in prefs.items() if d in people}
    raw = (db().execute("SELECT plan FROM siege_plans WHERE siege=?", (key,)).fetchone() or {"plan": None})["plan"]
    notes = []
    if raw:
        groups, seen = [], set()
        for g in json.loads(raw):
            ids = [i for i in g["ids"] if i in signed and i not in seen]
            seen.update(ids)
            groups.append({"force": g["force"], "ids": ids})
    else:
        groups = build_siege([people[i] for i in signed], notes, {d: w for d, w in want.items() if d in signed})
    siege_notes(groups, people, {d: [b for b in w if b in signed] for d, w in want.items() if d in signed}, notes)
    placed = {i for g in groups for i in g["ids"]}
    # your spot: which group you're in and who with (officers' saved groups, or the auto-built ones until they save)
    spot = None
    for n, grp in enumerate(groups):
        if me in grp["ids"]:
            spot = {"group": n + 1, "force": grp["force"], "final": bool(raw),
                    "mates": [{"id": i, "name": people[i]["name"], "className": people[i]["className"], "itemLevel": people[i]["itemLevel"],
                               "image": people[i].get("image")} for i in grp["ids"] if i != me]}
    mine0 = prefs.get(me, {"buddies": []})["buddies"]
    asked = sorted(({"id": d, "name": people[d]["name"], "className": people[d]["className"], "in": d in signed}
                    for d, w in want.items() if me in w and d not in mine0 and d != me), key=lambda m: (m["name"] or "").lower())

    def card(i):
        # who they asked for, and whether that person asked for them too
        m = dict(people[i])
        m["with"] = [{"name": people[b]["name"], "mutual": i in want.get(b, []), "in": b in signed} for b in want.get(i, [])]
        return m
    by_il = lambda m: -(m["itemLevel"] or 0)
    mine = prefs.get(me, {"auto": False, "buddies": []})
    start = siege_start(key)
    past = db().execute("SELECT siege, COUNT(*) AS n FROM siege_entries WHERE status='in' AND siege < ? GROUP BY siege ORDER BY siege DESC LIMIT 8", (key,)).fetchall()
    skipped = [k for k in siege_days(pacific_now().date(), 21) if siege_skipped(k)]
    return dict({
        "key": key,
        "start": start.strftime("%Y-%m-%dT%H:%M"),
        "custom": bool(skv("siege_time:" + key)),
        "next": (lambda k: siege_start(k).strftime("%Y-%m-%dT%H:%M") if k else None)(next((k for k in siege_days(date.fromisoformat(key) + timedelta(days=1), 14) if not siege_skipped(k)), None)),
        "skipped": skipped,
        "saved": bool(raw),
        "count": len(signed),
        "notes": notes,
        "me": {"signedUp": me in signed, "hasCharacter": bool(user["char_id"]), "className": user["class_name"], "auto": mine["auto"],
               "buddies": [{"id": b, "name": people[b]["name"], "className": people[b]["className"], "in": b in signed} for b in mine["buddies"] if b in people],
               "spot": spot, "asked": asked},
        "members": sorted(({"id": i, "name": m["name"], "className": m["className"]} for i, m in people.items() if i != me), key=lambda m: (m["name"] or "").lower()),
        "groups": [{"force": g["force"], "slots": [card(i) for i in g["ids"]] + [None] * (5 - len(g["ids"]))} for g in groups],
        "pool": sorted((card(i) for i in signed if i not in placed), key=by_il),
        "others": sorted((people[i] for i in people if i not in signed), key=by_il),
        "past": [{"key": r["siege"], "count": r["n"]} for r in past],
    }, **extra)


def same_siege():
    """Officer changes name the siege they were looking at. None if that's still the current one, otherwise a response."""
    want = (request.get_json(silent=True) or {}).get("key")
    if want and want != siege_current():
        return jsonify(error="That siege just ended and the next one opened. Reload the page."), 409
    return None


@app.route("/api/siege")
@need_member
def api_siege():
    return jsonify(siege_state(g.user))


@app.route("/api/siege/summary")
@need_member
def api_siege_summary():
    """Small card for the Home page and the Calendar."""
    siege_move_old()
    key = siege_current()
    people, prefs = approved_members(), siege_prefs()
    siege_fill_auto(key, people, prefs)
    signed = siege_signed(key, people)
    return jsonify(start=siege_start(key).strftime("%Y-%m-%dT%H:%M"), count=len(signed), signedUp=g.user["discord_id"] in signed, hasCharacter=bool(g.user["char_id"]))


@app.route("/api/siege/signup", methods=["POST", "DELETE"])
@need_member
def api_siege_signup():
    u = g.user
    if not u["char_id"]:
        return jsonify(error="Claim your character first."), 400
    siege_set(siege_current(), u["discord_id"], "in" if request.method == "POST" else "out")
    return jsonify(siege_state(u))


@app.route("/api/siege/prefs", methods=["PUT"])
@need_member
def api_siege_prefs():
    """{"auto": true/false, "buddies": [member ids]}: always sign me up, and who I'd like to be grouped with."""
    b = request.get_json(silent=True) or {}
    me, people = g.user["discord_id"], approved_members()
    auto, buddies = b.get("auto"), b.get("buddies")
    if not isinstance(auto, bool) or not isinstance(buddies, list):
        return jsonify(error="Bad request."), 400
    clean = []
    for x in buddies:
        if isinstance(x, str) and x in people and x != me and x not in clean:
            clean.append(x)
    if len(clean) > SIEGE_BUDDIES:
        return jsonify(error=f"You can pick up to {SIEGE_BUDDIES} people."), 400
    c = db()
    c.execute("DELETE FROM siege_prefs WHERE discord_id=?", (me,))
    c.execute("INSERT INTO siege_prefs(discord_id, auto, buddies) VALUES(?,?,?)", (me, 1 if auto else 0, json.dumps(clean)))
    c.commit()
    return jsonify(siege_state(g.user))


@app.route("/api/siege/time", methods=["PUT"])
@need_admin
def api_siege_time():
    """Changes the start time of the current siege only: {"key": day, "time": "HH:MM"}, or "" for 9 PM again."""
    bad = same_siege()
    if bad:
        return bad
    key, t = siege_current(), ((request.get_json(silent=True) or {}).get("time") or "").strip()
    if t and not valid_time(t):
        return jsonify(error="Pick a valid time."), 400
    if t and datetime.strptime(key + " " + t, "%Y-%m-%d %H:%M") + timedelta(hours=SIEGE_OPEN_HOURS) <= pacific_now():
        return jsonify(error="That time has already passed."), 400
    kv_set("siege_time:" + key, t if t and t != SIEGE_TIME else None)
    olog(f"set the {key} siege to start at {t or SIEGE_TIME} Pacific")
    db().commit()
    g.pop("siege_kv", None)
    return jsonify(siege_state(g.user))


@app.route("/api/siege/skip", methods=["POST"])
@need_admin
def api_siege_skip():
    """{"key": day, "skip": true}: skips the current siege, so the next one opens. {"key": day, "skip": false} brings a skipped one back."""
    b = request.get_json(silent=True) or {}
    key, skip = b.get("key"), b.get("skip")
    if not isinstance(skip, bool) or not isinstance(key, str):
        return jsonify(error="Bad request."), 400
    if skip:
        bad = same_siege()
        if bad:
            return bad
    elif not siege_skipped(key):
        return jsonify(error="That siege isn't skipped."), 400
    kv_set("siege_skip:" + key, "1" if skip else None)
    g.pop("siege_kv", None)
    return jsonify(siege_state(g.user))


@app.route("/api/siege/plan", methods=["PUT", "DELETE"])
@need_admin
def api_siege_plan():
    bad = same_siege()
    if bad:
        return bad
    key, c = siege_current(), db()
    if request.method == "DELETE":
        c.execute("DELETE FROM siege_plans WHERE siege=?", (key,))
        c.commit()
        return jsonify(siege_state(g.user))
    raw = (request.get_json(silent=True) or {}).get("groups")
    people = approved_members()
    if not isinstance(raw, list) or len(raw) > 24:
        return jsonify(error="Bad group list."), 400
    seen, out = set(), []
    for grp in raw:
        ids = [i for i in (grp.get("ids") or []) if i]
        force = grp.get("force")
        if force not in (1, 2, 3, 4) or len(ids) > 5:
            return jsonify(error="Bad group."), 400
        for i in ids:
            if i not in people:
                return jsonify(error="Someone in the plan is not an approved member."), 400
            if i in seen:
                return jsonify(error="Someone is placed twice."), 400
            seen.add(i)
        out.append({"force": force, "ids": ids})
    signed = siege_signed(key, people)
    for i in seen - signed:   # an officer placing someone also signs them up
        c.execute("DELETE FROM siege_entries WHERE siege=? AND discord_id=?", (key, i))
        c.execute("INSERT INTO siege_entries(siege, discord_id, status, created_at) VALUES(?,?,?,?)", (key, i, "in", int(time.time())))
    c.execute("DELETE FROM siege_plans WHERE siege=?", (key,))
    c.execute("INSERT INTO siege_plans(siege, plan) VALUES(?,?)", (key, json.dumps(out)))
    c.commit()
    return jsonify(siege_state(g.user))


# ---------------------------------------------------------------- Ludra runs (10-man raid: two teams of five, at a set date and time)
# Any member can plan a run: a Pacific date and start time, Normal or Hard mode, and a team layout of 10 spots (how many tanks,
# healers and DPS, plus spots any class can take). Members join with one tap and go on whichever team has room. When the spots
# for their class are full they wait in line and move up on their own. Whoever made a run, and officers, can move people between
# teams, take someone out, edit or cancel the run, and mark it cleared, which gives everyone in it the Ludra cleared badge.
# Runs also show on the Calendar, on Home and on the main site's Event Schedule.
LUDRA_SPOTS, LUDRA_TEAM = 10, 5
LUDRA_ROLES = ("tank", "heal", "dps")
LUDRA_MIN = {"normal": next(c["min"] for c in CONTENT if c["key"] == "ludra_normal"),
             "hard": next(c["min"] for c in CONTENT if c["key"] == "ludra_hard")}
LUDRA_DONE_HOURS = 3        # a run moves to Past runs this long after it starts
LUDRA_PAST_DAYS = 30        # how far back Past runs go
LUDRA_AHEAD_DAYS = 90       # how far ahead a run can be planned
LUDRA_MAX_PLANNED = 40      # runs planned at once, for the whole legion
LUDRA_MAX_MINE = 4          # runs one member (not an officer) can have planned at once


def pacific_now():
    """The time in the Pacific zone as a plain datetime. US daylight saving runs from 2 AM on the second Sunday of March
    to 2 AM on the first Sunday of November. Worked out here so the server needs no time-zone files."""
    utc = datetime.now(timezone.utc).replace(tzinfo=None)

    def sunday(month, n):
        d = datetime(utc.year, month, 1)
        return d + timedelta(days=(6 - d.weekday()) % 7 + 7 * (n - 1))
    summer = sunday(3, 2) + timedelta(hours=10) <= utc < sunday(11, 1) + timedelta(hours=9)
    return utc - timedelta(hours=7 if summer else 8)


def run_start(r):
    return datetime.strptime(r["day"] + " " + r["start_time"], "%Y-%m-%d %H:%M")


def lay_of(raw):
    """A team layout: whole numbers for tank, heal, dps and any that add up to 10. None when it isn't one."""
    if isinstance(raw, str):
        try:
            raw = json.loads(raw)
        except ValueError:
            return None
    if not isinstance(raw, dict):
        return None
    out = {}
    for k in ("tank", "heal", "dps", "any"):
        v = raw.get(k)
        if not isinstance(v, int) or isinstance(v, bool) or v < 0 or v > LUDRA_SPOTS:
            return None
        out[k] = v
    return out if sum(out.values()) == LUDRA_SPOTS else None


def any_used(parts, lay):
    """How many 'any class' spots are taken: everyone beyond their own role's spots."""
    return sum(max(0, parts.count(r) - lay[r]) for r in LUDRA_ROLES)


def fits(parts, lay, part):
    """Is there a spot for one more person of this role?"""
    return len(parts) < LUDRA_SPOTS and (parts.count(part) < lay[part] or any_used(parts, lay) < lay["any"])


def pick_team(placed, part):
    """placed: [(role, gear score, team)]. The team with room that has fewer of this role, then the lower total gear score."""
    best = None
    for t in (1, 2):
        on = [p for p in placed if p[2] == t]
        if len(on) >= LUDRA_TEAM:
            continue
        key = (sum(1 for p in on if p[0] == part), sum(p[1] for p in on))
        if best is None or key < best[0]:
            best = (key, t)
    return best[1] if best else 1


def ludra_people():
    """Approved members by id, each with their Ludra role as 'part': tank, heal or dps."""
    people = approved_members()
    for m in people.values():
        m["part"] = role_of(m["className"])
    return people


def ludra_run(rid):
    return db().execute("SELECT * FROM ludra_runs WHERE id=?", (rid,)).fetchone()


def run_signups(rid):
    """Everyone signed up for a run, first come first. team 1 or 2, or 0 while they wait in line."""
    return db().execute("SELECT discord_id, team, joined_at FROM ludra_signups WHERE run_id=? ORDER BY joined_at", (rid,)).fetchall()


def placed_of(rows, people):
    return [(people[s["discord_id"]]["part"], people[s["discord_id"]]["itemLevel"], s["team"]) for s in rows if s["team"] and s["discord_id"] in people]


def ludra_place(c, run, did, people):
    """Signs one member up: onto a team when a spot for their class is open, otherwise onto the waiting list.
    Returns their team, or 0 for the waiting list."""
    placed, lay = placed_of(run_signups(run["id"]), people), lay_of(run["lay"])
    part = people[did]["part"]
    team = pick_team(placed, part) if fits([p[0] for p in placed], lay, part) else 0
    c.execute("INSERT INTO ludra_signups(run_id, discord_id, team, joined_at) VALUES(?,?,?,?)", (run["id"], did, team, int(time.time() * 1000)))
    return team


def ludra_promote(c, run, people):
    """Moves people up from the waiting list, first in line first, while a spot for their class is open. Returns their names."""
    rows, lay = run_signups(run["id"]), lay_of(run["lay"])
    placed, moved = placed_of(rows, people), []
    for s in rows:
        if s["team"] or s["discord_id"] not in people:
            continue
        m = people[s["discord_id"]]
        if fits([p[0] for p in placed], lay, m["part"]):
            t = pick_team(placed, m["part"])
            c.execute("UPDATE ludra_signups SET team=? WHERE run_id=? AND discord_id=?", (t, run["id"], s["discord_id"]))
            placed.append((m["part"], m["itemLevel"], t))
            moved.append(m["name"])
    return moved


def ludra_repeat():
    """Weekly runs: once one has started, next week's copy is made, with whoever made it signed up again."""
    c, now = db(), pacific_now()
    for r in c.execute("SELECT * FROM ludra_runs WHERE weekly=1 AND COALESCE(repeated, 0)=0 AND COALESCE(tbd, 0)=0").fetchall():
        start = run_start(r)
        if start > now:
            continue
        # claim it first, so two visits at the same moment can't both make next week's run
        if c.execute("UPDATE ludra_runs SET repeated=1 WHERE id=? AND COALESCE(repeated, 0)=0", (r["id"],)).rowcount != 1:
            continue
        nxt = start
        while nxt <= now:
            nxt += timedelta(days=7)
        run = {"id": secrets.token_hex(5), "lay": r["lay"]}
        c.execute("INSERT INTO ludra_runs(id, mode, day, start_time, note, weekly, lay, created_by, created_at) VALUES(?,?,?,?,?,1,?,?,?)",
                  (run["id"], r["mode"], nxt.strftime("%Y-%m-%d"), r["start_time"], r["note"], r["lay"], r["created_by"], int(time.time())))
        people = ludra_people()
        if r["created_by"] in people:
            ludra_place(c, run, r["created_by"], people)
    c.commit()


def ludra_move_board():
    """Once: each raid on the old Ludra board (raids had no time) becomes a run marked 'time to be set',
    with everyone still on the team they were on, so nobody loses their place."""
    if kv_get("ludra_runs_moved"):
        return
    c, people = db(), ludra_people()
    for rr in c.execute("SELECT raid, mode FROM ludra_raids ORDER BY raid").fetchall():
        slots = [s for s in c.execute("SELECT team, discord_id FROM ludra_slots WHERE raid=? ORDER BY team, slot", (rr["raid"],)).fetchall()
                 if s["discord_id"] in people]
        if not slots:
            continue
        parts = [people[s["discord_id"]]["part"] for s in slots]
        lay = {r: parts.count(r) for r in LUDRA_ROLES}
        lay["any"] = LUDRA_SPOTS - len(parts)
        rid, stamp = secrets.token_hex(5), int(time.time() * 1000)
        c.execute("INSERT INTO ludra_runs(id, mode, day, start_time, note, weekly, lay, created_by, created_at, tbd) VALUES(?,?,?,?,?,0,?,?,?,1)",
                  (rid, "hard" if rr["mode"] == "hard" else "normal", pacific_now().strftime("%Y-%m-%d"), "21:00",
                   f"Moved from the old Ludra board (Raid {rr['raid']}). Set the date and time with Edit.", json.dumps(lay),
                   leader_id() or slots[0]["discord_id"], int(time.time())))
        for i, s in enumerate(slots):
            c.execute("INSERT INTO ludra_signups(run_id, discord_id, team, joined_at) VALUES(?,?,?,?)",
                      (rid, s["discord_id"], s["team"] if s["team"] in (1, 2) else 1, stamp + i))
    c.commit()
    kv_set("ludra_runs_moved", "1")


def run_json(r, people, me, officer):
    rows = run_signups(r["id"])

    def card(did, team):
        m = people[did]
        return {"id": did, "name": m["name"], "className": m["className"], "itemLevel": m["itemLevel"], "image": m["image"],
                "part": m["part"], "team": team, "me": did == me, "role": m.get("role"), "top10": m.get("top10", False), "bestLook": m.get("bestLook", False),
                "level": m.get("level"), "combatPower": m.get("combatPower"), "legion": m.get("legion", ""), "alliance": m.get("alliance", False),
                "clears": ludra_clears().get(did, {"normal": 0, "hard": 0})}
    by = people.get(r["created_by"])
    pr = db().execute("SELECT submitted_by, created_at, status, reason, note FROM ludra_proofs WHERE run_id=?", (r["id"],)).fetchone()
    proof = None
    if pr:
        sb = people.get(pr["submitted_by"])
        proof = {"status": pr["status"], "by": sb["name"] if sb else "a former member", "at": pr["created_at"], "v": pr["created_at"],
                 "reason": pr["reason"] or "", "note": pr["note"] or ""}
    on_team = any(s["team"] and s["discord_id"] == me for s in rows)
    return {"id": r["id"], "mode": r["mode"], "proof": proof, "canProve": on_team or r["created_by"] == me, "day": r["day"], "time": r["start_time"], "note": r["note"] or "",
            "weekly": bool(r["weekly"]), "tbd": bool(r["tbd"]), "lay": lay_of(r["lay"]), "result": r["result"],
            "by": {"id": r["created_by"], "name": by["name"] if by else "a former member"},
            "canManage": officer or r["created_by"] == me,
            "people": [card(s["discord_id"], s["team"]) for s in rows if s["team"] and s["discord_id"] in people],
            "wait": [card(s["discord_id"], 0) for s in rows if not s["team"] and s["discord_id"] in people]}


def ludra_state(**extra):
    ludra_move_board()
    ludra_repeat()
    c, now = db(), pacific_now()
    people, me, officer = ludra_people(), g.user["discord_id"], bool(g.user["is_admin"])
    done = now - timedelta(hours=LUDRA_DONE_HOURS)
    since = (now - timedelta(days=LUDRA_PAST_DAYS)).strftime("%Y-%m-%d")
    up, past = [], []
    for r in c.execute("SELECT * FROM ludra_runs WHERE day >= ? OR COALESCE(tbd, 0)=1 ORDER BY day, start_time", (since,)).fetchall():
        (up if r["tbd"] or run_start(r) > done else past).append(r)
    up.sort(key=lambda r: (bool(r["tbd"]), r["day"], r["start_time"]))   # runs still waiting for a time go last
    mine = people.get(me)
    return dict({"min": LUDRA_MIN, "spots": LUDRA_SPOTS, "now": now.strftime("%Y-%m-%dT%H:%M"),
                 "me": {"id": me, "officer": officer, "hasCharacter": bool(mine), "part": mine["part"] if mine else None,
                        "itemLevel": mine["itemLevel"] if mine else 0},
                 "runs": [run_json(r, people, me, officer) for r in up],
                 "past": [x for i, x in enumerate(run_json(r, people, me, officer) for r in reversed(past))
                          if i < 10 or (x["proof"] and x["proof"]["status"] == "pending")]}, **extra)


def run_fields(b, keep=None):
    """Checks a new or changed run. Returns (fields, None) or (None, the problem).
    keep: the run being edited. Its own start time may be in the past, so the leader can still fix the post after it starts."""
    day, t = valid_date(b.get("day")), b.get("time")
    if not day or not valid_time(t):
        return None, "Pick a date and a start time."
    mode = b.get("mode")
    if mode not in LUDRA_MIN:
        return None, "Pick Normal or Hard mode."
    lay = lay_of(b.get("lay"))
    if not lay:
        return None, "Give out all 10 spots in the team layout."
    start, now = datetime.strptime(day.isoformat() + " " + t, "%Y-%m-%d %H:%M"), pacific_now()
    if start <= now and not (keep and not keep["tbd"] and keep["day"] == day.isoformat() and keep["start_time"] == t):
        return None, "That time has already passed."
    if start > now + timedelta(days=LUDRA_AHEAD_DAYS):
        return None, f"Runs can be planned up to {LUDRA_AHEAD_DAYS} days ahead."
    return {"mode": mode, "day": day.isoformat(), "time": t, "note": clean_text(b.get("note"), 120),
            "weekly": 1 if b.get("weekly") is True else 0, "lay": lay}, None


def managed_run(rid):
    """The run, if this person may change it (they made it, or they're an officer). Otherwise (None, response)."""
    r = ludra_run(rid)
    if not r:
        return None, (jsonify(error="That run is gone. Reload the page."), 404)
    if not g.user["is_admin"] and r["created_by"] != g.user["discord_id"]:
        return None, (jsonify(error="Only whoever made this run, or an officer, can change it."), 403)
    return r, None


def is_started(r):
    return not r["tbd"] and run_start(r) <= pacific_now()


@app.route("/api/ludra")
@need_member
def api_ludra():
    return jsonify(ludra_state())


@app.route("/api/ludra/runs", methods=["POST"])
@need_member
def api_ludra_new():
    f, err = run_fields(request.get_json(silent=True) or {})
    if err:
        return jsonify(error=err), 400
    me, c, now = g.user["discord_id"], db(), pacific_now()
    planned = [r for r in c.execute("SELECT created_by, day, start_time, tbd FROM ludra_runs WHERE day >= ? OR COALESCE(tbd, 0)=1",
                                    (now.strftime("%Y-%m-%d"),)).fetchall() if r["tbd"] or run_start(r) > now]
    if len(planned) >= LUDRA_MAX_PLANNED:
        return jsonify(error="There are a lot of runs planned already. Join one of those, or try again after some finish."), 400
    if not g.user["is_admin"] and sum(1 for r in planned if r["created_by"] == me) >= LUDRA_MAX_MINE:
        return jsonify(error=f"You already have {LUDRA_MAX_MINE} runs planned. Wait for one to finish, or ask an officer."), 400
    if not throttle("ludra-new:" + me, 5):
        return jsonify(error="One moment, then try again."), 429
    run = {"id": secrets.token_hex(5), "lay": json.dumps(f["lay"])}
    c.execute("INSERT INTO ludra_runs(id, mode, day, start_time, note, weekly, lay, created_by, created_at) VALUES(?,?,?,?,?,?,?,?,?)",
              (run["id"], f["mode"], f["day"], f["time"], f["note"], f["weekly"], run["lay"], me, int(time.time())))
    people = ludra_people()
    team = ludra_place(c, run, me, people) if me in people else None
    c.commit()
    return jsonify(ludra_state(created=run["id"], team=team))


@app.route("/api/ludra/runs/<rid>", methods=["PUT", "DELETE"])
@need_member
def api_ludra_edit(rid):
    r, bad = managed_run(rid)
    if bad:
        return bad
    c = db()
    if request.method == "DELETE":
        c.execute("DELETE FROM ludra_signups WHERE run_id=?", (rid,))
        c.execute("DELETE FROM ludra_runs WHERE id=?", (rid,))
        c.commit()
        return jsonify(ludra_state())
    f, err = run_fields(request.get_json(silent=True) or {}, keep=r)
    if err:
        return jsonify(error=err), 400
    people = ludra_people()
    parts = [p[0] for p in placed_of(run_signups(rid), people)]
    if any_used(parts, f["lay"]) > f["lay"]["any"]:
        over = [f"{parts.count(k)} {'DPS' if k == 'dps' else 'tanks' if k == 'tank' else 'healers'}" for k in LUDRA_ROLES if parts.count(k) > f["lay"][k]]
        return jsonify(error="This run already has " + " and ".join(over) + ", more than the new layout fits. Add spots for them (Any role works too)."), 400
    lay = json.dumps(f["lay"])
    c.execute("UPDATE ludra_runs SET mode=?, day=?, start_time=?, note=?, weekly=?, lay=?, tbd=0 WHERE id=?",
              (f["mode"], f["day"], f["time"], f["note"], f["weekly"], lay, rid))
    moved = ludra_promote(c, {"id": rid, "lay": lay}, people)
    c.commit()
    return jsonify(ludra_state(moved=moved))


@app.route("/api/ludra/runs/<rid>/join", methods=["POST"])
@need_member
def api_ludra_join(rid):
    r, me = ludra_run(rid), g.user["discord_id"]
    if not r:
        return jsonify(error="That run is gone. Reload the page."), 404
    if is_started(r):
        return jsonify(error="This run has already started."), 400
    people = ludra_people()
    if me not in people:
        return jsonify(error="Link your character on My character first."), 400
    c = db()
    if c.execute("SELECT 1 FROM ludra_signups WHERE run_id=? AND discord_id=?", (rid, me)).fetchone():
        return jsonify(error="You're already signed up for this run."), 409
    try:
        team = ludra_place(c, r, me, people)
        c.commit()
    except INTEGRITY_ERRORS:   # two taps at once
        c.rollback()
        return jsonify(error="You're already signed up for this run."), 409
    return jsonify(ludra_state(team=team))


@app.route("/api/ludra/runs/<rid>/leave", methods=["POST"])
@need_member
def api_ludra_leave(rid):
    r, me = ludra_run(rid), g.user["discord_id"]
    if not r:
        return jsonify(error="That run is gone. Reload the page."), 404
    c = db()
    c.execute("DELETE FROM ludra_signups WHERE run_id=? AND discord_id=?", (rid, me))
    moved = ludra_promote(c, r, ludra_people())
    c.commit()
    return jsonify(ludra_state(moved=moved))


@app.route("/api/ludra/runs/<rid>/remove", methods=["POST"])
@need_member
def api_ludra_remove(rid):
    """Whoever made the run, or an officer, takes someone out of it (or off its waiting list)."""
    r, bad = managed_run(rid)
    if bad:
        return bad
    who = (request.get_json(silent=True) or {}).get("id")
    c = db()
    if not isinstance(who, str) or not c.execute("SELECT 1 FROM ludra_signups WHERE run_id=? AND discord_id=?", (rid, who)).fetchone():
        return jsonify(error="They're not in this run anymore. Reload the page."), 400
    c.execute("DELETE FROM ludra_signups WHERE run_id=? AND discord_id=?", (rid, who))
    moved = ludra_promote(c, r, ludra_people())
    c.commit()
    return jsonify(ludra_state(moved=moved))


@app.route("/api/ludra/runs/<rid>/teams", methods=["POST"])
@need_member
def api_ludra_teams(rid):
    """Whoever made the run, or an officer, sets who is on which team: {"teams": {member id: 1 or 2}} for everyone on a team."""
    r, bad = managed_run(rid)
    if bad:
        return bad
    want = (request.get_json(silent=True) or {}).get("teams")
    now = {s["discord_id"] for s in run_signups(rid) if s["team"]}
    if not isinstance(want, dict) or set(want) != now or any(v not in (1, 2) or isinstance(v, bool) for v in want.values()):
        return jsonify(error="The teams changed while you were editing. Reload the page."), 409
    if max(list(want.values()).count(1), list(want.values()).count(2)) > LUDRA_TEAM:
        return jsonify(error="A team can only have 5 people."), 400
    c = db()
    for did, t in want.items():
        c.execute("UPDATE ludra_signups SET team=? WHERE run_id=? AND discord_id=?", (t, rid, did))
    c.commit()
    return jsonify(ludra_state())


@app.route("/api/ludra/runs/<rid>/split", methods=["POST"])
@need_member
def api_ludra_split(rid):
    """Balances both teams again: tanks first, then healers, then DPS, strongest first."""
    r, bad = managed_run(rid)
    if bad:
        return bad
    people = ludra_people()
    order = sorted((s["discord_id"] for s in run_signups(rid) if s["team"] and s["discord_id"] in people),
                   key=lambda d: (LUDRA_ROLES.index(people[d]["part"]), -people[d]["itemLevel"]))
    placed, c = [], db()
    for did in order:
        t = pick_team(placed, people[did]["part"])
        placed.append((people[did]["part"], people[did]["itemLevel"], t))
        c.execute("UPDATE ludra_signups SET team=? WHERE run_id=? AND discord_id=?", (t, rid, did))
    c.commit()
    return jsonify(ludra_state())


def award_ludra(c, rid, by):
    """A clear was accepted: the dragon for that run's mode grows for everyone who was on a team (it's made at their first clear).
    Its date moves to now each time it grows, so it shows in Badges this week. Returns how many dragons grew."""
    if not LUDRA_BADGES_LIVE:   # on hold: the clear still counts, the dragons are handed out from the counts later
        return 0
    run, people, now, grew = ludra_run(rid), ludra_people(), int(time.time()), 0
    bid = "ludra_hard" if run["mode"] == "hard" else "ludra_normal"
    g.pop("ludra_clears", None)
    clears = ludra_clears()
    for s in run_signups(rid):
        did = s["discord_id"]
        if not s["team"] or did not in people:
            continue
        if clears.get(did, {}).get(bid[6:], 0) > LUDRA_DRAGON_MAX:
            continue   # already in its final form
        c.execute("DELETE FROM badges WHERE discord_id=? AND badge=?", (did, bid))
        c.execute("INSERT INTO badges(discord_id, badge, awarded_at, awarded_by) VALUES(?,?,?,?)", (did, bid, now, by))
        grew += 1
    return grew


@app.route("/api/ludra/runs/<rid>/result", methods=["POST"])
@need_member
def api_ludra_result(rid):
    """After the run, whoever made it (or an officer) can say it was not cleared. A clear needs proof an officer accepts."""
    r, bad = managed_run(rid)
    if bad:
        return bad
    if (request.get_json(silent=True) or {}).get("result") != "not":
        return jsonify(error="Send a screenshot of the clear. An officer checks it, then the clear counts for everyone on the run."), 400
    if not is_started(r):
        return jsonify(error="You can say how it went once the run has started."), 400
    c = db()
    pr = c.execute("SELECT status FROM ludra_proofs WHERE run_id=?", (rid,)).fetchone()
    if pr and pr["status"] in ("pending", "accepted"):
        return jsonify(error="Proof of a clear was already sent for this run."), 409
    c.execute("UPDATE ludra_runs SET result='not' WHERE id=?", (rid,))
    c.commit()
    return jsonify(ludra_state())


LUDRA_PROOF_NOTE = 160


@app.route("/api/ludra/runs/<rid>/proof", methods=["POST"])
@need_member
def api_ludra_proof(rid):
    """Someone on the run (or whoever made it) sends a screenshot of the clear. It waits for an officer."""
    r, me = ludra_run(rid), g.user["discord_id"]
    if not r:
        return jsonify(error="That run is gone. Reload the page."), 404
    if not is_started(r):
        return jsonify(error="You can send proof once the run has started."), 400
    c = db()
    on_team = c.execute("SELECT 1 FROM ludra_signups WHERE run_id=? AND discord_id=? AND team > 0", (rid, me)).fetchone()
    if not on_team and r["created_by"] != me:
        return jsonify(error="Only people who were on this run can send proof."), 403
    pr = c.execute("SELECT status FROM ludra_proofs WHERE run_id=?", (rid,)).fetchone()
    if pr and pr["status"] in ("pending", "accepted"):
        return jsonify(error="Proof was already sent for this run." if pr["status"] == "pending" else "This run is already cleared."), 409
    if not throttle("ludra-proof:" + me, 10):
        return jsonify(error="One moment, then try again."), 429
    f = request.files.get("photo")
    if not f:
        return jsonify(error="Choose a screenshot first."), 400
    photo = shrink_photo(f.read())
    if not photo:
        return jsonify(error="That file is not an image we can read. Try a JPG, PNG or WebP."), 400
    note = clean_text(request.form.get("note"), LUDRA_PROOF_NOTE)
    c.execute("DELETE FROM ludra_proofs WHERE run_id=?", (rid,))
    c.execute("INSERT INTO ludra_proofs(run_id, photo, note, submitted_by, created_at, status) VALUES(?,?,?,?,?,?)",
              (rid, photo, note, me, int(time.time()), "pending"))
    c.execute("UPDATE ludra_runs SET result='pending' WHERE id=?", (rid,))
    c.commit()
    return jsonify(ludra_state(proofSent=rid))


@app.route("/api/ludra/runs/<rid>/proof/photo")
@need_member
def api_ludra_proof_photo(rid):
    r = db().execute("SELECT photo FROM ludra_proofs WHERE run_id=?", (rid,)).fetchone()
    if not r or not r["photo"]:
        return jsonify(error="no photo"), 404
    return Response(base64.b64decode(r["photo"]), mimetype="image/jpeg", headers={"Cache-Control": "private, max-age=86400"})


@app.route("/api/ludra/runs/<rid>/review", methods=["POST"])
@need_admin
def api_ludra_review(rid):
    """Officers: accept the proof (everyone on the run gets the badge) or send it back with a reason."""
    b, c = request.get_json(silent=True) or {}, db()
    pr = c.execute("SELECT status FROM ludra_proofs WHERE run_id=?", (rid,)).fetchone()
    if not ludra_run(rid) or not pr:
        return jsonify(error="That proof is gone. Reload the page."), 404
    if pr["status"] != "pending":
        return jsonify(error="Another officer already checked this one."), 409
    now, me = int(time.time()), g.user["discord_id"]
    if b.get("ok") is True:
        c.execute("UPDATE ludra_proofs SET status='accepted', reviewed_by=?, reviewed_at=? WHERE run_id=?", (me, now, rid))
        c.execute("UPDATE ludra_runs SET result='cleared' WHERE id=?", (rid,))
        given = award_ludra(c, rid, me)
        c.commit()
        return jsonify(ludra_state(badges=given, reviewed="accepted"))
    reason = clean_text(b.get("reason"), 120) or "The screenshot doesn't show the clear."
    c.execute("UPDATE ludra_proofs SET status='rejected', reason=?, reviewed_by=?, reviewed_at=? WHERE run_id=?", (reason, me, now, rid))
    c.execute("UPDATE ludra_runs SET result=NULL WHERE id=?", (rid,))
    c.commit()
    return jsonify(ludra_state(reviewed="rejected"))


def ludra_entries(since_day):
    """Planned runs for calendars, soonest first, with who is on a team. Runs still waiting for a time are left out."""
    c = db()
    runs = c.execute("SELECT * FROM ludra_runs WHERE day >= ? AND COALESCE(tbd, 0)=0 ORDER BY day, start_time", (since_day,)).fetchall()
    placed = {}
    for s in c.execute("SELECT s.run_id, s.discord_id FROM ludra_signups s JOIN ludra_runs r ON r.id=s.run_id WHERE r.day >= ? AND s.team > 0", (since_day,)).fetchall():
        placed.setdefault(s["run_id"], set()).add(s["discord_id"])
    return [(r, placed.get(r["id"], set())) for r in runs]


def my_ludra_runs(did, since_day):
    """Ids of the runs someone signed up for (on a team or on the waitlist). A run only shows on calendars for the people in it."""
    if not did:
        return set()
    return {r["run_id"] for r in db().execute(
        "SELECT s.run_id FROM ludra_signups s JOIN ludra_runs r ON r.id=s.run_id WHERE s.discord_id=? AND r.day >= ?", (did, since_day)).fetchall()}


LUDRA_REFRESH_BATCH = 3     # a few lookups per request keeps each call well under the host's timeout


def refresh_stats(did):
    """Re-reads only the gear score and combat power of one main character. Leaves everything else, including the legion, alone."""
    row = db().execute("SELECT char_id FROM users WHERE discord_id=?", (did,)).fetchone()
    if not row or not row["char_id"]:
        return None
    info = nc_info(row["char_id"])
    if not info or (info["item_level"] is None and info["combat_power"] is None):
        return None
    db().execute("UPDATE users SET item_level=COALESCE(?, item_level), combat_power=COALESCE(?, combat_power) WHERE discord_id=?",
                 (info["item_level"], info["combat_power"], did))
    db().commit()
    return info


@app.route("/api/ludra/refresh", methods=["POST"])
@need_admin
def api_ludra_refresh():
    """Updates gear score and combat power for everyone signed up for a planned run. The page calls this again and again,
    passing back the ids already handled, until `left` is 0, so the whole list is done without one long request."""
    done = {x for x in ((request.get_json(silent=True) or {}).get("done") or []) if isinstance(x, str)}
    st = ludra_state()
    ids = list(dict.fromkeys(m["id"] for r in st["runs"] for m in r["people"] + r["wait"]))
    todo = [i for i in ids if i not in done]
    handled, failed = [], []
    for did in todo[:LUDRA_REFRESH_BATCH]:
        try:
            ok = refresh_stats(did)
        except requests.RequestException:
            ok = None
        handled.append(did)
        if not ok:
            failed.append(did)
    return jsonify(total=len(ids), handled=handled, failed=failed, left=max(0, len(todo) - len(handled)))


def role_of(cls):
    return "tank" if cls in TANKS else "heal" if cls in HEALERS else "dps"


def build_teams(pool):
    """Parties of 5: 1 Gladiator/Templar, 1 Cleric, 3 DPS (Chanter counts as DPS). Highest item level fills first."""
    tanks = sorted([m for m in pool if role_of(m["className"]) == "tank"], key=lambda m: -m["itemLevel"])
    heals = sorted([m for m in pool if role_of(m["className"]) == "heal"], key=lambda m: -m["itemLevel"])
    dps = sorted([m for m in pool if role_of(m["className"]) == "dps"], key=lambda m: -m["itemLevel"])
    n_groups = min(len(tanks), len(heals), len(pool) // 5)
    teams = []
    for i in range(n_groups):
        teams.append({"tank": tanks[i], "heal": heals[i], "dps": []})
    spare_tanks, spare_heals = tanks[n_groups:], heals[n_groups:]
    # extra tanks can play DPS (they are melee DPS too); extra clerics wait on the bench
    flex = sorted(dps + spare_tanks, key=lambda m: -m["itemLevel"])
    for slot in range(3):
        for t in teams:
            if flex:
                t["dps"].append(flex.pop(0))
    bench = flex + spare_heals
    notes = []
    for i, t in enumerate(teams):
        if len(t["dps"]) < 3:
            notes.append(f"Group {i + 1} is short {3 - len(t['dps'])} DPS.")
    left = len(flex)
    if teams and left >= 4 and not spare_heals:
        notes.append("Enough extra players for another group, but no Cleric is left to heal it.")
    if teams and left >= 4 and len(tanks) == n_groups and len(heals) > n_groups:
        notes.append("Enough extra players for another group, but no Gladiator or Templar is left to tank it.")
    if len(pool) < 5:
        notes.append("Fewer than 5 players are free for this slot.")
    elif not tanks:
        notes.append("No Gladiator or Templar is free for this slot.")
    elif not heals:
        notes.append("No Cleric is free for this slot.")
    return teams, bench, notes


@app.after_request
def headers(resp):
    resp.headers["X-Content-Type-Options"] = "nosniff"
    resp.headers["X-Frame-Options"] = "DENY"
    resp.headers["Referrer-Policy"] = "same-origin"
    if request.path.startswith("/api/") and "Cache-Control" not in resp.headers:
        resp.headers["Cache-Control"] = "no-store"
    return resp


# ---------------------------------------------------------------- Best Look event
Image.MAX_IMAGE_PIXELS = 60_000_000
LOOK_MAX_BYTES = 280 * 1024
LOOK_TOP = 3
LOOK_MIN_VOTES = 10     # a look needs this many ratings before it can take a top spot, however high its average
LOOK_ROUND_DAYS = 14    # Best Look starts over every 2 weeks
LOOK_FIRST_END = datetime(2026, 12, 20, 21, 0)   # first round ends Sunday Dec 20, 9 PM Pacific; later ones every LOOK_ROUND_DAYS after


def look_round_end(now=None):
    """End of the round running at `now` (Pacific time, plain datetime)."""
    now = now or pacific_now()
    if now < LOOK_FIRST_END:
        return LOOK_FIRST_END
    n = (now - LOOK_FIRST_END).days // LOOK_ROUND_DAYS + 1
    return LOOK_FIRST_END + timedelta(days=LOOK_ROUND_DAYS * n)


def look_roll():
    """Closes the round if its end has passed: the top 3 (with at least LOOK_MIN_VOTES ratings) are saved to look_rounds with
    their photo, which is what earns the Best Look badge once badges are live. Then every photo and rating is cleared so
    everyone can enter a new look. Runs lazily on the next Best Look request after the end."""
    if g.get("look_rolled"):
        return
    g.look_rolled = True
    end = look_round_end()
    saved = kv_get("look_round_end")
    if saved is None:
        kv_set("look_round_end", end.isoformat())
        db().commit()
        return
    if saved == end.isoformat():
        return
    c = db()
    if not c.execute("SELECT 1 FROM look_rounds WHERE round_end=?", (saved,)).fetchone():
        for x in look_standings():
            if not x["winner"]:
                continue
            ph = c.execute("SELECT photo FROM looks WHERE discord_id=?", (x["id"],)).fetchone()
            c.execute("INSERT INTO look_rounds(round_end, place, discord_id, name, avg, votes, photo) VALUES(?,?,?,?,?,?,?)",
                      (saved, x["rank"], x["id"], x["name"], x["avg"], x["count"], ph["photo"] if ph else None))
    c.execute("DELETE FROM look_votes")
    c.execute("DELETE FROM looks")
    kv_set("look_round_end", end.isoformat())
    c.commit()
    g.pop("look_winners", None)


def look_past_winners():
    """Discord ids that finished a round in the top 3. These earn the Best Look badge once BADGES_LIVE is on."""
    return {r["discord_id"] for r in db().execute("SELECT discord_id FROM look_rounds").fetchall()}


@app.errorhandler(413)
def too_big(_):
    return jsonify(error="That file is too large. Please pick a photo under 12 MB."), 413


def shrink_photo(raw):
    """Any common image in, a web-sized JPEG (max 900x1200, under ~280 KB) out, as base64 text."""
    try:
        im = Image.open(io.BytesIO(raw))
        im = ImageOps.exif_transpose(im)
        if im.mode in ("RGBA", "LA", "P"):
            im = im.convert("RGBA")
            bg = Image.new("RGB", im.size, (10, 10, 11))
            bg.paste(im, mask=im.split()[-1])
            im = bg
        else:
            im = im.convert("RGB")
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError, ValueError):
        return None
    im.thumbnail((900, 1200))
    for q in (86, 78, 70, 62, 54):
        buf = io.BytesIO()
        im.save(buf, "JPEG", quality=q, optimize=True, progressive=True)
        if buf.tell() <= LOOK_MAX_BYTES:
            break
    return base64.b64encode(buf.getvalue()).decode("ascii")


def look_rank(ok):
    """Contest entries of the people in `ok`, best first. Looks with at least LOOK_MIN_VOTES ratings come first, then everyone else;
    inside each group it goes by average rating, then number of ratings, then who entered first. Only the top LOOK_TOP of the
    first group win, so a look with 1 to 9 ratings never wins."""
    c = db()
    votes = {}
    for r in c.execute("SELECT target, voter, score FROM look_votes").fetchall():
        votes.setdefault(r["target"], {})[r["voter"]] = r["score"]
    out = []
    for r in c.execute("SELECT discord_id, created_at FROM looks").fetchall():
        if r["discord_id"] not in ok:
            continue
        v = votes.get(r["discord_id"], {})
        out.append({"id": r["discord_id"], "created": r["created_at"] or 0,
                    "count": len(v), "avg": round(sum(v.values()) / len(v), 2) if v else 0.0, "votes": v})
    out.sort(key=lambda x: (x["count"] < LOOK_MIN_VOTES, -x["avg"], -x["count"], x["created"]))
    for i, x in enumerate(out):
        x["rank"] = i + 1
        x["winner"] = i < LOOK_TOP and x["count"] >= LOOK_MIN_VOTES
    return out


def look_standings():
    members = approved_members()
    out = look_rank(set(members))
    for x in out:
        x["name"], x["className"] = members[x["id"]]["name"], members[x["id"]]["className"]
    return out


def look_winners():
    """Discord ids of the current Best Look top 3; used to give them the green border and name everywhere."""
    if "look_winners" not in g:
        rows = db().execute("SELECT discord_id FROM users WHERE char_id IS NOT NULL AND (status='approved' OR ?=0)",
                            (1 if REQUIRE_APPROVAL else 0,)).fetchall()
        g.look_winners = {x["id"] for x in look_rank({r["discord_id"] for r in rows}) if x["winner"]}
    return g.look_winners


@app.route("/api/looks")
@need_member
def api_looks():
    me = g.user["discord_id"]
    look_roll()
    rows = look_standings()
    end = look_round_end()
    last = db().execute("SELECT round_end FROM look_rounds ORDER BY round_end DESC LIMIT 1").fetchone()
    past = [{"place": r["place"], "id": r["discord_id"], "name": r["name"], "avg": r["avg"], "count": r["votes"], "hasPhoto": bool(r["photo"])}
            for r in db().execute("SELECT place, discord_id, name, avg, votes, photo FROM look_rounds WHERE round_end=? ORDER BY place",
                                  (last["round_end"],)).fetchall()] if last else []
    return jsonify(looks=[{"id": x["id"], "name": x["name"], "className": x["className"], "avg": x["avg"], "count": x["count"], "rank": x["rank"],
                           "winner": x["winner"], "isMe": x["id"] == me, "myVote": x["votes"].get(me, 0), "v": x["created"]} for x in rows],
                   entered=any(x["id"] == me for x in rows), top=LOOK_TOP, minVotes=LOOK_MIN_VOTES,
                   roundEnd=f"{end.strftime('%A, %b')} {end.day}, {end.hour % 12 or 12} {'PM' if end.hour >= 12 else 'AM'} Pacific",
                   roundLeft=max(0, int((end - pacific_now()).total_seconds())), roundDays=LOOK_ROUND_DAYS,
                   past=past, pastEnd=last["round_end"][:10] if last else None)


@app.route("/api/looks/past/<rend>/<int:place>/photo")
@need_member
def api_look_past_photo(rend, place):
    r = db().execute("SELECT photo FROM look_rounds WHERE round_end LIKE ? AND place=? ORDER BY round_end DESC LIMIT 1",
                     (rend[:10] + "%", place)).fetchone()
    if not r or not r["photo"]:
        return jsonify(error="no photo"), 404
    return Response(base64.b64decode(r["photo"]), mimetype="image/jpeg", headers={"Cache-Control": "private, max-age=86400"})


@app.route("/api/looks/<did>/photo")
@need_member
def api_look_photo(did):
    r = db().execute("SELECT photo FROM looks WHERE discord_id=?", (did,)).fetchone()
    if not r or not r["photo"]:
        return jsonify(error="no photo"), 404
    return Response(base64.b64decode(r["photo"]), mimetype="image/jpeg", headers={"Cache-Control": "private, max-age=86400"})


@app.route("/api/looks", methods=["POST"])
@need_member
def api_look_upload():
    me = g.user["discord_id"]
    look_roll()
    c = db()
    if c.execute("SELECT 1 FROM looks WHERE discord_id=?", (me,)).fetchone():
        return jsonify(error="You already entered this round. You can enter a new look after the reset, or ask an officer to remove this one."), 409
    f = request.files.get("photo")
    if not f:
        return jsonify(error="Choose a photo first."), 400
    photo = shrink_photo(f.read())
    if not photo:
        return jsonify(error="That file is not an image we can read. Try a JPG, PNG or WebP."), 400
    c.execute("INSERT INTO looks(discord_id, photo, created_at) VALUES(?,?,?)", (me, photo, int(time.time())))
    c.commit()
    return jsonify(ok=True)


@app.route("/api/looks/<did>/vote", methods=["POST"])
@need_member
def api_look_vote(did):
    me = g.user["discord_id"]
    if did == me:
        return jsonify(error="You cannot rate your own look."), 400
    try:
        score = int((request.get_json(silent=True) or {}).get("score"))
    except (TypeError, ValueError):
        score = 0
    if score < 1 or score > 5:
        return jsonify(error="Pick 1 to 5."), 400
    look_roll()
    c = db()
    if not c.execute("SELECT 1 FROM looks WHERE discord_id=?", (did,)).fetchone():
        return jsonify(error="That entry is gone."), 404
    c.execute("DELETE FROM look_votes WHERE voter=? AND target=?", (me, did))
    c.execute("INSERT INTO look_votes(voter, target, score) VALUES(?,?,?)", (me, did, score))
    c.commit()
    return jsonify(ok=True)


@app.route("/api/looks/<did>", methods=["DELETE"])
@need_admin
def api_look_remove(did):
    c = db()
    if c.execute("SELECT 1 FROM looks WHERE discord_id=?", (did,)).fetchone():
        olog(f"removed {who_name(did)}'s Best Look photo")
    c.execute("DELETE FROM looks WHERE discord_id=?", (did,))
    c.execute("DELETE FROM look_votes WHERE target=?", (did,))
    c.commit()
    return jsonify(ok=True)


# ---------------------------------------------------------------- member profiles (site-wide, not just Aion 2)
# Every signed-in member gets a page at /u/<name> that they design themselves. Badges are given by the site or by officers and stay
# forever, even after the guild leaves a game. Anyone signed in can view a profile and like it once.
PROFILE_SECTIONS = ("badges", "about", "games", "gallery")
PROFILE_BANNERS = ("menu-aion3", "menu-wow", "menu-ow3", "menu-mc2", "about-culture", "texture-swirl")
PROFILE_GAMES = {"aion2": "Aion 2", "wow": "World of Warcraft", "ow": "Overwatch"}   # only games XOXO runs today (Minecraft is coming soon; saved picks stay in the data and show again once "mc" is back here)
PROFILE_PHOTOS_MAX = 4
CUSTOM_BANNER = -1          # "banner": -1 in a profile means the member's own uploaded banner
BANNER_MAX_BYTES = 320 * 1024
PROFILE_PINS_MAX = 6
# badge id -> (name, rarity, icon, what it is for, given automatically?)
BADGES = {
    "founder":     ("Founding member", "legendary", "star", "Part of XOXO from the very start.", False),
    "leader":      ("Legion leader", "epic", "shield", "Led the XOXO legion in Aion 2.", True),
    "officer":     ("Officer", "epic", "shield", "Helped run the guild as an officer.", True),
    "classmaster": ("Class master", "epic", "sword", "Picked by the officers as a master of their class in Aion 2.", True),
    "siege":       ("Siege MVP", "epic", "castle", "Most valuable player of a fortress siege.", False),
    "ludra_normal": ("Sky Dragon", "rare", "dragon", "Grows with every Normal Ludra clear. 10 clears for its final form.", False),
    "ludra_hard":  ("Infernal Dragon", "epic", "dragon", "Grows with every Hard Ludra clear. 10 clears for its final form.", False),
    "ludra":       ("Ludra cleared", "rare", "sword", "Cleared Ludra with the legion in Aion 2.", False),
    "top10":       ("Top 10", "rare", "trophy", "Made the legion's top 10 in Aion 2.", True),
    "look":        ("Best Look", "rare", "crown", "Won a Best Look event vote.", True),
    "aion2":       ("Aion 2 legion", "common", "flag", "A verified member of the XOXO legion in Aion 2.", True),
    "host":        ("Event host", "common", "flag", "Ran a guild event for everyone.", False),
    "year":        ("One year", "common", "clock", "A full year with XOXO.", True),
}
# social links: only these sites, and only a username. The page builds the link from the username, so nobody can add any other address.
SOCIAL = {   # site -> (hosts, path a pasted profile link must have, username rule, strip a leading @)
    "twitch":    (("twitch.tv",), r"^/([^/]+)/?$", r"^[A-Za-z0-9_]{3,25}$", False),
    "youtube":   (("youtube.com",), r"^/@([^/]+)/?$", r"^[A-Za-z0-9._-]{3,30}$", True),
    "kick":      (("kick.com",), r"^/([^/]+)/?$", r"^[A-Za-z0-9_-]{3,25}$", False),
    "x":         (("x.com", "twitter.com"), r"^/([^/]+)/?$", r"^[A-Za-z0-9_]{1,15}$", True),
    "tiktok":    (("tiktok.com",), r"^/@([^/]+)/?$", r"^[A-Za-z0-9._]{2,24}$", True),
    "instagram": (("instagram.com",), r"^/([^/]+)/?$", r"^[A-Za-z0-9._]{1,30}$", True),
    "steam":     (("steamcommunity.com",), r"^/id/([^/]+)/?$", r"^[A-Za-z0-9_-]{2,32}$", False),
}


def social_handle(site, v):
    """A username for `site` from what the member typed (a username or their profile link), or None if it isn't allowed."""
    from urllib.parse import urlsplit
    hosts, path_re, name_re, at = SOCIAL[site]
    v = (v or "").strip()
    if not v or len(v) > 200:
        return None
    if re.search(r"[/:]", v) or any(h in v.lower() for h in hosts):
        try:
            u = urlsplit(v if re.match(r"^[a-z][a-z0-9+.-]*:", v, re.I) else "https://" + v)
            port = u.port
        except ValueError:
            return None
        if u.scheme not in ("http", "https") or u.username or u.password or port:
            return None
        host = re.sub(r"^(www|m|mobile)\.", "", (u.hostname or "").lower())
        m = re.match(path_re, u.path or "")
        if host not in hosts or not m:
            return None
        h = unquote(m.group(1))
    else:
        h = v
    if at:
        h = h[1:] if h.startswith("@") else h
    return h if re.fullmatch(name_re, h) else None


def rank_of(row):
    """The colour of the ring around someone's picture: leader, officer, Top 10, a legion member, or None (no Aion 2 character)."""
    if row["char_id"] and (row["status"] == "approved" or not REQUIRE_APPROVAL):
        return role_of_row(row) or ("top10" if row["top10"] else "member")
    return None


def profile_slug(row):
    """The member's profile address name (/u/<slug>), made once from their Discord name and kept even if that name changes."""
    did = row["discord_id"]
    cache = g.setdefault("slugs", {})
    if did in cache:
        return cache[did]
    c = db()
    r = c.execute("SELECT slug FROM profiles WHERE discord_id=?", (did,)).fetchone()
    if r:
        cache[did] = r["slug"]
        return r["slug"]
    base = re.sub(r"[^a-z0-9]+", "-", (row["username"] or "member").lower()).strip("-")[:24] or "member"
    slug, n = base, 1
    while c.execute("SELECT 1 FROM profiles WHERE slug=?", (slug,)).fetchone() or slug in ("me", "banner", "photos"):   # names the profile API uses itself
        n += 1
        slug = f"{base}-{n}"
    try:
        c.execute("INSERT INTO profiles(discord_id, slug, data, updated_at) VALUES(?,?,?,?)", (did, slug, "{}", int(time.time())))
        c.commit()
    except INTEGRITY_ERRORS:
        c.rollback()
        slug = c.execute("SELECT slug FROM profiles WHERE discord_id=?", (did,)).fetchone()["slug"]
    cache[did] = slug
    return slug


LUDRA_DRAGON_MAX = 10       # clears for a dragon's final form
LUDRA_BADGES_LIVE = False   # the Ludra dragon badges are on hold ("coming soon"); accepted clears are still counted
LUDRA_BADGE_IDS = ("ludra_normal", "ludra_hard")


BADGES_LIVE = False   # all badges are on hold ("coming soon"): none are given, shown or handed out by officers until this is True


def badge_live(bid):
    return BADGES_LIVE and (LUDRA_BADGES_LIVE or bid not in LUDRA_BADGE_IDS)


def ludra_clears():
    """discord id -> {"normal": clears, "hard": clears}: accepted clears where they were on a team. Worked out once per request."""
    if "ludra_clears" not in g:
        out = {}
        for r in db().execute("SELECT s.discord_id, r.mode, COUNT(*) AS n FROM ludra_signups s JOIN ludra_runs r ON r.id=s.run_id "
                              "WHERE r.result='cleared' AND s.team > 0 GROUP BY s.discord_id, r.mode").fetchall():
            out.setdefault(r["discord_id"], {"normal": 0, "hard": 0})[r["mode"] if r["mode"] == "hard" else "normal"] += r["n"]
        g.ludra_clears = out
    return g.ludra_clears


def badge_json(bid, at, did):
    """One badge for the page. The Ludra dragons also carry their mode, stage (1 to 10) and clear count, and get rarer as they grow."""
    b = BADGES[bid]
    out = {"id": bid, "name": b[0], "rarity": b[1], "icon": b[2], "about": b[3], "at": at}
    if bid in ("ludra_normal", "ludra_hard"):
        mode = bid[6:]
        n = ludra_clears().get(did, {}).get(mode, 0)
        tier = max(1, min(LUDRA_DRAGON_MAX, n))
        out.update(mode=mode, tier=tier, clears=n, name=f"{b[0]} · Stage {tier}",
                   rarity="legendary" if tier >= 7 else "epic" if tier >= 4 else "rare",
                   about=f"{n} {'Hard' if mode == 'hard' else 'Normal'} Ludra {'clear' if n == 1 else 'clears'}. "
                         + ("Final form reached." if tier >= LUDRA_DRAGON_MAX else f"{LUDRA_DRAGON_MAX - tier} more to its final form."))
    return out


def sync_badges(row):
    """Gives the badges someone has earned on the site. Badges are never taken away here: they stay after the guild moves on."""
    if not BADGES_LIVE:
        return
    did, now, c = row["discord_id"], int(time.time()), db()
    have = {r["badge"] for r in c.execute("SELECT badge FROM badges WHERE discord_id=?", (did,)).fetchall()}
    earned = set()
    if rank_of(row):
        if not row["alliance"]:
            earned.add("aion2")
        role = role_of_row(row)
        if role:
            earned.add(role)
        if row["top10"]:
            earned.add("top10")
        if did in look_winners() or did in look_past_winners():
            earned.add("look")
        if class_master_map().get(did):
            earned.add("classmaster")
    if row["created_at"] and now - row["created_at"] >= 365 * 86400:
        earned.add("year")
    for mode, n in (ludra_clears().get(did, {}) if LUDRA_BADGES_LIVE else {}).items():   # runs cleared before the dragons existed
        if n:
            earned.add("ludra_" + mode)
    new = earned - have
    for b in new:
        c.execute("INSERT INTO badges(discord_id, badge, awarded_at, awarded_by) VALUES(?,?,?,?)", (did, b, now, "site"))
    if new:
        c.commit()


def profile_defaults(row):
    return {"displayName": "", "tag": "", "bio": "", "banner": 0 if row["char_id"] else 4, "bannerY": 50, "acc": "#e3141e",
            "secs": [{"k": k, "on": True} for k in PROFILE_SECTIONS], "pins": [], "pinsSet": False, "games": {"aion2": ""} if row["char_id"] else {}, "links": {}}


def profile_data(row):
    r = db().execute("SELECT data FROM profiles WHERE discord_id=?", (row["discord_id"],)).fetchone()
    try:
        saved = json.loads(r["data"]) if r and r["data"] else {}
    except ValueError:
        saved = {}
    d = profile_defaults(row)
    d.update({k: v for k, v in saved.items() if k in d})
    return d


def clean_text(v, n, lines=False):
    v = v if isinstance(v, str) else ""
    v = re.sub(r"[^\S\n]+" if lines else r"\s+", " ", v)
    v = re.sub(r"[\x00-\x09\x0b-\x1f\x7f]", "", v)
    if lines:
        v = re.sub(r"\n{3,}", "\n\n", v)
    return v.strip()[:n]


def profile_json(row):
    """Everything the profile page shows. Text is sent as plain text; the page escapes it."""
    me = g.user["discord_id"]
    did = row["discord_id"]
    sync_badges(row)
    c = db()
    d = profile_data(row)
    owned = {r["badge"]: r["awarded_at"] for r in c.execute("SELECT badge, awarded_at FROM badges WHERE discord_id=?", (did,)).fetchall()}
    order = list(BADGES)
    badges = [badge_json(b, owned[b], did) for b in order if b in owned and badge_live(b)]
    pins = [b for b in d["pins"] if b in owned][:PROFILE_PINS_MAX]
    if not pins and not d.get("pinsSet"):
        pins = [b["id"] for b in badges][:PROFILE_PINS_MAX]     # until they choose, show their best ones
    likes = c.execute("SELECT COUNT(*) AS n FROM profile_likes WHERE target=?", (did,)).fetchone()["n"]
    likers = [x["n"] for x in c.execute(
        "SELECT u.username AS n FROM profile_likes l JOIN users u ON u.discord_id=l.liker WHERE l.target=? ORDER BY l.created_at DESC LIMIT 2",
        (did,)).fetchall()]
    photos = [x["id"] for x in c.execute("SELECT id FROM profile_photos WHERE discord_id=? ORDER BY pos, id", (did,)).fetchall()]
    cb = c.execute("SELECT created_at FROM profile_banners WHERE discord_id=?", (did,)).fetchone()
    custom = cb["created_at"] if cb else None
    if d["banner"] == CUSTOM_BANNER and not custom:
        d["banner"] = 0
    out = {
        "slug": profile_slug(row), "isMe": did == me, "canModerate": bool(g.user["is_admin"]) and did != me,
        "discordName": row["username"], "avatar": row["avatar"], "discordId": did,
        "name": d["displayName"] or row["username"] or "Member", "displayName": d["displayName"],
        "rank": rank_of(row), "character": row["char_name"] if rank_of(row) else None,
        "memberSince": row["created_at"], "tag": d["tag"], "bio": d["bio"], "banner": d["banner"], "acc": d["acc"],
        "customBanner": custom, "bannerY": d["bannerY"],
        "secs": d["secs"], "pins": pins, "games": {k: v for k, v in d["games"].items() if k in PROFILE_GAMES},
        "links": {k: v for k, v in d["links"].items() if k in SOCIAL}, "photos": photos, "badges": badges, "badgesLive": BADGES_LIVE,
        "likes": likes, "likers": likers, "liked": bool(c.execute("SELECT 1 FROM profile_likes WHERE liker=? AND target=?", (me, did)).fetchone()),
    }
    if out["canModerate"]:
        out["badgeCatalog"] = [{"id": b, "name": v[0], "rarity": v[1], "auto": v[4]} for b, v in BADGES.items() if badge_live(b)]
    return out


def user_by_slug(slug):
    if slug == "me":
        return g.user
    r = db().execute("SELECT discord_id FROM profiles WHERE slug=?", ((slug or "").lower(),)).fetchone()
    return db().execute("SELECT * FROM users WHERE discord_id=?", (r["discord_id"],)).fetchone() if r else None


@app.route("/u/<slug>")
@app.route("/u/")
@app.route("/u")
def profile_page(slug="me"):
    return send_from_directory(os.path.join(ROOT, "new"), "profile.html")


@app.route("/api/profile/<slug>")
@need_login
def api_profile(slug):
    row = user_by_slug(slug)
    if not row:
        return jsonify(error="There's no member with that profile."), 404
    return jsonify(profile=profile_json(row), banners=PROFILE_BANNERS, games=PROFILE_GAMES)


@app.route("/api/badges/week")
@need_member
def api_badges_week():
    """Badges legion members earned in the last 7 days, newest first (for Home)."""
    since = int(time.time()) - 7 * 86400
    members = approved_members()
    rows = db().execute("SELECT discord_id, badge, awarded_at FROM badges WHERE awarded_at>=? ORDER BY awarded_at DESC LIMIT 60", (since,)).fetchall()
    out = []
    for r in rows:
        m, b = members.get(r["discord_id"]), BADGES.get(r["badge"])
        if not m or not b or not badge_live(r["badge"]):
            continue
        bj = badge_json(r["badge"], r["awarded_at"], m["id"])
        out.append({"id": m["id"], "name": m["name"], "className": m["className"], "image": m["image"], "me": m["id"] == g.user["discord_id"],
                    "badge": r["badge"], "badgeName": bj["name"], "rarity": bj["rarity"], "icon": bj["icon"], "about": bj["about"], "at": r["awarded_at"],
                    "mode": bj.get("mode"), "tier": bj.get("tier"),
                    "slug": profile_slug(db().execute("SELECT * FROM users WHERE discord_id=?", (m["id"],)).fetchone())})
    return jsonify(badges=out)


@app.route("/api/profile", methods=["PUT"])
@need_login
def api_profile_save():
    """Saves your own profile. Every field is checked here, whatever the page sent."""
    b = request.get_json(silent=True) or {}
    me = g.user
    did = me["discord_id"]
    c = db()
    owned = {r["badge"] for r in c.execute("SELECT badge FROM badges WHERE discord_id=?", (did,)).fetchall()}
    secs = b.get("secs")
    if not isinstance(secs, list) or sorted(x.get("k") for x in secs if isinstance(x, dict)) != sorted(PROFILE_SECTIONS):
        return jsonify(error="Bad sections."), 400
    acc = b.get("acc") if isinstance(b.get("acc"), str) else ""
    if not re.fullmatch(r"#[0-9a-fA-F]{6}", acc):
        return jsonify(error="Pick a colour."), 400
    banner = b.get("banner")
    has_custom = bool(c.execute("SELECT 1 FROM profile_banners WHERE discord_id=?", (did,)).fetchone())
    if isinstance(banner, bool) or not isinstance(banner, int) or not (0 <= banner < len(PROFILE_BANNERS) or (banner == CUSTOM_BANNER and has_custom)):
        return jsonify(error="Pick a banner."), 400
    banner_y = b.get("bannerY", 50)
    banner_y = max(0, min(100, int(banner_y))) if isinstance(banner_y, (int, float)) and not isinstance(banner_y, bool) else 50
    pins = [x for x in (b.get("pins") or []) if isinstance(x, str) and x in owned]
    if len(pins) > PROFILE_PINS_MAX or len(set(pins)) != len(pins):
        return jsonify(error=f"You can show up to {PROFILE_PINS_MAX} badges."), 400
    games = {}
    for k, v in (b.get("games") or {}).items() if isinstance(b.get("games"), dict) else []:
        if k not in PROFILE_GAMES:
            return jsonify(error="Only games XOXO plays can go on your profile."), 400
        games[k] = clean_text(v, 40)
    links = {}
    for k, v in (b.get("links") or {}).items() if isinstance(b.get("links"), dict) else []:
        if k not in SOCIAL:
            return jsonify(error="Only the listed sites can be linked."), 400
        if not (v or "").strip():
            continue
        h = social_handle(k, v)
        if not h:
            return jsonify(error=f"That {k} link isn't allowed. Use just your username."), 400
        links[k] = h
    data = {"displayName": clean_text(b.get("displayName"), 24), "tag": clean_text(b.get("tag"), 70), "bio": clean_text(b.get("bio"), 300, True),
            "banner": banner, "bannerY": banner_y, "acc": acc.lower(), "secs": [{"k": x["k"], "on": bool(x.get("on"))} for x in secs], "pins": pins, "pinsSet": True,
            "games": games, "links": links}
    profile_slug(me)
    c.execute("UPDATE profiles SET data=?, updated_at=? WHERE discord_id=?", (json.dumps(data), int(time.time()), did))
    order = b.get("photoOrder")
    if isinstance(order, list):
        mine = [x["id"] for x in c.execute("SELECT id FROM profile_photos WHERE discord_id=?", (did,)).fetchall()]
        for i, pid in enumerate(x for x in order if x in mine):
            c.execute("UPDATE profile_photos SET pos=? WHERE id=? AND discord_id=?", (i, pid, did))
    c.commit()
    return jsonify(profile=profile_json(me))


def shrink_banner(raw):
    """Any common image in, a JPEG up to 1600 wide (and no taller than 1600) out, as base64 text. The page shows a wide strip of
    it, and the member chooses which part by sliding it up or down."""
    try:
        im = Image.open(io.BytesIO(raw))
        im = ImageOps.exif_transpose(im)
        if im.mode in ("RGBA", "LA", "P"):
            im = im.convert("RGBA")
            bg = Image.new("RGB", im.size, (10, 10, 11))
            bg.paste(im, mask=im.split()[-1])
            im = bg
        else:
            im = im.convert("RGB")
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError, ValueError):
        return None
    if im.width < 300 or im.height < 100:
        return "small"
    im.thumbnail((1600, 1600))
    for q in (84, 76, 68, 60, 52):
        buf = io.BytesIO()
        im.save(buf, "JPEG", quality=q, optimize=True, progressive=True)
        if buf.tell() <= BANNER_MAX_BYTES:
            break
    return base64.b64encode(buf.getvalue()).decode("ascii")


@app.route("/api/profile/banner", methods=["POST"])
@need_login
def api_profile_banner_set():
    """Upload (or replace) your own banner. It shows once you pick it and press Save."""
    did = g.user["discord_id"]
    if not throttle(("pb", did), 3):
        return jsonify(error="Please wait a moment between uploads."), 429
    f = request.files.get("photo")
    if not f:
        return jsonify(error="Choose a picture first."), 400
    photo = shrink_banner(f.read())
    if photo == "small":
        return jsonify(error="That picture is too small for a banner. Use one at least 300 pixels wide."), 400
    if not photo:
        return jsonify(error="That file is not a picture we can read. Try a JPG, PNG or WebP."), 400
    c = db()
    c.execute("DELETE FROM profile_banners WHERE discord_id=?", (did,))
    c.execute("INSERT INTO profile_banners(discord_id, photo, created_at) VALUES(?,?,?)", (did, photo, int(time.time())))
    c.commit()
    return jsonify(profile=profile_json(g.user))


@app.route("/api/profile/<slug>/banner")
@need_login
def api_profile_banner(slug):
    row = user_by_slug(slug)
    r = db().execute("SELECT photo FROM profile_banners WHERE discord_id=?", (row["discord_id"],)).fetchone() if row else None
    if not r:
        return jsonify(error="no banner"), 404
    return Response(base64.b64decode(r["photo"]), mimetype="image/jpeg", headers={"Cache-Control": "private, max-age=86400"})


@app.route("/api/profile/<slug>/banner", methods=["DELETE"])
@need_login
def api_profile_banner_remove(slug):
    """Members remove their own banner; officers can take down anyone's. The profile goes back to a preset banner."""
    row = user_by_slug(slug)
    if not row:
        return jsonify(error="There's no member with that profile."), 404
    if row["discord_id"] != g.user["discord_id"] and not g.user["is_admin"]:
        return jsonify(error="You can only remove your own banner."), 403
    c = db()
    c.execute("DELETE FROM profile_banners WHERE discord_id=?", (row["discord_id"],))
    d = profile_data(row)
    if d["banner"] == CUSTOM_BANNER:
        d["banner"] = 0
        c.execute("UPDATE profiles SET data=?, updated_at=? WHERE discord_id=?", (json.dumps(d), int(time.time()), row["discord_id"]))
    c.commit()
    return jsonify(profile=profile_json(row))


@app.route("/api/profile/<slug>/like", methods=["POST"])
@need_login
def api_profile_like(slug):
    row = user_by_slug(slug)
    if not row:
        return jsonify(error="There's no member with that profile."), 404
    me = g.user["discord_id"]
    if row["discord_id"] == me:
        return jsonify(error="You can't like your own page."), 400
    c = db()
    if c.execute("SELECT 1 FROM profile_likes WHERE liker=? AND target=?", (me, row["discord_id"])).fetchone():
        c.execute("DELETE FROM profile_likes WHERE liker=? AND target=?", (me, row["discord_id"]))
    else:
        c.execute("INSERT INTO profile_likes(liker, target, created_at) VALUES(?,?,?)", (me, row["discord_id"], int(time.time())))
    c.commit()
    return jsonify(profile=profile_json(row))


@app.route("/api/profile/photos", methods=["POST"])
@need_login
def api_profile_photo_add():
    did = g.user["discord_id"]
    c = db()
    n = c.execute("SELECT COUNT(*) AS n FROM profile_photos WHERE discord_id=?", (did,)).fetchone()["n"]
    if n >= PROFILE_PHOTOS_MAX:
        return jsonify(error=f"You can have up to {PROFILE_PHOTOS_MAX} photos. Remove one first."), 409
    if not throttle(("pp", did), 3):
        return jsonify(error="Please wait a moment between uploads."), 429
    f = request.files.get("photo")
    if not f:
        return jsonify(error="Choose a photo first."), 400
    photo = shrink_photo(f.read())
    if not photo:
        return jsonify(error="That file is not a photo we can read. Try a JPG, PNG or WebP."), 400
    c.execute("INSERT INTO profile_photos(discord_id, pos, photo, created_at) VALUES(?,?,?,?)", (did, n, photo, int(time.time())))
    c.commit()
    return jsonify(profile=profile_json(g.user))


@app.route("/api/profile/photos/<int:pid>")
@need_login
def api_profile_photo(pid):
    r = db().execute("SELECT photo FROM profile_photos WHERE id=?", (pid,)).fetchone()
    if not r:
        return jsonify(error="no photo"), 404
    return Response(base64.b64decode(r["photo"]), mimetype="image/jpeg", headers={"Cache-Control": "private, max-age=86400"})


@app.route("/api/profile/photos/<int:pid>", methods=["DELETE"])
@need_login
def api_profile_photo_remove(pid):
    """Members remove their own photos; officers can take down anyone's."""
    c = db()
    r = c.execute("SELECT discord_id FROM profile_photos WHERE id=?", (pid,)).fetchone()
    if not r:
        return jsonify(error="That photo is gone."), 404
    if r["discord_id"] != g.user["discord_id"] and not g.user["is_admin"]:
        return jsonify(error="You can only remove your own photos."), 403
    c.execute("DELETE FROM profile_photos WHERE id=?", (pid,))
    c.commit()
    owner = c.execute("SELECT * FROM users WHERE discord_id=?", (r["discord_id"],)).fetchone()
    return jsonify(profile=profile_json(owner))


@app.route("/api/profile/<slug>/badges", methods=["POST"])
@need_admin
def api_profile_badge_give(slug):
    """Officers give someone a badge, like Siege MVP. Not to themselves."""
    row = user_by_slug(slug)
    badge = (request.get_json(silent=True) or {}).get("badge")
    if not row or badge not in BADGES or not badge_live(badge):
        return jsonify(error="Bad request."), 400
    if row["discord_id"] == g.user["discord_id"]:
        return jsonify(error="Another officer has to give you a badge."), 403
    c = db()
    if not c.execute("SELECT 1 FROM badges WHERE discord_id=? AND badge=?", (row["discord_id"], badge)).fetchone():
        c.execute("INSERT INTO badges(discord_id, badge, awarded_at, awarded_by) VALUES(?,?,?,?)",
                  (row["discord_id"], badge, int(time.time()), g.user["discord_id"]))
        c.commit()
    return jsonify(profile=profile_json(row))


@app.route("/api/profile/<slug>/badges/<badge>", methods=["DELETE"])
@need_admin
def api_profile_badge_take(slug, badge):
    """Officers can take back a badge that was given by mistake. Badges the site gives come back while the person still earns them."""
    row = user_by_slug(slug)
    if not row:
        return jsonify(error="Bad request."), 400
    if row["discord_id"] == g.user["discord_id"]:
        return jsonify(error="Another officer has to change your badges."), 403
    db().execute("DELETE FROM badges WHERE discord_id=? AND badge=?", (row["discord_id"], badge))
    db().commit()
    return jsonify(profile=profile_json(row))


@app.route("/api/profile/<slug>/clear-text", methods=["POST"])
@need_admin
def api_profile_clear_text(slug):
    """Officers can wipe a profile's name, tagline and About if they break the guild rules."""
    row = user_by_slug(slug)
    if not row or row["discord_id"] == g.user["discord_id"]:
        return jsonify(error="Bad request."), 400
    d = profile_data(row)
    d.update(displayName="", tag="", bio="")
    olog(f"cleared {who_name(row['discord_id'])}'s profile text")
    db().execute("UPDATE profiles SET data=?, updated_at=? WHERE discord_id=?", (json.dumps(d), int(time.time()), row["discord_id"]))
    db().commit()
    return jsonify(profile=profile_json(row))


init_db()

if __name__ == "__main__":
    port = int(os.environ.get("PORT", "5000"))
    print(f"XOXO site and Aion 2 legion hub running at http://localhost:{port}")
    if not discord_configured():
        print("Discord is not configured yet (see README.md). " + ("Dev login is ON for testing." if DEV_LOGIN else "Set DEV_LOGIN=1 in .env to test without Discord."))
    app.run(host=os.environ.get("HOST", "127.0.0.1"), port=port, debug=False)
