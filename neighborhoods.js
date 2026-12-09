/* Neighborhood pages: show the YouTube tour once a video ID is added to data-youtube */
(function () {
  document.querySelectorAll(".n-video[data-youtube]").forEach(function (box) {
    var id = (box.getAttribute("data-youtube") || "").trim();
    if (!/^[\w-]{6,20}$/.test(id)) return;
    var f = document.createElement("iframe");
    f.src = "https://www.youtube-nocookie.com/embed/" + id + "?rel=0";
    f.title = box.getAttribute("data-title") || "Neighborhood video tour";
    f.loading = "lazy";
    f.allow = "accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen";
    f.allowFullscreen = true;
    box.innerHTML = "";
    box.appendChild(f);
  });
})();
