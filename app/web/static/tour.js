/* Fit-Check's welcome card and guided tour.

   The welcome card opens on the home page in each new tab until the visitor
   picks "Don't show again". It offers the tour, which walks the real pages in
   order: the two sides, the donor's form, the clinic's form, the worked
   example's matches, and the top offer's own page. Nothing in the tour posts
   anything.

   Storage (a store that can't be read counts as unset):
     localStorage   fitcheck.welcome = "never"     Don't show again
     sessionStorage fitcheck.welcome = "closed"    closed in this tab
     sessionStorage fitcheck.tour.step = "<i>:<dir>:<path>"  the running step
                    and the path it was sent to
     localStorage   fitcheck.tour.allowAutomated = "1"  let the welcome open
                    under automation (navigator.webdriver), for tests

   Page elements carry data-tour="<key>" for what a step rings, and
   data-tour-start on anything that starts the tour (hidden until this runs). */
(function () {
  "use strict";

  var WELCOME = "fitcheck.welcome";
  var STEP = "fitcheck.tour.step";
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
  /* The tour carries its step from page to page in sessionStorage; where
     that is blocked it offers nothing rather than stopping at the first
     page change. */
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

  var STEPS = [
    {
      page: "home", key: "roles",
      title: "Two sides of a donation",
      text: "A hospital with surplus equipment posts what it has. A clinic that needs " +
            "equipment describes its building once. Fit-Check checks one against the other. " +
            "First, the donor's side."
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
      page: "clinic", key: "clinic-conditions",
      title: "The clinic describes its building",
      text: "Mains voltage and frequency, how often the power cuts out, how hot and humid " +
            "the wards get. A clinic fills this in once, and Fit-Check checks every offer " +
            "against it."
    },
    {
      page: "matches", key: "match-request",
      title: "A real request, worked through",
      text: "A district hospital in Uganda asked for an oxygen concentrator. Fit-Check " +
            "checked every open offer of that kind against the hospital and ranked them. " +
            "What works comes first, then what won't, then what needs answers."
    },
    {
      page: "matches", key: "match-best",
      title: "The best fit, and what goes with it",
      text: "Each square is one check. Green passes; amber passes only if something ships " +
            "with the device. Underneath is what has to ship, and which donors have it."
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
      page: "candidate", key: "verdict",
      title: "The verdict, and who decides",
      text: "Each offer gets a verdict and the things it can't arrive without. It's a " +
            "screen, not a clearance. A person at the nonprofit decides before anything ships."
    },
    {
      page: "candidate", key: "audit",
      title: "Every check, with its source",
      text: "Code decides each row, not a model. The tag says where the fact came from, and " +
            "the link opens the manual page Fit-Check read it on. That's the tour. The Tour " +
            "button at the top starts it again."
    }
  ];

  var here = location.pathname.replace(/\/+$/, "") || "/";
  var page = null;
  Object.keys(PAGES).forEach(function (name) { if (PAGES[name].test(here)) page = name; });

  var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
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
        '<li><span class="welcome-dot" aria-hidden="true"></span>A donor\'s offer and a clinic\'s conditions</li>' +
        '<li><span class="welcome-dot" aria-hidden="true"></span>Every offer checked against that clinic</li>' +
        '<li><span class="welcome-dot" aria-hidden="true"></span>The verdict, and each check\'s source</li>' +
      '</ol>' +
      '<button type="button" class="welcome-go" data-act="tour">Show me how it works</button>' +
      '<button type="button" class="welcome-skip" data-act="close">I\'ll look around myself</button>' +
      '<p class="welcome-foot">The tour only looks; it posts nothing. ' +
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

  var ui = null;
  var current = -1;

  function buildTour() {
    var d = document.createElement("dialog");
    d.className = "tour";
    d.setAttribute("aria-labelledby", "tour-title");
    d.setAttribute("aria-describedby", "tour-text");

    var shade = document.createElementNS(SVG, "svg");
    shade.setAttribute("class", "tour-shade");
    shade.setAttribute("aria-hidden", "true");
    shade.setAttribute("preserveAspectRatio", "none");
    var path = document.createElementNS(SVG, "path");
    path.setAttribute("fill-rule", "evenodd");
    shade.appendChild(path);
    d.appendChild(shade);

    var rings = document.createElement("div");
    rings.className = "tour-rings";
    rings.setAttribute("aria-hidden", "true");
    d.appendChild(rings);

    var card = document.createElement("section");
    card.className = "tour-card";
    var bars = "";
    for (var i = 0; i < STEPS.length; i++) bars += "<span></span>";
    card.innerHTML =
      '<div class="tour-top">' +
        '<span class="tour-count" data-count></span>' +
        '<span class="tour-progress" aria-hidden="true">' + bars + '</span>' +
      '</div>' +
      '<div class="tour-say" aria-live="polite">' +
        '<h2 id="tour-title"></h2>' +
        '<p id="tour-text"></p>' +
      '</div>' +
      '<div class="tour-actions">' +
        '<button type="button" class="tour-end" data-act="end">End tour</button>' +
        '<button type="button" class="tour-back" data-act="back">Back</button>' +
        '<button type="button" class="tour-next" data-act="next">Next</button>' +
      '</div>';
    d.appendChild(card);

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
    d.addEventListener("cancel", function (event) { event.preventDefault(); end(); });
    d.addEventListener("keydown", function (event) {
      if (event.key === "ArrowRight" && current < STEPS.length - 1) { event.preventDefault(); step(current + 1, 1); }
      else if (event.key === "ArrowLeft" && current > 0) { event.preventDefault(); step(current - 1, -1); }
    });
    document.body.appendChild(d);
    return { dialog: d, path: path, shade: shade, rings: rings, card: card };
  }

  function targets(s) {
    var found = document.querySelectorAll('[data-tour="' + s.key + '"]');
    return Array.prototype.filter.call(found, function (el) { return el.getClientRects().length > 0; });
  }

  /* Where a step's page is, from the page we are on. Ids are read from the
     page's own links, never written here. */
  function urlFor(name) {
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
    if (welcome && welcome.open) welcome.close();
    step(0, 1);
  }

  /* Go to step i, moving in dir (1 or -1) past any step whose target this
     page lacks. A step on another page is a navigation; the tour resumes
     there. */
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
    current = -1;
    if (ui && ui.dialog.open) ui.dialog.close();
    window.removeEventListener("resize", place);
    window.removeEventListener("scroll", trace);
  }

  function phone() { return viewW() < 700; }
  /* The layout viewport, without a scrollbar: what fixed boxes are laid in. */
  function viewW() { return document.documentElement.clientWidth || window.innerWidth; }
  function viewH() { return document.documentElement.clientHeight || window.innerHeight; }

  function show(i) {
    ui = ui || buildTour();
    current = i;
    var s = STEPS[i];
    var card = ui.card;
    card.querySelector("[data-count]").textContent = "Step " + (i + 1) + " of " + STEPS.length;
    Array.prototype.forEach.call(card.querySelectorAll(".tour-progress span"), function (bar, n) {
      bar.className = n < i ? "is-done" : (n === i ? "is-here" : "");
    });
    card.querySelector("#tour-title").textContent = s.title;
    card.querySelector("#tour-text").textContent = s.text;
    card.querySelector(".tour-back").hidden = i === 0;
    card.querySelector(".tour-next").textContent = i === STEPS.length - 1 ? "Finish" : "Next";

    if (!ui.dialog.open) {
      ui.dialog.showModal();
      window.addEventListener("resize", place);
      window.addEventListener("scroll", trace, { passive: true });
    }
    card.classList.remove("is-entering");
    void card.offsetWidth;  /* restart the entrance */
    card.classList.add("is-entering");

    var els = targets(s);
    var box = union(els);
    var margin = phone() ? 72 : 96;
    window.scrollTo({ top: Math.max(0, box.top + window.scrollY - margin), behavior: "auto" });
    place();
    card.querySelector(".tour-next").focus({ preventScroll: true });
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

  function rectsFor(els) {
    /* One hole per element, except the audit, whose heading, note and first
       row share one hole so they read as one block. */
    if (STEPS[current] && STEPS[current].key === "audit") return [pad(union(els))];
    return els.map(function (el) { return pad(el.getBoundingClientRect()); });
  }

  /* Pad a rect for its ring, kept inside the screen's width (a table that
     scrolls sideways is wider than the page). */
  function pad(r) {
    var left = Math.max(r.left - PAD, 4);
    var right = Math.min(r.right + PAD, viewW() - 4);
    return { x: left, y: r.top - PAD, w: Math.max(right - left, 0), h: r.height + PAD * 2 };
  }

  /* Redraw the shade and rings where the targets are now. */
  function trace() {
    if (current < 0 || !ui) return;
    var w = viewW(), h = viewH();
    var holes = rectsFor(targets(STEPS[current]));
    var d = "M0 0H" + w + "V" + h + "H0Z";
    holes.forEach(function (r) { d += rounded(r, 12); });
    ui.shade.setAttribute("viewBox", "0 0 " + w + " " + h);
    ui.path.setAttribute("d", d);
    ui.rings.innerHTML = "";
    holes.forEach(function (r) {
      var ring = document.createElement("span");
      ring.className = "tour-ring";
      ring.style.left = r.x + "px"; ring.style.top = r.y + "px";
      ring.style.width = r.w + "px"; ring.style.height = r.h + "px";
      ui.rings.appendChild(ring);
    });
  }

  function rounded(r, rad) {
    var x = r.x, y = r.y, w = r.w, h = r.h, k = Math.min(rad, w / 2, h / 2);
    return "M" + (x + k) + " " + y + "H" + (x + w - k) + "A" + k + " " + k + " 0 0 1 " + (x + w) + " " + (y + k) +
           "V" + (y + h - k) + "A" + k + " " + k + " 0 0 1 " + (x + w - k) + " " + (y + h) +
           "H" + (x + k) + "A" + k + " " + k + " 0 0 1 " + x + " " + (y + h - k) +
           "V" + (y + k) + "A" + k + " " + k + " 0 0 1 " + (x + k) + " " + y + "Z";
  }

  /* Put the card beside its target: below, above, right, left, in that
     order of preference; if none has room, in the bottom corner. On a phone
     it is a sheet along the bottom edge. */
  function place() {
    if (current < 0 || !ui) return;
    trace();
    var card = ui.card;
    var w = viewW(), h = viewH(), gap = 20, edge = 16;
    card.classList.toggle("is-sheet", phone());
    if (phone()) { card.style.left = ""; card.style.top = ""; return; }
    var cw = card.offsetWidth, ch = card.offsetHeight;
    var box = union(targets(STEPS[current]));
    var b = { top: Math.max(box.top, 0) - PAD, bottom: Math.min(box.bottom, h) + PAD,
              left: box.left - PAD, right: box.right + PAD };
    var mid = (b.left + b.right) / 2;
    var x, y;
    if (b.bottom + gap + ch <= h - edge) { x = mid - cw / 2; y = b.bottom + gap; }
    else if (b.top - gap - ch >= edge) { x = mid - cw / 2; y = b.top - gap - ch; }
    else if (b.right + gap + cw <= w - edge) { x = b.right + gap; y = b.top; }
    else if (b.left - gap - cw >= edge) { x = b.left - gap - cw; y = b.top; }
    else { x = w - cw - 24; y = h - ch - 24; }
    x = Math.min(Math.max(x, edge), w - cw - edge);
    y = Math.max(Math.min(y, h - ch - edge), edge);
    card.style.left = Math.round(x) + "px";
    card.style.top = Math.round(y) + "px";
  }

  /* ---- on arrival ------------------------------------------------------ */

  function resume() {
    var saved = read("sessionStorage", STEP);
    if (saved === null) return false;
    var parts = saved.split(":");
    var i = parseInt(parts[0], 10), dir = parts[1] === "-1" ? -1 : 1;
    var sent = parts.slice(2).join(":");
    /* /example redirects to the worked example's matches page, whose id
       the script never knows; any other path must be the one sent to. */
    var arrived = sent === here || (sent === "/example" && page === "matches");
    if (!(i >= 0 && i < STEPS.length) || STEPS[i].page !== page || !arrived) {
      forget("sessionStorage", STEP);  /* came here some other way */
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
