# Next.js Project Structure Rules

## Folder Structure
- `components/ui/` — primitives only. One component per file, PascalCase.
  Examples: `Button.jsx`, `Card.jsx`, `Dialog.jsx`, `Input.jsx`, `Table.jsx`, `Select.jsx`, `Toolbar.jsx`, `SearchInput.jsx`, `FilterSelect.jsx`, `Pagination.jsx`
  - NO nested folders inside `components/ui/`.
  - NO business logic. Props + styling only.
- `components/layout/` — shell/layout templates. PascalCase.
  Examples: `DashboardLayout.jsx`, `Sidebar.jsx`, `Header.jsx`
  - Must accept `{ children }` and render `<main>{children}</main>`.
- `components/templates/` — composed page templates. PascalCase.
  Examples: `DataTablePage.jsx`, `DataTable.jsx`
- `components/templates/columns/` — per-entity column configs. kebab-case.
  Examples: `user-columns.jsx`, `school-columns.jsx`, `student-columns.jsx`, `teacher-columns.jsx`, `subject-columns.jsx`

## App Router Rules
- Pages live in `app/(dashboard)/<entity>/page.jsx` and must only compose templates.
- `app/(dashboard)/layout.jsx` wraps children in `<DashboardLayout>`.
- Never put UI primitives directly inside `app/`.

## Component Rules
- Use function components + named exports.
- Import primitives from `@/components/ui/<Name>`.
- Import templates from `@/components/templates/<Name>`.
- Import layouts from `@/components/layout/<Name>`.
- Use Tailwind CSS for styling.
- No default exports except Next.js `page.jsx` / `layout.jsx`.

## DataTablePage Template Contract
`DataTablePage` must accept:
- `title: string`
- `columns: Array<{ key: string, label: string }>`
- `data: Array<object>`
- `searchKey: string`
- `filters?: Array<{ key: string, label: string, options: Array<{ value: string, label: string }> }>`
- `onSearch?: (value: string) => void`
- `onFilter?: (key: string, value: string) => void`

## Reuse Rule
To add a new entity page (users, schools, students, teachers, subjects):
1. Create `components/templates/columns/<entity>-columns.jsx` exporting `<entity>Columns`.
2. Create `app/(dashboard)/<entity>/page.jsx` that renders `<DataTablePage>`.
3. Do NOT duplicate search/filter/table logic — reuse `DataTablePage`.
4. Do NOT create new files in `components/ui/` unless the primitive is truly generic.
