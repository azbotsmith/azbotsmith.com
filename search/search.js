/* AZ Botsmith client-side search. Reads search/index.json built by scripts/build_search_index.py. */
(function () {
  var form = document.getElementById("s-form");
  if (!form) return;
  var input = document.getElementById("q");
  var clearBtn = document.getElementById("s-clear");
  var pills = Array.prototype.slice.call(document.querySelectorAll("#s-pills button[data-ds]"));
  var status = document.getElementById("s-status");
  var list = document.getElementById("s-results");
  var more = document.getElementById("s-more");
  var exList = document.getElementById("s-ex-list");
  var coverage = document.getElementById("s-coverage");
  var PAGE = 25;
  var DS_NAMES = { all: "All", pages: "Pages", services: "Services", guides: "Guides", reports: "Reports", zombielaws: "ZombieLaws" };
  var ORDER = ["pages", "services", "guides", "reports", "zombielaws"];
  var EXAMPLES = ["Arizona", "WCAG", "zombie", "screen reader"];

  var records = [];
  var counts = {};
  var loaded = false;
  var state = { q: "", ds: "all", shown: PAGE };

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function fold(s) {
    s = String(s == null ? "" : s).toLowerCase();
    if (s.normalize) s = s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    return s.replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"');
  }
  function tokens(q) {
    return fold(q).split(/[^a-z0-9$]+/).filter(Boolean);
  }
  function matches(r, toks) {
    for (var i = 0; i < toks.length; i++) if (r._k.indexOf(toks[i]) === -1) return false;
    return true;
  }
  function wordHit(text, tok) {
    var p = text.indexOf(tok);
    while (p !== -1) {
      if (p === 0 || !/[a-z0-9]/.test(text.charAt(p - 1))) return true;
      p = text.indexOf(tok, p + 1);
    }
    return false;
  }
  function score(r, q, toks) {
    var s = 0;
    if (r._t === q) s += 80;
    if (r._t.indexOf(q) !== -1) s += 30;
    for (var i = 0; i < toks.length; i++) {
      if (wordHit(r._t, toks[i])) s += 10;
      else if (r._t.indexOf(toks[i]) !== -1) s += 4;
    }
    // Prefer a specific section or card over the whole page it sits on.
    if (r.u.indexOf("#") !== -1) s += 1;
    return s;
  }
  function highlight(text, toks) {
    var out = esc(text);
    if (!toks.length) return out;
    var safe = toks.filter(function (t) { return t.length > 1 || /^\d$/.test(t); }).map(function (t) {
      return esc(t).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    });
    if (!safe.length) return out;
    var re = new RegExp("(" + safe.join("|") + ")", "gi");
    return out.replace(/(<[^>]*>)|([^<]+)/g, function (m, tag, txt) {
      return tag ? tag : txt.replace(re, "<mark>$1</mark>");
    });
  }
  function clip(text, start, end) {
    var cut = text.slice(start, end);
    if (start > 0) {
      var sp = cut.indexOf(" ");
      if (sp > 0 && sp < 24) cut = cut.slice(sp + 1);
      cut = "\u2026" + cut;
    }
    if (end < text.length) {
      var lp = cut.lastIndexOf(" ");
      if (lp > 40) cut = cut.slice(0, lp);
      cut = cut + "\u2026";
    }
    return cut;
  }
  function snippetAround(text, toks) {
    if (!text) return text;
    var limit = 280;
    if (!toks.length) return text.length > limit ? clip(text, 0, limit) : text;
    var folded = fold(text);
    var at = -1;
    for (var i = 0; i < toks.length; i++) {
      var p = folded.indexOf(toks[i]);
      if (p !== -1 && (at === -1 || p < at)) at = p;
    }
    if (at < 0) return text.length > limit ? clip(text, 0, limit) : text;
    var start = Math.max(0, at - 70);
    var end = Math.min(text.length, start + limit);
    if (end - start < limit) start = Math.max(0, end - limit);
    return clip(text, start, end);
  }
  function card(r, toks) {
    var h = '<li class="s-card" data-d="' + esc(r.d) + '">';
    h += '<span class="s-badge" data-d="' + esc(r.d) + '">' + esc(r.dl) + "</span>";
    h += '<h3><a href="' + esc(r.u) + '">' + highlight(r.t, toks) + "</a></h3>";
    if (r.sn) h += '<p class="s-snip">' + highlight(snippetAround(r.sn, toks), toks) + "</p>";
    h += '<p class="s-links"><a href="' + esc(r.u) + '">' + esc(r.ul || "Open this result") + '<span class="visually-hidden">: ' + esc(r.t) + "</span></a></p></li>";
    return h;
  }
  function current() {
    var toks = tokens(state.q);
    var q = toks.join(" ");
    var pool = records.filter(function (r) { return state.ds === "all" || r.d === state.ds; });
    var res;
    if (toks.length) {
      res = pool.filter(function (r) { return matches(r, toks); });
      res.forEach(function (r, i) { r._s = score(r, q, toks); r._i = i; });
      res.sort(function (a, b) { return b._s - a._s || a._i - b._i; });
    } else {
      res = pool.slice();
    }
    return { res: res, toks: toks };
  }
  function breakdown(res) {
    var n = {};
    res.forEach(function (r) { n[r.d] = (n[r.d] || 0) + 1; });
    return ORDER.filter(function (d) { return n[d]; }).map(function (d) { return DS_NAMES[d] + " " + n[d]; }).join(" \u00b7 ");
  }
  function render() {
    if (!loaded) return;
    var c = current();
    var res = c.res;
    var toks = c.toks;
    var hasQ = toks.length > 0;
    var browse = !hasQ && state.ds !== "all";
    clearBtn.hidden = !input.value;

    pills.forEach(function (b) {
      var d = b.getAttribute("data-ds");
      b.setAttribute("aria-pressed", String(d === state.ds));
      var base = hasQ
        ? records.filter(function (r) { return (d === "all" || r.d === d) && matches(r, toks); }).length
        : (d === "all" ? counts.all : counts[d]);
      b.innerHTML = esc(DS_NAMES[d]) + ' <span class="n">(' + (base || 0) + ")</span>";
    });

    if (!hasQ && !browse) {
      list.innerHTML = "";
      more.hidden = true;
      status.textContent = "Type a service, topic or keyword, or choose a category to browse it. " + (counts.all || 0) + " records are indexed.";
      syncUrl();
      return;
    }
    if (!res.length) {
      list.innerHTML = '<li class="s-empty"><strong>No results' + (hasQ ? " for \u201c" + esc(state.q) + "\u201d" : "") + (state.ds !== "all" ? " in " + esc(DS_NAMES[state.ds]) : "") + '.</strong> Try fewer or different words' + (state.ds !== "all" ? ", or choose All" : "") + ', or <a href="contact.html">contact us</a> with your question.</li>';
      more.hidden = true;
      status.textContent = "0 results" + (hasQ ? " for \u201c" + state.q + "\u201d" : "") + (state.ds !== "all" ? " in " + DS_NAMES[state.ds] : "") + ".";
      syncUrl();
      return;
    }
    var shown = Math.min(state.shown, res.length);
    list.innerHTML = res.slice(0, shown).map(function (r) { return card(r, toks); }).join("");
    more.hidden = shown >= res.length;
    var msg = res.length + " result" + (res.length === 1 ? "" : "s");
    if (hasQ) msg += " for \u201c" + state.q + "\u201d";
    if (state.ds !== "all") msg += " in " + DS_NAMES[state.ds];
    if (state.ds === "all" && hasQ) {
      var bd = breakdown(res);
      if (bd) msg += " (" + bd + ")";
    }
    msg += ". Showing " + shown + ".";
    status.textContent = msg;
    syncUrl();
  }
  function syncUrl() {
    if (!history.replaceState) return;
    var p = [];
    if (state.q) p.push("q=" + encodeURIComponent(state.q));
    if (state.ds !== "all") p.push("ds=" + state.ds);
    history.replaceState(null, "", location.pathname + (p.length ? "?" + p.join("&") : ""));
  }
  function readUrl() {
    var p = new URLSearchParams(location.search);
    state.q = (p.get("q") || "").trim();
    input.value = state.q;
    var ds = p.get("ds");
    state.ds = DS_NAMES[ds] && ds !== "all" ? ds : "all";
  }
  function examples() {
    exList.innerHTML = EXAMPLES.map(function (e) {
      return '<li><button type="button" data-q="' + esc(e) + '">' + esc(e) + "</button></li>";
    }).join("");
    exList.addEventListener("click", function (ev) {
      var b = ev.target.closest("button[data-q]");
      if (!b) return;
      input.value = b.getAttribute("data-q");
      state.q = input.value;
      state.shown = PAGE;
      render();
      input.focus();
    });
  }
  function fillCoverage() {
    var rows = [
      ["pages", "Pages", "The home, About and Contact pages and their sections, plus the project and tool cards."],
      ["services", "Services", "The Services page, its service cards, and the service sections on the home page."],
      ["guides", "Guides", "Each FAQ answer, the Accessibility statement, and the How it works and You stay in charge sections."],
      ["reports", "Reports", "Dangerous Munitions Near Me and Buried Risk Reports."],
      ["zombielaws", "ZombieLaws", "ZombieLaws.org, the public record of state laws struck down in court."]
    ];
    coverage.innerHTML = rows.map(function (r) {
      return "<li><strong>" + r[1] + "</strong> (" + (counts[r[0]] || 0) + "): " + r[2] + "</li>";
    }).join("") + "<li><strong>Total</strong>: " + (counts.all || 0) + " records.</li>";
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    state.q = input.value.trim();
    state.shown = PAGE;
    render();
  });
  input.addEventListener("input", function () {
    state.q = input.value.trim();
    state.shown = PAGE;
    render();
  });
  clearBtn.addEventListener("click", function () {
    input.value = "";
    state.q = "";
    state.shown = PAGE;
    render();
    input.focus();
  });
  pills.forEach(function (b) {
    b.addEventListener("click", function () {
      state.ds = b.getAttribute("data-ds");
      state.shown = PAGE;
      render();
    });
  });
  more.addEventListener("click", function () {
    var before = state.shown;
    state.shown += PAGE;
    render();
    var items = list.querySelectorAll(".s-card h3 a");
    if (items[before]) items[before].focus();
  });
  window.addEventListener("popstate", function () {
    readUrl();
    state.shown = PAGE;
    render();
  });

  examples();
  readUrl();
  fetch("search/index.json").then(function (r) {
    if (!r.ok) throw new Error("HTTP " + r.status);
    return r.json();
  }).then(function (d) {
    counts = d.counts;
    records = d.records;
    records.forEach(function (r) {
      r._k = fold((r.k || "") + " " + (r.t || ""));
      r._t = fold(r.t || "");
    });
    loaded = true;
    fillCoverage();
    render();
  }).catch(function (e) {
    status.textContent = "The search index could not be loaded. The site can still be read from the menu above.";
    console.error(e);
  });
})();
