# Next.js Project Structure Rules (English filenames only)

## Folders
- `src/components/ui/` — primitives, flat, PascalCase, one component per file.
  Button, Card, Dialog, Input, Select, Table, TableHeader, TableBody, TableRow,
  TableHead, TableCell, Toolbar, SearchInput, FilterSelect, Pagination.
  No subfolders. No business logic.
- `src/components/layout/` — shell: DashboardLayout, Sidebar, Header.
  DashboardLayout accepts { children } and renders <main>{children}</main>.
- `src/components/templates/` — composed templates:
  DashboardTemplate, LoginTemplate, DataPageTemplate.
- `src/components/DataManager.jsx` — single shared data source/role entry point
  and all data-manager implementations.
- `src/components/DataTable.jsx` — shared configurable data table.
- `src/components/templates/columns/` — kebab-case per entity:
  staff-columns.jsx, school-columns.jsx, student-columns.jsx,
  teacher-columns.jsx, subject-columns.jsx, rfid-card-columns.jsx,
  attendance-columns.jsx, shift-columns.jsx.

## App Router
- Routes: `src/app/(dashboard)/<entity>/page.jsx`.
- Attendance routes: `attendance/cards`, `attendance/reports`, `attendance/shifts`.
- Every page.jsx is a thin wrapper that imports ONE template and renders it.
- `src/app/(dashboard)/layout.jsx` wraps children in <DashboardLayout>.
- No `_components/` folders inside `src/app/`. No UI primitives inside `src/app/`.

## Naming
- English filenames only. No Indonesian names (absensi, kartu, laporan, shift).
- Components: PascalCase. Folders/columns: kebab-case.
- Named exports only. Default exports only for page.jsx and layout.jsx.

## Imports
- Use `@/` alias. Import UI from `@/components/ui/<Name>`,
  layout from `@/components/layout/<Name>`, templates from `@/components/templates/<Name>`.

## Reuse
- Every data-list route uses `<DataManager>`; configure it with `title`,
  `columns`, `searchKey`, and a data `role` or data/loading callbacks.
- Import it from `@/components/DataManager`; import the shared table from
  `@/components/DataTable` when composing a custom data view.
- People roles are `karyawan`, `pengajar`, `student`, `school`, and `subject`.
  Attendance data roles are `cards`, `reports`, and `shifts`.
- `DataTable` owns shared search, column-driven filters, pagination, refresh,
  and Excel export. Import is supplied by the data source when supported.
- DataPageTemplate accepts grouped columns as arrays of up to two fields; the
  fields render stacked in one table column. `options` or `option` controls
  searchBar, filterButton, refreshButton, importButton, exportButton, and
  insertButton.
- FilterDialog and ImportDialog are generic and shared.
- Do NOT duplicate search/filter/table logic or create entity-specific page
  templates. Keep all data-manager logic in DataManager.jsx.
