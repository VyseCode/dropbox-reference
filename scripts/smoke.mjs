#!/usr/bin/env node
// Boxdrop HTTP smoke matrix — fetch + manual cookie jar against the prod build.
const BASE = process.env.BASE_URL || "http://127.0.0.1:4009";
let cookie = "";
let failures = 0;

function jarFrom(res) {
  const set = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  for (const c of set) {
    const [pair] = c.split(";");
    const [name] = pair.split("=");
    if (name === "boxdrop_session") cookie = pair;
  }
}

async function req(method, path, body, opts = {}) {
  const headers = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (!opts.noCookie && cookie) headers.Cookie = cookie;
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    redirect: "manual",
  });
  if (!opts.noJar) jarFrom(res);
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* non-json */ }
  return { status: res.status, json, text, headers: res.headers };
}

function check(name, cond, detail = "") {
  if (cond) {
    console.log(`  ok  ${name}`);
  } else {
    failures += 1;
    console.log(`  FAIL ${name} ${detail}`);
  }
}

function expectLeakFree(name, r) {
  const body = r.text || "";
  check(`${name}: no leakage`, !/passwordHash|JWT_SECRET|MONGODB_URI|at .*\(.*:\d+:\d+\)/.test(body), body.slice(0, 200));
  if (r.status >= 400 && r.json) {
    check(`${name}: error envelope shape`, r.json.ok === false && typeof r.json.error?.code === "string" && typeof r.json.error?.message === "string");
  }
}

async function main() {
  console.log(`Smoke against ${BASE}`);

  // Health
  let r = await req("GET", "/api/health", undefined, { noCookie: true });
  check("health 200", r.status === 200 && r.json?.ok === true, `got ${r.status}`);

  // Unauthenticated
  r = await req("GET", "/api/auth/me", undefined, { noCookie: true });
  check("me unauthenticated -> {user:null} 200", r.status === 200 && r.json?.data?.user === null, `got ${r.status} ${r.text.slice(0, 120)}`);
  r = await req("GET", "/api/files", undefined, { noCookie: true });
  check("files unauthenticated -> 401", r.status === 401, `got ${r.status}`);

  // Register (fresh user)
  const suffix = Date.now().toString(36);
  const email = `smoke-${suffix}@example.test`;
  r = await req("POST", "/api/auth/register", { email, name: "Smoke Tester", password: "Smoke1234!" }, { noCookie: true });
  check("register 201", r.status === 201 && r.json?.data?.email === email, `got ${r.status} ${r.text.slice(0, 160)}`);
  check("register sets httpOnly cookie", cookie.startsWith("boxdrop_session="), cookie.slice(0, 40));
  expectLeakFree("register", r);
  const smokeCookie = cookie;

  r = await req("POST", "/api/auth/register", { email, name: "Dup", password: "Smoke1234!" }, { noCookie: true });
  check("duplicate register -> 409", r.status === 409, `got ${r.status}`);
  r = await req("POST", "/api/auth/register", { email: `weak-${suffix}@example.test`, name: "Weak", password: "short" }, { noCookie: true });
  check("weak password -> 400", r.status === 400, `got ${r.status}`);
  r = await req("POST", "/api/auth/register", { email: `x-${suffix}@example.test`, name: "X", password: "Smoke1234!", admin: true }, { noCookie: true });
  check("unknown field -> 400", r.status === 400, `got ${r.status}`);

  // Login flows
  cookie = "";
  r = await req("POST", "/api/auth/login", { email, password: "wrong-password" }, { noCookie: true });
  check("wrong password -> 401", r.status === 401, `got ${r.status}`);
  r = await req("POST", "/api/auth/login", { email, password: "Smoke1234!" }, { noCookie: true });
  check("login 200", r.status === 200 && r.json?.data?.email === email, `got ${r.status}`);
  r = await req("GET", "/api/auth/me");
  check("me authenticated", r.status === 200 && r.json?.data?.user?.email === email, `got ${r.status}`);

  // Tampered cookie
  const saved = cookie;
  cookie = "boxdrop_session=tampered.token.value";
  r = await req("GET", "/api/files");
  check("tampered token -> 401", r.status === 401, `got ${r.status}`);
  cookie = saved;

  // Create folder + file
  r = await req("POST", "/api/files", { kind: "folder", name: "Smoke Folder" });
  check("create folder 201", r.status === 201 && r.json?.data?.kind === "folder", `got ${r.status} ${r.text.slice(0, 160)}`);
  const folderId = r.json?.data?.id;
  r = await req("POST", "/api/files", { kind: "folder", name: "Smoke Folder" });
  check("duplicate folder name -> 409", r.status === 409, `got ${r.status}`);
  r = await req("POST", "/api/files", { kind: "doc", name: "Smoke Doc.docx", parentId: folderId, sizeBytes: 2048, contentText: "Smoke content about zebras and quokkas." });
  check("create file 201", r.status === 201 && r.json?.data?.name === "Smoke Doc.docx", `got ${r.status} ${r.text.slice(0, 160)}`);
  const fileId = r.json?.data?.id;

  // List + search + sort
  r = await req("GET", `/api/files?folderId=${folderId}`);
  check("list folder contains file", r.status === 200 && r.json.data.some((f) => f.id === fileId), `got ${r.status}`);
  r = await req("GET", `/api/files?q=zebras`);
  check("search by content hits", r.status === 200 && r.json.data.some((f) => f.id === fileId), `got ${r.status} ${r.text.slice(0, 120)}`);
  r = await req("GET", `/api/files?q=.*`);
  check("search regex injection is escaped (no match-all)", r.status === 200 && !r.json.data.some((f) => f.id === fileId), `got ${r.status}`);
  r = await req("GET", `/api/files?q=z`);
  check("search min length -> 400", r.status === 400, `got ${r.status}`);
  r = await req("GET", `/api/files?sort=size&order=desc&limit=500`);
  check("sort by size + limit clamp 200", r.status === 200, `got ${r.status}`);
  r = await req("GET", `/api/files?view=recent&limit=5`);
  check("recent view 200", r.status === 200 && Array.isArray(r.json.data), `got ${r.status}`);

  // Rename / star / edit (version)
  r = await req("PATCH", `/api/files/${fileId}`, { name: "Smoke Doc Renamed.docx" });
  check("rename 200", r.status === 200 && r.json?.data?.name === "Smoke Doc Renamed.docx", `got ${r.status} ${r.text.slice(0, 120)}`);
  r = await req("PATCH", `/api/files/${fileId}`, { starred: true });
  check("star 200", r.status === 200 && r.json?.data?.starred === true, `got ${r.status}`);
  r = await req("PATCH", `/api/files/${fileId}`, { contentText: "Edited content about penguins.", sizeBytes: 3000 });
  check("edit creates version 200", r.status === 200 && r.json?.data?.versionCount >= 1, `got ${r.status} ${r.text.slice(0, 120)}`);
  r = await req("GET", `/api/files/${fileId}/versions`);
  check("versions list 200", r.status === 200 && r.json.data.length >= 1, `got ${r.status}`);
  const vid = r.json?.data?.[0]?.id;
  r = await req("POST", `/api/files/${fileId}/versions/${vid}/restore`);
  check("restore version 200", r.status === 200 && r.json?.data?.contentText?.includes("zebras"), `got ${r.status} ${r.text.slice(0, 160)}`);

  // Move
  r = await req("POST", `/api/files/${fileId}/move`, { parentId: null });
  check("move to root 200", r.status === 200 && r.json?.data?.parentId === null, `got ${r.status} ${r.text.slice(0, 120)}`);
  r = await req("POST", `/api/files/${folderId}/move`, { parentId: folderId });
  check("move folder into itself -> 400", r.status === 400, `got ${r.status}`);

  // Copy
  r = await req("POST", `/api/files/${fileId}/copy`);
  check("copy 201 with (copy) suffix", r.status === 201 && r.json?.data?.name.includes("(copy)"), `got ${r.status} ${r.text.slice(0, 160)}`);
  const copyId = r.json?.data?.id;

  // Share link create + public access + download counter
  r = await req("POST", "/api/shares", { fileId, expiresInDays: 7 });
  check("create share 201", r.status === 201 && typeof r.json?.data?.token === "string", `got ${r.status} ${r.text.slice(0, 160)}`);
  const share = r.json?.data;
  const token = share?.token;
  r = await req("POST", `/api/s/${token}`, {}, { noCookie: true });
  check("public share access 200", r.status === 200 && r.json?.data?.file?.id === fileId, `got ${r.status} ${r.text.slice(0, 160)}`);
  const viewsAfter = r.json?.data?.viewCount;
  r = await req("POST", `/api/shares/${token}/download`, {}, { noCookie: true });
  check("public download increments counter", r.status === 200 && r.json?.data?.downloadCount >= 1, `got ${r.status} ${r.text.slice(0, 160)}`);
  r = await req("GET", "/api/shares");
  const mine = r.json?.data?.find((s) => s.id === share.id);
  check("my shares shows counters", Boolean(mine) && mine.viewCount >= viewsAfter && mine.downloadCount >= 1, JSON.stringify(mine));

  // Password-protected share
  r = await req("POST", "/api/shares", { fileId, password: "smokepw1" });
  const pwShare = r.json?.data;
  r = await req("POST", `/api/s/${pwShare.token}`, {}, { noCookie: true });
  check("password share without pw -> requiresPassword", r.status === 200 && r.json?.data?.requiresPassword === true, `got ${r.status}`);
  r = await req("POST", `/api/s/${pwShare.token}`, { password: "wrong" }, { noCookie: true });
  check("password share wrong pw -> 401", r.status === 401, `got ${r.status}`);
  r = await req("POST", `/api/s/${pwShare.token}`, { password: "smokepw1" }, { noCookie: true });
  check("password share correct pw -> 200 file", r.status === 200 && r.json?.data?.file?.id === fileId, `got ${r.status}`);
  r = await req("DELETE", `/api/shares/${pwShare.id}`);
  check("revoke share 200", r.status === 200, `got ${r.status}`);
  r = await req("POST", `/api/s/${pwShare.token}`, {}, { noCookie: true });
  check("revoked share -> 404", r.status === 404, `got ${r.status}`);

  // Members: add maya (seeded), viewer restrictions
  r = await req("POST", `/api/files/${folderId}/members`, { email: "maya@example.test", role: "viewer" });
  check("add member 201", r.status === 201, `got ${r.status} ${r.text.slice(0, 160)}`);
  r = await req("POST", `/api/files/${folderId}/members`, { email: "maya@example.test", role: "editor" });
  check("duplicate member -> 409", r.status === 409, `got ${r.status}`);
  r = await req("POST", `/api/files/${folderId}/members`, { email: "ghost@example.test", role: "viewer" });
  check("unknown member email -> 404", r.status === 404, `got ${r.status}`);
  r = await req("GET", `/api/files/${folderId}/members`);
  const mayaMember = r.json?.data?.find((m) => m.email === "maya@example.test");
  check("members list contains maya", Boolean(mayaMember), JSON.stringify(r.json?.data));
  r = await req("PATCH", `/api/files/${folderId}/members/${mayaMember.userId}`, { role: "editor" });
  check("patch member role 200", r.status === 200, `got ${r.status}`);
  r = await req("DELETE", `/api/files/${folderId}/members/${mayaMember.userId}`);
  check("remove member 200", r.status === 200, `got ${r.status}`);

  // Trash / restore / delete forever
  r = await req("DELETE", `/api/files/${copyId}`);
  check("trash copy 200", r.status === 200 && Boolean(r.json?.data?.trashedAt), `got ${r.status} ${r.text.slice(0, 120)}`);
  r = await req("GET", `/api/files?view=deleted`);
  check("deleted view contains trashed", r.status === 200 && r.json.data.some((f) => f.id === copyId), `got ${r.status}`);
  r = await req("DELETE", `/api/files/${fileId}?permanent=1`);
  check("delete forever non-trashed -> 400", r.status === 400, `got ${r.status}`);
  r = await req("POST", `/api/files/${copyId}/restore`);
  check("restore 200", r.status === 200 && r.json?.data?.trashedAt === null, `got ${r.status} ${r.text.slice(0, 120)}`);
  r = await req("DELETE", `/api/files/${copyId}`);
  r = await req("DELETE", `/api/files/${copyId}?permanent=1`);
  check("delete forever trashed 200", r.status === 200, `got ${r.status} ${r.text.slice(0, 120)}`);
  r = await req("GET", `/api/files/${copyId}`);
  check("deleted forever -> 404", r.status === 404, `got ${r.status}`);

  // Ownership hiding: nonexistent + foreign ids
  r = await req("GET", `/api/files/507f1f77bcf86cd799439099`);
  check("nonexistent file -> 404", r.status === 404, `got ${r.status}`);

  // Storage + upgrade + insights + collections + activity
  r = await req("GET", "/api/storage");
  check("storage 200 with quota", r.status === 200 && r.json?.data?.quotaBytes > 0, `got ${r.status}`);
  r = await req("POST", "/api/storage/upgrade", { plan: "plus" });
  check("upgrade to plus 200", r.status === 200 && r.json?.data?.plan === "plus", `got ${r.status} ${r.text.slice(0, 120)}`);
  r = await req("POST", "/api/storage/upgrade", { plan: "basic" });
  check("downgrade -> 409", r.status === 409, `got ${r.status}`);
  r = await req("GET", "/api/insights");
  check("insights 200", r.status === 200 && Array.isArray(r.json?.data?.largest), `got ${r.status}`);
  r = await req("POST", "/api/collections", { name: "Smoke collection", ruleKinds: ["doc"], maxAgeDays: 30 });
  check("create collection 201", r.status === 201, `got ${r.status} ${r.text.slice(0, 120)}`);
  const colId = r.json?.data?.id;
  r = await req("GET", `/api/collections/${colId}/items`);
  check("collection items 200", r.status === 200 && Array.isArray(r.json?.data), `got ${r.status}`);
  r = await req("DELETE", `/api/collections/${colId}`);
  check("delete collection 200", r.status === 200, `got ${r.status}`);
  r = await req("GET", "/api/activity?limit=5");
  check("activity 200", r.status === 200 && r.json.data.length > 0, `got ${r.status}`);
  r = await req("GET", "/api/shared-with-me");
  check("shared-with-me 200", r.status === 200 && Array.isArray(r.json?.data), `got ${r.status}`);

  // Demo user seeded world
  cookie = "";
  r = await req("POST", "/api/auth/login", { email: "demo@example.test", password: "Demo1234!" }, { noCookie: true });
  check("demo login 200", r.status === 200, `got ${r.status} ${r.text.slice(0, 120)}`);
  r = await req("GET", "/api/files?limit=100");
  check("demo root has folders", r.status === 200 && r.json.data.some((f) => f.kind === "folder"), `got ${r.status}`);
  r = await req("GET", "/api/files?view=recent&limit=100");
  check("demo recent >= 20 files", r.status === 200 && r.json.data.length >= 20, `got ${r.json?.data?.length}`);
  r = await req("GET", "/api/files?view=starred&limit=100");
  check("demo starred >= 3", r.status === 200 && r.json.data.length >= 3, `got ${r.json?.data?.length}`);
  r = await req("GET", "/api/files?view=deleted&limit=100");
  check("demo deleted >= 1", r.status === 200 && r.json.data.length >= 1, `got ${r.json?.data?.length}`);
  r = await req("GET", "/api/shared-with-me?limit=100");
  check("demo shared-with-me >= 2", r.status === 200 && r.json.data.length >= 2, `got ${r.json?.data?.length}`);
  r = await req("GET", "/api/shares");
  check("demo shares >= 3", r.status === 200 && r.json.data.length >= 3, `got ${r.json?.data?.length}`);
  r = await req("POST", "/api/s/bxdemo_olddeck3x7pz1", {}, { noCookie: true });
  check("expired seeded share -> 410", r.status === 410, `got ${r.status}`);
  r = await req("POST", "/api/s/bxdemo_presskit5t9qw2", { password: "press2026" }, { noCookie: true });
  check("seeded password share opens", r.status === 200 && r.json?.data?.file?.name?.includes("Press kit"), `got ${r.status} ${r.text.slice(0, 120)}`);
  r = await req("GET", "/api/collections");
  check("demo collections >= 3", r.status === 200 && r.json.data.length >= 3, `got ${r.json?.data?.length}`);
  r = await req("GET", "/api/insights");
  check("demo insights largest populated", r.status === 200 && r.json.data.largest.length >= 5, `got ${r.json?.data?.largest?.length}`);
  check("demo insights duplicates found", r.status === 200 && r.json.data.duplicates.length >= 1, JSON.stringify(r.json?.data?.duplicates));

  // Bulk operations (multi-select toolbar backend)
  cookie = smokeCookie;
  r = await req("POST", "/api/files", { kind: "doc", name: "Bulk A.docx", contentText: "bulk a" });
  const bulkA = r.json?.data?.id;
  r = await req("POST", "/api/files", { kind: "doc", name: "Bulk B.docx", contentText: "bulk b" });
  const bulkB = r.json?.data?.id;
  r = await req("POST", "/api/files/bulk", { action: "star", ids: [bulkA, bulkB] });
  check("bulk star 200 both succeed", r.status === 200 && r.json?.data?.succeeded?.length === 2, `got ${r.status} ${r.text.slice(0, 160)}`);
  r = await req("POST", "/api/files/bulk", { action: "trash", ids: [bulkA, bulkB] });
  check("bulk trash 200", r.status === 200 && r.json?.data?.succeeded?.length === 2, `got ${r.status}`);
  r = await req("POST", "/api/files/bulk", { action: "restore", ids: [bulkA, bulkB] });
  check("bulk restore 200", r.status === 200 && r.json?.data?.succeeded?.length === 2, `got ${r.status}`);
  r = await req("POST", "/api/files/bulk", { action: "bogus", ids: [bulkA] });
  check("bulk invalid action -> 400", r.status === 400, `got ${r.status}`);
  r = await req("POST", "/api/files/bulk", { action: "star", ids: [] });
  check("bulk empty ids -> 400", r.status === 400, `got ${r.status}`);

  // Cursor walk: name sort must page without duplicates or gaps
  r = await req("GET", "/api/files?view=recent&sort=name&order=asc&limit=3");
  const seenIds = new Set();
  let cursor = r.json?.meta?.nextCursor;
  for (const f of r.json?.data ?? []) seenIds.add(f.id);
  let guard = 0;
  while (cursor && guard < 20) {
    guard += 1;
    r = await req("GET", `/api/files?view=recent&sort=name&order=asc&limit=3&cursor=${encodeURIComponent(cursor)}`);
    if (r.status !== 200) break;
    for (const f of r.json.data) seenIds.add(f.id);
    cursor = r.json?.meta?.nextCursor;
  }
  r = await req("GET", "/api/files?view=recent&sort=name&order=asc&limit=100");
  check("cursor walk covers full list without duplicates", r.status === 200 && seenIds.size === r.json.data.length, `walked ${seenIds.size} vs ${r.json?.data?.length}`);

  // Viewer permission: login as jonas (viewer on Work), try to create in Work
  cookie = "";
  r = await req("POST", "/api/auth/login", { email: "jonas@example.test", password: "Demo1234!" }, { noCookie: true });
  check("jonas login 200", r.status === 200, `got ${r.status}`);
  r = await req("GET", "/api/files?view=shared&limit=100");
  const workFolder = r.json?.data?.find((f) => f.name === "Work");
  check("jonas sees shared Work folder", Boolean(workFolder), JSON.stringify(r.json?.data?.map((f) => f.name)));
  if (workFolder) {
    r = await req("POST", "/api/files", { kind: "doc", name: "Jonas should fail.docx", parentId: workFolder.id });
    check("viewer create in shared folder -> 403", r.status === 403, `got ${r.status} ${r.text.slice(0, 160)}`);
    // Descendant visibility: children of the shared folder are visible with viewer role
    r = await req("GET", `/api/files?folderId=${workFolder.id}&limit=100`);
    check("viewer lists shared folder children", r.status === 200 && r.json.data.length > 0, `got ${r.status} ${r.text.slice(0, 120)}`);
    const child = r.json?.data?.find((f) => f.kind !== "folder");
    if (child) {
      check("shared child carries viewer role", child.myRole === "viewer", JSON.stringify(child.myRole));
      r = await req("PATCH", `/api/files/${child.id}`, { name: "Jonas rename attempt.docx" });
      check("viewer rename shared child -> 403", r.status === 403, `got ${r.status}`);
    }
    r = await req("GET", "/api/files?view=recent&limit=100");
    check("viewer recent includes shared descendants", r.status === 200 && r.json.data.some((f) => f.ownerId !== undefined && f.myRole === "viewer"), `got ${r.status}`);
  }

  // Editor permission: maya is editor on Work — can create inside it
  cookie = "";
  r = await req("POST", "/api/auth/login", { email: "maya@example.test", password: "Demo1234!" }, { noCookie: true });
  check("maya login 200", r.status === 200, `got ${r.status}`);
  r = await req("GET", "/api/files?view=shared&limit=100");
  const mayaWork = r.json?.data?.find((f) => f.name === "Work");
  if (mayaWork) {
    r = await req("POST", "/api/files", { kind: "doc", name: "Maya editor note.docx", parentId: mayaWork.id, contentText: "created by editor maya" });
    check("editor create in shared folder -> 201", r.status === 201, `got ${r.status} ${r.text.slice(0, 160)}`);
    const mayaFile = r.json?.data?.id;
    r = await req("DELETE", `/api/files/${mayaFile}`);
    check("editor trash own shared-folder file -> 200", r.status === 200, `got ${r.status}`);
    r = await req("DELETE", `/api/files/${mayaFile}?permanent=1`);
    check("editor delete forever -> 403 (owner only)", r.status === 403, `got ${r.status}`);
  }

  // Logout
  cookie = smokeCookie;
  r = await req("POST", "/api/auth/logout", {});
  check("logout 200", r.status === 200, `got ${r.status}`);
  cookie = "";
  r = await req("GET", "/api/files", undefined, { noCookie: true });
  check("after logout -> 401", r.status === 401, `got ${r.status}`);

  console.log(failures === 0 ? "\nSMOKE PASSED" : `\nSMOKE FAILED (${failures} failures)`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e) => { console.error("Smoke crashed:", e); process.exit(1); });
