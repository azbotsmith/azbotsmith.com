(() => {
  const tabs = Array.from(document.querySelectorAll('[role="tab"]'));
  const panels = {
    home: document.getElementById("panel-home"),
    book: document.getElementById("panel-book"),
    remind: document.getElementById("panel-remind"),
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
      const value = btn.dataset.issue;
      if (value) {
        const radio = document.querySelector('input[name="issue"][value="' + value + '"]');
        if (radio) radio.checked = true;
      }
    });
  });

  const REMINDER_KEY = "azb-mesa-pet-grooming-sample-groom";
  const pctEl = document.getElementById("filter-pct");
  const meter = document.getElementById("filter-meter");
  const bar = document.getElementById("filter-bar");
  const changed = document.getElementById("filter-changed");
  const status = document.getElementById("filter-status");
  const live = document.getElementById("filter-live");

  function renderReminder(state) {
    const pct = state.pct;
    pctEl.textContent = pct + "%";
    bar.style.width = pct + "%";
    meter.setAttribute("aria-valuenow", String(pct));
    meter.setAttribute("aria-valuetext", pct + " percent of the 6-week grooming cycle elapsed, sample data");
    meter.classList.toggle("is-fresh", pct <= 8);
    changed.textContent = state.changed;
    status.textContent = state.status;
  }

  function loadReminder() {
    try {
      const raw = localStorage.getItem(REMINDER_KEY);
      if (raw) return JSON.parse(raw);
    } catch (err) {}
    return { pct: 83, changed: "Nov 21, 2026 · sample", status: "Jan 2, 2027 · sample" };
  }

  let reminderState = loadReminder();
  renderReminder(reminderState);

  document.getElementById("filter-reset").addEventListener("click", () => {
    reminderState = {
      pct: 0,
      changed: "Dec 26, 2026 · sample reset",
      status: "Feb 6, 2027 · 6 weeks later",
    };
    try { localStorage.setItem(REMINDER_KEY, JSON.stringify(reminderState)); } catch (err) {}
    renderReminder(reminderState);
    live.textContent = "Sample reminder restarted. Next 6-week reminder is Feb 6, 2027. Nothing was sent anywhere.";
  });

  const form = document.getElementById("book-form");
  const error = document.getElementById("book-error");
  const confirm = document.getElementById("book-confirm");

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const issue = form.querySelector('input[name="issue"]:checked');
    const windowChoice = form.querySelector('input[name="window"]:checked');
    const name = document.getElementById("book-name").value.trim() || "Sample dog owner — Mesa, AZ";
    if (!issue || !windowChoice) {
      error.hidden = false;
      error.textContent = !issue && !windowChoice
        ? "Choose a service and a preferred morning window."
        : !issue
          ? "Choose a service."
          : "Choose a preferred morning window.";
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
    document.getElementById("book-name").value = "Sample dog owner — Mesa, AZ";
    const first = form.querySelector('input[name="issue"]');
    if (first) first.focus();
  });

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("sw.js").catch(() => {});
    });
  }
})();
