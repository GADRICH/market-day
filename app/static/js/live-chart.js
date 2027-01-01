// The live chart in the back office: everyone playing now, highest score on
// top. It asks the server every few seconds and slides people up and down as
// their scores change.
//
//   <section data-live-chart="/admin/live" data-products='{"zobo": "Zobo"}' data-weeks='{"1": "The market"}'>
//
// Styles: .mk-live in css/market.css. Page: pages/admin/index.html.
(function () {
  var box = document.querySelector("[data-live-chart]");
  if (!box) return;
  var EVERY = 3000;
  var TOP = 10;
  var products = JSON.parse(box.dataset.products);
  var weeks = JSON.parse(box.dataset.weeks);
  var find = function (name) { return box.querySelector("[data-live-" + name + "]"); };
  var list = find("list"), status = find("status"), empty = find("empty"), picker = find("weeks");
  var more = find("more"), note = find("note"), news = find("news");
  var calm = window.matchMedia("(prefers-reduced-motion: reduce)");

  var players = [];
  var rows = {}; // player id -> the parts of their row
  var chosen = null; // the week the admin picked, or null to follow the busiest
  var opened = null; // the player whose days are showing
  var showAll = false;
  var leader = null;
  var timer = null;

  function naira(n) { return (n < 0 ? "-₦" : "₦") + Math.abs(Math.round(n)).toLocaleString("en-NG"); }
  function make(tag, className, parent) {
    var el = document.createElement(tag);
    if (className) el.className = className;
    if (parent) parent.appendChild(el);
    return el;
  }

  function newRow(p) {
    var li = make("li", "mk-live-row");
    var r = { li: li };
    r.button = make("button", "mk-live-main", li);
    r.button.type = "button";
    r.rank = make("span", "mk-live-rank num", r.button);
    r.face = make("span", "mk-avatar sm", r.button);
    r.face.setAttribute("aria-hidden", "true");
    var who = make("span", "mk-live-who", r.button);
    r.name = make("span", "mk-live-name", who);
    r.meta = make("span", "mk-live-meta", who);
    var side = make("span", "mk-live-side", r.button);
    r.grade = make("span", "mk-grade", side);
    r.score = make("strong", "mk-live-score num", side);
    var track = make("span", "mk-live-track", r.button);
    r.bar = make("span", "mk-live-bar", track);
    r.start = make("span", "mk-live-start", track);
    r.days = make("div", "mk-live-days", li);
    r.days.id = "live-days-" + p.id;
    r.button.setAttribute("aria-controls", r.days.id);
    r.button.addEventListener("click", function () {
      opened = opened === p.id ? null : p.id;
      draw();
    });
    return r;
  }

  function fill(r, p, place, scale) {
    r.li.classList.toggle("first", place === 1);
    r.rank.textContent = place;
    r.face.textContent = p.name.charAt(0).toUpperCase();
    r.name.textContent = p.name;
    r.meta.textContent = (products[p.product] || p.product) + " · " +
      (p.went_bust ? "Went bust on day " + p.closes.length : p.finished ? "Finished" : "Day " + p.day + " of " + p.game_days);
    r.li.classList.toggle("done", p.finished);
    r.score.textContent = naira(p.score);
    r.grade.hidden = !p.grade;
    r.grade.textContent = p.grade || "";
    r.grade.setAttribute("role", "img");
    r.grade.setAttribute("aria-label", "Grade " + p.grade);
    r.bar.style.width = Math.max(0, (100 * p.score) / scale) + "%";
    r.start.style.left = (100 * p.start_cash) / scale + "%";
    r.button.setAttribute("aria-expanded", String(opened === p.id));
    r.days.hidden = opened !== p.id;
    if (opened === p.id) fillDays(r.days, p);
  }

  // One person's money at the end of each day.
  function fillDays(el, p) {
    var key = p.score + "|" + p.closes.join();
    if (el.dataset.key === key) return;
    el.dataset.key = key;
    el.textContent = "";
    var made = p.score - p.start_cash;
    make("p", "", el).textContent = "Started with " + naira(p.start_cash) + ". " +
      (made === 0 ? "No change so far." : naira(Math.abs(made)) + (made > 0 ? " up" : " down") + (p.finished ? " at the end." : " so far."));
    if (!p.closes.length) {
      make("p", "", el).textContent = "Their first day isn't over yet.";
      return;
    }
    make("p", "mk-live-days-title", el).textContent = "Cash at the end of each day";
    var chart = make("ol", "mk-live-cols", el);
    var top = Math.max.apply(null, p.closes.concat(1));
    for (var i = 0; i < p.game_days; i++) {
      var day = make("li", "", chart);
      var cash = p.closes[i];
      if (cash !== undefined) {
        make("span", "mk-live-col-n num", day).textContent = naira(cash);
        make("span", "mk-live-col", day).style.height = Math.max(2, (70 * cash) / top) + "px";
      }
      make("span", "mk-live-col-day", day).textContent = "Day " + (i + 1);
    }
  }

  function drawWeeks(counts, week) {
    var open = Object.keys(counts);
    if (chosen && open.indexOf(String(chosen)) < 0) open.push(String(chosen));
    open.sort();
    picker.hidden = open.length < 2;
    var key = open.map(function (w) { return w + ":" + (counts[w] || 0); }).join() + "|" + week;
    if (picker.dataset.key === key) return;
    picker.dataset.key = key;
    var focused = picker.contains(document.activeElement) ? document.activeElement.dataset.week : null;
    picker.textContent = "";
    open.forEach(function (w) {
      var b = make("button", "", picker);
      b.type = "button";
      b.dataset.week = w;
      b.textContent = "Week " + w;
      make("span", "count", b).textContent = counts[w] || 0;
      b.setAttribute("aria-pressed", String(Number(w) === week));
      b.addEventListener("click", function () { chosen = Number(w); draw(); });
      if (w === focused) b.focus();
    });
  }

  function draw() {
    // Each week is its own game with its own starting money, so it has its own chart.
    var counts = {};
    players.forEach(function (p) { counts[p.week] = (counts[p.week] || 0) + 1; });
    var busiest = Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a] || a - b; })[0];
    var week = chosen || Number(busiest) || 1;
    drawWeeks(counts, week);

    var here = players.filter(function (p) { return p.week === week; });
    var shown = showAll ? here : here.slice(0, TOP);
    var scale = Math.max.apply(null, here.map(function (p) { return Math.max(p.score, p.start_cash); }).concat(1));

    // Where everyone is now, to slide them from there.
    var was = {};
    Object.keys(rows).forEach(function (id) { was[id] = rows[id].li.getBoundingClientRect().top; });
    var focused = document.activeElement;

    var keep = {};
    shown.forEach(function (p, i) {
      keep[p.id] = true;
      var r = rows[p.id] || (rows[p.id] = newRow(p));
      fill(r, p, i + 1, scale);
      if (list.children[i] !== r.li) list.insertBefore(r.li, list.children[i] || null);
    });
    Object.keys(rows).forEach(function (id) {
      if (keep[id]) return;
      rows[id].li.remove();
      delete rows[id];
    });
    if (focused !== document.activeElement && list.contains(focused)) focused.focus({ preventScroll: true }); // moving a row drops its focus

    if (!calm.matches && list.animate) {
      Object.keys(rows).forEach(function (id) {
        var li = rows[id].li;
        if (was[id] === undefined) {
          li.animate([{ opacity: 0 }, { opacity: 1 }], 400);
          return;
        }
        var moved = was[id] - li.getBoundingClientRect().top;
        if (Math.abs(moved) > 1) li.animate([{ transform: "translateY(" + moved + "px)" }, { transform: "none" }], { duration: 700, easing: "ease-in-out" });
      });
    }

    list.hidden = note.hidden = !here.length;
    empty.hidden = !!here.length;
    more.hidden = here.length <= TOP;
    more.textContent = showAll ? "Show the top " + TOP : "Show all " + here.length + " players";
    var playing = here.filter(function (p) { return !p.finished; }).length;
    var done = here.length - playing;
    status.textContent = !here.length ? "" : "Week " + week + ", " + weeks[week] + ": " + playing + " playing now" + (done ? ", " + done + " finished" : "");

    // Said aloud by screen readers, only when someone new takes the lead.
    var first = here[0] ? week + ":" + here[0].id : null;
    if (first && first !== leader) news.textContent = here[0].name + " is in first place with " + naira(here[0].score);
    leader = first;
  }

  function trouble(text) {
    status.textContent = text;
    box.classList.add("stale");
  }

  function ask() {
    clearTimeout(timer);
    if (document.hidden) return; // starts again when the page is looked at
    fetch(box.dataset.liveChart, { credentials: "same-origin" }).then(function (res) {
      if (res.redirected || res.status === 403) {
        trouble("You've been logged out. Reload the page to log in again.");
        return null;
      }
      if (!res.ok) throw new Error(res.status);
      return res.json();
    }).then(function (data) {
      if (!data) return;
      box.classList.remove("stale");
      players = data.players;
      draw();
      again();
    }).catch(function () {
      trouble("The chart has stopped updating. Trying again.");
      again();
    });
  }
  function again() {
    clearTimeout(timer);
    timer = setTimeout(ask, EVERY);
  }

  more.addEventListener("click", function () { showAll = !showAll; draw(); });
  document.addEventListener("visibilitychange", function () { if (!document.hidden) ask(); });
  ask();
})();
