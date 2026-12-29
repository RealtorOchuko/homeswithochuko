/* Live MLS listings on homeswithochuko.com
   Shows your IDX provider's listing widgets anywhere a page has
   <div class="YLOPO_resultsWidget" data-search='{...}'></div>. The widget script loads only when
   a listings section is about to scroll into view, so pages stay fast. */
(function () {
  // Paused (Dec 2026) while Google Ads reviews the IDX site. Set to true to show listings again.
  var IDX_ENABLED = false;
  var IDX_DOMAIN = "";            // e.g. your IDX search domain, when re-enabling
  var boxes = document.querySelectorAll(".YLOPO_resultsWidget");
  if (!boxes.length) return;
  if (!IDX_ENABLED || !IDX_DOMAIN) {
    boxes.forEach(function (b) { var sec = b.closest("section"); (sec || b).style.display = "none"; });
    return;
  }
  window.YLOPO_WIDGETS = window.YLOPO_WIDGETS || { domain: IDX_DOMAIN, openInNewTab: true };
  var loaded = false;
  function load() {
    if (loaded) return;
    loaded = true;
    var s = document.createElement("script");
    s.src = "https://" + IDX_DOMAIN + "/build/js/widgets-1.0.0.js";
    s.defer = true;
    document.head.appendChild(s);
  }
  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) { load(); io.disconnect(); } });
    }, { rootMargin: "800px 0px" });
    boxes.forEach(function (b) { io.observe(b); });
  } else {
    load();
  }
  // Fallback: load anyway a few seconds after the page finishes loading
  window.addEventListener("load", function () { setTimeout(load, 3000); });
})();
