# ThreadForge — Penjana Post Threads Clickbait

Threads post generator berbahasa Melayu (Malaysia) yang menggunakan **OpenRouter** untuk menjana copy clickbait untuk produk affiliate anda. Setiap post dijana dalam Bahasa Melayu kasual ala Malaysia, dioptimumkan untuk had 500 aksara Threads (badan 400 aksara + link affiliate ±100 aksara).

## ✨ Ciri-ciri

- **Prompt Bahasa Melayu (Malaysia)** — tidak sekali-kali Bahasa Indonesia
- **Clickbait hook** — curiosity gap, bold claim, storytime, hot take, FOMO, dan banyak lagi
- **Jana sehingga 3 variasi** post serentak
- **Streaming masa nyata** — copy muncul ketika AI menulis, dengan bar kemajuan + pemasa
- **Batal** — hentikan penjanaan bila-bila masa
- **Sejarah** — setiap post yang dijana disimpan secara automatik (localStorage) dan boleh dimuat semula
- **Kiraan aksara langsung** — `N/400` untuk badan post, amaran merah jika melebihi 500 keseluruhan
- **API key disimpan dalam pelayar sahaja** (localStorage) — tidak pernah meninggalkan komputer anda

## 🚀 Cara guna

1. **Dapatkan API key OpenRouter** di https://openrouter.ai/keys
2. Masukkan key di medan "Kunci API OpenRouter" dan tekan **Simpan tetapan**
3. Pilih model (atau taip ID model tersuai)
4. Taip produk yang anda promosikan + link affiliate anda
5. Pilih tone/vibe dan tekan **Jana post**
6. Salin post yang dijana atau simpan untuk kegunaan kemudian melalui **Sejarah**

## 🖥️ Jalankan secara lokal

GitHub Pages tidak menyokong PHP/backend, jadi alat ini berjalan sepenuhnya di pelayar:

```bash
python -m http.server 8000
```

Kemudian buka `http://localhost:8000`.

> Nota: Jangan buka `index.html` terus melalui `file://` — sesetengah pelayar menyekat panggilan API OpenRouter.

## 📦 Struktur fail

```
├── index.html          # Antara muka pengguna (Tailwind CSS)
├── css/
│   └── styles.css      # Gaya tambahan (tone pills, progress, dll.)
├── js/
│   └── app.js          # Logik: OpenRouter, streaming, sejarah, timer
├── README.md
└── LICENSE
```

## ☁️ Deploy ke GitHub Pages

1. Buat repository di GitHub (cth. `threadforge`)
2. Push semua fail ini ke branch `main`
3. Pergi ke **Settings → Pages** dan pilih *Deploy from a branch* → `main` → `/ (root)`
4. Selesai! Alat boleh diakses di `https://<username>.github.io/threadforge/`

## 🔒 Privasi

Alat ini 100% sebelah pelanggan (client-side). Kunci API OpenRouter anda disimpan hanya dalam `localStorage` pelayar dan dihantar terus ke OpenRouter — tiada server perantara, tiada pangkalan data.

> **Amaran:** Kerana ia sebelah pelanggan, sesiapa yang membuka halaman boleh menggunakan kunci API mereka sendiri. Jangan masukkan kunci dengan had kredit tinggi jika anda kongsi URL secara terbuka.

## 📄 Lesen

[MIT](LICENSE) © Hanafi Hassan

---

Built by [Hanafi Hassan](https://github.com/xhanafix)