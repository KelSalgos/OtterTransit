"""Collect the public line-filtered TPF notice cards, without publishing original prose."""
import sys
from playwright.sync_api import sync_playwright
URL="https://www.tpf.ch/fr/horaires-et-reseaux/perturbations-et-travaux/info-trafic"
SELECTOR='img[src*="/Images/Lines/" i]'
# Use precisely the same HTML card boundaries as the static collector.
from tpf_html import flatten_html, bounded_cards, incomplete_cards, render_planned_section

with sync_playwright() as p:
    browser=p.chromium.launch(headless=True)
    page=browser.new_page(locale="fr-CH")
    page.route("**/*",lambda route: route.abort() if route.request.resource_type in ("media","font") else route.continue_())
    page.goto(URL,wait_until="domcontentloaded",timeout=45000)
    # The line icons are image controls on the traffic page. Inspect their DOM,
    # then click their actual interactive ancestor; avoid unrelated navigation.
    try:
        page.locator(SELECTOR).first.wait_for(state="attached",timeout=15000)
    except Exception:
        pass
    initial_html=page.content()
    initial=flatten_html(initial_html)
    collected=dict.fromkeys(bounded_cards(initial))
    icons=page.locator(SELECTOR).evaluate_all("""els=>[...new Set(els.filter(e=>e.getBoundingClientRect().width>0&&e.getBoundingClientRect().height>0).map(e=>e.getAttribute('src')).filter(Boolean))]""")
    print(f"TPF detail collector: {len(icons)} visible line icons; {len(collected)} initial cards",file=sys.stderr)
    failed=0
    partial=incomplete_cards(initial)
    for src in icons[:100]:
        try:
            icon=page.locator(SELECTOR)
            target=next((icon.nth(i) for i in range(icon.count()) if icon.nth(i).get_attribute("src")==src and icon.nth(i).is_visible()),None)
            if target is None:
                raise RuntimeError("line icon missing")
            # Playwright dispatches click on the actual image, bubbling to the site's handler.
            # Avoid a navigation to an image file or unrelated domain.
            previous=page.url
            target.click(timeout=2500)
            try:
                page.get_by_text("Informations détaillées",exact=True).first.wait_for(state="attached",timeout=3000)
            except Exception:
                pass
            # Allow asynchronous rendering, but bound waiting per line.
            page.wait_for_timeout(700)
            if not page.url.startswith(URL):
                page.goto(previous,wait_until="domcontentloaded",timeout=15000)
                raise RuntimeError("line click navigated away")
            filtered=flatten_html(page.content())
            cards=bounded_cards(filtered)
            partial=partial or incomplete_cards(filtered)
            for card in cards:
                collected[card]=None
            if not cards:
                failed+=1
        except Exception as exc:
            failed+=1
            print(f"Line interaction failed: {type(exc).__name__}",file=sys.stderr)
    print(f"TPF detail collector: {len(collected)} distinct cards; {failed} failed line interactions",file=sys.stderr)
    # Single synthetic section made from real site content. Parser handles deduplication.
    print(initial.split("Travaux et manifestations",1)[0])
    print(render_planned_section(collected, partial=partial or bool(failed) or len(icons)>100))
    browser.close()
