// AnimeKu - generator situs statis (Node.js murni, tanpa dependency).
// Jalankan: npm run build  ->  hasil di folder dist/ (siap Cloudflare Pages).
// Untuk menambah anime/episode cukup edit data/anime.json lalu build ulang.
import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const dist = join(root, "dist");
const data = JSON.parse(readFileSync(join(root, "data/anime.json"), "utf8"));
const SITE = data.site;
const ANIME = data.anime;

/* ---------------- util ---------------- */
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const pad2 = (n) => String(n).padStart(2, "0");
const thumb = (id) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
const genreSlug = (g) => g.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const epUrl = (a, n) => `/${a.slug}-${pad2(n)}-subtitle-indonesia/`;
const detailUrl = (a) => `/anime/${a.slug}/`;
const latestEp = (a) => a.episodes.reduce((m, e) => (e.number > m.number ? e : m), a.episodes[0]);
const firstEp = (a) => a.episodes.reduce((m, e) => (e.number < m.number ? e : m), a.episodes[0]);
const posterId = (a) => latestEp(a).youtubeId;
// Poster utama dari MyAnimeList (posterUrl hasil `npm run sync:mal`),
// fallback thumbnail YouTube episode terbaru bila belum tersinkron / gagal dimuat.
const posterOf = (a) => a.posterUrl || thumb(posterId(a));
const posterImg = (a, cls = "") =>
  `<img${cls ? ` class="${cls}"` : ""} loading="lazy" src="${esc(posterOf(a))}" alt="${esc(a.title)}" onerror="this.onerror=null;this.src='${thumb(posterId(a))}'">`;
const aliasesOf = (a) => [...new Set([a.titleEnglish, a.titleJapanese, a.titleId, a.altTitle].filter(Boolean))]
  .filter((t) => t !== a.title);
const fmtDate = (d) => new Date(d + "T00:00:00").toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
const jsonScript = (id, obj) => `<script type="application/json" id="${id}">${JSON.stringify(obj).replace(/</g, "\\u003c")}</script>`;

const urls = [];
function writePage(urlPath, html) {
  const file = urlPath === "/" ? join(dist, "index.html")
    : urlPath.endsWith(".html") ? join(dist, urlPath.slice(1))
    : join(dist, urlPath.slice(1), "index.html");
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, html);
  urls.push(urlPath);
}

/* ---------------- data turunan ---------------- */
const catalogData = ANIME.map((a) => ({
  slug: a.slug, title: a.title, altTitle: a.altTitle, type: a.type, status: a.status,
  year: a.year, season: a.season, studio: a.studio, genres: a.genres, rating: a.rating,
  channel: a.channel, subtitle: "Indonesia", youtubeId: posterId(a),
  posterUrl: a.posterUrl || null, aliases: aliasesOf(a),
  latestEp: latestEp(a).number, updated: latestEp(a).date
}));
const updates = ANIME.flatMap((a) => a.episodes.map((e) => ({
  slug: a.slug, title: a.title, type: a.type, ep: e.number, youtubeId: e.youtubeId, date: e.date,
  posterUrl: a.posterUrl || null
}))).sort((x, y) => y.date.localeCompare(x.date));
const allGenres = [...new Set(ANIME.flatMap((a) => a.genres))].sort();
const genreCount = (g) => ANIME.filter((a) => a.genres.includes(g)).length;
const popularGenres = allGenres.slice().sort((x, y) => genreCount(y) - genreCount(x)).slice(0, 12);
const trending = ANIME.slice().sort((x, y) => y.rating - x.rating);
const ongoing = ANIME.filter((a) => a.status === "Ongoing");
const heroList = ongoing.slice().sort((x, y) => y.rating - x.rating).slice(0, 5);

/* ---------------- komponen ---------------- */
function logo() {
  return `<a class="logo" href="/">ANIME<span class="ku">KU</span><small>${esc(SITE.tagline)}</small></a>`;
}
const NAV = [
  ["Home", "/", "home"], ["Anime List", "/anime/", "list"], ["Fall 2026", "/anime/?season=Fall-2026", "fall"],
  ["Jadwal Rilis", "/jadwal-rilis-anime/", "jadwal"], ["Ongoing", "/anime/?status=ongoing", "ongoing"],
  ["Completed", "/anime/?status=completed", "completed"], ["Batch", "/anime/?batch=1", "batch"],
  ["Movies", "/anime/?type=movie", "movies"], ["Live Action", "/anime/?kategori=live-action", "live"],
  ["Donghua", "/anime/?kategori=donghua", "donghua"]
];

// Ikon SVG stroke (pengganti emoji/glyph header)
const svgIcon=(paths,size=18)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
const ICON={
 bookmark:svgIcon('<path d="M6 3h12v18l-6-4-6 4z"/>'),
 mail:svgIcon('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>'),
 moon:svgIcon('<path d="M21 12.8A9 9 0 1 1 11.2 3 7 7 0 0 0 21 12.8z"/>'),
 menu:svgIcon('<path d="M4 6h16M4 12h16M4 18h16"/>'),
 search:svgIcon('<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',16),
 play:svgIcon('<path d="M7 4.5v15l13-7.5z" fill="currentColor" stroke="none"/>',16),
};

// Ikon inline orisinal (stroke konsisten, ukuran diatur CSS .icon)
const ICON_PATHS = {
  "chevron-down": '<path d="m6 9 6 6 6-6"/>',
  "chevron-left": '<path d="m15 6-6 6 6 6"/>',
  "chevron-right": '<path d="m9 6 6 6-6 6"/>',
  "arrow-left": '<path d="M19 12H5"/><path d="m11 18-6-6 6-6"/>',
  "arrow-right": '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>',
  "arrow-up": '<path d="M12 19V5"/><path d="m6 11 6-6 6 6"/>',
  "arrow-up-right": '<path d="M7 17 17 7"/><path d="M8 7h9v9"/>',
  sort: '<path d="M7 4v13"/><path d="m4 14 3 3 3-3"/><path d="M17 20V7"/><path d="m14 10 3-3 3 3"/>',
  check: '<path d="m4 12.5 5 5L20 6.5"/>',
  star: '<path d="m12 3 2.7 5.6 6.1.8-4.5 4.3 1.1 6.1L12 16.9l-5.4 2.9 1.1-6.1L3.2 9.4l6.1-.8z" fill="currentColor" stroke="none"/>'
};
const icon = (name) => `<svg class="icon icon-${name}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICON_PATHS[name] || ""}</svg>`;
const crumbSep = `<span class="sep" aria-hidden="true">${icon("chevron-right")}</span>`;

function header(active) {
  const links = NAV.map(([label, href, key]) => `<li><a href="${href}"${key === active ? ' class="active"' : ""}>${label}</a></li>`).join("");
  const moreLinks = popularGenres.slice(0, 8).map((g) => `<a href="/genre/${genreSlug(g)}/">Genre ${esc(g)}</a>`).join("")
    + `<a href="/genre/">Semua Genre</a><a href="/tentang/">Tentang</a><a href="/dmca/">DMCA</a><a href="/privacy-policy/">Privacy Policy</a><a href="/terms/">Terms</a>`;
  const drawer = NAV.map(([label, href]) => `<a href="${href}">${label}</a>`).join("");
  return `<header class="topbar"><div class="container topbar-in">
    ${logo()}
    <div class="topbar-right">
      <a class="icon-btn hide-mobile" href="/anime/?order=update" title="Watchlist / update terbaru" aria-label="Watchlist">${ICON.bookmark}</a>
      <div class="search-wrap">
        <form class="search-form" action="/search/" method="get" role="search">
          <span class="s-icon">${ICON.search}</span><input type="search" name="s" id="live-search-input" placeholder="Cari anime..." aria-label="Cari anime" autocomplete="off">
        </form>
        <div class="live-search" id="live-search" hidden></div>
      </div>
      <a class="icon-btn hide-mobile" href="mailto:halo@example.com" title="Email" aria-label="Email">${ICON.mail}</a>
      <button class="icon-btn" id="theme-toggle" title="Ganti tema" aria-label="Ganti tema">${ICON.moon}</button>
      <button class="icon-btn hamburger" id="hamburger" aria-label="Menu">${ICON.menu}</button>
    </div>
  </div></header>
  <nav class="green-nav"><div class="container"><ul>${links}
    <li><button class="more-btn" id="more-btn">More ${icon("chevron-down")}</button><div class="more-menu" id="more-menu">${moreLinks}</div></li>
  </ul></div></nav>
  <div class="mobile-drawer" id="mobile-drawer">${drawer}</div>`;
}

const COMMENTS = [
  ["Raka", "2 jam lalu", "Episode kali ini pacing-nya enak banget, nggak kerasa 24 menit.", "#22B14C"],
  ["Sinta", "5 jam lalu", "Subtitle-nya rapi, terima kasih sudah dikurasi dari channel resmi.", "#1D9BF0"],
  ["Dimas", "Kemarin", "Endingnya gantung parah, minggu depan wajib lanjut nonton.", "#F97316"],
  ["Putri", "2 hari lalu", "Baru mulai nonton dari episode ini, langsung maraton dari awal.", "#A855F7"]
];
function sidebar() {
  const trendRows = trending.slice(0, 10).map((a, i) => `
    <div class="trend-row"><span class="trend-rank">${i + 1}</span>
      <a href="${detailUrl(a)}">${posterImg(a, "trend-thumb")}</a>
      <div class="trend-info"><a class="trend-title" href="${detailUrl(a)}">${esc(a.title)}</a>
      <div class="trend-genres">Genres: ${esc(a.genres.join(", "))}</div>
      <span class="star">${icon("star")}${a.rating.toFixed(2)}</span></div></div>`).join("");
  const commentRows = COMMENTS.map(([name, time, text, color], i) => {
    const a = updates[i % updates.length];
    return `<div class="comment-row"><span class="avatar" style="background:${color}">${esc(name[0])}</span>
      <div style="flex:1;min-width:0"><div class="comment-head"><span class="comment-name">${esc(name)}</span><span class="comment-time">${esc(time)}</span></div>
      <p class="comment-text">${esc(text)}</p>
      <a class="comment-link" href="${epUrl(a, a.ep)}">${esc(a.title)} Episode ${a.ep}</a></div></div>`;
  }).join("");
  const years = [...new Set(ANIME.map((a) => a.year))].sort((x, y) => y - x);
  const archive = years.map((y, idx) => {
    const seasons = ["Winter", "Spring", "Summer", "Fall"].map((s) => {
      const n = ANIME.filter((a) => a.year === y && a.season === s).length;
      return n ? `<a href="/anime/?season=${s}-${y}">${s} (${n})</a>` : "";
    }).join("");
    return `<details${idx === 0 ? " open" : ""}><summary>${y}${icon("chevron-down")}</summary><div class="season-links">${seasons}</div></details>`;
  }).join("");
  return `<aside class="sidebar">
    <div class="side-card">
      <div class="ad-placeholder">IKLAN<small>300 × 250</small></div>
      <div class="sponsor-box">Ruang sponsor — tempatkan banner atau tautan promosi di sini.</div>
    </div>
    <div class="side-card pasang-iklan"><h3>Pasang Iklan?</h3>
      <p>Jangkau penonton anime Indonesia setiap hari. Hubungi kami untuk info penempatan banner dan sponsor.</p>
      <a class="btn btn-green" href="mailto:halo@example.com">Klik Disini</a></div>
    <div class="side-card"><h3>Trending Anime</h3>
      <div class="tabs"><button data-trend="weekly" class="active">Weekly</button><button data-trend="monthly">Monthly</button><button data-trend="all">All</button></div>
      <div id="trend-list">${trendRows}</div></div>
    <div class="side-card"><h3>Komentar Terbaru</h3>${commentRows}</div>
    <div class="side-card archive"><h3>Arsip Musim</h3>${archive}
      <a class="btn show-all" href="/anime/">Tampilkan Semua (${ANIME.length})</a></div>
  </aside>`;
}

function footer() {
  const genreLinks = popularGenres.map((g) => `<li><a href="/genre/${genreSlug(g)}/">${esc(g)}</a></li>`).join("");
  return `<footer><div class="container footer-grid">
    <div>${logo()}<p class="footer-desc">${esc(SITE.description)}</p>
      <a class="icon-btn" href="mailto:halo@example.com" aria-label="Email">${ICON.mail}</a></div>
    <div><h4>Jelajah</h4><ul>
      <li><a href="/">Home</a></li><li><a href="/anime/">Anime List</a></li>
      <li><a href="/jadwal-rilis-anime/">Jadwal Rilis</a></li>
      <li><a href="/anime/?status=ongoing">Ongoing</a></li>
      <li><a href="/anime/?status=completed">Completed</a></li>
      <li><a href="/anime/?type=movie">Movies</a></li></ul></div>
    <div><h4>Informasi</h4><ul>
      <li><a href="/genre/">Semua Genre</a></li>
      <li><a href="/anime/?order=update">Terpopuler</a></li>
      <li><a href="/anime/?order=rating">Rating Tertinggi</a></li>
      <li><a href="/tentang/">Tentang</a></li><li><a href="/dmca/">DMCA</a></li>
      <li><a href="/privacy-policy/">Privacy Policy</a></li><li><a href="/terms/">Terms</a></li></ul></div>
    <div><h4>Genre Populer</h4><ul class="genre-cols">${genreLinks}</ul></div>
  </div>
  <div class="container footer-bottom">
    <span>© ${new Date().getFullYear()} ${esc(SITE.name)}. Seluruh hak cipta anime milik pemilik lisensi masing-masing.</span>
    <span>Video diputar dari YouTube resmi Muse Indonesia &amp; Ani-One Indonesia. Poster &amp; judul dari MyAnimeList.</span>
  </div></footer>
  <button class="back-top" id="back-top" aria-label="Kembali ke atas">${icon("arrow-up")}</button>`;
}

function layout({ title, description, active, main, extraScripts = "" }) {
  return `<!DOCTYPE html>
<html lang="id" data-theme="dark">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} | ${esc(SITE.name)}</title>
<meta name="description" content="${esc(description || SITE.description)}">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow:wght@400;500;600;700&family=Barlow+Semi+Condensed:ital,wght@0,600;0,700;1,700&display=swap">
<link rel="stylesheet" href="/assets/styles.css">
<script>try{var t=localStorage.getItem("animeku-theme");if(t)document.documentElement.setAttribute("data-theme",t)}catch(e){}</script>
</head>
<body>
${header(active)}
<div class="container layout">
  <main class="main-col">${main}</main>
  ${sidebar()}
</div>
${footer()}
${jsonScript("sidebar-data", catalogData)}
${extraScripts}
<script src="/assets/app.js" defer></script>
</body>
</html>`;
}

/* kartu-kartu (render awal di server, JS mengambil alih saat interaksi) */
function updateCard(u) {
  return `<article class="card"><a href="${epUrl(u, u.ep)}"><div class="card-poster">
    <img loading="lazy" src="${esc(u.posterUrl || thumb(u.youtubeId))}" alt="${esc(u.title)}" onerror="this.onerror=null;this.src='${thumb(u.youtubeId)}'">
    <span class="badge badge-type">${esc(u.type)}</span>
    <span class="badge badge-ep">Ep ${u.ep}</span><span class="badge badge-sub">Sub</span></div>
    <h3 class="card-title center">${esc(u.title)} Episode ${u.ep}</h3></a></article>`;
}
function catalogCard(a) {
  return `<article class="card"><a href="${detailUrl(a)}"><div class="card-poster">
    ${posterImg(a)}
    <span class="badge badge-status">${esc(a.status)}</span>
    <span class="badge badge-type">${esc(a.type)}</span>
    <span class="badge badge-type-dark">${esc(a.type)}</span>
    <span class="badge badge-score">${icon("star")}${a.rating.toFixed(2)}</span></div>
    <h3 class="card-title">${esc(a.title)}</h3><p class="card-year">${a.year}</p></a></article>`;
}
function railCard(a, rank) {
  return `<article class="card"><a href="${detailUrl(a)}"><div class="card-poster">
    ${posterImg(a)}
    ${rank ? `<span class="badge badge-rank">#${rank}</span>` : ""}
    <span class="badge badge-type">${esc(a.type)}</span>
    <span class="badge badge-score">${icon("star")}${a.rating.toFixed(1)}</span></div>
    <h3 class="card-title">${esc(a.title)}</h3><p class="card-year">${a.year}</p></a></article>`;
}
function episodeList(a, current) {
  const eps = a.episodes.slice().sort((x, y) => y.number - x.number);
  const rows = eps.map((e) => `<li><a class="episode-row${e.number === current ? " active" : ""}" href="${epUrl(a, e.number)}">
    <span class="ep-num">${pad2(e.number)}</span>
    <span>Episode ${e.number}${e.number === current ? ' <span class="now-playing">· Sedang diputar</span>' : ""}</span>
    <span class="ep-date">${fmtDate(e.date)}</span></a></li>`).join("");
  return `<div class="episode-head"><h2>Daftar Episode (${a.episodes.length})</h2>
    <button class="btn" id="episode-sort">${icon("sort")}Terbaru dulu</button></div>
    <ul class="episode-list" id="episode-list">${rows}</ul>`;
}
const episodesScript = (a, current) => jsonScript("episodes-data", { slug: a.slug, current: current ?? null, episodes: a.episodes });

/* ---------------- homepage ---------------- */
function homePage() {
  const slides = heroList.map((a, i) => `<section class="hero-slide${i === 0 ? " active" : ""}">
    <img class="hero-backdrop" src="${esc(posterOf(a))}" alt="" onerror="this.onerror=null;this.src='${thumb(posterId(a))}'">
    <div class="hero-in">
      <a href="${detailUrl(a)}">${posterImg(a, "hero-poster")}</a>
      <div class="hero-text">
        <h2 class="hero-title"><a href="${detailUrl(a)}">${esc(a.title)}</a><span class="year-badge">${a.year}</span></h2>
        <p class="hero-genres">${a.genres.map((g) => `<a href="/genre/${genreSlug(g)}/">${esc(g)}</a>`).join(" · ")}</p>
        <p class="hero-synopsis">${esc(a.synopsis)}</p>
        <div class="hero-meta"><span class="hero-chip"><b>Status</b> ${esc(a.status)}</span><span class="hero-chip"><b>Type</b> ${esc(a.type)}</span>
        <span class="hero-chip star">${icon("star")}${a.rating.toFixed(2)}</span></div>
        <div class="hero-cta"><a class="btn btn-green hero-btn" href="${epUrl(a, latestEp(a).number)}">${ICON.play} Nonton Episode Terbaru</a>
        <a class="btn hero-btn hero-btn-ghost" href="${detailUrl(a)}">Detail Anime</a></div>
      </div>
    </div></section>`).join("");
  const main = `
  <div class="hero">${slides}
    <button class="hero-arrow hero-prev" id="hero-prev" aria-label="Sebelumnya">${icon("chevron-left")}</button>
    <button class="hero-arrow hero-next" id="hero-next" aria-label="Berikutnya">${icon("chevron-right")}</button>
    <div class="hero-dots" id="hero-dots"></div>
  </div>
  <section class="section">
    <div class="section-head"><h2 class="section-title">Update Terbaru</h2></div>
    <div class="grid-updates" id="updates-grid">${updates.slice(0, 15).map(updateCard).join("")}</div>
    <div class="pagination"><a class="btn disabled" href="#" id="updates-prev">${icon("arrow-left")}Sebelumnya</a>
      <span id="updates-info">1 / ${Math.max(1, Math.ceil(updates.length / 15))}</span>
      <a class="btn" href="#" id="updates-next">Selanjutnya${icon("arrow-right")}</a></div>
  </section>
  <section class="section">
    <div class="section-head"><h2 class="section-title">Trending Anime Hari Ini</h2></div>
    <div class="rail-wrap"><div class="rail" id="rail-trending">${trending.slice(0, 12).map((a, i) => railCard(a, i + 1)).join("")}</div>
    <button class="rail-arrow" data-rail-next="rail-trending" aria-label="Geser">${icon("chevron-right")}</button></div>
  </section>
  <section class="section">
    <div class="section-head"><h2 class="section-title">Sedang Tayang (Ongoing)</h2>
      <a class="btn btn-outline-green" href="/jadwal-rilis-anime/">LIHAT JADWAL</a></div>
    <div class="rail-wrap"><div class="rail" id="rail-ongoing">${ongoing.map((a) => railCard(a)).join("")}</div>
    <button class="rail-arrow" data-rail-next="rail-ongoing" aria-label="Geser">${icon("chevron-right")}</button></div>
  </section>`;
  return layout({ title: "Nonton Anime Subtitle Indonesia", active: "home", main, extraScripts: jsonScript("updates-data", updates) });
}

/* ---------------- katalog ---------------- */
function catalogPage() {
  const opts = (values, allLabel) => `<option value="">${allLabel}</option>` + values.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join("");
  const studios = [...new Set(ANIME.map((a) => a.studio))].sort().map((s) => [s, s]);
  const seasons = [...new Set(ANIME.map((a) => `${a.season}-${a.year}`))]
    .sort((x, y) => y.split("-")[1] - x.split("-")[1]).map((s) => [s, s.replace("-", " ")]);
  const field = (id, label, inner) => `<div class="filter-field"><label for="${id}">${label}</label><select id="${id}">${inner}</select></div>`;
  const main = `
  <div class="catalog-head"><div>
      <h1 class="page-title" id="catalog-title">Daftar Anime</h1>
      <p class="page-sub" id="catalog-count">${ANIME.length} anime ditemukan</p></div>
    <a class="btn" href="/anime/list-mode/">Mode List A-Z</a></div>
  <form class="filters" onsubmit="return false">
    ${field("f-genre", "GENRE", opts(allGenres.map((g) => [g, g]), "Semua Genre"))}
    ${field("f-studio", "STUDIO", opts(studios, "Semua Studio"))}
    ${field("f-season", "SEASON", opts(seasons, "Semua Season"))}
    ${field("f-status", "STATUS", opts([["Ongoing", "Ongoing"], ["Completed", "Completed"], ["Upcoming", "Upcoming"]], "Semua Status"))}
    ${field("f-type", "TIPE", opts([["TV", "TV"], ["Movie", "Movie"], ["OVA", "OVA"], ["ONA", "ONA"], ["Special", "Special"]], "Semua Tipe"))}
    ${field("f-subtitle", "SUBTITLE", opts([["Indonesia", "Indonesia"]], "Semua Subtitle"))}
    ${field("f-order", "URUTKAN", `<option value="title">Judul A-Z</option><option value="update">Update Terbaru</option><option value="rating">Rating Tertinggi</option><option value="year-desc">Tahun Terbaru</option><option value="year-asc">Tahun Terlama</option>`)}
    <button class="btn btn-outline-red" id="reset-filter" type="button">Reset Filter</button>
  </form>
  <div class="grid-catalog" id="catalog-grid">${ANIME.slice().sort((x, y) => x.title.localeCompare(y.title)).slice(0, 24).map(catalogCard).join("")}</div>
  <div class="pagination"><a class="btn disabled" href="#" id="catalog-prev">${icon("arrow-left")}Sebelumnya</a>
    <span id="catalog-info">1 / 1</span><a class="btn disabled" href="#" id="catalog-next">Selanjutnya${icon("arrow-right")}</a></div>`;
  return layout({ title: "Daftar Anime", active: "list", main, extraScripts: jsonScript("catalog-data", catalogData) });
}

function listModePage() {
  const letters = ["#", ..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];
  const groups = {};
  for (const a of ANIME.slice().sort((x, y) => x.title.localeCompare(y.title))) {
    const c = a.title[0].toUpperCase();
    const key = /[A-Z]/.test(c) ? c : "#";
    (groups[key] ||= []).push(a);
  }
  const chips = letters.map((l) => `<a href="#huruf-${l === "#" ? "lain" : l}">${l}</a>`).join("");
  const sections = letters.filter((l) => groups[l]).map((l) => `
    <section class="az-section" id="huruf-${l === "#" ? "lain" : l}"><h2>${l}</h2>
    <ul class="az-list">${groups[l].map((a) => `<li><a href="${detailUrl(a)}">${esc(a.title)}</a>
      <span class="az-meta">${esc(a.type)} · ${esc(a.status)} · ${a.year}</span></li>`).join("")}</ul></section>`).join("");
  const main = `<div class="catalog-head"><div><h1 class="page-title">Daftar Anime A-Z</h1>
    <p class="page-sub">${ANIME.length} anime dalam katalog</p></div>
    <a class="btn" href="/anime/">Mode Grid</a></div>
    <div class="letter-chips">${chips}</div>${sections}`;
  return layout({ title: "Daftar Anime A-Z", active: "list", main });
}

/* ---------------- detail & episode ---------------- */
function detailPage(a) {
  const first = firstEp(a), latest = latestEp(a);
  const altTitles = aliasesOf(a);
  const rows = [
    ["Judul Alternatif", altTitles.length ? altTitles.join(" · ") : "—"], ["Status", a.status], ["Tipe", a.type],
    ["Musim", `${a.season} ${a.year}`], ["Tahun", a.year], ["Studio", a.studio],
    ["Sumber", a.source], ["Durasi", a.duration],
    ["Total Episode", a.totalEpisodes ?? "?"], ["Episode Tersedia", a.episodes.length],
    ["Subtitle", "Indonesia"], ["Rating", `${a.rating.toFixed(2)} / 10`], ["Skor", a.rating.toFixed(2)],
    ["Tayang", a.scheduleDay ? `${a.scheduleDay} ${a.scheduleTime} WIB` : "—"],
    ["Update Terakhir", fmtDate(latest.date)], ["Channel Sumber", a.channel]
  ].map(([k, v]) => `<div class="info-row"><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("")
    + (a.malUrl ? `<div class="info-row"><dt>MyAnimeList</dt><dd><a href="${esc(a.malUrl)}" target="_blank" rel="noopener">Lihat di MAL${icon("arrow-up-right")}</a></dd></div>` : "");
  const main = `
  <div class="detail-banner"><img src="${esc(posterOf(a))}" alt="" onerror="this.onerror=null;this.src='${thumb(posterId(a))}'"></div>
  <div class="detail-head">
    <div class="detail-poster-wrap">
      <div class="detail-poster">${posterImg(a)}
        <span class="badge badge-type-green">${esc(a.type)}</span>
        <span class="badge badge-status-dark">${esc(a.status)}</span></div>
      <div class="poster-actions">
        <button class="btn" data-bookmark="${a.slug}">${ICON.bookmark} Bookmark</button>
        <button class="btn" data-share>${icon("arrow-up-right")}Share</button>
      </div>
    </div>
    <div class="detail-main">
      <nav class="breadcrumb"><a href="/">Home</a>${crumbSep}<a href="/anime/">Anime</a>${crumbSep}${esc(a.title)}</nav>
      <h1 class="page-title">${esc(a.title)}</h1>
      <div class="rating-block"><span class="rating-big">${a.rating.toFixed(2)} <span>/10</span></span>
        <div class="rating-bar"><i style="width:${Math.round(a.rating * 10)}%"></i></div>
        <span class="star">${icon("star")}</span></div>
      <div class="genre-pills">${a.genres.map((g) => `<a class="pill" href="/genre/${genreSlug(g)}/">${esc(g)}</a>`).join("")}</div>
    </div>
  </div>
  <section class="info-card"><h2>Informasi Anime</h2><dl class="info-grid">${rows}</dl></section>
  <div class="notice-green">Episode anime ini diputar langsung dari kanal YouTube resmi <b>${esc(a.channel)}</b> melalui embed. Ketersediaan mengikuti lisensi dan kebijakan channel sumber.</div>
  <section><h2>Sinopsis</h2><p>${esc(a.synopsis)}</p></section>
  <div class="watch-actions">
    <a class="btn btn-green" href="${epUrl(a, first.number)}">${ICON.play} Nonton Episode ${pad2(first.number)}</a>
    <a class="btn" href="${epUrl(a, latest.number)}">Episode Terbaru: ${pad2(latest.number)}</a>
  </div>
  ${episodeList(a, null)}`;
  return layout({ title: a.title, description: a.synopsis, active: "list", main, extraScripts: episodesScript(a, null) });
}

function episodePage(a, e) {
  const sorted = a.episodes.slice().sort((x, y) => x.number - y.number);
  const idx = sorted.findIndex((x) => x.number === e.number);
  const prev = sorted[idx - 1], latest = latestEp(a);
  const isLatest = e.number === latest.number;
  const main = `
  <nav class="breadcrumb"><a href="/">Home</a>${crumbSep}<a href="/anime/">Anime</a>${crumbSep}
    <a href="${detailUrl(a)}">${esc(a.title)}</a>${crumbSep}Episode ${e.number}</nav>
  <h1 class="page-title">${esc(a.title)} Episode ${pad2(e.number)} Subtitle Indonesia</h1>
  <p class="page-sub">Diputar dari kanal YouTube resmi ${esc(a.channel)} · ${fmtDate(e.date)}</p>
  <div class="player" id="player" data-youtube-id="${e.youtubeId}">
    <img src="${thumb(e.youtubeId)}" alt="${esc(a.title)} Episode ${e.number}">
    <div class="player-overlay">
      <button class="play-btn" id="play-btn" aria-label="Putar episode">${svgIcon('<path d="M7 4.5v15l13-7.5z" fill="currentColor" stroke="none"/>',26)}</button>
      <div>Klik untuk memuat player YouTube resmi ${esc(a.channel)}</div>
    </div>
  </div>
  <div class="server-row"><span style="color:var(--muted);font-weight:700">Server:</span>
    <span class="server-pill active">${esc(a.channel)}</span>
    <a class="server-pill" href="https://www.youtube.com/watch?v=${e.youtubeId}" target="_blank" rel="noopener">Tonton di YouTube${icon("arrow-up-right")}</a></div>
  <div class="ep-nav">
    ${prev ? `<a class="btn" href="${epUrl(a, prev.number)}">${icon("arrow-left")}Episode Sebelumnya</a>` : `<span class="btn disabled">${icon("arrow-left")}Episode Sebelumnya</span>`}
    <a class="btn btn-green" href="${detailUrl(a)}">Semua Episode</a>
    ${isLatest ? `<span class="btn disabled next">Episode Terbaru${icon("arrow-right")}</span>` : `<a class="btn next" href="${epUrl(a, latest.number)}">Episode Terbaru${icon("arrow-right")}</a>`}
  </div>
  <div class="note-box">Catatan: video diputar melalui embed resmi YouTube ${esc(a.channel)}. Jika player tidak dapat dimuat (pembatasan wilayah/lisensi), gunakan tombol “Tonton di YouTube” di atas.</div>
  <div class="mini-anime">
    <a href="${detailUrl(a)}">${posterImg(a)}</a>
    <div><h3><a href="${detailUrl(a)}">${esc(a.title)}</a></h3>
      <div class="genre-pills" style="margin:0">${a.genres.map((g) => `<a class="pill" href="/genre/${genreSlug(g)}/">${esc(g)}</a>`).join("")}</div>
      <p>${esc(a.synopsis)}</p></div>
  </div>
  ${episodeList(a, e.number)}`;
  return layout({ title: `${a.title} Episode ${pad2(e.number)} Subtitle Indonesia`, description: a.synopsis, active: "list", main, extraScripts: episodesScript(a, e.number) });
}

/* ---------------- jadwal, genre, search, statis ---------------- */
const DAYS = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"];
function scheduleCard(a) {
  return `<article class="card"><a href="${detailUrl(a)}"><div class="card-poster">
    ${posterImg(a)}
    <span class="badge badge-time">${esc(a.scheduleTime || "--:--")} WIB</span></div>
    <h3 class="card-title">${esc(a.title)}</h3></a></article>`;
}
function schedulePage() {
  const cats = [...DAYS, "Random", "Libur", "Hiatus", "Sudah Selesai"];
  const chips = cats.map((c) => `<a href="#jadwal-${genreSlug(c)}" data-day-chip="${c}">${c}</a>`).join("");
  const section = (name, list) => `<section class="schedule-section" id="jadwal-${genreSlug(name)}"><h2>${name}</h2>
    ${list.length ? `<div class="grid-catalog">${list.map(scheduleCard).join("")}</div>`
      : `<div class="empty-state">Tidak ada anime di kategori ini.</div>`}</section>`;
  const main = `<h1 class="page-title">Jadwal Rilis Anime</h1>
    <p class="page-sub">Jadwal tayang mingguan (WIB) anime ongoing dari Muse Indonesia &amp; Ani-One Indonesia.</p>
    <div class="day-chips">${chips}</div>
    ${DAYS.map((d) => section(d, ongoing.filter((a) => a.scheduleDay === d).sort((x, y) => (x.scheduleTime || "").localeCompare(y.scheduleTime || "")))).join("")}
    ${section("Random", [])}${section("Libur", [])}${section("Hiatus", [])}
    ${section("Sudah Selesai", ANIME.filter((a) => a.status === "Completed"))}`;
  return layout({ title: "Jadwal Rilis Anime", active: "jadwal", main });
}

function genreIndexPage() {
  const main = `<nav class="breadcrumb"><a href="/">Home</a>${crumbSep}Genre</nav>
    <h1 class="page-title">Semua Genre</h1><p class="page-sub">Pilih genre untuk melihat daftar animenya.</p>
    <div class="genre-index">${allGenres.map((g) => `<a href="/genre/${genreSlug(g)}/">${esc(g)} <span class="count">(${genreCount(g)})</span></a>`).join("")}</div>`;
  return layout({ title: "Semua Genre", active: "list", main });
}
function genrePage(g) {
  const list = ANIME.filter((a) => a.genres.includes(g));
  const subset = catalogData.filter((a) => a.genres.includes(g));
  const main = `<nav class="breadcrumb"><a href="/">Home</a>${crumbSep}<a href="/genre/">Genre</a>${crumbSep}${esc(g)}</nav>
    <h1 class="page-title">Genre ${esc(g)}</h1>
    <p class="page-sub">${list.length} anime ditemukan</p>
    <div class="grid-catalog" id="genre-grid">${list.slice(0, 24).map(catalogCard).join("")}</div>
    <div class="pagination"><a class="btn disabled" href="#" id="genre-prev">${icon("arrow-left")}Sebelumnya</a>
      <span id="genre-info">1 / 1</span><a class="btn disabled" href="#" id="genre-next">Selanjutnya${icon("arrow-right")}</a></div>`;
  return layout({ title: `Genre ${g}`, active: "list", main, extraScripts: jsonScript("genre-data", subset) });
}

function searchPage() {
  const main = `<h1 class="page-title" id="search-title">Pencarian Anime</h1>
    <p class="page-sub" id="search-count">Ketik judul anime yang ingin kamu cari.</p>
    <form class="search-big" action="/search/" method="get">
      <input type="search" name="s" id="search-input" placeholder="Cari anime..." aria-label="Cari anime">
      <button class="btn btn-green" type="submit">Cari</button></form>
    <div class="grid-catalog" id="search-grid"></div>
    <div class="pagination"><a class="btn disabled" href="#" id="search-prev">${icon("arrow-left")}Sebelumnya</a>
      <span id="search-info">1 / 1</span><a class="btn disabled" href="#" id="search-next">Selanjutnya${icon("arrow-right")}</a></div>`;
  return layout({ title: "Pencarian Anime", active: "home", main, extraScripts: jsonScript("search-data", catalogData) });
}

const STATIC_PAGES = {
  "/tentang/": ["Tentang", `<p>${esc(SITE.name)} adalah katalog anime subtitle Indonesia yang membantu penonton menemukan episode resmi dengan lebih mudah. Seluruh video diputar langsung dari kanal YouTube resmi <b>Muse Indonesia</b> dan <b>Ani-One Indonesia</b> melalui embed; kami tidak menyimpan, mengunggah ulang, atau menyediakan berkas video apa pun.</p>
    <h2>Bagaimana cara kerjanya?</h2><p>Setiap halaman episode memuat player YouTube resmi dari channel sumbernya. Ketersediaan episode mengikuti lisensi dan kebijakan masing-masing channel, sehingga episode dapat berubah atau tidak tersedia sewaktu-waktu.</p>
    <h2>Kontak</h2><p>Untuk pertanyaan, kerja sama, atau pemasangan iklan, hubungi kami di <a href="mailto:halo@example.com">halo@example.com</a>.</p>`],
  "/dmca/": ["DMCA", `<p>${esc(SITE.name)} menghormati hak kekayaan intelektual. Situs ini hanya menampilkan katalog dan memutar video melalui embed dari kanal YouTube resmi Muse Indonesia dan Ani-One Indonesia; kami tidak meng-hosting berkas video, subtitle, maupun gambar poster milik pemilik lisensi.</p>
    <h2>Permintaan penghapusan</h2><p>Jika Anda adalah pemilik hak cipta atau wakilnya dan menemukan tautan/embed yang menurut Anda melanggar, kirimkan pemberitahuan ke <a href="mailto:halo@example.com">halo@example.com</a> berisi identitas Anda, karya yang dilanggar, dan URL halaman terkait. Kami akan meninjau dan menghapus tautan tersebut secepatnya.</p>`],
  "/privacy-policy/": ["Privacy Policy", `<p>Halaman ini menjelaskan data yang diproses saat Anda menggunakan ${esc(SITE.name)}.</p>
    <h2>Data yang kami simpan</h2><p>Situs ini statis dan tidak memiliki akun pengguna. Preferensi tema dan bookmark disimpan lokal di browser Anda (localStorage) dan tidak dikirim ke server kami.</p>
    <h2>Layanan pihak ketiga</h2><p>Player episode dimuat dari YouTube (youtube-nocookie.com) hanya setelah Anda menekan tombol putar. Penggunaan player tersebut tunduk pada kebijakan privasi Google/YouTube. Poster dimuat dari MyAnimeList (cdn.myanimelist.net) dengan cadangan thumbnail YouTube.</p>
    <h2>Kontak</h2><p>Pertanyaan seputar privasi: <a href="mailto:halo@example.com">halo@example.com</a>.</p>`],
  "/terms/": ["Terms of Service", `<p>Dengan menggunakan ${esc(SITE.name)}, Anda menyetujui ketentuan berikut.</p>
    <h2>Layanan</h2><p>${esc(SITE.name)} adalah katalog tautan/embed menuju video di kanal YouTube resmi Muse Indonesia dan Ani-One Indonesia. Kami tidak menyediakan unduhan dan tidak menjamin ketersediaan episode tertentu.</p>
    <h2>Penggunaan yang wajar</h2><p>Dilarang menggunakan situs ini untuk melanggar hukum, mengganggu layanan, atau menyalahgunakan hak cipta pemilik lisensi anime.</p>
    <h2>Perubahan</h2><p>Ketentuan ini dapat diperbarui sewaktu-waktu. Penggunaan berkelanjutan setelah perubahan berarti Anda menyetujui ketentuan terbaru.</p>`]
};
function staticPage(title, body) {
  return layout({ title, active: "", main: `<div class="static-page"><h1 class="page-title">${esc(title)}</h1>${body}</div>` });
}
function notFoundPage() {
  return layout({ title: "404 - Halaman Tidak Ditemukan", active: "", main: `
    <div class="empty-state" style="margin-top:30px"><h1 class="page-title">404</h1>
    <p>Halaman yang kamu cari tidak ditemukan.</p>
    <p><a class="btn btn-green" href="/">Kembali ke Home</a></p></div>` });
}

/* ---------------- build ---------------- */
if (existsSync(dist)) rmSync(dist, { recursive: true, force: true });
mkdirSync(join(dist, "assets"), { recursive: true });
cpSync(join(root, "src/styles.css"), join(dist, "assets/styles.css"));
cpSync(join(root, "src/app.js"), join(dist, "assets/app.js"));
cpSync(join(root, "src/favicon.svg"), join(dist, "favicon.svg"));

// Indeks live search (di-fetch lazy oleh header search & halaman pencarian).
const searchIndex = ANIME.map((a) => ({
  slug: a.slug, title: a.title, aliases: aliasesOf(a),
  poster: posterOf(a), fallback: thumb(posterId(a)),
  type: a.type, year: a.year, status: a.status, genres: a.genres,
  rating: a.rating, channel: a.channel
}));
writeFileSync(join(dist, "assets/search-index.json"), JSON.stringify(searchIndex));

writePage("/", homePage());
writePage("/anime/", catalogPage());
writePage("/anime/list-mode/", listModePage());
for (const a of ANIME) {
  writePage(detailUrl(a), detailPage(a));
  for (const e of a.episodes) writePage(epUrl(a, e.number), episodePage(a, e));
}
writePage("/jadwal-rilis-anime/", schedulePage());
writePage("/genre/", genreIndexPage());
for (const g of allGenres) writePage(`/genre/${genreSlug(g)}/`, genrePage(g));
writePage("/search/", searchPage());
for (const [path, [title, body]] of Object.entries(STATIC_PAGES)) writePage(path, staticPage(title, body));
writePage("/404.html", notFoundPage());

const base = (SITE.baseUrl || "https://example.com").replace(/\/$/, "");
writeFileSync(join(dist, "robots.txt"), `User-agent: *\nAllow: /\n\nSitemap: ${base}/sitemap.xml\n`);
const sitemapUrls = urls.filter((u) => u !== "/404.html");
writeFileSync(join(dist, "sitemap.xml"),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
  sitemapUrls.map((u) => `  <url><loc>${base}${u}</loc></url>`).join("\n") + `\n</urlset>\n`);

console.log(`Build selesai: ${urls.length} halaman HTML + robots.txt + sitemap.xml (${sitemapUrls.length} URL) -> dist/`);
console.log(`Katalog: ${ANIME.length} anime, ${updates.length} episode, ${allGenres.length} genre.`);
