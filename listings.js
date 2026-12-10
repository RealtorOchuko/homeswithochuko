/* Live MLS listings on homeswithochuko.com
   Shows your IDX provider's listing widgets (search.sfbayhomesearch.com) anywhere a page has
   <div class="YLOPO_resultsWidget" data-search='{...}'></div>. The widget script loads only when
   a listings section is about to scroll into view, so pages stay fast. */
(function () {
  var boxes = document.querySelectorAll(".YLOPO_resultsWidget");
  if (!boxes.length) return;
  window.YLOPO_WIDGETS = window.YLOPO_WIDGETS || { domain: "search.sfbayhomesearch.com", openInNewTab: true };
  var loaded = false;
  function load() {
    if (loaded) return;
    loaded = true;
    var s = document.createElement("script");
    s.src = "https://search.sfbayhomesearch.com/build/js/widgets-1.0.0.js";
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
