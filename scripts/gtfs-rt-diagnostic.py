"""One-shot GTFS-RT diagnostic; no production integration."""
import csv
import datetime as dt
import io
import json
import pathlib
import subprocess
import sys
import tempfile
import zipfile
from collections import Counter, defaultdict

STATIC_URL = "https://data.opentransportdata.swiss/dataset/10155d9d-5625-43a4-988c-88a69b3874ac/resource/5e9c3651-d3c5-47de-bdb9-541160b81f0c/download/gtfs_fp2027_20261210.zip"
VERSION = "20261210"
AGENCIES = {"53": "TPF rail", "791": "TPF urban", "834": "TPF regional", "828": "TPF Mobul", "3004": "TPF other"}

def field(obj, key, default=None):
    if not isinstance(obj, dict):
        return default
    norm = lambda s: s.replace("_", "").lower()
    return next((v for k, v in obj.items() if norm(k) == norm(key)), default)

def prediction(event):
    return isinstance(event, dict) and any(field(event, k) is not None for k in ("delay", "time"))

def forecast(update):
    return prediction(update) or any(
        prediction(field(stop, "arrival")) or prediction(field(stop, "departure"))
        for stop in (field(update, "stopTimeUpdate", []) or [])
    )

def rows(z, name):
    with z.open(name) as raw:
        yield from csv.DictReader(io.TextIOWrapper(raw, encoding="utf-8-sig"))

def index(z):
    info = next(rows(z, "feed_info.txt"))
    if info["feed_version"] != VERSION:
        raise ValueError("Static version differs from expected version")
    routes = {r["route_id"]: (r["agency_id"], r["route_short_name"]) for r in rows(z, "routes.txt") if r["agency_id"] in AGENCIES}
    trips = {t["trip_id"]: routes[t["route_id"]] for t in rows(z, "trips.txt") if t["route_id"] in routes}
    return routes, trips

def analyze(data, routes, trips):
    counts = defaultdict(Counter)
    lines = defaultdict(Counter)
    samples = defaultdict(list)
    national = Counter()
    for e in field(data, "entity", []) or []:
        u = field(e, "tripUpdate")
        if not isinstance(u, dict):
            continue
        t = field(u, "trip", {})
        tid = str(field(t, "tripId", ""))
        rid = str(field(t, "routeId", ""))
        original = str(field(t, "originalTripId", ""))
        pred = forecast(u)
        rel = str(field(t, "scheduleRelationship", "")).upper()
        national["trip updates"] += 1
        if pred:
            national["with forecast"] += 1
        if original.startswith("ch:1:sjyid:100633:"):
            national["original id SBOID 100633"] += 1
        match = trips.get(tid) or routes.get(rid)
        if not match:
            continue
        agency, line = match
        status = "cancelled" if rel in ("CANCELED", "CANCELLED", "DELETED") else "forecast" if pred else "no forecast"
        counts[agency][status] += 1
        lines[(agency, line)][status] += 1
        if len(samples[agency]) < 5:
            samples[agency].append((line, tid, original, status))
    return counts, lines, samples, national

def self_test():
    data = {"Entity": [
        {"TripUpdate": {"Trip": {"TripId": "u"}, "StopTimeUpdate": [{"Departure": {"Delay": 0}}]}},
        {"tripUpdate": {"trip": {"routeId": "r"}, "stopTimeUpdate": []}},
        {"trip_update": {"trip": {"trip_id": "u", "schedule_relationship": "CANCELED"}}}
    ]}
    c, l, s, n = analyze(data, {"r": ("834", "123")}, {"u": ("791", "2")})
    assert c["791"]["forecast"] == 1 and c["791"]["cancelled"] == 1
    assert c["834"]["no forecast"] == 1 and n["trip updates"] == 3
    print("Parser self-test passed (zero delay, missing prediction, cancellation, case variants).")

def main(path):
    data = json.loads(pathlib.Path(path).read_text(encoding="utf-8-sig"))
    header = field(data, "header")
    if not isinstance(header, dict) or not isinstance(field(data, "entity"), list):
        raise ValueError("Invalid GTFS-RT header or entities")
    version = str(field(header, "feedVersion", "missing"))
    print("FeedVersion:", version)
    stamp = field(header, "timestamp")
    try:
        timestamp = dt.datetime.fromtimestamp(int(stamp), dt.timezone.utc)
        print("Snapshot UTC:", timestamp.isoformat(), "| Age seconds:", round((dt.datetime.now(dt.timezone.utc)-timestamp).total_seconds()))
    except (ValueError, TypeError, OverflowError, OSError):
        print("Snapshot timestamp unavailable")
    routes, trips = {}, {}
    matched = False
    if version == VERSION:
        with tempfile.TemporaryDirectory() as tmp:
            target = pathlib.Path(tmp) / "static.zip"
            try:
                subprocess.run(["curl", "--fail", "--silent", "--show-error", "--location", "--proto", "=https", "--proto-redir", "=https", "--connect-timeout", "20", "--max-time", "240", STATIC_URL, "-o", str(target)], check=True)
                with zipfile.ZipFile(target) as z:
                    routes, trips = index(z)
                matched = True
                print("Matching static version verified:", VERSION)
            except (subprocess.CalledProcessError, OSError, ValueError, KeyError, zipfile.BadZipFile) as exc:
                print("Static matching unavailable:", type(exc).__name__)
    else:
        print("Static mismatch: expected", VERSION, "| no agency attribution; obtain matching ZIP.")
    counts, lines, samples, national = analyze(data, routes, trips)
    print("National:", dict(national))
    if matched:
        print("Agency | forecast | no forecast | cancelled")
        for a, name in AGENCIES.items():
            c = counts[a]
            print(a, name, "|", c["forecast"], "|", c["no forecast"], "|", c["cancelled"])
        print("Per line:")
        for (a, line), c in sorted(lines.items()):
            print(a, line, dict(c))
        print("Sample matching trip IDs:")
        for a, items in samples.items():
            for line, tid, original, status in items:
                print(a, line, tid, original, status)
        print("Counts are snapshot trip updates, NOT all scheduled trips. Zero updates alone does not prove an outage.")
    else:
        print("No reliable operator counts; inspect artifact with correct static version.")
    
if __name__ == "__main__":
    if sys.argv[1:] == ["--self-test"]:
        self_test()
    else:
        main(sys.argv[1])
