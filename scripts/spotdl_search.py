#!/usr/bin/env python3
"""The catalogue of YouTube Music (and the links of Spotify) through spotDL: one JSON request per line, one JSON answer per line.

{"id", "q", "limit"} searches songs and answers {"id", "tracks"}; {"id", "op", "q"} explores and answers {"id", "data"}.
"""

import json
import os
import re
import sys
import threading
import requests
from concurrent.futures import ThreadPoolExecutor
from spotdl.utils.search import get_ytm_client

client_lock = threading.Lock()
ytm_client = None

def client():
    """One session for every thread: opening one costs seconds, asking through it a third of a second."""
    global ytm_client
    with client_lock:
        if ytm_client is None:
            ytm_client = get_ytm_client()
        return ytm_client

def cover(item: dict):
    thumbs = item.get("thumbnails") or item.get("thumbnail") or []
    url = thumbs[-1].get("url") if isinstance(thumbs, list) and thumbs else None
    return re.sub(r"=w\d+-h\d+", "=w544-h544", url) if url else None

def seconds(item: dict) -> int:
    if item.get("duration_seconds"):
        return int(item["duration_seconds"])
    parts = str(item.get("duration") or item.get("length") or "").split(":")
    return sum(int(p) * 60 ** i for i, p in enumerate(reversed(parts))) if all(p.isdigit() for p in parts) else 0

def to_track(item: dict, art: str | None = None, album: dict | None = None) -> dict | None:
    if not item.get("videoId") or item.get("isAvailable") is False:
        return None
    artists = [a for a in (item.get("artists") or []) if a.get("name")]
    alb = item.get("album") if isinstance(item.get("album"), dict) else album
    return {
        "id": item["videoId"],
        "title": (item.get("title") or "?").replace("\u200e", "").replace("\u200f", ""),  # invisible direction marks
        "artist": ", ".join(a["name"] for a in artists) or "YouTube Music",
        "artistId": next((a["id"] for a in artists if a.get("id")), None),
        "album": (alb or {}).get("name"),
        "albumId": (alb or {}).get("id"),
        "duration": seconds(item),
        "artwork": cover(item) or art,
        "explicit": bool(item.get("isExplicit")),
        "source": "youtube",
        **({"from": "youtube"} if item.get("resultType") == "video" else {}),  # a video, not a record of the studio catalogue
    }

def to_tracks(items, art=None, album=None) -> list:
    out, seen = [], set()
    for item in items or []:
        t = to_track(item, art, album)
        if t and t["id"] not in seen:
            seen.add(t["id"])
            out.append(t)
    return out

def search(q: str, limit: int) -> list:
    q = q.strip()[:200]
    if not q:
        return []
    limit = max(1, min(limit, 300))
    items = client().search(q, filter="songs", limit=limit)
    return to_tracks(items)[:limit]

# ---- exploring ----
fan = ThreadPoolExecutor(max_workers=10)  # the requests one answer needs, side by side (never the pool of the answers: they would wait for each other)

def artist_card(a: dict) -> dict | None:
    return {"id": a["browseId"], "name": a.get("artist") or a.get("title") or "?", "art": cover(a), "fans": a.get("subscribers")} if a.get("browseId") else None

def list_card(a: dict, kind: str) -> dict | None:
    if not a.get("browseId"):
        return None
    by = a.get("author") if kind == "playlist" else ", ".join(x["name"] for x in a.get("artists") or [] if x.get("name"))
    if isinstance(by, list):
        by = ", ".join(x.get("name", "") for x in by)
    return {"id": a["browseId"], "kind": kind, "title": a.get("title") or "?", "by": by or "", "year": a.get("year"), "type": a.get("type"), "art": cover(a)}

def cards(items, make) -> list:
    out, seen = [], set()
    for x in items or []:
        c = make(x)
        if c and c["id"] not in seen:
            seen.add(c["id"])
            out.append(c)
    return out

def safe(f, default):
    try:
        return f.result(timeout=12)
    except Exception:
        return default  # one part missing does not lose the others

def find(q: str) -> dict:
    get = lambda kind, n: fan.submit(lambda: client().search(q, filter=kind, limit=n)[:n])
    s, a, l, p = get("songs", 40), get("artists", 12), get("albums", 18), get("playlists", 18)
    tracks = to_tracks(s.result(timeout=14))
    return {"tracks": tracks, "artists": cards(safe(a, []), artist_card), "albums": cards(safe(l, []), lambda x: list_card(x, "album")), "playlists": cards(safe(p, []), lambda x: list_card(x, "playlist"))}

def versions(q: str) -> dict:
    """The other versions of a song or of an artist: one search by kind, among the records and among the videos (concerts, sessions)."""
    base = q.replace("\t", " ")
    get = lambda words, kind, n: fan.submit(lambda: client().search(f"{base} {words}", filter=kind, limit=n)[:n])
    asked = [get(w, "songs", 20) for w in ("remix", "extended mix", "live", "acoustic", "instrumental", "a cappella", "cover", "slowed")]
    asked += [get(w, "videos", 20) for w in ("live concert", "acoustic session", "remix", "acapella")]
    lists = [safe(f, None) for f in asked]
    if all(l is None for l in lists):
        raise RuntimeError("Le catalogue ne répond pas")
    return {"tracks": to_tracks([x for l in lists for x in l or []])}

def related(raw: dict) -> list:
    return cards((raw.get("related") or {}).get("results"), artist_card)

def artist(q: str) -> dict:
    raw = client().get_artist(q)
    songs = raw.get("songs") or {}
    tracks = to_tracks(songs.get("results"))
    if songs.get("browseId"):
        more = safe(fan.submit(lambda: client().get_playlist(songs["browseId"], limit=60)), {})
        tracks = to_tracks(more.get("tracks"))[:100] or tracks  # the same songs and more, with their lengths
    discs = [list_card({**x, "artists": [{"name": raw.get("name")}]}, "album") for k in ("albums", "singles") for x in (raw.get(k) or {}).get("results") or []]
    return {"id": q, "name": raw.get("name") or "?", "art": cover(raw), "fans": raw.get("monthlyListeners") or raw.get("subscribers"), "about": (raw.get("description") or "")[:600], "tracks": tracks, "albums": cards([d for d in discs if d], lambda d: d), "related": related(raw)}

def artist_map(q: str) -> dict:
    """Who is close to this artist, and who is close to those: two circles, with the links between them."""
    near = related(client().get_artist(q))[:10]
    asked = [(n, fan.submit(lambda n=n: related(client().get_artist(n["id"])))) for n in near]
    nodes, links = {n["id"]: n for n in near}, []
    for n, f in asked:
        links.append([q, n["id"]])
        for far in safe(f, [])[:10]:
            if far["id"] == q:
                continue
            nodes.setdefault(far["id"], far)
            links.append([n["id"], far["id"]])
    return {"near": [n["id"] for n in near], "nodes": list(nodes.values()), "links": links}

def album(q: str) -> dict:
    raw = client().get_album(q)
    art = cover(raw)
    tracks = to_tracks(raw.get("tracks"), art, {"name": raw.get("title"), "id": q})
    for t in tracks:
        t["album"] = raw.get("title")
    return {"id": q, "title": raw.get("title") or "?", "by": ", ".join(a["name"] for a in raw.get("artists") or [] if a.get("name")), "year": raw.get("year"), "art": art, "tracks": tracks}

def playlist(q: str) -> dict:
    raw = client().get_playlist(q, limit=200)
    by = raw.get("author")
    return {"id": q, "title": raw.get("title") or "?", "by": by.get("name", "") if isinstance(by, dict) else str(by or ""), "year": raw.get("year"), "art": cover(raw), "tracks": to_tracks(raw.get("tracks"))[:200]}

def radio(q: str) -> dict:
    raw = client().get_watch_playlist(videoId=q, radio=True, limit=50)
    return {"tracks": [t for t in to_tracks(raw.get("tracks")) if t["id"] != q]}

def match(w) -> dict | None:
    """A song known by its name, its artists and its length, found again in the catalogue."""
    name, by, dur = w
    found = to_tracks(client().search(f"{by.split(', ')[0]} {name}", filter="songs", limit=5))[:5]
    # the same length is the same recording: the first one within four seconds, else the first one
    return next((t for t in found if dur and abs(t["duration"] - dur) <= 4), found[0] if found else None)

spot_lock = threading.Lock()
spot_client = None

def spotify_client():
    global spot_client
    with spot_lock:
        if spot_client is None:
            from spotdl.utils.config import DEFAULT_CONFIG
            from spotdl.utils.spotify import SpotifyClient
            mine = os.environ.get("SPOTIFY_CLIENT_ID")
            kwargs = dict(client_id=mine or DEFAULT_CONFIG["client_id"], client_secret=os.environ.get("SPOTIFY_CLIENT_SECRET") or DEFAULT_CONFIG["client_secret"], no_cache=True, headless=True)
            SpotifyClient.init(**kwargs, **({"use_official_api": True} if mine else {}))
            spot_client = SpotifyClient()
        return spot_client

def spotfind(q: str) -> dict:
    """What Spotify's own search answers, in its order, each song found again in the catalogue that plays."""
    items = ((spotify_client().search(q, limit=20) or {}).get("tracks") or {}).get("items") or []
    wanted = [(i["name"], ", ".join(a.get("name", "") for a in i.get("artists") or []), round((i.get("duration_ms") or 0) / 1000)) for i in items if i.get("name")]
    tracks, seen = [], set()
    for w, f in [(w, fan.submit(match, w)) for w in wanted]:
        t = safe(f, None)
        # a wrong song would be worse than none: the length must agree
        if t and t["id"] not in seen and (not w[2] or abs(t["duration"] - w[2]) <= 8):
            seen.add(t["id"])
            tracks.append({**t, "from": "spotify"})
    return {"tracks": tracks}

def videos(q: str) -> dict:
    return {"tracks": to_tracks(client().search(q, filter="videos", limit=30))[:30]}

def spotify(q: str) -> dict:
    """The songs of a Spotify link, each one found again in the catalogue. q is kind/id."""
    # the public page of the Spotify player that other sites embed: no account, no key, 100 songs at most
    page = requests.get(f"https://open.spotify.com/embed/{q}", headers={"User-Agent": "Mozilla/5.0"}, timeout=15)
    page.raise_for_status()
    found = re.search(r'id="__NEXT_DATA__"[^>]*>(.*?)</script>', page.content.decode("utf-8"), re.S)
    if not found:
        raise ValueError("Spotify ne donne pas la liste de ce lien")
    e = json.loads(found[1])["props"]["pageProps"]["state"]["data"]["entity"]
    title = e.get("title") or e.get("name") or ""
    items = e.get("trackList") or [{"title": title, "subtitle": ", ".join(a["name"] for a in e.get("artists") or []), "duration": e.get("duration")}]
    wanted = [(i["title"], (i.get("subtitle") or "").replace("\xa0", " "), round(float(i.get("duration") or 0) / 1000)) for i in items if i.get("title")][:100]

    got = [safe(f, None) for f in [fan.submit(match, w) for w in wanted]]
    tracks, seen = [], set()
    for t in got:
        if t and t["id"] not in seen:
            seen.add(t["id"])
            tracks.append(t)
    return {"id": q, "title": title or (tracks[0]["title"] if tracks else "Titre Spotify"), "by": e.get("subtitle") or "Spotify", "art": tracks[0]["artwork"] if tracks else None, "tracks": tracks, "missing": [f"{w[1]} - {w[0]}" for w, t in zip(wanted, got) if not t]}

OPS = {"suggest": lambda q: client().get_search_suggestions(q)[:8], "find": find, "versions": versions, "artist": artist, "map": artist_map, "album": album, "playlist": playlist, "radio": radio, "spotify": spotify, "spotfind": spotfind, "videos": videos}

out_lock = threading.Lock()

def emit(obj):
    with out_lock:
        sys.stdout.write(json.dumps(obj, ensure_ascii=False) + "\n")
        sys.stdout.flush()

def handle(line: str):
    try:
        req = json.loads(line)
        rid = req.get("id")
        if req.get("op"):
            emit({"id": rid, "data": OPS[req["op"]](str(req.get("q", "")).strip()[:200])})
            return
        emit({"id": rid, "tracks": search(str(req.get("q", "")), int(req.get("limit", 60)))})
    except Exception as e:
        emit({"id": rid if 'rid' in locals() else None, "error": f"{type(e).__name__}: {e}"[:300]})

def main():
    emit({"ready": True})
    pool = ThreadPoolExecutor(max_workers=6)
    for line in sys.stdin:
        if line.strip():
            pool.submit(handle, line)
    pool.shutdown(wait=True)

if __name__ == "__main__":
    main()
