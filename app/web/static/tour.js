/* Fit-Check's welcome card and guided tour.

   The welcome card opens on the home page in each new tab until the visitor
   picks "Don't show again". It offers the tour, which walks the real pages:
   the worked example's matches, the top offer's checks, the donor's form and
   the clinic's form. Next never changes the page. Where the tour moves on to
   another page, its step rings the link or button that goes there, the
   visitor clicks it, and the next step opens when that page loads. The tour
   posts no offer or request.

   Storage (a store that can't be read counts as unset; where sessionStorage
   is blocked the tour is not offered, since it could not cross pages):
     localStorage   fitcheck.welcome = "never"     Don't show again
     sessionStorage fitcheck.welcome = "closed"    closed in this tab
     sessionStorage fitcheck.tour.step = "<i>:<dir>:<path>"  the running step
                    and the path it is expected on
     sessionStorage fitcheck.tour.trail = {page: path}  where each page was,
                    so Back can return to it
     localStorage   fitcheck.tour.allowAutomated = "1"  let the welcome open
                    under automation (navigator.webdriver), for tests

   Page elements carry data-tour="<key>" for what a step rings, and
   data-tour-start on anything that starts the tour (hidden until this runs). */
(function () {
  "use strict";

  var WELCOME = "fitcheck.welcome";
  var STEP = "fitcheck.tour.step";
  var TRAIL = "fitcheck.tour.trail";
  var AUTOMATED = "fitcheck.tour.allowAutomated";

  function read(area, key) {
    try { return window[area].getItem(key); } catch (e) { return null; }
  }
  function write(area, key, value) {
    try { window[area].setItem(key, value); } catch (e) { /* blocked: nothing kept */ }
  }
  function forget(area, key) {
    try { window[area].removeItem(key); } catch (e) { /* blocked */ }
  }
  function storageWorks() {
    try {
      window.sessionStorage.setItem("fitcheck.probe", "1");
      window.sessionStorage.removeItem("fitcheck.probe");
      return true;
    } catch (e) { return false; }
  }

  var PAGES = {
    home: /^\/$/,
    offer: /^\/offer$/,
    clinic: /^\/clinic$/,
    matches: /^\/request\/\d+\/matches$/,
    candidate: /^\/request\/\d+\/offer\/\d+$/
  };

  /* A step rings the elements marked data-tour="<key>". A step with `click`
     moves the tour to another page: true means the ringed element is what to
     click, a string is a selector inside it; `action` names it in the card
     (without one, the card quotes the link's own text);
     `arrive` is the path a button (not a link) leads to. */
  var STEPS = [
    {
      page: "home", key: "example", click: true, action: "See a worked example",
      title: "Start with a real case",
      text: "Fit-Check checks donated medical equipment against the clinic it would go to, " +
            "before anything ships. The quickest way to see it is the worked example."
    },
    {
      page: "matches", key: "match-request",
      title: "A real request, worked through",
      text: "A district hospital in Uganda asked for an oxygen concentrator. Fit-Check " +
            "checked every open offer of that kind against the hospital and ranked them. " +
            "What works comes first, then what won't, then what needs answers."
    },
    {
      page: "matches", key: "match-blocked",
      title: "What won't work stays in view",
      text: "An offer that fails a check stays on the page with the reason, so nobody ships " +
            "it by mistake. Below it is what buying locally would cost instead."
    },
    {
      page: "matches", key: "match-asking",
      title: "Missing facts are asked, not assumed",
      text: "When a fact isn't known, the offer waits for an answer instead of getting a " +
            "guess. The nonprofit records what it finds out, and Fit-Check checks the offer " +
            "again."
    },
    {
      page: "matches", key: "match-best", click: ".candidate-link",
      title: "The best fit, and what goes with it",
      text: "Each square is one check. Green passes; amber passes only if something ships " +
            "with the device. Underneath is what has to ship, and which donors have it."
    },
    {
      page: "candidate", key: "verdict",
      title: "The verdict, and who decides",
      text: "Each offer gets a verdict and the things it can't arrive without. It's a " +
            "screen, not a clearance. A person at the nonprofit decides before anything ships."
    },
    {
      page: "candidate", key: "audit",
      title: "Every check, with its source",
      text: "Code decides each row, not a model. The tag says where the fact came from, and " +
            "the link opens the manual page Fit-Check read it on."
    },
    {
      page: "candidate", key: "screen-another", click: true, action: "Screen another device",
      title: "Where the facts come from",
      text: "That's how Fit-Check judges one offer. Its facts came in through the donor's form, " +
            "which this button opens."
    },
    {
      page: "offer", key: "offer-source",
      title: "The donor says what it is",
      text: "Pick the model from the library, paste a listing, or photograph the rating " +
            "plate on the back of the machine. A library model brings facts read from the " +
            "maker's own manual, each with its page."
    },
    {
      page: "offer", key: "offer-read",
      title: "Nothing is guessed",
      text: "This panel lists every value Fit-Check read and where it found each one. If " +
            "the source doesn't state a value, it stays blank. Fit-Check never fills it in " +
            "from what a model remembers."
    },
    {
      page: "offer", key: "role-clinic", click: true, action: "Clinic", arrive: "/clinic",
      title: "Now the clinic's side",
      text: "This demo has no logins. The switch at the top changes whose view you see, " +
            "and Clinic opens the clinic's form."
    },
    {
      page: "clinic", key: "clinic-conditions",
      title: "The clinic describes its building",
      text: "Mains voltage and frequency, how often the power cuts out, how hot and humid " +
            "the wards get. A clinic fills this in once, and Fit-Check checks every offer " +
            "against it. That's the tour. The Tour button at the top starts it again."
    }
  ];

  var here = location.pathname.replace(/\/+$/, "") || "/";
  var page = null;
  Object.keys(PAGES).forEach(function (name) { if (PAGES[name].test(here)) page = name; });

  var SVG = "http://www.w3.org/2000/svg";

  /* ---- the welcome card ------------------------------------------------ */

  var welcome = null;

  function buildWelcome() {
    var d = document.createElement("dialog");
    d.className = "welcome";
    d.setAttribute("aria-labelledby", "welcome-title");
    d.setAttribute("aria-describedby", "welcome-text");
    d.innerHTML =
      '<button type="button" class="welcome-x" data-act="close" aria-label="Close">' +
        '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>' +
      '</button>' +
      '<div class="welcome-mark" aria-hidden="true">' +
        '<svg viewBox="0 0 24 24" width="30" height="30"><path d="M12 2.6 2.8 9.4V21h18.4V9.4L12 2.6Z" fill="#2563EB"/><path d="M12 10.4v6.4M8.8 13.6h6.4" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>' +
      '</div>' +
      '<p class="welcome-kicker">HackTN 2026 prototype</p>' +
      '<h2 id="welcome-title">Welcome to Fit-Check</h2>' +
      '<p id="welcome-text" class="welcome-lede">Donated medical equipment often can\'t run ' +
        'where it lands: the wrong voltage, the wrong mains frequency, filters nobody sells ' +
        'nearby. Fit-Check checks each offer against the clinic it would go to, before ' +
        'anything ships.</p>' +
      '<ol class="welcome-list">' +
        '<li><span class="welcome-dot" aria-hidden="true"></span>A real request, worked through</li>' +
        '<li><span class="welcome-dot" aria-hidden="true"></span>Every check behind a verdict</li>' +
        '<li><span class="welcome-dot" aria-hidden="true"></span>Where the donor\'s and clinic\'s facts come from</li>' +
      '</ol>' +
      '<button type="button" class="welcome-go" data-act="tour">Show me how it works</button>' +
      '<button type="button" class="welcome-skip" data-act="close">I\'ll look around myself</button>' +
      '<p class="welcome-foot">The tour posts no offer or request. ' +
        '<button type="button" class="welcome-never" data-act="never">Don\'t show again</button></p>';
    d.addEventListener("click", function (event) {
      var act = event.target.closest("[data-act]");
      if (act) {
        var what = act.getAttribute("data-act");
        if (what === "never") write("localStorage", WELCOME, "never");
        closeWelcome();
        if (what === "tour") start();
        return;
      }
      /* A click on the dimmed page, outside the card's box, closes it; a
         click in the card's own padding does not. */
      var r = d.getBoundingClientRect();
      if (event.target === d && (event.clientX < r.left || event.clientX > r.right ||
          event.clientY < r.top || event.clientY > r.bottom)) closeWelcome();
    });
    d.addEventListener("cancel", function (event) { event.preventDefault(); closeWelcome(); });
    document.body.appendChild(d);
    return d;
  }

  function openWelcome() {
    welcome = welcome || buildWelcome();
    if (welcome.open) return;
    welcome.showModal();
    welcome.querySelector(".welcome-go").focus();
  }

  function closeWelcome() {
    write("sessionStorage", WELCOME, "closed");
    if (welcome && welcome.open) welcome.close();
  }

  function welcomeWanted() {
    if (page !== "home") return false;
    if (read("localStorage", WELCOME) === "never") return false;
    if (read("sessionStorage", WELCOME) === "closed") return false;
    if (navigator.webdriver && read("localStorage", AUTOMATED) !== "1") return false;
    return true;
  }

  /* ---- the tour -------------------------------------------------------- */

  /* The tour is not modal: on a step that moves on, the visitor clicks the
     real link through a hole in the overlay. A transparent layer with a hole
     only for that link catches every other click on the page. */
  var ui = null;
  var current = -1;

  function svgPath(parent, cls) {
    var path = document.createElementNS(SVG, "path");
    path.setAttribute("fill-rule", "evenodd");
    path.setAttribute("class", cls);
    parent.appendChild(path);
    return path;
  }

  function buildTour() {
    var root = document.createElement("div");
    root.className = "tour";
    root.setAttribute("role", "dialog");
    root.setAttribute("aria-labelledby", "tour-title");
    root.setAttribute("aria-describedby", "tour-text");

    var shade = document.createElementNS(SVG, "svg");
    shade.setAttribute("class", "tour-shade");
    shade.setAttribute("aria-hidden", "true");
    shade.setAttribute("preserveAspectRatio", "none");
    var dim = svgPath(shade, "tour-dim");
    var catcher = svgPath(shade, "tour-catch");
    /* A click on the dimmed page does nothing, and leaves focus where it was. */
    catcher.addEventListener("mousedown", function (event) { event.preventDefault(); });
    root.appendChild(shade);

    var rings = document.createElement("div");
    rings.className = "tour-rings";
    rings.setAttribute("aria-hidden", "true");
    root.appendChild(rings);

    var card = document.createElement("section");
    card.className = "tour-card";
    var bars = "";
    for (var i = 0; i < STEPS.length; i++) bars += "<span></span>";
    card.innerHTML =
      '<span class="tour-caret" aria-hidden="true"></span>' +
      '<div class="tour-top">' +
        '<span class="tour-count" data-count></span>' +
        '<span class="tour-progress" aria-hidden="true">' + bars + '</span>' +
      '</div>' +
      '<div class="tour-say" aria-live="polite">' +
        '<h2 id="tour-title"></h2>' +
        '<p id="tour-text"></p>' +
        '<p class="tour-do" data-do hidden><span class="tour-do-dot" aria-hidden="true"></span><span data-do-text></span></p>' +
      '</div>' +
      '<div class="tour-actions">' +
        '<button type="button" class="tour-end" data-act="end">End tour</button>' +
        '<button type="button" class="tour-back" data-act="back">Back</button>' +
        '<button type="button" class="tour-next" data-act="next">Next</button>' +
      '</div>';
    root.appendChild(card);

    card.addEventListener("click", function (event) {
      var act = event.target.closest("[data-act]");
      if (!act) return;
      var what = act.getAttribute("data-act");
      if (what === "end") end();
      else if (what === "back") step(current - 1, -1);
      else if (what === "next") {
        if (current >= STEPS.length - 1) end();
        else step(current + 1, 1);
      }
    });

    document.body.appendChild(root);
    return { root: root, dim: dim, catcher: catcher, shade: shade, rings: rings, card: card };
  }

  function onKey(event) {
    if (current < 0) return;
    if (event.key === "Escape") { event.preventDefault(); end(); return; }
    var typing = event.target.closest && event.target.closest("input, textarea, select");
    if (typing) return;
    if (event.key === "ArrowRight" && !clickable(STEPS[current]) && current < STEPS.length - 1) {
      event.preventDefault(); step(current + 1, 1);
    } else if (event.key === "ArrowLeft" && current > 0) {
      event.preventDefault(); step(current - 1, -1);
    }
  }

  function visible(el) { return !!el && el.getClientRects().length > 0; }

  function targets(s) {
    var found = document.querySelectorAll('[data-tour="' + s.key + '"]');
    return Array.prototype.filter.call(found, visible);
  }

  /* The element a moving step asks the visitor to click, or null. */
  function clickable(s) {
    if (!s.click) return null;
    var ring = targets(s)[0];
    if (!ring) return null;
    var el = s.click === true ? ring : ring.querySelector(s.click);
    return visible(el) ? el : null;
  }

  function trail() {
    try { return JSON.parse(read("sessionStorage", TRAIL) || "{}") || {}; } catch (e) { return {}; }
  }

  /* Where a step's page is, for Back: where the tour last saw it, or the
     page's usual address. Ids come from the pages' own links, never from
     this script. */
  function urlFor(name) {
    var seen = trail()[name];
    if (seen) return seen;
    if (name === "home") return "/";
    if (name === "offer") return "/offer";
    if (name === "clinic") return "/clinic";
    if (name === "matches") {
      var back = document.querySelector('[data-tour-link="matches"]');
      return back ? back.getAttribute("href") : "/example";
    }
    if (name === "candidate") {
      var best = document.querySelector('[data-tour="match-best"] .candidate-link');
      return best ? best.getAttribute("href") : null;
    }
    return null;
  }

  function start() {
    write("sessionStorage", WELCOME, "closed");
    forget("sessionStorage", TRAIL);
    if (welcome && welcome.open) welcome.close();
    step(0, 1);
  }

  /* Go to step i, moving in dir (1 or -1) past any step whose target this
     page lacks. A step on another page is reached by Back (which navigates
     there) or, going forward, by the visitor's own click on the link a
     moving step rings. Next only navigates if that link is missing, so the
     tour never strands the visitor. */
  function step(i, dir) {
    while (i >= 0 && i < STEPS.length && STEPS[i].page === page && !targets(STEPS[i]).length) i += dir;
    if (i < 0 || i >= STEPS.length) { end(); return; }
    if (STEPS[i].page !== page) {
      var url = urlFor(STEPS[i].page);
      if (!url) { end(); return; }
      write("sessionStorage", STEP, i + ":" + dir + ":" + url);
      location.assign(url);
      return;
    }
    write("sessionStorage", STEP, i + ":" + dir + ":" + here);
    show(i);
  }

  function end() {
    forget("sessionStorage", STEP);
    forget("sessionStorage", TRAIL);
    current = -1;
    if (ui) ui.root.classList.remove("is-open");
    document.removeEventListener("keydown", onKey);
    document.removeEventListener("click", onPageClick, true);
    window.removeEventListener("resize", place);
    window.removeEventListener("scroll", trace);
  }

  /* On a moving step, a click on its link carries the tour to the next
     step, expected on the page the link opens. */
  function onPageClick(event) {
    if (current < 0) return;
    var s = STEPS[current], el = clickable(s);
    if (!el || !el.contains(event.target)) return;
    var to = s.arrive || (el.href ? new URL(el.href, location.href).pathname : null);
    if (!to || current + 1 >= STEPS.length) return;
    write("sessionStorage", STEP, (current + 1) + ":1:" + to);
  }

  function phone() { return viewW() < 700; }
  /* The layout viewport, without a scrollbar: what fixed boxes are laid in. */
  function viewW() { return document.documentElement.clientWidth || window.innerWidth; }
  function viewH() { return document.documentElement.clientHeight || window.innerHeight; }

  function show(i) {
    ui = ui || buildTour();
    current = i;
    var t = trail(); t[page] = here + location.search;
    write("sessionStorage", TRAIL, JSON.stringify(t));

    var s = STEPS[i], card = ui.card, link = clickable(s);
    var moving = !!link;
    card.querySelector("[data-count]").textContent = "Step " + (i + 1) + " of " + STEPS.length;
    Array.prototype.forEach.call(card.querySelectorAll(".tour-progress span"), function (bar, n) {
      bar.className = n < i ? "is-done" : (n === i ? "is-here" : "");
    });
    card.querySelector("#tour-title").textContent = s.title;
    card.querySelector("#tour-text").textContent = s.text;
    card.querySelector("[data-do]").hidden = !moving;
    var name = moving ? (s.action || link.textContent.replace(/\s+/g, " ").trim()) : "";
    card.querySelector("[data-do-text]").textContent = moving ? "Click " + name + " to go on" : "";
    card.querySelector(".tour-back").hidden = i === 0;
    var next = card.querySelector(".tour-next");
    next.hidden = moving;
    next.textContent = i === STEPS.length - 1 ? "Finish" : "Next";
    ui.root.classList.toggle("is-moving", moving);

    if (!ui.root.classList.contains("is-open")) {
      ui.root.classList.add("is-open");
      document.addEventListener("keydown", onKey);
      document.addEventListener("click", onPageClick, true);
      window.addEventListener("resize", place);
      window.addEventListener("scroll", trace, { passive: true });
    }
    card.classList.remove("is-entering");
    void card.offsetWidth;  /* restart the entrance */
    card.classList.add("is-entering");

    var box = union(targets(s));
    var margin = phone() ? 72 : 96;
    window.scrollTo({ top: Math.max(0, box.top + window.scrollY - margin), behavior: "auto" });
    place();
    (moving ? link : next).focus({ preventScroll: true });
  }

  function union(els) {
    var top = Infinity, left = Infinity, right = -Infinity, bottom = -Infinity;
    els.forEach(function (el) {
      var r = el.getBoundingClientRect();
      top = Math.min(top, r.top); left = Math.min(left, r.left);
      right = Math.max(right, r.right); bottom = Math.max(bottom, r.bottom);
    });
    return { top: top, left: left, right: right, bottom: bottom, width: right - left, height: bottom - top };
  }

  var PAD = 8;

  function holesFor(s) {
    /* One hole per element, except the audit, whose heading, note and first
       row share one hole so they read as one block. */
    var els = targets(s);
    if (s.key === "audit") return [pad(union(els), PAD)];
    return els.map(function (el) { return pad(el.getBoundingClientRect(), PAD); });
  }

  /* Pad a rect, kept inside the screen's width (a table that scrolls
     sideways is wider than the page). */
  function pad(r, by) {
    var left = Math.max(r.left - by, 4);
    var right = Math.min(r.right + by, viewW() - 4);
    return { x: left, y: r.top - by, w: Math.max(right - left, 0), h: r.height + by * 2 };
  }

  /* Redraw the shade, the click layer and the rings where the targets are
     now. The link to click gets a ring of its own that pulses. */
  function trace() {
    if (current < 0 || !ui) return;
    var s = STEPS[current], w = viewW(), h = viewH();
    var frame = "M0 0H" + w + "V" + h + "H0Z";
    var holes = holesFor(s), link = clickable(s);
    var linkHole = link ? pad(link.getBoundingClientRect(), s.click === true ? PAD : 6) : null;
    var dim = frame, catcher = frame;
    holes.forEach(function (r) { dim += rounded(r, 12); });
    if (linkHole) catcher += rounded(linkHole, 10);
    ui.shade.setAttribute("viewBox", "0 0 " + w + " " + h);
    ui.dim.setAttribute("d", dim);
    ui.catcher.setAttribute("d", catcher);
    ui.rings.innerHTML = "";
    if (s.click !== true) holes.forEach(function (r) { ring(r, "tour-ring"); });
    if (linkHole) ring(linkHole, "tour-ring is-click");
  }

  function ring(r, cls) {
    var el = document.createElement("span");
    el.className = cls;
    el.style.left = r.x + "px"; el.style.top = r.y + "px";
    el.style.width = r.w + "px"; el.style.height = r.h + "px";
    ui.rings.appendChild(el);
  }

  function rounded(r, rad) {
    var x = r.x, y = r.y, w = r.w, h = r.h, k = Math.min(rad, w / 2, h / 2);
    return "M" + (x + k) + " " + y + "H" + (x + w - k) + "A" + k + " " + k + " 0 0 1 " + (x + w) + " " + (y + k) +
           "V" + (y + h - k) + "A" + k + " " + k + " 0 0 1 " + (x + w - k) + " " + (y + h) +
           "H" + (x + k) + "A" + k + " " + k + " 0 0 1 " + x + " " + (y + h - k) +
           "V" + (y + k) + "A" + k + " " + k + " 0 0 1 " + (x + k) + " " + y + "Z";
  }

  /* Put the card beside its target: below, above, right, left, in that
     order of preference; if none has room, in the bottom corner. A caret on
     the card's edge points at the target, or at the link to click. On a
     phone the card is a sheet along the bottom edge. */
  function place() {
    if (current < 0 || !ui) return;
    trace();
    var card = ui.card, caret = card.querySelector(".tour-caret");
    var w = viewW(), h = viewH(), gap = 20, edge = 16;
    card.classList.toggle("is-sheet", phone());
    caret.className = "tour-caret";
    if (phone()) { card.style.left = ""; card.style.top = ""; return; }
    var cw = card.offsetWidth, ch = card.offsetHeight;
    var s = STEPS[current];
    var box = union(targets(s));
    var b = { top: Math.max(box.top, 0) - PAD, bottom: Math.min(box.bottom, h) + PAD,
              left: box.left - PAD, right: box.right + PAD };
    var link = clickable(s), aim = link ? link.getBoundingClientRect() : box;
    var aimX = (aim.left + aim.right) / 2, aimY = (Math.max(aim.top, 0) + Math.min(aim.bottom, h)) / 2;
    var x, y, side;
    if (b.bottom + gap + ch <= h - edge) { x = aimX - cw / 2; y = b.bottom + gap; side = "top"; }
    else if (b.top - gap - ch >= edge) { x = aimX - cw / 2; y = b.top - gap - ch; side = "bottom"; }
    else if (b.right + gap + cw <= w - edge) { x = b.right + gap; y = aimY - 40; side = "left"; }
    else if (b.left - gap - cw >= edge) { x = b.left - gap - cw; y = aimY - 40; side = "right"; }
    else { x = w - cw - 24; y = h - ch - 24; side = null; }
    x = Math.min(Math.max(x, edge), w - cw - edge);
    y = Math.max(Math.min(y, h - ch - edge), edge);
    card.style.left = Math.round(x) + "px";
    card.style.top = Math.round(y) + "px";
    if (!side) return;
    caret.classList.add("on-" + side);
    if (side === "top" || side === "bottom") {
      caret.style.left = Math.round(Math.min(Math.max(aimX - x, 28), cw - 28)) + "px";
      caret.style.top = "";
    } else {
      caret.style.top = Math.round(Math.min(Math.max(aimY - y, 28), ch - 28)) + "px";
      caret.style.left = "";
    }
  }

  /* ---- on arrival ------------------------------------------------------ */

  function resume() {
    var saved = read("sessionStorage", STEP);
    if (saved === null) return false;
    var parts = saved.split(":");
    var i = parseInt(parts[0], 10), dir = parts[1] === "-1" ? -1 : 1;
    var sent = parts.slice(2).join(":").split("?")[0];
    /* /example redirects to the worked example's matches page, whose id
       the script never knows; any other path must be the one expected. */
    var arrived = sent === here || (sent === "/example" && page === "matches");
    if (!(i >= 0 && i < STEPS.length) || STEPS[i].page !== page || !arrived) {
      forget("sessionStorage", STEP);  /* came here some other way */
      forget("sessionStorage", TRAIL);
      return false;
    }
    step(i, dir);
    return true;
  }

  function ready() {
    if (!storageWorks()) return;
    Array.prototype.forEach.call(document.querySelectorAll("[data-tour-start]"), function (b) {
      b.hidden = false;
      b.addEventListener("click", function () {
        if (page === "home") { start(); return; }
        write("sessionStorage", WELCOME, "closed");
        forget("sessionStorage", TRAIL);
        write("sessionStorage", STEP, "0:1:/");
        location.assign("/");
      });
    });
    var fonts = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
    fonts.then(function () {
      if (!resume() && welcomeWanted()) openWelcome();
    });
    window.addEventListener("load", function () { if (current >= 0) place(); });
  }

  window.addEventListener("pageshow", function (event) {
    /* Back or Forward into a page the browser kept whole is a history move,
       never a tour arrival: whatever tour was open or on its way is over. */
    if (event.persisted) end();
  });

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", ready);
  else ready();
})();
