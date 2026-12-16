// AnimeKu - sinkronisasi poster & judul default dari MyAnimeList (MAL).
// Jalankan: npm run sync:mal
//
// Sumber data utama: Jikan API v4 (https://api.jikan.moe/v4) karena API resmi
// MAL membutuhkan client ID. Bila Jikan tidak terjangkau (jaringan/proxy),
// script otomatis memakai fallback membaca halaman pencarian + detail MAL,
// yang menghasilkan field yang sama (judul default MAL, poster
// cdn.myanimelist.net, skor, studio, genre).
//
// Untuk tiap anime di data/anime.json, pencarian memakai field `malQuery`
// bila ada, kalau tidak altTitle/titleId/title. Hasil terbaik dipilih dengan
// skor kemiripan judul + kecocokan tipe & tahun (bukan asal hasil pertama).
// Yang ditulis balik: malId, malUrl, posterUrl, title (judul default MAL),
// titleEnglish, titleJapanese, titleId (judul lama, agar tetap bisa dicari),
// rating (skor MAL bila ada), studio (bila kosong), genres (digabung),
// totalEpisodes (bila kosong). Slug dan youtubeId/channel TIDAK diubah.
// Script idempotent: aman dijalankan berulang.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dataPath = join(root, "data/anime.json");
const data = JSON.parse(readFileSync(dataPath, "utf8"));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const UA = "AnimeKuSync/1.0 (katalog anime statis; sinkronisasi metadata MAL)";

/* ---------------- util teks & kemiripan judul ---------------- */
const decodeEntities = (s) => String(s ?? "")
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'")
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&")
  .trim();
// Normalisasi untuk perbandingan: huruf kecil, buang tanda baca kecuali
// apostrof (penting untuk membedakan "Gintama" vs "Gintama'").
const norm = (s) => String(s ?? "").toLowerCase()
  .normalize("NFKD").replace(/[̀-ͯ]/g, "")
  .replace(/[^a-z0-9']+/g, " ").replace(/\s+/g, " ").trim();

function levenshtein(a, b) {
  const m = a.length, n = b.length;
  if (!m) return n; if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++)
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}
// Skor kemiripan 0..100 antara query dan satu judul kandidat.
function titleSimilarity(query, title) {
  const q = norm(query), t = norm(title);
  if (!q || !t) return 0;
  if (q === t) return 100;
  let score = 0;
  if (t.startsWith(q) || q.startsWith(t)) score = Math.max(score, 82);
  const qt = new Set(q.split(" ")), tt = new Set(t.split(" "));
  const inter = [...qt].filter((w) => tt.has(w)).length;
  const jaccard = inter / new Set([...qt, ...tt]).size;
  score = Math.max(score, Math.round(jaccard * 90));
  const ratio = 1 - levenshtein(q, t) / Math.max(q.length, t.length);
  score = Math.max(score, Math.round(ratio * 88));
  return score;
}
// Skor total kandidat: kemiripan judul terbaik + bonus tipe & tahun.
function candidateScore(query, anime, cand) {
  const titles = [cand.title, cand.titleEnglish, cand.titleJapanese, ...(cand.synonyms || [])].filter(Boolean);
  const sim = Math.max(...titles.map((t) => titleSimilarity(query, t)), 0);
  let score = sim;
  if (cand.type && anime.type) score += norm(cand.type) === norm(anime.type) ? 15 : -10;
  if (cand.year && anime.year) {
    const diff = Math.abs(cand.year - anime.year);
    score += diff === 0 ? 20 : diff === 1 ? 8 : diff <= 3 ? -5 : -18;
  }
  return { sim, score };
}

/* ---------------- HTTP dengan throttle & retry ---------------- */
let lastRequestAt = 0;
async function throttledFetch(url, { minGap = 450, timeout = 20000, headers = {} } = {}) {
  const wait = lastRequestAt + minGap - Date.now();
  if (wait > 0) await sleep(wait);
  lastRequestAt = Date.now();
  return fetch(url, {
    headers: { "User-Agent": UA, Accept: "application/json,text/html", ...headers },
    signal: AbortSignal.timeout(timeout)
  });
}
// Retry maks 3x dengan backoff untuk 429/5xx dan error jaringan.
// Error jaringan dilempar sebagai { network: true } agar pemanggil bisa fallback.
async function fetchWithRetry(url, opts = {}) {
  let lastErr;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await throttledFetch(url, opts);
      if (res.status === 429 || res.status >= 500) {
        lastErr = new Error(`HTTP ${res.status}`);
        if (attempt < 3) { await sleep(1200 * attempt); continue; }
        throw lastErr;
      }
      return res;
    } catch (err) {
      if (err.message && err.message.startsWith("HTTP ")) throw err;
      lastErr = err;
      if (attempt < 3) await sleep(1200 * attempt);
    }
  }
  const e = new Error(`jaringan: ${lastErr && lastErr.message}`);
  e.network = true;
  throw e;
}

/* ---------------- Jalur utama: Jikan API v4 ---------------- */
async function jikanSearch(query) {
  const url = `https://api.jikan.moe/v4/anime?q=${encodeURIComponent(query)}&limit=10&sfw=true`;
  const res = await fetchWithRetry(url, { minGap: 450 });
  if (!res.ok) throw new Error(`Jikan HTTP ${res.status}`);
  const json = await res.json();
  return (json.data || []).map((a) => ({
    malId: a.mal_id,
    malUrl: a.url,
    title: a.title,
    titleEnglish: a.title_english || null,
    titleJapanese: a.title_japanese || null,
    synonyms: a.title_synonyms || [],
    posterUrl: a.images?.jpg?.large_image_url || a.images?.jpg?.image_url || null,
    score: typeof a.score === "number" ? a.score : null,
    type: a.type || null,
    year: a.year || (a.aired?.from ? Number(String(a.aired.from).slice(0, 4)) : null),
    studios: (a.studios || []).map((s) => s.name),
    genres: [...(a.genres || []), ...(a.themes || []), ...(a.demographics || [])].map((g) => g.name),
    episodes: a.episodes || null
  }));
}

/* ---------------- Fallback: halaman MAL ---------------- */
const BROWSER_UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36";
const stripTags = (html) => decodeEntities(String(html).replace(/<[^>]+>/g, " ").replace(/\s+/g, " "));
// URL poster hasil pencarian MAL berbentuk .../r/50x70/images/anime/x/y.jpg?s=...
// Ubah ke ukuran besar: .../images/anime/x/yl.jpg (format large_image_url Jikan).
function malLargePoster(src) {
  if (!src) return null;
  const clean = decodeEntities(src).split("?")[0].replace(/\/r\/\d+x\d+\//, "/");
  return clean.replace(/(\d+)\.jpg$/, "$1l.jpg");
}
async function malWebSearch(query) {
  const url = `https://myanimelist.net/anime.php?q=${encodeURIComponent(query)}&cat=anime`;
  const res = await fetchWithRetry(url, { minGap: 650, headers: { "User-Agent": BROWSER_UA, Accept: "text/html" } });
  if (!res.ok) throw new Error(`MAL search HTTP ${res.status}`);
  // Pencarian yang cocok persis di-redirect MAL langsung ke halaman detail.
  const redirected = res.url.match(/myanimelist\.net\/anime\/(\d+)\/([^/?#]+)/);
  if (redirected) {
    const stub = {
      malId: Number(redirected[1]),
      malUrl: `https://myanimelist.net/anime/${redirected[1]}/${redirected[2]}`,
      title: decodeURIComponent(redirected[2]).replace(/_/g, " "),
      titleEnglish: null, titleJapanese: null, synonyms: [],
      posterUrl: null, score: null, type: null, year: null,
      studios: [], genres: [], episodes: null
    };
    return [await malWebDetail(stub)];
  }
  const html = await res.text();
  const candidates = [];
  // Tiap hasil: blok picSurround (link + poster) diikuti sel-sel tabel
  // [judul+sinopsis, tipe, episode, skor, ...].
  for (const chunk of html.split("picSurround").slice(1)) {
    const link = chunk.match(/href="https:\/\/myanimelist\.net\/anime\/(\d+)\/([^"]+)"/);
    const img = chunk.match(/<img[^>]*alt="([^"]*)"[^>]*data-src="([^"]+)"/);
    if (!link || !img) continue;
    const cells = [...chunk.matchAll(/<td class="borderClass[^"]*"[^>]*>(.*?)<\/td>/gs)]
      .map((m) => stripTags(m[1]));
    const score = parseFloat(cells[3]);
    candidates.push({
      malId: Number(link[1]),
      malUrl: `https://myanimelist.net/anime/${link[1]}/${link[2]}`,
      title: decodeEntities(img[1]),
      titleEnglish: null, titleJapanese: null, synonyms: [],
      posterUrl: malLargePoster(img[2]),
      score: Number.isFinite(score) ? score : null,
      type: cells[1] || null,
      year: null, studios: [], genres: [], episodes: null
    });
    if (candidates.length >= 12) break;
  }
  return candidates;
}
const detailCache = new Map();
async function malWebDetail(cand) {
  if (detailCache.has(cand.malId)) return detailCache.get(cand.malId);
  const res = await fetchWithRetry(cand.malUrl, { minGap: 650, headers: { "User-Agent": BROWSER_UA, Accept: "text/html" } });
  if (!res.ok) throw new Error(`MAL detail HTTP ${res.status}`);
  const html = await res.text();
  const pick = (re) => { const m = html.match(re); return m ? decodeEntities(m[1]) : null; };
  const linkNames = (label) => {
    const m = html.match(new RegExp(`${label}:<\\/span>(.*?)<\\/div>`, "s"));
    if (!m) return [];
    return [...m[1].matchAll(/<a[^>]*>([^<]+)<\/a>/g)].map((x) => decodeEntities(x[1])).filter(Boolean);
  };
  const aired = pick(/Aired:<\/span>\s*([^<]+)/);
  const yearMatch = aired && aired.match(/(\d{4})/);
  const score = parseFloat(pick(/Score:<\/span>\s*<span[^>]*>([^<]+)/));
  const episodes = parseInt(pick(/Episodes:<\/span>\s*([^<]+)/), 10);
  const synonyms = pick(/Synonyms:<\/span>\s*([^<]+)/);
  const detail = {
    ...cand,
    title: pick(/<meta property="og:title" content="([^"]+)"/) || cand.title,
    titleEnglish: pick(/English:<\/span>\s*([^<]+)/),
    titleJapanese: pick(/Japanese:<\/span>\s*([^<]+)/),
    synonyms: synonyms ? synonyms.split(",").map((s) => s.trim()).filter(Boolean) : [],
    posterUrl: malLargePoster(pick(/<meta property="og:image" content="([^"]+)"/)) || cand.posterUrl,
    score: Number.isFinite(score) ? score : cand.score,
    type: pick(/Type:<\/span>\s*<a[^>]*>([^<]+)/) || cand.type,
    year: yearMatch ? Number(yearMatch[1]) : null,
    studios: linkNames("Studios"),
    genres: [...linkNames("Genres"), ...linkNames("Themes"), ...linkNames("Demographics")],
    episodes: Number.isFinite(episodes) ? episodes : null
  };
  detailCache.set(cand.malId, detail);
  return detail;
}

/* ---------------- pemilihan kandidat terbaik ---------------- */
async function pickBest(query, anime, candidates, enrich) {
  const ranked = candidates
    .map((cand) => ({ cand, ...candidateScore(query, anime, cand) }))
    .sort((a, b) => b.score - a.score);
  if (!ranked.length || ranked[0].sim < 45) return null;
  if (!enrich) return ranked[0].cand;
  // Fallback MAL: tahun belum diketahui dari hasil pencarian, jadi periksa
  // detail 3 kandidat teratas dan nilai ulang dengan tahun yang sebenarnya.
  let best = null;
  for (const entry of ranked.slice(0, 3)) {
    const detail = await enrich(entry.cand);
    const rescored = candidateScore(query, anime, detail);
    if (!best || rescored.score > best.score) best = { cand: detail, ...rescored };
    if (rescored.sim >= 95 && detail.year === anime.year) break;
  }
  return best && best.sim >= 45 ? best.cand : null;
}

/* ---------------- terapkan hasil ke data ---------------- */
function applyResult(anime, cand) {
  if (!anime.titleId && anime.title && anime.title !== cand.title) anime.titleId = anime.title;
  anime.title = cand.title;
  anime.titleEnglish = cand.titleEnglish || null;
  anime.titleJapanese = cand.titleJapanese || null;
  anime.malId = cand.malId;
  anime.malUrl = cand.malUrl;
  if (cand.posterUrl) anime.posterUrl = cand.posterUrl;
  if (typeof cand.score === "number") anime.rating = cand.score;
  if ((!anime.studio || anime.studio === "—") && cand.studios && cand.studios.length)
    anime.studio = cand.studios.join(", ");
  if (cand.genres && cand.genres.length) {
    const seen = new Set((anime.genres || []).map((g) => g.toLowerCase()));
    for (const g of cand.genres) if (!seen.has(g.toLowerCase())) { anime.genres.push(g); seen.add(g.toLowerCase()); }
  }
  if ((anime.totalEpisodes == null) && cand.episodes) anime.totalEpisodes = cand.episodes;
}

function sortKeys(obj) {
  if (Array.isArray(obj)) return obj.map(sortKeys);
  if (obj && typeof obj === "object")
    return Object.fromEntries(Object.keys(obj).sort().map((k) => [k, sortKeys(obj[k])]));
  return obj;
}

/* ---------------- main ---------------- */
async function main() {
  // Probe Jikan sekali di awal: bila jaringan ke api.jikan.moe tertutup,
  // langsung pakai fallback MAL untuk semua judul (hemat waktu retry).
  let useFallback = false;
  try {
    const probe = await throttledFetch("https://api.jikan.moe/v4/anime?q=test&limit=1&sfw=true", { timeout: 15000 });
    if (probe.status >= 500) useFallback = true;
  } catch {
    useFallback = true;
  }
  console.log(useFallback
    ? "Jikan tidak terjangkau dari jaringan ini -> memakai fallback halaman MyAnimeList."
    : "Memakai Jikan API v4 sebagai sumber metadata MAL.");

  const rows = [];
  for (const anime of data.anime) {
    const query = anime.malQuery || anime.altTitle || anime.titleId || anime.title;
    const oldTitle = anime.titleId || anime.title;
    try {
      let cand = null;
      if (!useFallback) {
        try {
          cand = await pickBest(query, anime, await jikanSearch(query), null);
        } catch (err) {
          if (!err.network) throw err;
          console.log(`  (Jikan gagal di tengah jalan: ${err.message} -> beralih ke fallback MAL)`);
          useFallback = true;
        }
      }
      if (useFallback && !cand)
        cand = await pickBest(query, anime, await malWebSearch(query), malWebDetail);
      if (!cand) {
        rows.push([anime.slug, oldTitle, "NOT FOUND", "-", anime.posterUrl ? "ya (lama)" : "tidak"]);
        console.log(`${anime.slug} -> NOT FOUND (query: "${query}")`);
        continue;
      }
      applyResult(anime, cand);
      rows.push([anime.slug, oldTitle, cand.title, cand.malId, cand.posterUrl ? "ya" : "tidak"]);
      console.log(`${anime.slug} -> "${cand.title}" (malId ${cand.malId}${cand.year ? `, ${cand.year}` : ""}${cand.score != null ? `, skor ${cand.score}` : ""})`);
    } catch (err) {
      rows.push([anime.slug, oldTitle, `ERROR: ${err.message}`, "-", "tidak"]);
      console.log(`${anime.slug} -> ERROR ${err.message}`);
    }
  }

  data._catatan = "Data katalog AnimeKu. Edit file ini untuk menambah/mengubah anime, lalu jalankan `npm run build`. "
    + "Judul (title), poster (posterUrl), dan rating disinkronkan dari MyAnimeList lewat `npm run sync:mal` "
    + "(Jikan API; pencarian memakai field malQuery). titleId adalah judul Indonesia/Inggris dari YouTube agar tetap bisa dicari. "
    + "youtubeId adalah ID video episode dari kanal YouTube resmi Muse Indonesia / Ani-One Indonesia (bagian setelah watch?v=).";
  writeFileSync(dataPath, JSON.stringify(sortKeys(data), null, 2) + "\n");

  const found = rows.filter((r) => r[2] !== "NOT FOUND" && !String(r[2]).startsWith("ERROR")).length;
  console.log(`\nSelesai: ${found}/${data.anime.length} judul tersinkron dari MAL. data/anime.json diperbarui.`);
  console.log("Jalankan `npm run build` untuk menerapkan poster & judul MAL ke situs.");
}

main().catch((err) => { console.error("sync:mal gagal:", err); process.exit(1); });
