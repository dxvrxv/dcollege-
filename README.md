# Deni’s College Admin

Aplikasi admin (Next.js App Router + Supabase) dengan komponen UI bersama dan konfigurasi terpusat.

## Menjalankan di komputer
1. Di Supabase SQL Editor jalankan `supabase/migration.sql`, lalu `supabase/security.sql`.
2. Buat akun admin di Authentication → Users, lalu matikan pendaftaran publik.
3. `cp .env.example .env.local` dan isi URL + anon key proyek Anda.
4. `npm install` lalu `npm run dev` → buka http://localhost:3000

> Jalankan `npm install` sekali dan **commit `package-lock.json`** supaya versi dependensi terkunci.

## Deploy ke Vercel
1. Push folder ini ke GitHub.
2. Vercel → *Add New → Project* → pilih repo (framework Next.js terdeteksi otomatis).
3. *Settings → Environment Variables*: isi `NEXT_PUBLIC_SUPABASE_URL` dan `NEXT_PUBLIC_SUPABASE_ANON_KEY`, lalu Deploy.
   (Variabel `NEXT_PUBLIC_*` dibaca saat build; ubah nilainya = redeploy.)

## Struktur
```
src/app/
  layout.jsx            font, tema, toast/konfirmasi
  login/page.jsx        halaman masuk
  (app)/layout.jsx      sidebar + auth guard untuk semua halaman di dalam grup ini
  (app)/page.jsx        dashboard
  (app)/siswa/          halaman Pelajar + komponen route-local
  (app)/_components/    halaman dan dialog bersama Pengajar/Karyawan
  (app)/absensi/page.jsx halaman absensi (data dari tabel attendances)
  api/attendance/tap/   endpoint untuk ESP32 (RFID)
src/components/         komponen aplikasi bersama
src/components/ui/      Dialog, Card, Button, Input
src/hooks/              hook reusable lintas halaman
src/lib/
  shared/               konfigurasi aplikasi, Supabase, tema, format, notifikasi, XLSX
  students/             konfigurasi, filter, helper, dan Excel Pelajar
  people/               konfigurasi peran, filter, dan Excel Pengajar/Karyawan
  attendance/           helper absensi
  schools/              sumber nama sekolah
supabase/               SQL migrasi + keamanan (RLS)
```

## Konfigurasi dan komponen UI
Branding, tema awal, warna browser, dan kunci penyimpanan berada di `src/lib/shared/app-config.js`.
Komponen bersama bergaya shadcn berada di `src/components/ui/` dan hook lintas halaman
di `src/hooks/`. Token warna terpusat di awal `src/app/globals.css`; tema terang adalah
default dan tema gelap tetap tersedia dari tombol tema.

Pengaturan impor, ekspor, dan filter Pelajar ada di `src/lib/students/`. Pengaturan kolom
template Excel dan pilihan peran Pengajar/Karyawan ada di `src/lib/people/config.js`;
identitas atau email yang sudah ada dipakai untuk mencocokkan data impor.

## Absensi RFID
1. Jalankan skema tabel `users`, `shifts`, `attendances` (schema.sql), lalu `supabase/people-schema.sql` dan `supabase/attendance-policies.sql` agar admin yang login dapat mengelola data.
   Jika `people-schema.sql` sudah pernah dijalankan, jalankan ulang versi terbaru agar field profil Pengajar/Karyawan tersedia dan `users.rfid_uid` boleh kosong sebelum kartu dipasang. Profil mencakup kode pengajar, NIK/identitas, jenis kelamin, tanggal lahir, email, ponsel, alamat, pendidikan, tanggal mulai, status, mata pelajaran atau posisi dan unit kerja.
2. Env tambahan di `.env.local` (server saja): `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `DEVICE_SECRET_KEY`, `TZ_OFFSET_MINUTES`, `MIN_GAP_SECONDS`.
   Env opsional untuk tampilan: `NEXT_PUBLIC_TZ_OFFSET_MINUTES` (default 420 = WIB, samakan dengan `TZ_OFFSET_MINUTES`).
3. Buka menu **Absensi → Data Kartu** → **Tambah kartu RFID**. Pilih Pelajar/Pengajar/Karyawan, lalu ketik UID atau klik **Scan UID** dan tap kartu yang belum terdaftar pada ESP32; sesi scan berlaku 2 menit.
4. Scan menggunakan endpoint absensi RFID yang sudah dipakai ESP32; firmware PlatformIO tidak perlu diubah.
5. Daftar pilihan “Mata pelajaran yang diajar” dapat disesuaikan pada `src/lib/people/config.js`; pilih beberapa mata pelajaran dengan mencentang kotaknya.
6. Halaman Pengajar dan Karyawan mendukung filter, impor dari template Excel, serta ekspor data yang sudah difilter.
7. Halaman absensi memuat ulang otomatis tiap 15 detik saat melihat hari ini.
8. Menu **Absensi → Data Kartu** dapat mengubah UID, melepas kartu tanpa menghapus riwayat, atau menonaktifkan/mengaktifkan pengguna untuk absensi.

Dashboard menampilkan ringkasan pelajar aktif, pengajar, karyawan, absensi hari ini, serta grafik **Pendaftaran & Pendapatan** dengan detail pendapatan saat bar di-hover dan rentang harian, bulanan, serta seluruh tahun riwayat pendaftaran. Pendapatan grafik dijumlahkan dari `rincian_biaya.total` berdasarkan tanggal pendaftaran, bukan catatan pembayaran yang diterima. Menu **Data Anggota** berisi Pelajar, Pengajar, dan Karyawan.

## Menambah halaman/menu
1. Buat `src/app/(app)/jadwal/page.jsx`:
   ```jsx
   export const metadata = { title: 'Jadwal' };
   export default function Page() {
     return <div className="head"><div><h1>Jadwal</h1></div></div>;
   }
   ```
2. Di `src/lib/shared/constants.js`, beri entri `jadwal` pada `NAV` sebuah `href: '/jadwal'`. Sidebar dan kartu di dashboard muncul otomatis.

## Catatan keamanan
Anon key terlihat oleh publik; yang melindungi data adalah RLS (`supabase/security.sql`). Jangan pernah menaruh `service_role` key di repo ini. Pemeriksaan login dilakukan di sisi klien (sama seperti versi lama); akses data tetap ditegakkan oleh RLS di database.
