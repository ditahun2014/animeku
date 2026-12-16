# AnimeKu — Website Katalog Anime Statis

Website katalog anime subtitle Indonesia yang **100% statis** (HTML/CSS/JS hasil generate), siap diunggah ke **GitHub** dan di-host gratis di **Cloudflare Pages**. Episode diputar lewat **embed YouTube resmi Muse Indonesia / Ani-One Indonesia** — tidak ada file video yang di-hosting sendiri dan tidak ada tombol download.

> Nama "AnimeKu", logo, dan email kontak (`halo@example.com`) adalah **placeholder** yang bebas diganti. Judul, poster, dan rating diambil dari **MyAnimeList** (lihat `npm run sync:mal` di bawah). Ganti nama situs di `data/anime.json` bagian `site`, dan `baseUrl` dengan domain kamu (dipakai untuk `sitemap.xml` dan `robots.txt`).

## Struktur proyek

```
animeku-site/
├── data/
│   └── anime.json      # Data katalog (edit file ini untuk menambah anime)
├── scripts/
│   └── sync-mal.mjs    # Sinkronisasi poster & judul dari MyAnimeList
├── src/
│   ├── styles.css      # Semua styling
│   ├── app.js          # JavaScript klien (filter, carousel, player, live search, dll)
│   └── favicon.svg
├── build.mjs           # Generator halaman statis (Node.js murni)
├── package.json
└── dist/               # Hasil build (dibuat otomatis, jangan diedit manual)
```

Tidak ada dependency npm — cukup Node.js versi 18 ke atas.

## Menjalankan di lokal

```bash
npm run build     # generate situs ke folder dist/
npm run preview   # serve dist/ di http://localhost:3000
```

Atau satu perintah: `npm run dev` (build lalu serve).

## Deploy ke Cloudflare Pages

1. Unggah folder proyek ini ke repository GitHub.
2. Di dashboard Cloudflare: **Workers & Pages → Create → Pages → Connect to Git**, pilih repository-nya.
3. Isi pengaturan build:
   - **Framework preset:** None
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
4. Klik **Save and Deploy**. Setiap `git push` berikutnya akan men-deploy ulang otomatis.

Folder `dist/` dan `node_modules/` sudah masuk `.gitignore`, jadi yang diunggah hanya source-nya.

## Poster & judul dari MyAnimeList (`npm run sync:mal`)

Judul yang tampil adalah **judul default MAL** (biasanya romaji Jepang, mis. *Ansatsu Kyoushitsu*), poster diambil dari **cdn.myanimelist.net**, dan rating memakai skor MAL. Untuk memperbaruinya:

```bash
npm run sync:mal   # ambil metadata terbaru dari MAL ke data/anime.json
npm run build      # terapkan ke situs
```

Cara kerjanya:

- Sumber utama **Jikan API v4** (`api.jikan.moe`, API tidak resmi MAL — API resmi MAL butuh client ID). Bila Jikan tidak terjangkau dari jaringanmu, script otomatis memakai fallback membaca halaman pencarian/detail MAL, dengan hasil field yang sama.
- Pencarian tiap anime memakai field **`malQuery`** di `data/anime.json`. Isi dengan judul romaji yang tepat, terutama untuk judul ambigu/season tertentu, contoh: `"malQuery": "Haikyuu!! To the Top"`, `"malQuery": "Gintama'"`, `"malQuery": "Doraemon (2005)"`. Bila `malQuery` kosong, dipakai `altTitle`/`title`.
- Hasil terbaik dipilih dengan skor kemiripan judul + kecocokan tipe & tahun, bukan asal hasil pertama, jadi season tidak tertukar.
- Yang ditulis balik: `malId`, `malUrl`, `posterUrl`, `title` (judul default MAL), `titleEnglish`, `titleJapanese`, `rating` (skor MAL), serta studio/genre/total episode yang masih kosong. Judul lama (Indonesia/Inggris dari YouTube) disimpan sebagai **`titleId`** agar tetap bisa dicari. `slug`, `youtubeId`, dan `channel` tidak diubah, jadi URL dan player tetap sama.
- Judul yang tidak ditemukan di MAL dibiarkan apa adanya (poster fallback thumbnail YouTube) dan dilaporkan sebagai `NOT FOUND`.
- Script aman dijalankan berulang (idempotent) dan menghormati rate limit (jeda antar-request + retry saat 429/5xx).

Di semua halaman, poster memakai `posterUrl` MAL; bila gambar gagal dimuat, browser otomatis beralih ke thumbnail YouTube episode terbaru (`onerror`).

## Live search

Search di header adalah **live search**: mulai mengetik dan hasil langsung muncul sebagai dropdown (maks. 8 hasil, lengkap dengan thumbnail poster MAL, judul, tipe/tahun/status, rating, dan genre). Navigasi keyboard: `↑`/`↓` memilih, `Enter` membuka hasil terpilih (atau halaman pencarian bila tidak ada yang dipilih), `Esc` menutup. Indeks pencarian (`dist/assets/search-index.json`) di-fetch sekali saat search pertama dipakai, lalu di-cache di memori.

Pencarian mencocokkan judul default MAL, judul Inggris/Jepang, judul Indonesia lama (`titleId`), genre, dan channel — jadi mencari "pernikahan kunang" tetap menemukan *Hotaru no Yomeiri*. Halaman `/search/` juga live: mengetik di search bar besar langsung memperbarui grid hasil dan URL tanpa reload.

## Menambah / mengubah anime

Semua data ada di `data/anime.json`. Setiap anime punya format:

```json
{
  "slug": "judul-anime",
  "title": "Judul Anime",
  "altTitle": "Judul Alternatif",
  "malQuery": "Judul Romaji untuk pencarian MAL",
  "type": "TV",
  "status": "Ongoing",
  "year": 2026,
  "season": "Fall",
  "studio": "Nama Studio",
  "source": "Manga",
  "duration": "24 menit",
  "totalEpisodes": null,
  "genres": ["Action", "Fantasy"],
  "synopsis": "Sinopsis 2-3 kalimat bahasa Indonesia.",
  "rating": 8.25,
  "scheduleDay": "Senin",
  "scheduleTime": "22:30",
  "channel": "Muse Indonesia",
  "episodes": [
    { "number": 1, "title": "Episode 1", "youtubeId": "ID_VIDEO_YOUTUBE", "date": "2026-12-15" }
  ]
}
```

Catatan pengisian:

- `slug`: huruf kecil dan tanda hubung, dipakai di URL (`/anime/{slug}/` dan `/{slug}-{nomor}-subtitle-indonesia/`).
- `type`: `TV`, `Movie`, `OVA`, `ONA`, atau `Special`. `status`: `Ongoing`, `Completed`, atau `Upcoming`.
- `youtubeId`: bagian setelah `watch?v=` pada URL video episode di kanal resmi Muse Indonesia / Ani-One Indonesia.
- `malQuery`: judul romaji untuk dicari di MAL oleh `npm run sync:mal`. Setelah sinkronisasi, `title` menjadi judul default MAL, `posterUrl` poster MAL, dan judul lamamu tersimpan di `titleId`. Anime baru yang belum disinkronkan tetap tampil dengan judul yang kamu tulis dan poster thumbnail YouTube.
- `scheduleDay`/`scheduleTime`: hari dan jam tayang WIB untuk halaman jadwal; isi `null` bila sudah tamat.
- `rating`: skor MAL setelah `npm run sync:mal`; sebelum itu angka contoh yang bebas kamu ubah.
- Genre baru otomatis dibuatkan halaman `/genre/{genre}/`.

Setelah mengedit, jalankan `npm run build` lagi (atau push ke GitHub agar Cloudflare Pages men-deploy ulang).

## Halaman yang tergenerate

| URL | Isi |
| --- | --- |
| `/` | Homepage: hero carousel, Update Terbaru, Trending, Ongoing |
| `/anime/` | Katalog grid + filter genre/studio/season/status/tipe/subtitle + urutan |
| `/anime/list-mode/` | Katalog A-Z |
| `/anime/{slug}/` | Detail anime + daftar episode |
| `/{slug}-{NN}-subtitle-indonesia/` | Halaman episode + player embed YouTube |
| `/jadwal-rilis-anime/` | Jadwal rilis per hari |
| `/genre/` dan `/genre/{slug}/` | Indeks dan halaman genre |
| `/search/?s=kata` | Hasil pencarian |
| `/tentang/`, `/dmca/`, `/privacy-policy/`, `/terms/` | Halaman informasi |
| `/404.html`, `/robots.txt`, `/sitemap.xml` | Standar situs statis |

Preset katalog lewat query string: `/anime/?status=ongoing`, `?status=completed`, `?type=movie`, `?batch=1`, `?order=update`, `?order=rating`, `?season=Fall-2026`.

> Catatan pencarian: situs referensi memakai `/?s=...`, tetapi untuk hosting statis halaman khusus `/search/?s=...` lebih benar (homepage tidak perlu memuat logika pencarian), jadi form search di header mengarah ke sana.

## Catatan sumber video

- Video **tidak** diunduh atau di-hosting ulang; player memuat embed `youtube-nocookie.com` dari kanal resmi Muse Indonesia / Ani-One Indonesia hanya setelah tombol play diklik.
- Ketersediaan episode mengikuti lisensi dan kebijakan channel sumber (bisa dibatasi wilayah atau embed dimatikan); setiap halaman episode menyediakan tombol cadangan **"Tonton di YouTube"**.
- Sinopsis ditulis sendiri; poster dan judul default diambil dari MyAnimeList (metadata lewat Jikan API / halaman MAL), dengan thumbnail YouTube sebagai cadangan.
