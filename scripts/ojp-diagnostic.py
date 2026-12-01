"""Read-only OJP 2.0 / Transport API comparison. No credential or raw response in logs."""
import concurrent.futures
import datetime as dt
import json
import os
import re
import sys
import unicodedata
import urllib.parse
import urllib.request
import urllib.error
import xml.etree.ElementTree as ET
from collections import Counter
from zoneinfo import ZoneInfo

UTC = dt.timezone.utc
CH = ZoneInfo("Europe/Zurich")
STOPS = [
    ("8587255", "Fribourg, Tilleul/Cathédrale"),
    ("8592374", "Fribourg/Freiburg, Pl. Gare"),
    ("8504100", "Fribourg/Freiburg"),
]
OJP = "http://www.vdv.de/ojp"
SIRI = "http://www.siri.org.uk/siri"

def parse_time(value):
    try:
        return dt.datetime.fromisoformat(value.replace("Z", "+00:00")).astimezone(UTC)
    except (AttributeError, ValueError, TypeError):
        return None

def local(value):
    return value.astimezone(CH).strftime("%H:%M:%S") if value else "-"

def request_xml(stop, name, now):
    from xml.sax.saxutils import escape
    ts = now.isoformat(timespec="seconds").replace("+00:00", "Z")
    sloid = "ch:1:sloid:" + str(int(stop[2:]))
    return f"""<OJP xmlns="{OJP}" xmlns:siri="{SIRI}" version="2.0">
<OJPRequest><siri:ServiceRequest>
<siri:ServiceRequestContext><siri:Language>fr</siri:Language></siri:ServiceRequestContext>
<siri:RequestTimestamp>{ts}</siri:RequestTimestamp><siri:RequestorRef>OtterTransit-diagnostic</siri:RequestorRef>
<OJPStopEventRequest><siri:RequestTimestamp>{ts}</siri:RequestTimestamp>
<Location><PlaceRef><siri:StopPointRef>{sloid}</siri:StopPointRef><Name><Text>{escape(name)}</Text></Name></PlaceRef><DepArrTime>{ts}</DepArrTime></Location>
<Params><NumberOfResults>40</NumberOfResults><StopEventType>departure</StopEventType><IncludePreviousCalls>false</IncludePreviousCalls><IncludeOnwardCalls>false</IncludeOnwardCalls><UseRealtimeData>explanatory</UseRealtimeData></Params>
</OJPStopEventRequest></siri:ServiceRequest></OJPRequest></OJP>""".encode()

def read(req):
    try:
        with urllib.request.urlopen(req, timeout=25) as response:
            body = response.read(12_000_001)
            if len(body) > 12_000_000:
                raise RuntimeError("response too large")
            return body
    except urllib.error.HTTPError as exc:
        raise RuntimeError(f"HTTP {exc.code}") from None
    except (urllib.error.URLError, TimeoutError):
        raise RuntimeError("network/timeout") from None

def row(line, dest, planned, estimated, cancelled=False):
    return {"line": str(line or "?"), "destination": str(dest or "?"),
            "planned": planned, "estimated": estimated, "cancelled": cancelled}

def parse_ojp(body):
    root = ET.fromstring(body)
    # Namespace-independent tag matching after parsing XML.
    for e in root.iter():
        e.tag = e.tag.split("}")[-1]
    delivery = root.find(".//OJPStopEventDelivery")
    if delivery is None:
        raise RuntimeError("OJPStopEventDelivery absent")
    if delivery.findtext("Status") == "false" or root.find(".//ErrorCondition") is not None:
        raise RuntimeError("OJP returned an error status")
    rows = []
    for event in delivery.findall("./StopEventResult/StopEvent"):
        call = event.find("./ThisCall/CallAtStop")
        service = event.find("Service")
        if call is None or service is None:
            continue
        planned = parse_time(call.findtext("ServiceDeparture/TimetabledTime"))
        estimated = parse_time(call.findtext("ServiceDeparture/EstimatedTime"))
        line = service.findtext("PublishedLineName/Text") or service.findtext("PublicCode") or service.findtext("LineRef")
        dest = service.findtext("DestinationText/Text") or service.findtext("DestinationName/Text") or service.findtext("DestinationStopPointRef")
        cancelled = any(v == "true" for v in (call.findtext("NotServicedStop"), service.findtext("Cancelled"), event.findtext("Cancelled")))
        rows.append(row(line, dest, planned, estimated, cancelled))
    return rows

def parse_transport(body):
    data = json.loads(body)
    if not isinstance(data.get("stationboard"), list):
        raise RuntimeError("stationboard absent")
    rows = []
    for item in data["stationboard"]:
        stop = item.get("stop") or {}
        planned = parse_time(stop.get("departure"))
        estimated = parse_time((stop.get("prognosis") or {}).get("departure"))
        delay = stop.get("delay")
        if estimated is None and planned and isinstance(delay, (int, float)) and not isinstance(delay, bool):
            estimated = planned + dt.timedelta(minutes=delay)
        rows.append(row(item.get("number"), item.get("to"), planned, estimated, item.get("cancelled") is True or stop.get("cancelled") is True))
    return rows

def fetch_ojp(stop, name, now, key):
    req = urllib.request.Request("https://api.opentransportdata.swiss/ojp20",
        data=request_xml(stop, name, now), headers={"Authorization": "Bearer " + key,
        "Content-Type": "application/xml", "Accept": "application/xml"}, method="POST")
    return parse_ojp(read(req))

def fetch_transport(stop, name, now):
    query = urllib.parse.urlencode({"id": stop, "limit": 40, "showCancelled": 1,
        "datetime": now.astimezone(CH).strftime("%Y-%m-%d %H:%M")})
    return parse_transport(read(urllib.request.Request("https://transport.opendata.ch/v1/stationboard?" + query,
        headers={"Accept": "application/json"})))

def norm(s):
    return re.sub(r"[^a-z0-9]+", "", unicodedata.normalize("NFKD", s.casefold()).encode("ascii", "ignore").decode())

def comparison_key(r):
    return (norm(r["line"]), norm(r["destination"]), r["planned"].replace(second=0, microsecond=0))

def window(rows, now):
    start = now.replace(second=0, microsecond=0)
    return [r for r in rows if r["planned"] and start <= r["planned"] <= start + dt.timedelta(minutes=35)]

def fmt(r):
    delay = (r["estimated"] - r["planned"]).total_seconds()/60 if r["estimated"] and r["planned"] else None
    return f'{r["line"]} | {r["destination"]} | {local(r["planned"])} | {local(r["estimated"])} | {delay:+.1f} min' if delay is not None else f'{r["line"]} | {r["destination"]} | {local(r["planned"])} | - | inconnu'

def report(label, rows, now):
    selected = window(rows, now)
    live = sum(r["estimated"] is not None for r in selected)
    print(f"{label}: {len(rows)} résultats bruts; {live}/{len(selected)} départs avec prévision sur 35 min théoriques; {sum(r['cancelled'] for r in selected)} signalés supprimés")
    for r in sorted(selected, key=lambda r: r["planned"]):
        print(fmt(r) + (" | SUPPRIME" if r["cancelled"] else ""))
    return selected

def main():
    key = os.environ.get("OJP_API_KEY", "").strip()
    if not key:
        print("Secret OJP_API_KEY absent ou vide.")
        return 1
    bad = False
    for stop, name in STOPS:
        now = dt.datetime.now(UTC)
        print(f"\n=== {name} ({stop}) | {now.astimezone(CH).isoformat()} ===", flush=True)
        results = {}
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
            jobs = {"OJP": pool.submit(fetch_ojp, stop, name, now, key),
                    "Transport API": pool.submit(fetch_transport, stop, name, now)}
            for label, future in jobs.items():
                try:
                    results[label] = report(label, future.result(), now)
                except Exception as exc:
                    # Never dump HTTP bodies, headers, URLs, exception repr or credentials.
                    print(f"{label}: ECHEC ({str(exc) if isinstance(exc, RuntimeError) else type(exc).__name__})")
                    bad = True
        if len(results) != 2:
            continue
        a, b = results["OJP"], results["Transport API"]
        ca, cb = Counter(map(comparison_key, a)), Counter(map(comparison_key, b))
        aa = {comparison_key(r): r for r in a if ca[comparison_key(r)] == 1}
        bb = {comparison_key(r): r for r in b if cb[comparison_key(r)] == 1}
        pairs = [(aa[k], bb[k]) for k in aa.keys() & bb.keys()]
        counts = Counter((x["estimated"] is not None, y["estimated"] is not None) for x,y in pairs)
        print(f"Courses appariées sans ambiguïté: {len(pairs)}; OJP seul: {counts[True,False]}; Transport seul: {counts[False,True]}; les deux: {counts[True,True]}; aucun: {counts[False,False]}")
        print("Appariement conservateur: ligne, destination normalisée, minute théorique; variantes de libellé non rapprochées.")
        for x,y in sorted(pairs, key=lambda p:p[0]["planned"]):
            if x["estimated"] != y["estimated"]:
                print("DIFF | " + fmt(x) + " | Transport: " + local(y["estimated"]))
    return int(bad)

if __name__ == "__main__":
    sys.exit(main())
