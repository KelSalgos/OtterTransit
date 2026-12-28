"""Flatten public TPF HTML while preserving the boundaries of planned notice cards."""
from html.parser import HTMLParser
from urllib.parse import urlparse, unquote
import re

CARD_MODE = "OTTER_BOUNDED_CARDS"
CARD_START = "OTTER_CARD_START"
CARD_END = "OTTER_CARD_END"

BLOCK = {"h1","h2","h3","h4","h5","h6","div","section","article","p","li","br","main","header","footer","tr","td","ul","ol"}
IGNORE = {"script","style","noscript","template","svg"}
class Text(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        # Signal to the JS parser that only explicitly bounded planned cards are safe.
        self.parts = [CARD_MODE + "\n"]
        self.div_depth = 0
        self.results_depth = None
        self.card_depth = None
        self.ignored = []
    def handle_starttag(self, tag, attrs):
        if tag in IGNORE:
            self.ignored.append(tag)
        if not self.ignored and tag == "div":
            self.div_depth += 1
            attributes = dict(attrs)
            if attributes.get("id") == "filtered-results":
                self.results_depth = self.div_depth
            classes = set((attributes.get("class") or "").split())
            # The logo, dates, and description are columns of the same TPF row.
            if (self.results_depth is not None and self.div_depth > self.results_depth
                    and self.card_depth is None and {"row", "mt-4", "mb-4"} <= classes):
                self.card_depth = self.div_depth
                self.parts.append("\n" + CARD_START + "\n")
        if not self.ignored and tag == "img":
            # The TPF line badges are images, not text. Accept only their known path
            # and a strictly bounded line identifier, never arbitrary image alt text.
            src = dict(attrs).get("src") or ""
            path = unquote(urlparse(src).path)
            m = re.search(r"/Images/Lines/(?:[^/]+/)*([A-Z]{0,3}\d{1,4}|F)\.(?:gif|png|svg|webp|jpe?g)$", path, re.I)
            if m:
                self.parts.append("\nOTTER_LINE_BADGE:" + m.group(1).upper() + "\n")
        if not self.ignored and tag in BLOCK:
            self.parts.append("\n")
    def handle_endtag(self, tag):
        if self.ignored:
            if tag == self.ignored[-1]:
                self.ignored.pop()
            return
        if tag == "div":
            if self.div_depth == self.card_depth:
                self.parts.append("\n" + CARD_END + "\n")
                self.card_depth = None
            if self.div_depth == self.results_depth:
                self.results_depth = None
            self.div_depth = max(0, self.div_depth - 1)
        if tag in BLOCK:
            self.parts.append("\n")
    def handle_data(self, data):
        if not self.ignored:
            self.parts.append(data)


def flatten_html(html):
    parser = Text()
    parser.feed(html)
    parser.close()
    return "".join(parser.parts)


def bounded_cards(text):
    """Complete cards only: no neighbouring heading, badge, or filter may leak in."""
    return [re.sub(r"\s+", " ", m).strip() for m in re.findall(
        r"OTTER_CARD_START((?:(?!OTTER_CARD_START|OTTER_CARD_END)[\s\S])*)OTTER_CARD_END", text)]


def incomplete_cards(text):
    """Flag dated content that was not captured in complete DOM cards."""
    section = re.split(r"Informations détaillées", text, flags=re.I)[-1]
    section = re.split(r"Questions fréquemment posées", section, flags=re.I)[0]
    cards = bounded_cards(section)
    date = r"\bDu\s*:\s*\d{2}[./]\d{2}[./]\d{4}"
    return (section.count(CARD_START) != len(cards) or section.count(CARD_END) != len(cards)
            or len(re.findall(date, section, re.I)) != sum(len(re.findall(date, c, re.I)) for c in cards))


def render_planned_section(cards, partial=False):
    """Serialize filtered browser results without dropping the leading badges."""
    parts = [CARD_MODE, "Travaux et manifestations", "Informations détaillées"]
    if partial:
        parts.append("OTTER_PARTIAL_COVERAGE")
    for card in cards:
        parts.extend((CARD_START, card, CARD_END))
    return "\n".join(parts)
