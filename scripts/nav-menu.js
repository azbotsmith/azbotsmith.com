/* Phone Menu (details/summary): mirror the open state in aria-expanded,
   and close the open menu on Escape, returning focus to the Menu button. */
(function () {
  "use strict";
  var menus = document.querySelectorAll("details.nav-mobile");
  Array.prototype.forEach.call(menus, function (menu) {
    var summary = menu.querySelector("summary");
    if (!summary) return;
    function sync() {
      summary.setAttribute("aria-expanded", menu.open ? "true" : "false");
    }
    sync();
    menu.addEventListener("toggle", sync);
    menu.addEventListener("keydown", function (event) {
      if (event.key !== "Escape" || !menu.open) return;
      event.preventDefault();
      menu.open = false;
      sync();
      summary.focus();
    });
  });
})();
