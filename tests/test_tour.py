"""The welcome card and guided tour (app/web/static/tour.js).

The script itself is checked in a browser by hand (see the walkthrough notes);
here the server side is pinned: every page loads the script and its styles,
the ways back into the tour are on the page, every step's ring has its
data-tour hook on the page the step names (read from tour.js itself, so the
two cannot drift apart), and every link the tour asks the visitor to click
leads to the page of the step after it. Seeded demo data in a fresh SQLite file; no model is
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


ORDER = ["home", "matches", "candidate", "offer", "clinic"]


def test_tour_js_lists_its_steps_in_page_order():
    pages = [page for page, _ in tour_steps()]
    assert pages, "no steps found in tour.js"
    assert pages == sorted(pages, key=ORDER.index), "steps must walk the pages in order"
    assert set(pages) == set(ORDER)


def test_only_a_pages_last_step_moves_on_and_every_page_but_the_last_has_one():
    """Next never changes the page: the last step on each page but the last
    rings a link to click, and no other step does."""
    steps = re.findall(r'page: "(\w+)", key: "([\w-]+)"(, click: )?', TOUR_JS)
    for n, (page, key, click) in enumerate(steps):
        last_on_page = n + 1 == len(steps) or steps[n + 1][0] != page
        moves = last_on_page and n + 1 < len(steps)
        assert bool(click) == moves, key


def test_every_page_loads_the_tour_and_offers_the_header_button(demo):
    for url in ("/", "/about", "/offer", "/clinic", "/example"):
        _, html = get(demo, url)
        assert '<link rel="stylesheet" href="/static/tour.css">' in html, url
        assert '<script src="/static/tour.js" defer></script>' in html, url
        assert re.search(r'<button type="button" class="nav-tour" data-tour-start hidden>Tour</button>', html), url


def test_the_hero_offers_the_tour_beside_the_worked_example(demo):
    _, html = get(demo, "/")
    example = html.index('data-tour="example" class="lander-cta" href="/example">See a worked example</a>')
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


def test_each_link_the_tour_asks_for_opens_the_next_steps_page(demo):
    _, home = get(demo, "/")
    assert re.search(r'<a data-tour="example" class="lander-cta" href="/example">', home)
    path, matches = get(demo, "/example")
    assert re.fullmatch(r"/request/\d+/matches", path)
    best = re.search(r'data-tour="match-best">.*?<a class="candidate-link" href="(/request/\d+/offer/\d+)"',
                     matches, re.S)
    assert best
    _, candidate = get(demo, best.group(1))
    assert '<a class="go" href="/offer" data-tour="screen-another">' in candidate
    _, offer = get(demo, "/offer")
    assert re.search(r'name="role" value="clinic"[^>]*data-tour="role-clinic"', offer)
    switched = demo.post("/role", data={"role": "clinic", "back": "/offer"}, follow_redirects=False)
    assert switched.status_code == 303 and switched.headers["location"] == "/clinic"
    demo.cookies.clear()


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
