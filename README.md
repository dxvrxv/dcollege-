# Deni’s College Admin

The administration app is built with the Next.js App Router and Supabase. It uses shared UI components and centralized feature configuration.

## Run locally

1. Run `supabase/migration.sql`, then `supabase/security.sql`, in the Supabase SQL Editor.
2. Create an admin account under Authentication → Users, then disable public sign-ups.
3. Copy `.env.example` to `.env.local` and add your project URL and anonymous key.
4. Run `npm install`, then `npm run dev`, and open http://localhost:3000.

> Install dependencies once and commit `package-lock.json` to keep dependency versions locked.

## Deploy to Vercel

1. Push this repository to GitHub.
2. In Vercel, select *Add New → Project* and choose the repository. Next.js is detected automatically.
3. Under *Settings → Environment Variables*, set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`, then deploy. `NEXT_PUBLIC_*` values are read at build time, so changing them requires a redeploy.

## Project structure

```text
src/app/
  layout.jsx                 Font, theme, toast, and confirmation host
  login/page.jsx             Sign-in page
  (app)/layout.jsx           Sidebar and auth guard for app routes
  (app)/page.jsx             Dashboard
  (app)/siswa/               Student page and route-local components
  (app)/_components/         Shared teacher and employee pages/dialogs
  (app)/absensi/page.jsx     Attendance pages
  api/attendance/tap/        ESP32 RFID attendance endpoint
src/components/              Shared application components
src/components/ui/           Dialog, Card, Button, and Input primitives
src/hooks/                   Reusable cross-page hooks
src/lib/
  shared/                    App config, Supabase, theme, formatting, feedback, and XLSX
  students/                  Student config, filters, helpers, and Excel workflows
  people/                    Teacher/employee role config, filters, and Excel workflows
  attendance/                Attendance helpers
  schools/                   School name source
supabase/                     SQL migrations and row-level security
```

## Configuration and UI components

Branding, the default theme, browser color, and storage keys are configured in `src/lib/shared/app-config.js`. Shared UI primitives are in `src/components/ui/`, and reusable cross-page hooks are in `src/hooks/`. Color tokens are defined near the top of `src/app/globals.css`. Light mode is the default, and dark mode is available from the theme control.

Student import, export, and filter configuration is in `src/lib/students/`. Excel template columns and teacher/employee role settings are in `src/lib/people/config.js`. Existing identities or email addresses are used to match imported people.

## RFID attendance

1. Set up the `users`, `shifts`, and `attendances` tables with `schema.sql`, then run `supabase/people-schema.sql` and `supabase/attendance-policies.sql` so signed-in admins can manage records. If `people-schema.sql` was applied previously, run its current version to add teacher/employee profile fields and allow `users.rfid_uid` to be empty before a card is assigned. Profiles include instructor code, identity number, gender, birth date, email, phone, address, education, start date, status, subjects or position, and work unit.
2. Add server-only environment variables to `.env.local`: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `DEVICE_SECRET_KEY`, `TZ_OFFSET_MINUTES`, and `MIN_GAP_SECONDS`. The optional display variable `NEXT_PUBLIC_TZ_OFFSET_MINUTES` defaults to 420 (WIB) and should match `TZ_OFFSET_MINUTES`.
3. Open **Absensi → Data Kartu** → **Tambah kartu RFID**. Choose Pelajar, Pengajar, or Karyawan, then enter a UID or select **Scan UID** and tap an unregistered card on the ESP32. Scan sessions last two minutes.
4. The ESP32 continues to use the existing RFID attendance endpoint; no firmware changes are required.
5. Adjust the available “Mata pelajaran yang diajar” list in `src/lib/people/config.js`. Multiple subjects can be selected.
6. Teacher and employee pages support filtering, Excel template imports, and filtered exports.
7. The attendance page refreshes automatically every 15 seconds when viewing the current day.
8. **Absensi → Data Kartu** can change a UID, unlink a card without deleting attendance history, or enable/disable attendance access.

The dashboard summarizes active students, teachers, employees, and today's attendance. Its **Pendaftaran & Pendapatan** chart shows daily, monthly, and all-time registration and revenue details on hover. Revenue is calculated from `rincian_biaya.total` by registration date, not from received-payment records. **Data Anggota** contains the Pelajar, Pengajar, and Karyawan pages.

## Add a page and navigation item

1. Create `src/app/(app)/jadwal/page.jsx`:

   ```jsx
   export const metadata = { title: 'Jadwal' };
   export default function Page() {
     return <div className="head"><div><h1>Jadwal</h1></div></div>;
   }
   ```

2. Add an item with `href: '/jadwal'` to `NAVIGATION_ITEMS` in `src/lib/shared/constants.js`. The sidebar and dashboard cards are generated automatically.

## Security notes

The anonymous key is public; Supabase row-level security (`supabase/security.sql`) protects the data. Never commit a `service_role` key. Sign-in is checked client-side as in the previous version, while database access is enforced by row-level security.
