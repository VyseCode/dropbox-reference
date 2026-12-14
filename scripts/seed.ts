import { readFileSync, existsSync } from "node:fs";
import { Types } from "mongoose";

// Load .env.local manually (tsx runs outside Next.js, which normally does this).
for (const name of [".env.local", ".env"]) {
  if (!existsSync(name)) continue;
  for (const line of readFileSync(name, "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
  break;
}
import { connectDB, dbName } from "@/lib/db";
import { hashPassword } from "@/lib/auth";
import { User } from "@/models/User";
import { FileItem } from "@/models/FileItem";
import { Share } from "@/models/Share";
import { Activity, type ActivityType } from "@/models/Activity";
import { Collection } from "@/models/Collection";
import { Comment } from "@/models/Comment";

const DEMO_PASSWORD = "Demo1234!";

function mulberry32(seed: number) {
  return function () {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(42);
const daysAgo = (d: number) => new Date(Date.now() - d * 24 * 60 * 60 * 1000 - Math.floor(rand() * 3600 * 1000));

interface UserSpec { key: string; email: string; name: string; bio: string; hue: number; plan: "basic" | "plus" | "professional" }

const USER_SPECS: UserSpec[] = [
  { key: "demo", email: "demo@example.test", name: "Alex Rivera", bio: "Product designer. Demo account owner.", hue: 210, plan: "plus" },
  { key: "maya", email: "maya@example.test", name: "Maya Chen", bio: "Engineering lead, collaborates on Work.", hue: 160, plan: "plus" },
  { key: "jonas", email: "jonas@example.test", name: "Jonas Weber", bio: "Data analyst. Viewer on most shares.", hue: 280, plan: "basic" },
  { key: "priya", email: "priya@example.test", name: "Priya Nair", bio: "Marketing. Owns the launch assets.", hue: 20, plan: "professional" },
  { key: "sam", email: "sam@example.test", name: "Sam Okafor", bio: "Photographer. Editor on Photos.", hue: 45, plan: "basic" },
  { key: "lena", email: "lena@example.test", name: "Lena Fischer", bio: "Finance. Keeps the budgets tidy.", hue: 330, plan: "plus" },
];

async function upsertUser(spec: UserSpec, passwordHash: string): Promise<Types.ObjectId> {
  const existing = await User.findOne({ seedKey: `user:${spec.key}` }).select("_id").lean().exec();
  if (existing) return existing._id as Types.ObjectId;
  const byEmail = await User.findOne({ email: spec.email }).select("_id").lean().exec();
  if (byEmail) {
    await User.updateOne({ _id: byEmail._id }, { $set: { seedKey: `user:${spec.key}` } });
    return byEmail._id as Types.ObjectId;
  }
  const created = await User.create({
    email: spec.email, name: spec.name, passwordHash, bio: spec.bio,
    avatarHue: spec.hue, plan: spec.plan, defaultView: "list", seedKey: `user:${spec.key}`,
  });
  return created._id as Types.ObjectId;
}

async function upsertFile(doc: Record<string, unknown>): Promise<Types.ObjectId> {
  const seedKey = doc.seedKey as string;
  const existing = await FileItem.findOne({ seedKey }).select("_id").lean().exec();
  if (existing) return existing._id as Types.ObjectId;
  const created = await FileItem.create(doc);
  return created._id as Types.ObjectId;
}

async function main() {
  await connectDB();
  const name = dbName();
  if (!name.endsWith("_ref") || process.env.NODE_ENV === "production") {
    throw new Error(`Refusing to seed unexpected database: ${name}`);
  }
  console.log(`Seeding ${name}…`);

  const passwordHash = await hashPassword(DEMO_PASSWORD);
  const users: Record<string, Types.ObjectId> = {};
  for (const spec of USER_SPECS) users[spec.key] = await upsertUser(spec, passwordHash);
  const demo = users.demo;
  const maya = users.maya;
  const jonas = users.jonas;
  const priya = users.priya;
  const sam = users.sam;

  const folder = async (key: string, nameStr: string, parentId: Types.ObjectId | null, ownerId: Types.ObjectId, members: { userId: Types.ObjectId; role: "viewer" | "editor" }[] = [], ageDays = 40) => {
    const ts = daysAgo(ageDays);
    return upsertFile({
      seedKey: `file:${key}`, ownerId, parentId, kind: "folder", name: nameStr,
      nameLower: nameStr.toLowerCase(), sizeBytes: 0, contentText: "", starred: false,
      members, versions: [], createdAt: ts, updatedAt: ts,
    });
  };

  const file = async (key: string, nameStr: string, kind: string, parentId: Types.ObjectId | null, ownerId: Types.ObjectId, sizeBytes: number, contentText = "", opts: { starred?: boolean; ageDays?: number; members?: { userId: Types.ObjectId; role: "viewer" | "editor" }[]; versions?: unknown[] } = {}) => {
    const ts = daysAgo(opts.ageDays ?? Math.floor(rand() * 60));
    return upsertFile({
      seedKey: `file:${key}`, ownerId, parentId, kind, name: nameStr,
      nameLower: nameStr.toLowerCase(), sizeBytes, contentText,
      starred: opts.starred ?? false, members: opts.members ?? [], versions: opts.versions ?? [],
      createdAt: ts, updatedAt: ts,
    });
  };

  // Folder tree
  const work = await folder("work", "Work", null, demo, [{ userId: maya, role: "editor" }, { userId: jonas, role: "viewer" }], 80);
  const personal = await folder("personal", "Personal", null, demo, [], 70);
  const photos = await folder("photos", "Photos", null, demo, [{ userId: sam, role: "editor" }], 65);
  const projects = await folder("projects", "Projects", null, demo, [{ userId: maya, role: "editor" }, { userId: priya, role: "viewer" }], 55);
  const workReports = await folder("work-reports", "Reports", work, demo, [], 50);
  const workMeetings = await folder("work-meetings", "Meetings", work, demo, [], 45);
  const projLaunch = await folder("proj-launch", "Launch", projects, demo, [], 30);
  const projArchive = await folder("proj-archive", "Archive 2025", projects, demo, [], 90);
  const photos2026 = await folder("photos-2026", "2026", photos, demo, [], 20);
  const personalFinance = await folder("personal-finance", "Finance", personal, demo, [], 60);

  const version = (contentText: string, sizeBytes: number, note: string, by: Types.ObjectId, byName: string, ageDays: number) => ({
    sizeBytes, contentText, note, createdBy: by, createdByName: byName, createdAt: daysAgo(ageDays),
  });

  // Work files
  await file("q3-plan", "Q3 launch plan.docx", "doc", work, demo, 248_000, "Q3 launch plan\n\nGoal: ship the new onboarding flow by September.\nMilestones: beta (Aug 12), pricing page (Aug 26), GA (Sep 9).\nOwners: Maya (eng), Priya (marketing), Alex (design).", { starred: true, ageDays: 3, versions: [version("Q3 launch plan (early draft)\n\nGoal: ship onboarding.\n", 96_000, "First draft", maya, "Maya Chen", 21)] });
  await file("roadmap", "Product roadmap 2026.pptx", "slides", work, demo, 4_200_000, "", { ageDays: 9 });
  await file("budget", "Budget tracker.xlsx", "sheet", workReports, demo, 512_000, "Budget tracker\n\nQ3 spend vs plan by team. Marketing is 8% over; eng is under.", { ageDays: 5 });
  await file("weekly", "Weekly metrics.xlsx", "sheet", workReports, demo, 388_000, "Weekly metrics\n\nSignups, activation, retention cohorts.", { ageDays: 2 });
  await file("weekly-copy", "Weekly metrics.xlsx", "sheet", workReports, demo, 388_000, "Weekly metrics (copy)\n\nSignups, activation, retention cohorts.", { ageDays: 12 });
  await file("retro", "Retro notes — July.docx", "doc", workMeetings, demo, 64_000, "Retro notes\n\nWhat went well: faster reviews.\nWhat to change: fewer status meetings, more async updates.", { ageDays: 14 });
  await file("one-on-one", "1:1 notes with Maya.docx", "doc", workMeetings, demo, 18_000, "1:1 notes\n\nDiscussed promotion timeline and the platform migration.", { ageDays: 6 });
  await file("design-review", "Design review — onboarding.pdf", "pdf", work, demo, 2_800_000, "", { ageDays: 11 });
  await file("api-spec", "API spec v2.docx", "doc", work, demo, 156_000, "API spec v2\n\nEndpoints: /files, /shares, /activity. Auth via httpOnly JWT cookie.", { ageDays: 18, versions: [version("API spec v1\n\nEndpoints: /files only.\n", 88_000, "v1 draft", demo, "Alex Rivera", 40)] });
  await file("brand-assets", "brand-assets.zip", "archive", work, demo, 48_000_000, "", { ageDays: 25 });
  await file("demo-video", "Onboarding walkthrough.mp4", "video", work, demo, 240_000_000, "", { ageDays: 7 });
  await file("standup", "Standup recording.mp3", "audio", workMeetings, demo, 12_400_000, "", { ageDays: 1 });

  // Projects files
  await file("launch-checklist", "Launch checklist.docx", "doc", projLaunch, demo, 42_000, "Launch checklist\n\n[ ] Freeze copy\n[ ] QA pass\n[ ] Announce on blog\n[ ] Monitor dashboards", { starred: true, ageDays: 4 });
  await file("press-kit", "Press kit.pdf", "pdf", projLaunch, demo, 6_100_000, "", { ageDays: 16 });
  await file("hero-image", "Hero image final.png", "image", projLaunch, demo, 3_900_000, "", { ageDays: 8 });
  await file("hero-image-copy", "Hero image final.png", "image", projLaunch, demo, 3_900_000, "", { ageDays: 19 });
  await file("old-deck", "2025 pitch deck.pptx", "slides", projArchive, demo, 9_600_000, "", { ageDays: 120 });
  await file("old-report", "2025 annual report.pdf", "pdf", projArchive, demo, 15_200_000, "", { ageDays: 140 });
  await file("contract", "Vendor contract — signed.pdf", "pdf", projArchive, demo, 890_000, "", { ageDays: 95 });

  // Personal files
  await file("resume", "Resume — Alex Rivera.pdf", "pdf", personal, demo, 240_000, "", { starred: true, ageDays: 10 });
  await file("taxes", "Taxes 2025 summary.docx", "doc", personalFinance, demo, 58_000, "Taxes 2025 summary\n\nIncome, deductions, and the accountant's checklist.", { ageDays: 30 });
  await file("budget-home", "Household budget.xlsx", "sheet", personalFinance, demo, 96_000, "Household budget\n\nMortgage, utilities, savings goals.", { ageDays: 13 });
  await file("journal", "Journal — June.docx", "doc", personal, demo, 22_000, "Journal — June\n\nLong walks, good coffee, and the cabin trip planning.", { ageDays: 22 });
  await file("recipes", "Family recipes.docx", "doc", personal, demo, 34_000, "Family recipes\n\nGrandma's tomato soup, Sunday pancakes, and the chili that wins every cook-off.", { ageDays: 35 });
  await file("insurance", "Insurance policy.pdf", "pdf", personalFinance, demo, 1_100_000, "", { ageDays: 60 });

  // Photos
  const photoNames = ["IMG_2041.jpg", "IMG_2042.jpg", "IMG_2055.jpg", "IMG_2077.jpg", "IMG_2090.jpg", "IMG_2103.jpg", "IMG_2119.jpg", "IMG_2130.jpg", "IMG_2144.jpg", "IMG_2158.jpg"];
  for (let i = 0; i < photoNames.length; i++) {
    await file(`photo-${i}`, photoNames[i], "image", photos2026, demo, 2_400_000 + Math.floor(rand() * 3_000_000), "", { ageDays: 3 + i * 2, starred: i === 0 });
  }
  await file("cabin-trip", "Cabin trip panorama.jpg", "image", photos, demo, 18_500_000, "", { ageDays: 17, starred: true });
  await file("video-clip", "Lake timelapse.mp4", "video", photos, demo, 96_000_000, "", { ageDays: 15 });

  // Root-level files
  await file("inbox-doc", "Untitled notes.docx", "doc", null, demo, 8_000, "Scratch notes\n\nIdeas for the side project: a tiny habit tracker with streaks.", { ageDays: 1 });
  await file("screenshot", "Screenshot 2026-07-01.png", "image", null, demo, 1_400_000, "", { ageDays: 2 });
  await file("backup", "backup-2026-06.zip", "archive", null, demo, 320_000_000, "", { ageDays: 20 });

  // A trashed item (for Deleted view)
  const trashedTs = daysAgo(4);
  await upsertFile({
    seedKey: "file:trashed-draft", ownerId: demo, parentId: work, kind: "doc", name: "Old draft — announcement.docx",
    nameLower: "old draft — announcement.docx", sizeBytes: 44_000, contentText: "Old announcement draft, superseded by the launch checklist.",
    starred: false, members: [], versions: [], trashedAt: trashedTs, trashedFromParentId: work,
    createdAt: daysAgo(30), updatedAt: trashedTs,
  });

  // Files owned by collaborators, shared with demo (Shared with me)
  const mayaFolder = await folder("maya-shared", "Maya's shared folder", null, maya, [{ userId: demo, role: "editor" }], 25);
  await file("maya-notes", "Sprint planning notes.docx", "doc", mayaFolder, maya, 72_000, "Sprint planning notes\n\nCommitments: auth hardening, search relevance, mobile nav.", { ageDays: 5 });
  await file("maya-sheet", "Capacity plan.xlsx", "sheet", mayaFolder, maya, 210_000, "Capacity plan\n\nHeadcount vs roadmap quarters.", { ageDays: 9 });
  const priyaFolder = await folder("priya-shared", "Launch assets (Priya)", null, priya, [{ userId: demo, role: "viewer" }], 18);
  await file("priya-brief", "Campaign brief.docx", "doc", priyaFolder, priya, 96_000, "Campaign brief\n\nAudience: small teams. Tone: calm, capable, a little playful.", { ageDays: 6 });
  await file("priya-banner", "Banner — autumn.png", "image", priyaFolder, priya, 2_900_000, "", { ageDays: 12 });

  // Shares (idempotent by seedKey)
  const shareSpecs = [
    { key: "share-q3", fileKey: "q3-plan", owner: demo, token: "bxdemo_q3launchplan7f3ka9", expiresDays: 30, views: 14, downloads: 3, password: null as string | null },
    { key: "share-photos", fileKey: "cabin-trip", owner: demo, token: "bxdemo_cabintrip8d2me4", expiresDays: null as number | null, views: 42, downloads: 11, password: null },
    { key: "share-press", fileKey: "press-kit", owner: demo, token: "bxdemo_presskit5t9qw2", expiresDays: 7, views: 6, downloads: 1, password: "press2026" },
    { key: "share-expired", fileKey: "old-deck", owner: demo, token: "bxdemo_olddeck3x7pz1", expiresDays: -2, views: 9, downloads: 2, password: null },
  ];
  const fileIdByKey = new Map<string, Types.ObjectId>();
  const allFiles = await FileItem.find({ seedKey: { $regex: "^file:" } }).select("_id seedKey").lean().exec();
  for (const f of allFiles) fileIdByKey.set((f.seedKey as string).slice(5), f._id as Types.ObjectId);
  for (const s of shareSpecs) {
    const existing = await Share.findOne({ seedKey: `share:${s.key}` }).select("_id").lean().exec();
    if (existing) continue;
    const fileId = fileIdByKey.get(s.fileKey);
    if (!fileId) continue;
    await Share.create({
      seedKey: `share:${s.key}`, fileId, ownerId: s.owner, token: s.token,
      passwordHash: s.password ? await hashPassword(s.password) : null,
      expiresAt: s.expiresDays === null ? null : new Date(Date.now() + s.expiresDays * 24 * 60 * 60 * 1000),
      viewCount: s.views, downloadCount: s.downloads, createdAt: daysAgo(6),
    });
  }

  // Per-file comments (idempotent by seedKey) — demo thread on the Q3 launch plan
  const commentSpecs = [
    { key: "cmt-q3-1", fileKey: "q3-plan", author: maya, authorName: "Maya Chen", body: "@Alex can we lock the GA date? Eng needs two weeks of buffer after pricing.", ageDays: 2, resolvedDays: null as number | null },
    { key: "cmt-q3-2", fileKey: "q3-plan", author: demo, authorName: "Alex Rivera", body: "Locked: GA moves to Sep 16. I updated the milestones above.", ageDays: 2, resolvedDays: null },
    { key: "cmt-q3-3", fileKey: "q3-plan", author: jonas, authorName: "Jonas Weber", body: "Numbers look right — the activation cohort chart matches the metrics sheet.", ageDays: 1, resolvedDays: 1 },
    { key: "cmt-budget-1", fileKey: "budget", author: demo, authorName: "Alex Rivera", body: "Marketing is 8% over plan — @Maya flagging for the budget review.", ageDays: 1, resolvedDays: null },
  ];
  for (const c of commentSpecs) {
    const existing = await Comment.findOne({ seedKey: `comment:${c.key}` }).select("_id").lean().exec();
    if (existing) continue;
    const fileId = fileIdByKey.get(c.fileKey);
    if (!fileId) continue;
    const ts = daysAgo(c.ageDays);
    await Comment.create({
      seedKey: `comment:${c.key}`, fileId, authorId: c.author, authorName: c.authorName,
      body: c.body, resolvedAt: c.resolvedDays === null ? null : daysAgo(c.resolvedDays),
      resolvedBy: c.resolvedDays === null ? null : c.author,
      createdAt: ts, updatedAt: ts,
    });
  }

  // Smart collections
  const collectionSpecs = [
    { key: "col-recent-docs", name: "Recent docs", ruleKinds: ["doc"], maxAgeDays: 30, minSizeBytes: null as number | null },
    { key: "col-big-files", name: "Big files", ruleKinds: [] as string[], maxAgeDays: null as number | null, minSizeBytes: 10 * 1024 * 1024 },
    { key: "col-media", name: "Media library", ruleKinds: ["image", "video", "audio"], maxAgeDays: null as number | null, minSizeBytes: null as number | null },
  ];
  for (const c of collectionSpecs) {
    const existing = await Collection.findOne({ seedKey: `collection:${c.key}` }).select("_id").lean().exec();
    if (existing) continue;
    await Collection.create({
      seedKey: `collection:${c.key}`, ownerId: demo, name: c.name,
      ruleKinds: c.ruleKinds, maxAgeDays: c.maxAgeDays, minSizeBytes: c.minSizeBytes, createdAt: daysAgo(3),
    });
  }

  // Activity (idempotent by seedKey)
  const activitySpecs: { key: string; user: Types.ObjectId; actor: string; type: ActivityType; fileKey?: string; detail: string; ageDays: number }[] = [
    { key: "act-1", user: demo, actor: "Alex Rivera", type: "file.created", fileKey: "inbox-doc", detail: "Created file (simulated)", ageDays: 1 },
    { key: "act-2", user: demo, actor: "Maya Chen", type: "file.edited", fileKey: "q3-plan", detail: "Edited content (new version saved)", ageDays: 3 },
    { key: "act-3", user: demo, actor: "Alex Rivera", type: "share.created", fileKey: "q3-plan", detail: "Created share link", ageDays: 6 },
    { key: "act-4", user: demo, actor: "Alex Rivera", type: "share.downloaded", fileKey: "cabin-trip", detail: "Downloaded via share link (simulated)", ageDays: 2 },
    { key: "act-5", user: demo, actor: "Alex Rivera", type: "file.trashed", fileKey: "trashed-draft", detail: "Moved to trash", ageDays: 4 },
    { key: "act-6", user: demo, actor: "Sam Okafor", type: "member.added", fileKey: "photos", detail: "Shared with sam@example.test as editor", ageDays: 12 },
    { key: "act-7", user: demo, actor: "Alex Rivera", type: "collection.created", detail: 'Created smart collection "Recent docs"', ageDays: 3 },
    { key: "act-8", user: demo, actor: "Alex Rivera", type: "file.starred", fileKey: "resume", detail: "", ageDays: 10 },
    { key: "act-9", user: demo, actor: "Alex Rivera", type: "plan.upgraded", detail: "Upgraded to plus (simulated)", ageDays: 20 },
    { key: "act-10", user: demo, actor: "Maya Chen", type: "file.created", fileKey: "maya-notes", detail: "Created file (simulated)", ageDays: 5 },
  ];
  for (const a of activitySpecs) {
    const existing = await Activity.findOne({ seedKey: `activity:${a.key}` }).select("_id").lean().exec();
    if (existing) continue;
    await Activity.create({
      seedKey: `activity:${a.key}`, userId: a.user, actorName: a.actor, type: a.type,
      fileId: a.fileKey ? (fileIdByKey.get(a.fileKey) ?? null) : null,
      fileName: a.fileKey ? (allFiles.find((f) => (f.seedKey as string) === `file:${a.fileKey}`) ? "" : "") : "",
      detail: a.detail, createdAt: daysAgo(a.ageDays), updatedAt: daysAgo(a.ageDays),
    });
  }
  // Fill fileName on seeded activity from file docs
  const namedFiles = await FileItem.find({ seedKey: { $regex: "^file:" } }).select("_id name").lean().exec();
  const nameById = new Map(namedFiles.map((f) => [String(f._id), f.name]));
  const acts = await Activity.find({ seedKey: { $regex: "^activity:" }, fileName: "" }).lean().exec();
  for (const a of acts) {
    if (a.fileId && nameById.has(String(a.fileId))) {
      await Activity.updateOne({ _id: a._id }, { $set: { fileName: nameById.get(String(a.fileId)) } });
    }
  }

  const counts = {
    users: await User.countDocuments({ seedKey: { $regex: "^user:" } }),
    files: await FileItem.countDocuments({ seedKey: { $regex: "^file:" } }),
    shares: await Share.countDocuments({ seedKey: { $regex: "^share:" } }),
    collections: await Collection.countDocuments({ seedKey: { $regex: "^collection:" } }),
    comments: await Comment.countDocuments({ seedKey: { $regex: "^comment:" } }),
    activity: await Activity.countDocuments({ seedKey: { $regex: "^activity:" } }),
  };
  console.log("Seed complete:", JSON.stringify(counts, null, 2));
  console.log("Demo accounts (password for all):", DEMO_PASSWORD);
  for (const s of USER_SPECS) console.log(`  ${s.email} — ${s.name} (${s.plan})`);
  console.log("Seeded share links: /s/bxdemo_q3launchplan7f3ka9 (open), /s/bxdemo_presskit5t9qw2 (password: press2026), /s/bxdemo_olddeck3x7pz1 (expired)");
  process.exit(0);
}

main().catch((e) => { console.error(e); process.exit(1); });
