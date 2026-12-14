# Boxdrop — Dropbox-inspired file storage reference clone

Boxdrop is an independent reference implementation inspired by Dropbox web, built for learning. It is **not affiliated with or endorsed by Dropbox, Inc.** All people, companies, files, and data are fictional. Files are **simulated metadata records** (name, size, type, and text content for documents) — no real bytes are uploaded or transferred.

**Brand:** Boxdrop · **Port:** 4009 · **Database:** `dropbox_ref` (`mongodb://127.0.0.1:27017/dropbox_ref`)

## Features

### Auth & account
- Register / log in / log out with bcryptjs password hashing (cost 12) and a `jose` JWT in an httpOnly cookie
- `GET /api/auth/me` returns `{user:null}` with 200 when unauthenticated (client boot check)
- Settings dialog: profile (name, bio, avatar hue, password change), preferences (default list/grid view persisted server-side), plan & storage

### Files & folders (core loop)
- Folder tree browsing with breadcrumbs, list and grid views (toggle persisted per user)
- Create folder / create simulated file (kind, size, searchable text content)
- Rename, move (with cycle guard), copy (deep subtree copy with "(copy)" suffix), star/unstar
- Delete → trash, restore (falls back to root if the original folder is gone), delete forever (owner only, cascades shares)
- Recent, Starred, Deleted files, and Shared with me views
- Search by file name **and** document text content (regex-escaped, min 2 chars, clamped)
- Sort by name / date / size, asc/desc, with keyset cursor pagination
- Multi-select with bulk actions (star, unstar, move, trash, restore, delete forever) via `POST /api/files/bulk`
- Right preview panel: metadata, text content preview + inline edit for docs, version history, per-file activity

### Sharing
- Share links with expiry (1/7/30 days or never) and optional password; public landing page at `/s/:token`
- Branded transfers: optional display title, sender message, accent color + logo initial, a download cap (enforced atomically — 410 once reached), and a require-email gate (recipient email stored as fictional metadata, never sent to); "My share links" shows cap progress and the last recipient
- Transfer counters: views and downloads increment atomically; expired links return 410
- Revoke links; "My share links" view lists all links with counters
- Folder/file members with viewer/editor roles (invite by email, change role, remove) — enforced server-side
- Shared-folder descendants inherit the folder's role (viewer children are read-only, editor children editable)

### Activity, quota & plans
- Activity log for every mutation (per-user feed and per-file feed, cursor paginated)
- Storage quota bar (used vs plan quota) in the sidebar; simulated plan upgrades (Basic 2 GB → Plus 2 TB → Professional 3 TB)

### Platform polish
- Central `{ok, data, meta}` / `{ok:false, error:{code,message,details?}}` envelope; ownership-hiding 404s; clamped pagination; Zod validation at every boundary (`.strict()`, locked identity fields on PATCH)
- Toasts, keyboard shortcuts (`/` search, `g` view toggle, `?` help, `Esc` close), skeletons, empty/error states, responsive layout (drawer sidebar + preview drawer on small screens)
- Inline SVG icon system (no emoji as UI icons), CSS-variable design tokens, fictional brand throughout

## Creative enhancements

Beyond the core Dropbox feature set, Boxdrop adds five original enhancements:

1. **Smart collections** — rule-based virtual folders (file types + max age + minimum size) evaluated live against your files; they update automatically as files change and never hold stale copies. Create them from the sidebar "New" menu.
2. **File version history with restore** — editing a document's text saves the previous content as a version (up to 20 kept); any version can be restored from the preview panel, and restoring itself preserves the current content as a new version, so nothing is ever lost.
3. **Transfer links with download counts + expiry** — share links carry view/download counters, optional expiry and password, and a public landing page; owners watch counters move in real time in the Share dialog and the "My share links" view.
4. **Space insights with duplicate finder** — largest files, likely duplicates (same name + size heuristic with reclaimable-space estimate), and usage-by-type breakdown, computed live from metadata.
5. **Quick-share code panel** — each share link renders a fictional QR-style SVG pattern derived from the token hash (clearly labeled decorative/not scannable) for a fast visual handoff feel.

## Scalability notes

- **Modular monolith:** thin routes (validate → `requireUser` → service → envelope); services own business logic + authorization; repositories are the Mongoose models. No business rules in routes, no DB access in components.
- **Indexes match queries:** compound `{ownerId, parentId, trashedAt, nameLower}`, `{ownerId, trashedAt, updatedAt:-1, _id:-1}` for recent/cursor feeds, `{"members.userId":1}` for shared views, text index on name/content, unique `seedKey`/`token`/`email`.
- **Cursor (keyset) pagination** for file lists and activity: opaque base64 `{createdAt, id, v}` cursors, `limit+1` probe, server-clamped limits (1–100). No deep-offset collapse.
- **Lean + batched hydration:** every query uses `.lean()` + projections + limits; list endpoints aggregate-project versions to counts only (no version text in list payloads); member lookups use one `$in` query + `Map`.
- **Stateless auth:** JWT in httpOnly cookie; no server-side session memory. Single pooled Mongoose connection cached on `globalThis`.
- **Realtime-ready seam:** mutations publish domain events via `lib/events.ts#publish()` (currently a logged no-op) so an SSE/WebSocket gateway can fan out later without touching services or routes.
- **Production changes:** swap the simulated file store for object storage (S3-compatible) behind the same service layer, add real email/password-reset adapters, rate limiting on auth/search, and Atlas/sharding by changing only `lib/db.ts`.

## Setup

Prerequisites: Node 20+, a local MongoDB on `127.0.0.1:27017`.

```bash
npm install
cp .env.example .env.local   # then set a real JWT_SECRET (>= 32 chars)
npm run seed                 # idempotent — safe to run twice
npm run dev                  # http://127.0.0.1:4009
# or: npm run build && npm run start
```

## Environment

| Variable | Required | Example | Purpose |
|----------|----------|---------|---------|
| `MONGODB_URI` | yes | `mongodb://127.0.0.1:27017/dropbox_ref` | Mongo connection string (own `<slug>_ref` database) |
| `JWT_SECRET` | yes (≥32 chars) | `change-me-...` | HS256 signing secret for the session cookie |
| `PORT` | no (default 4009) | `4009` | Assigned port for this clone |

`.env.example` is committed; the real `.env.local` is git-ignored and never committed.

## Demo accounts

All seeded accounts share the password **`Demo1234!`** (bcrypt-hashed in the DB).

| Email | Name | Plan | Suggested first action |
|-------|------|------|------------------------|
| `demo@example.test` | Alex Rivera | plus | Explore Work/Personal/Photos/Projects; open the Q3 launch plan share link |
| `maya@example.test` | Maya Chen | plus | Editor on Work — create a file inside the shared folder |
| `jonas@example.test` | Jonas Weber | basic | Viewer on Work — try editing (403) and browsing children |
| `priya@example.test` | Priya Nair | professional | Viewer on Projects; owner of "Launch assets (Priya)" shared to demo |
| `sam@example.test` | Sam Okafor | basic | Editor on Photos |
| `lena@example.test` | Lena Fischer | plus | Plain account with an empty workspace (empty states) |

Seeded share links: `/s/bxdemo_q3launchplan7f3ka9` (open), `/s/bxdemo_cabintrip8d2me4` (open, no expiry), `/s/bxdemo_presskit5t9qw2` (password `press2026`), `/s/bxdemo_olddeck3x7pz1` (expired → 410), `/s/bxdemo_heroassets9k2x7` (branded transfer: email-gated, download cap 5, 2 used).

Seed counts (verified by running `npm run seed` twice): **6 users, 57 files/folders, 5 shares, 3 smart collections, 10 activity events.**

## Checks

```bash
npm run lint        # eslint
npm run typecheck   # next typegen + tsc --noEmit (strict)
npm test            # node:test unit tests (validation, permissions, pagination)
npm run build       # production build
npm run seed        # seed (idempotent)
npm run seed        # second run must be a no-op with identical counts
npm run start       # prod server on 4009 (in another terminal)
npm run smoke       # HTTP smoke matrix against http://127.0.0.1:4009
```

## API

All responses use the envelope `{ ok: true, data, meta? }` or `{ ok: false, error: { code, message, details? } }`. Auth = httpOnly JWT cookie required.

| Method | Path | Auth | Summary | Errors |
|--------|------|------|---------|--------|
| GET | `/api/health` | no | DB ping | 503 when DB down |
| POST | `/api/auth/register` | no | Create account, set cookie | 400 weak/unknown fields, 409 duplicate email |
| POST | `/api/auth/login` | no | Log in, set cookie | 401 bad credentials |
| POST | `/api/auth/logout` | cookie | Clear cookie | — |
| GET | `/api/auth/me` | optional | `{user}` or `{user:null}` | never 401 |
| PATCH | `/api/users/me` | yes | Profile/preferences/password | 400 empty patch, locked fields |
| GET | `/api/files` | yes | List: `folderId`, `view` (folder/recent/starred/deleted/shared), `q`, `sort`, `order`, `limit`, `cursor` | 400 bad query/short search |
| POST | `/api/files` | yes | Create folder or simulated file | 403 viewer, 409 duplicate name |
| GET | `/api/files/:id` | yes | File + breadcrumb path | 404 hidden/nonexistent |
| PATCH | `/api/files/:id` | yes | Rename / star / edit content (creates version) | 403 viewer edit |
| DELETE | `/api/files/:id` | yes | Trash (soft delete) | 403 viewer |
| DELETE | `/api/files/:id?permanent=1` | yes | Delete forever (+ shares cascade) | 400 not trashed, 403 non-owner |
| POST | `/api/files/:id/move` | yes | Move to `parentId` (null = root) | 400 into own descendant |
| POST | `/api/files/:id/copy` | yes | Deep copy subtree | 403 viewer |
| POST | `/api/files/:id/restore` | yes | Restore from trash | 400 not trashed, 409 name conflict |
| POST | `/api/files/bulk` | yes | Bulk trash/restore/star/unstar/move/deleteForever (≤50 ids) | per-item failures in `data.failed` |
| GET | `/api/files/:id/versions` | yes | Version history (newest first) | 404 hidden |
| POST | `/api/files/:id/versions/:vid/restore` | yes | Restore a version (current kept as new version) | 403 viewer |
| GET/POST | `/api/files/:id/members` | yes | List members / invite by email+role | 404 unknown email, 409 duplicate |
| PATCH/DELETE | `/api/files/:id/members/:userId` | yes | Change role / remove member | 403 non-owner |
| GET | `/api/shares` | yes | My share links with counters | — |
| POST | `/api/shares` | yes | Create link (`fileId`, `expiresInDays?`, `password?`, branding: `title?`, `message?`, `accentColor?`, `logoInitial?`, `maxDownloads?`, `requireEmail?`) | 403 viewer, 400 bad branding |
| POST | `/api/s/:token` | no | Public link access (view counter++; email gate returns `requiresEmail`) | 401 wrong password, 410 expired/capped/gone |
| DELETE | `/api/shares/:id` | yes | Revoke link | 404 foreign link |
| POST | `/api/s/:token` | no | Public link access (view counter++) | 401 wrong password, 410 expired/gone |
| POST | `/api/shares/:token/download` | no | Simulated download (counter++) | 401/410 as above |
| GET | `/api/shared-with-me` | yes | Items shared to me (incl. descendants) | — |
| GET | `/api/activity` | yes | Activity feed (`fileId?`, `limit`, `cursor`) | — |
| GET | `/api/storage` | yes | Used/quota/plan/counts | — |
| POST | `/api/storage/upgrade` | yes | Simulated plan upgrade | 409 not an upgrade |
| GET | `/api/insights` | yes | Largest files, duplicates, by-kind usage | — |
| GET/POST | `/api/collections` | yes | Smart collections (live counts) | 400 bad rules |
| DELETE | `/api/collections/:id` | yes | Delete collection | 404 foreign |
| GET | `/api/collections/:id/items` | yes | Live rule-matched files | 404 foreign |

## Simulation boundary

- **Real:** authentication (bcrypt + JWT cookie), authorization (owner/editor/viewer enforced in services), CRUD state machines, trash/restore, sharing permissions, counters (atomic `$inc`), pagination, search, quota math, activity logging, seeding.
- **Simulated:** file bytes (metadata + text content only — "downloads" return metadata and increment a counter), plan payments (upgrades are free and instant), share-link delivery (no email is sent), the quick-share code pattern (decorative, not scannable).
- **Seam:** `lib/services/*` is the boundary — routes depend only on services; replacing simulated storage with real object storage means changing the file/share services, not routes or UI. Simulated state is labeled in the UI ("Simulated file", "simulated download", plan prices marked simulated).

## Known limitations

- No real file upload/download of bytes; content is text metadata capped at 20,000 chars per file.
- No realtime push: lists refresh on mutation/navigation (the `publish()` event seam is ready for SSE/WebSocket).
- Logout clears the cookie client-side; a copied JWT remains valid until expiry (7 days) — no server-side revocation list.
- Search is substring/regex over name + text content (no ranking, no stemming); leading-wildcard regex is escaped for safety.
- Duplicate detection in insights is a name+size heuristic, not content hashing.
- Copy/move of very deep trees is sequential per node (fine at reference scale; a queue/worker would batch this in production).
- Single-folder-level sharing only: members are granted per item; there are no groups/teams or link-based editing.
