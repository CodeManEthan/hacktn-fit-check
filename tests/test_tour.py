"""The welcome card and guided tour (app/web/static/tour.js).

The script itself is checked in a browser by hand (see the walkthrough notes);
here the server side is pinned: every page loads the script and its styles,
the ways back into the tour are on the page, and every step's ring has its
data-tour hook on the page the step names, read from tour.js itself so the
two cannot drift apart. Seeded demo data in a fresh SQLite file; no model is
called.
"""

from __future__ import annotations

import re
from dataclasses import replace
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.config import SETTINGS
from app.data import db
from app.main import app
from scripts import seed_demo

STATIC = Path(__file__).resolve().parents[1] / "app" / "web" / "static"
TOUR_JS = (STATIC / "tour.js").read_text(encoding="utf-8")


def tour_steps() -> list[tuple[str, str]]:
    """(page, key) for each step, in order, as tour.js lists them."""
    return re.findall(r'page: "(\w+)", key: "([\w-]+)"', TOUR_JS)


@pytest.fixture(scope="module")
def demo(tmp_path_factory):
    path = tmp_path_factory.mktemp("tour") / "demo.db"
    with pytest.MonkeyPatch.context() as mp:
        mp.setattr(db, "SETTINGS", replace(SETTINGS, database_url=f"sqlite:///{path}"))
        mp.setattr(db, "_engine", None)
        mp.setenv("GUDID_LOOKUP", "off")
        seed_demo.main()
        yield TestClient(app)
        if db._engine is not None:
            db._engine.dispose()


def get(client: TestClient, url: str) -> tuple[str, str]:
    """The page's final path (after redirects) and its HTML."""
    response = client.get(url)
    assert response.status_code == 200, url
    return response.url.path, response.text


def test_tour_js_lists_its_steps_in_page_order():
    pages = [page for page, _ in tour_steps()]
    assert pages, "no steps found in tour.js"
    order = ["home", "offer", "clinic", "matches", "candidate"]
    assert pages == sorted(pages, key=order.index), "steps must walk the pages in order"
    assert set(pages) == set(order)


def test_every_page_loads_the_tour_and_offers_the_header_button(demo):
    for url in ("/", "/about", "/offer", "/clinic", "/example"):
        _, html = get(demo, url)
        assert '<link rel="stylesheet" href="/static/tour.css">' in html, url
        assert '<script src="/static/tour.js" defer></script>' in html, url
        assert re.search(r'<button type="button" class="nav-tour" data-tour-start hidden>Tour</button>', html), url


def test_the_hero_offers_the_tour_beside_the_worked_example(demo):
    _, html = get(demo, "/")
    example = html.index('href="/example">See a worked example</a>')
    tour = html.index('data-tour-start hidden>Take the guided tour</button>')
    assert example < tour


def test_the_scripts_and_styles_are_served(demo):
    for name in ("tour.js", "tour.css"):
        assert demo.get(f"/static/{name}").status_code == 200


def test_every_step_rings_something_on_its_page(demo):
    path, matches = get(demo, "/example")
    assert re.fullmatch(r"/request/\d+/matches", path)
    best = re.search(r'data-tour="match-best">.*?<a class="candidate-link" href="([^"]+)"', matches, re.S)
    assert best, "the best offer's link is what the tour follows to the offer page"
    _, candidate = get(demo, best.group(1))
    pages = {
        "home": get(demo, "/")[1],
        "offer": get(demo, "/offer")[1],
        "clinic": get(demo, "/clinic")[1],
        "matches": matches,
        "candidate": candidate,
    }
    for page, key in tour_steps():
        assert f'data-tour="{key}"' in pages[page], f"step {key} has nothing to ring on {page}"


def test_the_offer_page_links_back_to_its_matches_for_the_tour(demo):
    path, matches = get(demo, "/example")
    best = re.search(r'data-tour="match-best">.*?<a class="candidate-link" href="([^"]+)"', matches, re.S)
    _, candidate = get(demo, best.group(1))
    back = re.search(r'<a class="link" href="([^"]+)" data-tour-link="matches">', candidate)
    assert back and back.group(1) == path


def test_the_audit_rings_its_heading_and_first_row_only(demo):
    _, matches = get(demo, "/example")
    best = re.search(r'data-tour="match-best">.*?<a class="candidate-link" href="([^"]+)"', matches, re.S)
    _, candidate = get(demo, best.group(1))
    rows = re.findall(r'<tr class="is-[^"]+" data-check="[^"]+"( data-tour="audit")?>', candidate)
    assert rows and rows[0] and not any(rows[1:])


def test_storage_keys_and_the_automation_rule_are_the_documented_ones():
    for key in ('"fitcheck.welcome"', '"fitcheck.tour.step"', '"fitcheck.tour.allowAutomated"'):
        assert key in TOUR_JS
    assert "navigator.webdriver" in TOUR_JS


def test_the_start_buttons_stay_hidden_until_the_script_runs():
    """landing.css gives .lander-cta a display of its own, which beats the
    browser's [hidden] rule; tour.css must win it back."""
    css = (STATIC / "tour.css").read_text(encoding="utf-8")
    assert re.search(r"\[data-tour-start\]\[hidden\]\s*\{\s*display:\s*none\s*!important;", css)
