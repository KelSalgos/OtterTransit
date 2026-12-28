"""Read the official TPF current traffic section. No full page or notice text is republished."""
from urllib.request import Request, urlopen
from urllib.parse import urlparse
import sys
from tpf_html import Text, flatten_html
URL = "https://www.tpf.ch/fr/horaires-et-reseaux/perturbations-et-travaux/info-trafic"
if __name__ == "__main__":
    req = Request(URL, headers={"User-Agent":"OtterTransit/0.8 (public traffic information; https://github.com/KelSalgos/OtterTransit)", "Accept":"text/html"})
    with urlopen(req, timeout=25) as res:
        if urlparse(res.geturl()).hostname not in ("www.tpf.ch","tpf.ch"):
            raise ValueError("Unexpected redirect")
        raw = res.read(4_000_001)
        if len(raw)>4_000_000:
            raise ValueError("Page too large")
        encoding = res.headers.get_content_charset() or "utf-8"
    sys.stdout.write(flatten_html(raw.decode(encoding,errors="replace")))
