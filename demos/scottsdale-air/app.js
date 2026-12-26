(() => {
  const tabs = Array.from(document.querySelectorAll('[role="tab"]'));
  const panels = {
    home: document.getElementById("panel-home"),
    book: document.getElementById("panel-book"),
    unit: document.getElementById("panel-unit"),
    plan: document.getElementById("panel-plan"),
  };
  const screens = document.querySelector(".screens");

  function showTab(name, focusPanel) {
    tabs.forEach((tab) => {
      const on = tab.dataset.tab === name;
      tab.setAttribute("aria-selected", on ? "true" : "false");
      tab.tabIndex = on ? 0 : -1;
    });
    Object.entries(panels).forEach(([key, panel]) => {
      panel.hidden = key !== name;
    });
    if (screens) screens.scrollTop = 0;
    if (focusPanel && panels[name]) panels[name].focus({ preventScroll: true });
  }

  tabs.forEach((tab, index) => {
    tab.addEventListener("click", () => showTab(tab.dataset.tab, false));
    tab.addEventListener("keydown", (event) => {
      const keys = { ArrowRight: 1, ArrowLeft: -1, Home: "home", End: "end" };
      if (!(event.key in keys)) return;
      event.preventDefault();
      let next = index;
      if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
      if (event.key === "ArrowLeft") next = (index - 1 + tabs.length) % tabs.length;
      if (event.key === "Home") next = 0;
      if (event.key === "End") next = tabs.length - 1;
      tabs[next].focus();
      showTab(tabs[next].dataset.tab, false);
    });
  });

  document.querySelectorAll("[data-goto]").forEach((btn) => {
    btn.addEventListener("click", () => {
      showTab(btn.dataset.goto, true);
      if (btn.dataset.issue === "tune") {
        const radio = document.querySelector('input[name="issue"][value="Seasonal Tune-Up"]');
        if (radio) radio.checked = true;
      }
    });
  });

  const FILTER_KEY = "azb-scottsdale-air-demo-filter";
  const pctEl = document.getElementById("filter-pct");
  const meter = document.getElementById("filter-meter");
  const bar = document.getElementById("filter-bar");
  const changed = document.getElementById("filter-changed");
  const status = document.getElementById("filter-status");
  const live = document.getElementById("filter-live");
  const heat = document.getElementById("heat-score");

  function renderFilter(state) {
    const pct = state.pct;
    pctEl.textContent = pct + "%";
    bar.style.width = pct + "%";
    meter.setAttribute("aria-valuenow", String(pct));
    meter.setAttribute("aria-valuetext", pct + " percent filter life remaining, sample data");
    meter.classList.toggle("is-fresh", pct >= 95);
    changed.textContent = state.changed;
    status.textContent = state.status;
    if (heat) heat.textContent = "On track";
  }

  function loadFilter() {
    try {
      const raw = localStorage.getItem(FILTER_KEY);
      if (raw) return JSON.parse(raw);
    } catch (err) {}
    return { pct: 68, changed: "Oct 18, 2026 · sample", status: "Replace soon · sample" };
  }

  let filterState = loadFilter();
  renderFilter(filterState);

  document.getElementById("filter-reset").addEventListener("click", () => {
    filterState = {
      pct: 100,
      changed: "Dec 26, 2026 · sample reset",
      status: "Fresh filter · sample",
    };
    try { localStorage.setItem(FILTER_KEY, JSON.stringify(filterState)); } catch (err) {}
    renderFilter(filterState);
    live.textContent = "Sample filter reset to 100%. Saved filter size is still 20×25×4 MERV 11. Nothing was sent anywhere.";
  });

  const form = document.getElementById("book-form");
  const error = document.getElementById("book-error");
  const confirm = document.getElementById("book-confirm");

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const issue = form.querySelector('input[name="issue"]:checked');
    const windowChoice = form.querySelector('input[name="window"]:checked');
    const name = document.getElementById("book-name").value.trim() || "Sample Homeowner — Scottsdale, AZ";
    if (!issue || !windowChoice) {
      error.hidden = false;
      error.textContent = !issue && !windowChoice
        ? "Choose a service and a preferred arrival window."
        : !issue
          ? "Choose a service."
          : "Choose a preferred arrival window.";
      return;
    }
    error.hidden = true;
    document.getElementById("confirm-issue").textContent = issue.value;
    document.getElementById("confirm-window").textContent = windowChoice.value;
    document.getElementById("confirm-name").textContent = name;
    form.hidden = true;
    confirm.hidden = false;
    confirm.focus();
  });

  document.getElementById("book-again").addEventListener("click", () => {
    confirm.hidden = true;
    form.hidden = false;
    form.reset();
    document.getElementById("book-name").value = "Sample Homeowner — Scottsdale, AZ";
    const first = form.querySelector('input[name="issue"]');
    if (first) first.focus();
  });

  const dialog = document.getElementById("emergency-dialog");
  const emergencyBtn = document.getElementById("emergency-btn");
  const emergencyClose = document.getElementById("emergency-close");
  let lastFocus = null;

  function openDialog() {
    lastFocus = document.activeElement;
    dialog.hidden = false;
    emergencyClose.focus();
  }
  function closeDialog() {
    dialog.hidden = true;
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  emergencyBtn.addEventListener("click", openDialog);
  emergencyClose.addEventListener("click", closeDialog);
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) closeDialog();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !dialog.hidden) closeDialog();
    if (event.key === "Tab" && !dialog.hidden) {
      event.preventDefault();
      emergencyClose.focus();
    }
  });

  document.getElementById("copy-referral").addEventListener("click", () => {
    document.getElementById("referral-status").textContent =
      "Referral preview only. Nothing was copied to a customer and nothing was sent.";
  });

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("sw.js").catch(() => {});
    });
  }
})();
