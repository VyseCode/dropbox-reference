# Boxdrop — Feature Matrix

Fictional brand **Boxdrop**, inspired by Dropbox web. Files are simulated metadata records
(name, size, type, text content for docs) — no real uploads. Every row ships as a vertical
slice: model → Zod → service (authz) → API → UI → seed → test.

Tier 0 = core loop · Tier 1 = product completeness · Tier 2 = depth · Tier 3 = polish.
★ = creative enhancement beyond the reference product.

## Auth & account

| # | Feature | Actor | Workflow | Data/API | UI surface | Edge cases | Tier |
|---|---------|-------|----------|----------|------------|------------|------|
| 1 | Register | Guest | Form → validate → bcrypt hash → JWT cookie → workspace | `POST /api/auth/register` | `/login` register tab | Duplicate email 409, weak password 400, unknown fields 400 | 0 |
| 2 | Login | Guest | Email+password → verify → httpOnly cookie | `POST /api/auth/login` | `/login` | Wrong password 401, unknown email 401 (same message) | 0 |
| 3 | Logout | User | Clear cookie | `POST /api/auth/logout` | Avatar menu | Reused cookie after logout still valid JWT-wise; client drops state | 0 |
| 4 | Session boot check | Guest/User | `GET /me` returns `{user:null}` 200 when unauthenticated | `GET /api/auth/me` | App shell gate | Tampered token → null, never 401 | 0 |
| 5 | Profile settings | User | Edit name, bio, avatar hue; change password | `PATCH /api/users/me` | Settings → Profile | Empty PATCH 400, locked fields 400 | 1 |
| 6 | Preferences | User | Default view (list/grid), theme accent persisted | `PATCH /api/users/me` | Settings → Preferences | Invalid enum 400 | 1 |
| 7 | Plan & quota | User | See used vs plan; simulated upgrade | `GET /api/storage`, `POST /api/storage/upgrade` | Sidebar quota bar, Settings → Plan | Upgrade beyond top plan 409 | 1 |

## Files & folders (core loop)

| # | Feature | Actor | Workflow | Data/API | UI surface | Edge cases | Tier |
|---|---------|-------|----------|----------|------------|------------|------|
| 8 | Browse folder tree | Owner/member | Root → folders → files, breadcrumbs | `GET /api/files?folderId=&view=` | Main list/grid | Foreign folder 404 (ownership hiding) | 0 |
| 9 | Create folder | Editor | Name + parent → insert | `POST /api/files` (kind=folder) | New folder button/modal | Duplicate name in folder 409, viewer 403 | 0 |
| 10 | Create file (simulated) | Editor | Name, type, size, text content → insert | `POST /api/files` (kind=file) | New file modal | Size bounds 400, duplicate 409 | 0 |
| 11 | Rename | Editor | Inline/modal rename | `PATCH /api/files/:id` | Row menu | Empty name 400, duplicate 409 | 0 |
| 12 | Move | Editor | Pick destination folder | `POST /api/files/:id/move` | Move dialog | Move into own descendant 400, cycle guard | 0 |
| 13 | Copy (simulated) | Editor | Duplicate subtree with " (copy)" suffix | `POST /api/files/:id/copy` | Row menu | Deep copy of folder subtree | 1 |
| 14 | Delete → trash | Editor | Soft delete (subtree) | `DELETE /api/files/:id` | Row menu, trash view | Already trashed 404 | 0 |
| 15 | Restore from trash | Owner/editor | Un-trash subtree | `POST /api/files/:id/restore` | Deleted view | Name conflict on restore 409 | 0 |
| 16 | Delete forever | Owner | Hard delete subtree + shares | `DELETE /api/files/:id?permanent=1` | Deleted view | Non-owner 403, non-trashed 400 | 1 |
| 17 | Star / unstar | Member | Toggle star | `PATCH /api/files/:id {starred}` | Star icon, Starred view | Viewer can star own view | 1 |
| 18 | Recent view | Member | Files sorted by updatedAt desc | `GET /api/files?view=recent` | Sidebar Recent | Empty state | 0 |
| 19 | Starred view | Member | Starred files only | `GET /api/files?view=starred` | Sidebar Starred | Empty state | 1 |
| 20 | Deleted view | Owner | Trashed items with restore/delete-forever | `GET /api/files?view=deleted` | Sidebar Deleted files | Empty state | 0 |
| 21 | Search by name/content | Member | `q` matches name or text content | `GET /api/files?q=` | Top search bar | `q=".*"` escaped, min 2 chars, limit clamp | 1 |
| 22 | Sort by name/date/size | Member | Sort param asc/desc | `GET /api/files?sort=&order=` | Column headers | Invalid sort 400 | 1 |
| 23 | Grid/list toggle persisted | User | Preference saved server-side | `PATCH /api/users/me {defaultView}` | View toggle | Persists across reload | 1 |
| 24 | File preview panel | Member | Click file → right panel: metadata, text content for docs, versions, activity | `GET /api/files/:id` | Right preview panel | Folder preview shows children count | 1 |
| 25 | Breadcrumbs | Member | Path segments clickable | `GET /api/files/:id/path` | Header breadcrumb | Root = "All files" | 1 |
| 26 | Multi-select + bulk actions | Editor | Checkbox select → move/delete/star bar | Bulk via existing endpoints | Selection toolbar | Partial failures reported | 2 |

## Sharing

| # | Feature | Actor | Workflow | Data/API | UI surface | Edge cases | Tier |
|---|---------|-------|----------|----------|------------|------------|------|
| 27 | Create share link | Owner/editor | Expiry days + optional password (simulated) → token link | `POST /api/shares` | Share dialog | Expired link 410 on access | 0 |
| 28 | Public link landing | Guest | Open `/s/:token` → metadata; password gate if set | `GET /api/s/:token` | Public page | Wrong password 401, expired 410 | 1 |
| 29 | Transfer download counter ★ | Guest | Each "download" increments counter atomically | `POST /api/shares/:id/download` | Share dialog stats | Counter never decrements | ★1 |
| 30 | Revoke share link | Owner | Delete link | `DELETE /api/shares/:id` | Share dialog / Shared view | Foreign link 404 | 1 |
| 31 | My shares list | Owner | Links with views/downloads/expiry | `GET /api/shares` | Shared view | Empty state | 1 |
| 32 | Shared with me | Member | Folders/files shared to me via memberships | `GET /api/shared-with-me` | Sidebar Shared | Owner's own items excluded | 1 |
| 33 | Folder members + roles | Owner | Invite by email, role viewer/editor, remove, change role | `POST/PATCH/DELETE /api/files/:id/members` | Share dialog → People | Unknown email 404, self-invite 400, viewer edit 403 | 1 |
| 34 | Shared folder editing | Editor member | Editor can create/rename inside shared folder | Files API with membership authz | Shared folder browse | Viewer create → 403 | 1 |
| 35 | Quick-share code panel ★ | Owner | SVG pattern code drawn from token hash (fictional QR-style) | Client-rendered from token | Share dialog | Labeled fictional | ★2 |
| 52 | Branded transfer links | Owner/editor | Title, message, accent color + logo initial, download cap, require-email gate on share links | `POST /api/shares` branding fields; cap enforced atomically in `shares-service` (410 at cap) | Share dialog branding controls + live preview, public `/s/:token` page, My share links cap progress | Legacy links render with defaults; email gate 400 without email; cap race-safe via conditional `$inc` | 1 |

## Activity, insights, collections (creative)

| # | Feature | Actor | Workflow | Data/API | UI surface | Edge cases | Tier |
|---|---------|-------|----------|----------|------------|------------|------|
| 36 | Activity log | Member | Every mutation logged; feed per user/file | `GET /api/activity` | Activity panel + view | Cursor pagination | 1 |
| 37 | File version history ★ | Editor | Edit content creates version; restore any version | `GET /api/files/:id/versions`, `POST .../restore` | Preview panel → Versions | Restore creates new version (no data loss) | ★1 |
| 38 | Smart collections ★ | Owner | Rules: type + age/size → auto-grouped virtual folder | `POST /api/collections`, `GET .../items` | Sidebar Smart collections | Rules evaluated live, never stale copies | ★1 |
| 39 | Space insights ★ | Owner | Largest files, duplicates (same name+size), type breakdown | `GET /api/insights` | Insights view | Duplicates simulated by name+size match | ★2 |
| 40 | Storage quota bar | User | Used bytes vs plan quota, % bar | `GET /api/storage` | Sidebar footer | Over-quota warning state | 1 |

## Platform polish

| # | Feature | Actor | Workflow | Data/API | UI surface | Edge cases | Tier |
|---|---------|-------|----------|----------|------------|------------|------|
| 41 | Health check | Ops | `GET /api/health` pings DB | `GET /api/health` | — | 503 when DB down | 0 |
| 42 | Error envelope | All | `{ok:false,error:{code,message,details?}}` everywhere | `lib/errors.ts` | Toasts + inline errors | No stack/DB leakage | 0 |
| 43 | Ownership-hiding 404s | All | Foreign resources → 404 not 403 | Services | — | Visible-but-forbidden → 403 | 0 |
| 44 | Clamped pagination | All | limit clamp 1..100, cursor walk | `lib/pagination.ts` | Lists | Tampered cursor 400 | 1 |
| 45 | Toasts + optimistic UI | User | Create/rename/star/delete confirmations | Client | Toast stack | Failure rolls back with error toast | 3 |
| 46 | Keyboard shortcuts | User | `/` focus search, `g` grid toggle, Esc closes layers | Client | Help modal (`?`) | Ignored while typing in inputs | 3 |
| 47 | Responsive layout | User | ≥1024 full, 768–1023 icon rail, <768 single pane | CSS tokens | All screens | No horizontal scroll | 2 |
| 48 | Loading skeletons | User | Geometry-mirroring skeletons | Client | Lists/panels | — | 3 |
| 49 | Empty states | User | Icon + copy + CTA per view | Client | Every list view | — | 3 |
| 50 | Simulated labeling | All | "Simulated file — no real upload" badges | Client | Preview, create dialog | — | 1 |
