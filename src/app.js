/* AnimeKu - JavaScript klien (vanilla, tanpa dependency) */
(function () {
  "use strict";
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const thumb = (id) => "https://i.ytimg.com/vi/" + id + "/hqdefault.jpg";
  // Poster utama dari MyAnimeList (posterUrl), fallback thumbnail YouTube.
  const posterSrc = (a) => a.posterUrl || a.poster || thumb(a.youtubeId);
  const posterImg = (a, cls) => '<img' + (cls ? ' class="' + cls + '"' : "") + ' loading="lazy" src="' + esc(posterSrc(a)) +
    '" alt="' + esc(a.title) + '" onerror="this.onerror=null;this.src=\'' + (a.fallback || thumb(a.youtubeId)) + '\'">';
  const pad2 = (n) => String(n).padStart(2, "0");
  // Ikon inline orisinal (duplikat kecil helper build.mjs, ukuran via CSS .icon)
  const ICON_PATHS = {
    star: '<path d="m12 3 2.7 5.6 6.1.8-4.5 4.3 1.1 6.1L12 16.9l-5.4 2.9 1.1-6.1L3.2 9.4l6.1-.8z" fill="currentColor" stroke="none"/>',
    sort: '<path d="M7 4v13"/><path d="m4 14 3 3 3-3"/><path d="M17 20V7"/><path d="m14 10 3-3 3 3"/>',
    check: '<path d="m4 12.5 5 5L20 6.5"/>'
  };
  const icon = (name) => '<svg class="icon icon-' + name + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + (ICON_PATHS[name] || "") + "</svg>";

  const epUrl = (a, n) => "/" + a.slug + "-" + pad2(n) + "-subtitle-indonesia/";
  const readJSON = (id) => { const el = document.getElementById(id); try { return el ? JSON.parse(el.textContent) : null; } catch (e) { return null; } };

  /* ---------- Tema terang/gelap ---------- */
  const themeBtn = $("#theme-toggle");
  if (themeBtn) themeBtn.addEventListener("click", () => {
    const next = document.documentElement.getAttribute("data-theme") === "light" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", next);
    try { localStorage.setItem("animeku-theme", next); } catch (e) {}
  });

  /* ---------- Hamburger & dropdown More ---------- */
  const burger = $("#hamburger"), drawer = $("#mobile-drawer");
  if (burger && drawer) burger.addEventListener("click", () => drawer.classList.toggle("open"));
  const moreBtn = $("#more-btn"), moreMenu = $("#more-menu");
  if (moreBtn && moreMenu) {
    moreBtn.addEventListener("click", (e) => { e.stopPropagation(); moreMenu.classList.toggle("open"); });
    document.addEventListener("click", () => moreMenu.classList.remove("open"));
  }

  /* ---------- Back to top ---------- */
  const backTop = $("#back-top");
  if (backTop) {
    window.addEventListener("scroll", () => backTop.classList.toggle("show", window.scrollY > 500), { passive: true });
    backTop.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
  }

  /* ---------- Hero carousel ---------- */
  const slides = $$(".hero-slide"), dotsWrap = $("#hero-dots");
  if (slides.length) {
    let cur = 0, timer = null;
    const dots = slides.map((_, i) => {
      const b = document.createElement("button");
      b.setAttribute("aria-label", "Slide " + (i + 1));
      b.addEventListener("click", () => { go(i); restart(); });
      if (dotsWrap) dotsWrap.appendChild(b);
      return b;
    });
    function go(i) {
      cur = (i + slides.length) % slides.length;
      slides.forEach((s, j) => s.classList.toggle("active", j === cur));
      dots.forEach((d, j) => d.classList.toggle("active", j === cur));
    }
    function restart() { clearInterval(timer); timer = setInterval(() => go(cur + 1), 6000); }
    const prev = $("#hero-prev"), next = $("#hero-next");
    if (prev) prev.addEventListener("click", () => { go(cur - 1); restart(); });
    if (next) next.addEventListener("click", () => { go(cur + 1); restart(); });
    go(0); restart();
  }

  /* ---------- Rail scroll ---------- */
  $$("[data-rail-next]").forEach((btn) => btn.addEventListener("click", () => {
    const rail = document.getElementById(btn.getAttribute("data-rail-next"));
    if (rail) rail.scrollBy({ left: 540, behavior: "smooth" });
  }));

  /* ---------- Kartu (dipakai grid dinamis) ---------- */
  function updateCard(u) {
    return '<article class="card"><a href="' + epUrl(u, u.ep) + '"><div class="card-poster">' +
      posterImg(u) +
      '<span class="badge badge-type">' + esc(u.type) + '</span>' +
      '<span class="badge badge-ep">Ep ' + u.ep + '</span>' +
      '<span class="badge badge-sub">Sub</span></div>' +
      '<h3 class="card-title center">' + esc(u.title) + " Episode " + u.ep + "</h3></a></article>";
  }
  function catalogCard(a) {
    return '<article class="card"><a href="/anime/' + a.slug + '/"><div class="card-poster">' +
      posterImg(a) +
      '<span class="badge badge-status">' + esc(a.status) + '</span>' +
      '<span class="badge badge-type">' + esc(a.type) + '</span>' +
      '<span class="badge badge-type-dark">' + esc(a.type) + '</span>' +
      '<span class="badge badge-score">' + icon("star") + Number(a.rating).toFixed(2) + '</span></div>' +
      '<h3 class="card-title">' + esc(a.title) + '</h3><p class="card-year">' + a.year + "</p></a></article>";
  }

  /* ---------- Pagination generik ---------- */
  function paginate(opts) {
    const { grid, items, perPage, render, infoEl, nextEl, prevEl, emptyText } = opts;
    let page = 1;
    const pageCount = () => Math.max(1, Math.ceil(items.length / perPage));
    function draw() {
      const pages = pageCount();
      if (page > pages) page = pages;
      const slice = items.slice((page - 1) * perPage, page * perPage);
      grid.innerHTML = slice.length ? slice.map(render).join("") : '<div class="empty-state" style="grid-column:1/-1">' + esc(emptyText || "Tidak ada anime yang ditemukan.") + "</div>";
      if (infoEl) infoEl.textContent = page + " / " + pages;
      if (nextEl) nextEl.classList.toggle("disabled", page >= pages);
      if (prevEl) prevEl.classList.toggle("disabled", page <= 1);
    }
    if (nextEl) nextEl.addEventListener("click", (e) => { e.preventDefault(); if (page < pageCount()) { page++; draw(); } });
    if (prevEl) prevEl.addEventListener("click", (e) => { e.preventDefault(); if (page > 1) { page--; draw(); } });
    draw();
    return { reset(newItems) { items.length = 0; Array.prototype.push.apply(items, newItems); page = 1; draw(); } };
  }

  /* ---------- Homepage: Update Terbaru ---------- */
  const updates = readJSON("updates-data");
  const updGrid = $("#updates-grid");
  if (updates && updGrid) paginate({ grid: updGrid, items: updates.slice(), perPage: 15, render: updateCard, infoEl: $("#updates-info"), nextEl: $("#updates-next"), prevEl: $("#updates-prev") });


  /* ---------- Pencarian: matcher bersama (live search & halaman /search/) ---------- */
  const normText = (s) => String(s == null ? "" : s).toLowerCase()
    .normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9']+/g, " ").replace(/\s+/g, " ").trim();
  // Ranking berjenjang, prioritas judul yang tampil: judul diawali query,
  // kata di judul diawali query, judul mengandung query, alias diawali
  // query, alias mengandung query, terakhir genre/channel. Di dalam satu
  // tingkat urut abjad judul biar hasilnya bisa ditebak.
  function searchRank(a, q) {
    const title = normText(a.title);
    const aliases = (a.aliases || []).map(normText);
    if (title.startsWith(q)) return 0;
    if (title.split(" ").some((w) => w.startsWith(q))) return 1;
    if (title.includes(q)) return 2;
    if (aliases.some((x) => x.startsWith(q))) return 3;
    if (aliases.some((x) => x.includes(q))) return 4;
    const words = q.split(" ");
    if (words.length > 1 && words.every((w) => title.includes(w))) return 2;
    if (words.length > 1 && words.every((w) => aliases.join(" ").includes(w))) return 4;
    if ((a.genres || []).some((g) => normText(g).includes(q))) return 5;
    if (normText(a.channel).includes(q)) return 6;
    return -1;
  }
  // Cocokkan judul default MAL + semua alias (Inggris/Jepang/Indonesia) + genre + channel.
  function matchAnime(items, query) {
    const q = normText(query);
    if (!q) return [];
    return items.map((a) => ({ a, rank: searchRank(a, q) }))
      .filter((x) => x.rank >= 0)
      .sort((x, y) => x.rank - y.rank || x.a.title.localeCompare(y.a.title))
      .map((x) => x.a);
  }

  /* ---------- Live search di header ---------- */
  const liveInput = $("#live-search-input"), liveBox = $("#live-search");
  if (liveInput && liveBox) {
    let indexPromise = null, results = [], activeIdx = -1, debounce = null;
    const loadIndex = () => {
      if (!indexPromise)
        indexPromise = fetch("/assets/search-index.json").then((r) => r.json()).catch(() => []);
      return indexPromise;
    };
    const closeBox = () => { liveBox.hidden = true; activeIdx = -1; };
    function renderBox(q, state) {
      if (state === "loading") {
        liveBox.innerHTML = '<div class="live-empty">Mencari…</div>';
      } else if (!results.length) {
        liveBox.innerHTML = '<div class="live-empty">Anime tidak ditemukan</div>';
      } else {
        liveBox.innerHTML = results.map((a, i) =>
          '<a class="live-item' + (i === activeIdx ? " active" : "") + '" href="/anime/' + a.slug + '/">' +
          posterImg(a, "live-thumb") +
          '<span class="live-info"><span class="live-title">' + esc(a.title) + "</span>" +
          '<span class="live-meta">' + esc(a.type) + " · " + a.year + " · " + esc(a.status) +
          ' · <span class="star">' + icon("star") + Number(a.rating).toFixed(2) + "</span></span>" +
          '<span class="live-genres">' + esc((a.genres || []).join(", ")) + "</span></span></a>").join("") +
          '<a class="live-footer" href="/search/?s=' + encodeURIComponent(q) + '">Lihat semua hasil untuk “' + esc(q) + "”</a>";
      }
      liveBox.hidden = false;
    }
    async function runLive() {
      const q = liveInput.value.trim();
      if (q.length < 1) { closeBox(); return; }
      renderBox(q, "loading");
      const index = await loadIndex();
      if (liveInput.value.trim() !== q) return; // query sudah berubah
      results = matchAnime(index, q).slice(0, 8);
      activeIdx = -1;
      renderBox(q);
    }
    liveInput.addEventListener("focus", () => { loadIndex(); if (liveInput.value.trim()) runLive(); });
    liveInput.addEventListener("input", () => { clearTimeout(debounce); debounce = setTimeout(runLive, 120); });
    liveInput.addEventListener("keydown", (e) => {
      if (e.key === "Escape") { closeBox(); return; }
      if (liveBox.hidden || !results.length) return;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        activeIdx = e.key === "ArrowDown"
          ? Math.min(activeIdx + 1, results.length - 1)
          : Math.max(activeIdx - 1, -1);
        renderBox(liveInput.value.trim());
      } else if (e.key === "Enter" && activeIdx >= 0) {
        e.preventDefault();
        location.href = "/anime/" + results[activeIdx].slug + "/";
      }
    });
    document.addEventListener("click", (e) => {
      if (!liveBox.contains(e.target) && e.target !== liveInput) closeBox();
    });
  }

  /* ---------- Katalog /anime/ dengan filter ---------- */
  const catalog = readJSON("catalog-data");
  const catGrid = $("#catalog-grid");
  if (catalog && catGrid) {
    const params = new URLSearchParams(location.search);
    const fields = { genre: $("#f-genre"), studio: $("#f-studio"), season: $("#f-season"), status: $("#f-status"), type: $("#f-type"), subtitle: $("#f-subtitle"), order: $("#f-order") };
    const titleEl = $("#catalog-title"), countEl = $("#catalog-count");
    let presetTitle = null, batchOnly = false, liveAction = false, donghua = false;

    if (params.get("status") === "ongoing") { fields.status.value = "Ongoing"; presetTitle = "Anime Ongoing"; }
    if (params.get("status") === "completed") { fields.status.value = "Completed"; presetTitle = "Anime Completed"; }
    if (params.get("type") === "movie") { fields.type.value = "Movie"; presetTitle = "Anime Movie"; }
    if (params.get("batch") === "1") { batchOnly = true; presetTitle = "Batch Anime"; }
    if (params.get("order") === "update") fields.order.value = "update";
    if (params.get("order") === "rating") fields.order.value = "rating";
    if (params.get("season")) { fields.season.value = params.get("season"); presetTitle = "Anime " + params.get("season").replace("-", " "); }
    if (params.get("genre")) fields.genre.value = params.get("genre");
    if (params.get("kategori") === "live-action") { liveAction = true; presetTitle = "Live Action"; }
    if (params.get("kategori") === "donghua") { donghua = true; presetTitle = "Donghua"; }
    if (presetTitle && titleEl) titleEl.textContent = presetTitle;

    const pager = paginate({ grid: catGrid, items: [], perPage: 24, render: catalogCard, infoEl: $("#catalog-info"), nextEl: $("#catalog-next"), prevEl: $("#catalog-prev"), emptyText: "Tidak ada anime yang cocok dengan filter ini." });

    function apply() {
      let list = catalog.filter((a) => {
        if (liveAction || donghua) return false;
        if (batchOnly && a.status !== "Completed") return false;
        if (fields.genre.value && !a.genres.includes(fields.genre.value)) return false;
        if (fields.studio.value && a.studio !== fields.studio.value) return false;
        if (fields.season.value && (a.season + "-" + a.year) !== fields.season.value) return false;
        if (fields.status.value && a.status !== fields.status.value) return false;
        if (fields.type.value && a.type !== fields.type.value) return false;
        if (fields.subtitle.value && a.subtitle !== fields.subtitle.value) return false;
        return true;
      });
      const order = fields.order.value;
      if (order === "update") list.sort((x, y) => y.updated.localeCompare(x.updated));
      else if (order === "rating") list.sort((x, y) => y.rating - x.rating);
      else if (order === "year-desc") list.sort((x, y) => y.year - x.year);
      else if (order === "year-asc") list.sort((x, y) => x.year - y.year);
      else list.sort((x, y) => x.title.localeCompare(y.title));
      if (countEl) countEl.textContent = list.length + " anime ditemukan";
      pager.reset(list);
    }
    Object.values(fields).forEach((f) => f && f.addEventListener("change", apply));
    const resetBtn = $("#reset-filter");
    if (resetBtn) resetBtn.addEventListener("click", () => {
      Object.values(fields).forEach((f) => { if (f) f.selectedIndex = 0; });
      batchOnly = liveAction = donghua = false;
      if (titleEl) titleEl.textContent = "Daftar Anime";
      apply();
    });
    apply();
  }

  /* ---------- Grid genre & pencarian ---------- */
  const genreData = readJSON("genre-data");
  const genreGrid = $("#genre-grid");
  if (genreData && genreGrid) paginate({ grid: genreGrid, items: genreData.slice(), perPage: 24, render: catalogCard, infoEl: $("#genre-info"), nextEl: $("#genre-next"), prevEl: $("#genre-prev") });

  const searchData = readJSON("search-data");
  const searchGrid = $("#search-grid");
  if (searchData && searchGrid) {
    const input = $("#search-input");
    const h = $("#search-title"), c = $("#search-count");
    const pager = paginate({ grid: searchGrid, items: [], perPage: 24, render: catalogCard, infoEl: $("#search-info"), nextEl: $("#search-next"), prevEl: $("#search-prev"), emptyText: "Anime tidak ditemukan. Coba kata kunci lain." });
    function applySearch(q, pushUrl) {
      q = (q || "").trim();
      const results = q ? matchAnime(searchData, q) : [];
      if (h) h.textContent = q ? 'Hasil pencarian untuk "' + q + '"' : "Pencarian Anime";
      if (c) c.textContent = q ? results.length + " anime ditemukan" : "Ketik judul anime yang ingin kamu cari.";
      pager.reset(results);
      if (pushUrl) {
        const url = q ? "/search/?s=" + encodeURIComponent(q) : "/search/";
        try { history.replaceState(null, "", url); } catch (e) {}
      }
    }
    const initialQ = (new URLSearchParams(location.search).get("s") || "").trim();
    if (input) {
      input.value = initialQ;
      let timer = null;
      input.addEventListener("input", () => {
        clearTimeout(timer);
        timer = setTimeout(() => applySearch(input.value, true), 120);
      });
      const form = input.closest("form");
      if (form) form.addEventListener("submit", (e) => { e.preventDefault(); applySearch(input.value, true); });
    }
    applySearch(initialQ, false);
  }

  /* ---------- Sidebar trending tabs ---------- */
  const sidebarData = readJSON("sidebar-data");
  const trendList = $("#trend-list");
  if (sidebarData && trendList) {
    const modes = {
      weekly: (a, b) => b.updated.localeCompare(a.updated) || b.rating - a.rating,
      monthly: (a, b) => b.rating - a.rating,
      all: (a, b) => b.year - a.year || b.rating - a.rating
    };
    function drawTrend(mode) {
      const list = sidebarData.slice().sort(modes[mode] || modes.weekly).slice(0, 10);
      trendList.innerHTML = list.map((a, i) =>
        '<div class="trend-row"><span class="trend-rank">' + (i + 1) + '</span>' +
        '<a href="/anime/' + a.slug + '/">' + posterImg(a, "trend-thumb") + "</a>" +
        '<div class="trend-info"><a class="trend-title" href="/anime/' + a.slug + '/">' + esc(a.title) + '</a>' +
        '<div class="trend-genres">Genres: ' + esc(a.genres.join(", ")) + '</div>' +
        '<span class="star">' + icon("star") + Number(a.rating).toFixed(2) + "</span></div></div>").join("");
    }
    $$(".tabs button[data-trend]").forEach((btn) => btn.addEventListener("click", () => {
      $$(".tabs button[data-trend]").forEach((b) => b.classList.toggle("active", b === btn));
      drawTrend(btn.getAttribute("data-trend"));
    }));
    drawTrend("weekly");
  }

  /* ---------- Bookmark (localStorage) ---------- */
  const bmBtn = $("[data-bookmark]");
  if (bmBtn) {
    const slug = bmBtn.getAttribute("data-bookmark");
    const read = () => { try { return JSON.parse(localStorage.getItem("animeku-bookmarks") || "[]"); } catch (e) { return []; } };
    const paint = () => {
      const on = read().includes(slug);
      bmBtn.classList.toggle("bookmarked", on);
      bmBtn.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="' + (on ? "currentColor" : "none") + '" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h12v18l-6-4-6 4z"/></svg> ' + (on ? "Tersimpan" : "Bookmark");
    };
    bmBtn.addEventListener("click", () => {
      let list = read();
      list = list.includes(slug) ? list.filter((s) => s !== slug) : list.concat(slug);
      try { localStorage.setItem("animeku-bookmarks", JSON.stringify(list)); } catch (e) {}
      paint();
    });
    paint();
  }
  const shareBtn = $("[data-share]");
  if (shareBtn) shareBtn.addEventListener("click", async () => {
    const data = { title: document.title, url: location.href };
    try { if (navigator.share) await navigator.share(data); else { await navigator.clipboard.writeText(location.href); shareBtn.innerHTML = icon("check") + "Link Tersalin"; } } catch (e) {}
  });

  /* ---------- Sortir daftar episode ---------- */
  const epData = readJSON("episodes-data");
  const epList = $("#episode-list");
  if (epData && epList) {
    let desc = true;
    const sortBtn = $("#episode-sort");
    const fmtDate = (d) => new Date(d + "T00:00:00").toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
    function drawEps() {
      const eps = epData.episodes.slice().sort((a, b) => desc ? b.number - a.number : a.number - b.number);
      epList.innerHTML = eps.map((e) => {
        const active = epData.current === e.number;
        return '<li><a class="episode-row' + (active ? " active" : "") + '" href="' + epUrl(epData, e.number) + '">' +
          '<span class="ep-num">' + pad2(e.number) + "</span><span>Episode " + e.number +
          (active ? ' <span class="now-playing">· Sedang diputar</span>' : "") + '</span>' +
          '<span class="ep-date">' + fmtDate(e.date) + "</span></a></li>";
      }).join("");
      if (sortBtn) sortBtn.innerHTML = icon("sort") + (desc ? "Terbaru dulu" : "Terlama dulu");
    }
    if (sortBtn) sortBtn.addEventListener("click", () => { desc = !desc; drawEps(); });
    drawEps();
  }

  /* ---------- Player YouTube (muat saat diklik) ---------- */
  const player = $("#player");
  if (player) {
    const playBtn = $("#play-btn");
    if (playBtn) playBtn.addEventListener("click", () => {
      const id = player.getAttribute("data-youtube-id");
      player.innerHTML = '<iframe src="https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1&rel=0" title="Player YouTube" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>';
    });
  }

  /* ---------- Jadwal: tandai hari ini ---------- */
  const days = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
  const today = days[new Date().getDay()];
  $$("[data-day-chip]").forEach((chip) => {
    if (chip.getAttribute("data-day-chip") === today) chip.classList.add("today");
  });
})();
