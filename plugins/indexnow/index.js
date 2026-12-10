/*
  IndexNow for homeswithochuko.com
  ------------------------------
  Runs automatically after each successful Netlify deploy (see netlify.toml).
  Tells Bing and other IndexNow search engines which pages are new or changed:
    - site pages (.html) edited in this deploy
    - blog posts dated in the last 3 days, plus the homepage and /blog/
  If the submission fails, the site is still deployed normally.
*/
const fs = require("fs");
const path = require("path");

const SITE = "https://homeswithochuko.com";
const HOST = "homeswithochuko.com";
const KEY = "f906edb216804364f9852d1be823ef02"; // must match the .txt key file at the site root

module.exports = {
  async onSuccess({ constants, utils }) {
    if (process.env.CONTEXT !== "production") {
      console.log("IndexNow: skipped (not a production deploy)");
      return;
    }
    const urls = new Set();

    // 1. Site pages changed in this deploy
    let changed = [];
    try { changed = [...(utils.git.modifiedFiles || []), ...(utils.git.createdFiles || [])]; } catch (e) { changed = []; }
    for (const f of changed) {
      if (/^index( \(\d+\))?\.html$/i.test(f)) { if (f !== "index.html") urls.add(SITE + "/"); continue; }
      if (/^[^/]+\.html$/i.test(f)) urls.add(SITE + "/" + f);
      if (/^content\/blog\/.+\.md$/i.test(f)) { urls.add(SITE + "/blog/"); urls.add(SITE + "/"); }
    }

    // 2. Blog posts dated in the last 3 days (covers new and scheduled posts)
    try {
      const sitemap = fs.readFileSync(path.join(constants.PUBLISH_DIR, "sitemap.xml"), "utf8");
      const cutoff = Date.now() - 3 * 864e5;
      for (const m of sitemap.matchAll(/<loc>([^<]+\/blog\/[^<]+\.html)<\/loc><lastmod>([^<]+)<\/lastmod>/g)) {
        if (Date.parse(m[2]) >= cutoff) { urls.add(m[1]); urls.add(SITE + "/blog/"); urls.add(SITE + "/"); }
      }
    } catch (e) { /* no sitemap: skip */ }

    if (!urls.size) { console.log("IndexNow: nothing new to submit"); return; }
    try {
      const res = await fetch("https://api.indexnow.org/indexnow", {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify({ host: HOST, key: KEY, keyLocation: SITE + "/" + KEY + ".txt", urlList: [...urls] })
      });
      console.log("IndexNow: submitted " + urls.size + " URL(s), status " + res.status + ": " + [...urls].join(", "));
    } catch (e) {
      console.log("IndexNow: submission failed, site still deployed (" + e.message + ")");
    }
  }
};
