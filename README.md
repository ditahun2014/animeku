# AnimeKu — Website Katalog Anime Statis

Website katalog anime subtitle Indonesia yang **100% statis** (HTML/CSS/JS hasil generate), siap diunggah ke **GitHub** dan di-host gratis di **Cloudflare Pages**. Episode diputar lewat **embed YouTube resmi Muse Indonesia / Ani-One Indonesia** — tidak ada file video yang di-hosting sendiri dan tidak ada tombol download.

> Nama "AnimeKu", logo, email kontak (`halo@example.com`), dan angka rating adalah **placeholder/contoh** yang bebas diganti. Ganti nama situs di `data/anime.json` bagian `site`, dan `baseUrl` dengan domain kamu (dipakai untuk `sitemap.xml` dan `robots.txt`).

## Struktur proyek

```
animeku-site/
├── data/
│   └── anime.json      # Data katalog (edit file ini untuk menambah anime)
├── src/
│   ├── styles.css      # Semua styling
│   ├── app.js          # JavaScript klien (filter, carousel, player, dll)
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

## Menambah / mengubah anime

Semua data ada di `data/anime.json`. Setiap anime punya format:

```json
{
  "slug": "judul-anime",
  "title": "Judul Anime",
  "altTitle": "Judul Alternatif",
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
- `youtubeId`: bagian setelah `watch?v=` pada URL video episode di kanal resmi Muse Indonesia / Ani-One Indonesia. Poster otomatis memakai thumbnail YouTube video tersebut.
- `scheduleDay`/`scheduleTime`: hari dan jam tayang WIB untuk halaman jadwal; isi `null` bila sudah tamat.
- `rating`: angka contoh yang bebas kamu ubah.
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
- Sinopsis ditulis sendiri; poster memakai thumbnail resmi YouTube.
