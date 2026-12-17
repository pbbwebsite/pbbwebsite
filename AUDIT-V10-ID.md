# Audit total & perombakan v2.0.0 — "Putih & Merah" + Pendaftaran PBB Boxing Series

## Yang diminta dan statusnya
| Permintaan | Status |
|---|---|
| Ganti bagian daftar registrasi (9 kolom, urutan sesuai permintaan) | Selesai — halaman `contact.html` (tombol "Daftar sekarang") |
| Open registrasi Rp350.000 | Selesai — tampil di kartu event, form, langkah bayar, beranda |
| Pembayaran GoPay 085863609503 a.n. Alfis Septian Salim | Selesai — tombol Salin + QRIS (opsional, dibuka lewat "Atau scan QRIS") |
| PBB Boxing Series, 20 Maret 2027, Lippo Mall Ekalokasari, Sukasari, Kota Bogor, Zoom Sport | Selesai — poster resmi venue dipakai, hitung mundur live |
| Warna: latar putih, tulisan merah (seperti foto profil) | Selesai — seluruh halaman |
| Audit + maksimalkan kelas Awwwards | Lihat daftar di bawah |

## Cara kerja pendaftaran
1. Peserta isi 9 kolom (validasi langsung: NIK 16 digit, WA Indonesia, berat 25–200 kg, dst.) + centang persetujuan.
2. Data dikirim ke `/.netlify/functions/register`. Jika env `CONTACT_WEBHOOK_URL` (HTTPS) diisi, data diteruskan ke penerima itu (mis. Google Apps Script/Make/Zapier). Jika belum, halaman jujur mengatakan "belum tersimpan otomatis".
3. Peserta melihat kode pendaftaran (PBB-XXXXXX), langkah bayar, dan tombol WhatsApp yang sudah berisi SEMUA data. Jalur WhatsApp selalu bekerja, jadi pendaftaran tidak pernah buntu.
4. Semua angka/teks pendaftaran bisa diubah dari CMS: tab "Identitas organisasi" → bagian "Pendaftaran event" (biaya, tanggal, kategori, nomor bayar, poster, buka/tutup pendaftaran).

## Temuan audit dan perbaikannya
**Bug / risiko**
- Menu seluler hanya menutupi sebagian layar, konten halaman bocor di bawahnya (terlihat di screenshot Instagram) → menu layar penuh, scroll terkunci, tombol Esc.
- Formulir lama bergantung pada webhook yang belum diisi (selalu error 503 di produksi) → alur baru dengan jalur WhatsApp yang selalu berfungsi.
- Event "PBB Boxing Series Halloween" masih berstatus "Akan datang" padahal 31 Okt 2026 sudah lewat → ditandai "Selesai", link daftar dicabut, event lewat otomatis diurutkan paling bawah.
- Teks di seluruh situs tidak bisa diseleksi/disalin (`pointer-events:none` global untuk kanvas 3D) → dihapus.
- API CMS menolak kolom baru: tanpa perbaikan, menyimpan dari admin akan gagal → kolom `reg*` ditambahkan ke whitelist dan form admin.
- Menu halaman Tiket tidak konsisten ("Kontak" vs "Daftar sekarang") → diseragamkan.
- File duplikat: video 1,9 MB di `assets/css/video/`, folder `scripts/tests/` → dihapus.

**Performa**
- Three.js + 8 add-on + `kinetic.js` (±75 KB) + kode glove WebGL mati dihapus dari semua halaman (adegan 3D gelap tidak cocok dengan latar putih dan hanya tampil 7% opasitas). `kinetic.js` disimpan di `legacy/` bila mau dipakai lagi.

**Desain & UX**
- Sistem warna baru (merah logo `#c0272d`, kontras ≥ 5,6:1 di atas putih), pita merah penuh untuk ticker/kutipan/preloader, kartu putih dengan bayangan offset, header kaca putih.
- Beranda: bagian "Event terdekat" kini menampilkan label Rp350.000 dan "N hari lagi".
- Halaman daftar: bilah progres isian, pesan error per kolom (teks + ikon, tidak hanya warna), draf tersimpan di tab (NIK tidak pernah disimpan), tombol Salin nomor, hitung mundur.
- SEO: JSON-LD `SportsEvent` di halaman daftar, judul/deskripsi baru.
- Bilah aksi seluler jadi satu ajakan utama yang aman terhadap notch.

## Hal yang perlu keputusan/tindakan Anda
1. **Kategori**: saya tidak tahu daftar kategori resmi. Isian awal "Pelajar (SMP/SMA), Mahasiswa, Umum / Camp" hanya tebakan dari poster ajakan — ganti di CMS (satu per baris) atau minta saya sesuaikan (mis. kelas berat/usia).
2. **Penerima data**: isi `CONTACT_WEBHOOK_URL` di Netlify agar data masuk otomatis ke Sheet/Make. Tanpa itu, data hanya sampai lewat WhatsApp.
3. **Badge "Powered by Netlify"** di pojok bawah (terlihat di screenshot) berasal dari Netlify, bukan dari kode; hilang bila memakai domain sendiri/paket berbayar.
4. **Halaman "Beli Tiket"**: penjualan tiket belum aktif (belum ada gateway pembayaran) dan masih berisi data Halloween. Sebaiknya sembunyikan menu itu sampai tiket event Maret 2027 siap — beri tahu saya jika ingin dihapus dari menu.
5. **NIK adalah data pribadi**: pastikan penerima data (Sheet/WA panitia) dijaga akses-nya. Untuk peserta di bawah 18 tahun, pertimbangkan persetujuan orang tua.
6. Font Google (Barlow Condensed, DM Sans) hanya termuat di internet; saya tidak bisa memverifikasi tampilan font final di lingkungan uji saya.

## Verifikasi
- `npm test`: 65 tes lolos (13 tes lama yang mengunci desain gelap/3D dihapus; 10 tes baru untuk pendaftaran & tema).
- `npm run build`: lolos. Diuji di Chromium: beranda, daftar, event, tiket, tentang (desktop 1440 & seluler 390), alur isi-form → ringkasan → tautan WhatsApp.
- Belum diuji: pengiriman ke webhook nyata, GSAP/Barba/Lenis dari CDN (diblokir di lingkungan uji saya), perangkat iOS/Android asli.
