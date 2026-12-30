// lately-more-skips-nothing.test.mjs — "more" on the World page's Lately list leaves no entry out, and one press is enough (POS-2108, POS-2103).
//
// Crimson Lace of Maddox House, testing on 30 December 2026: "The More button appears to require two activations before additional entries
// become visible. This happened with both keyboard and mouse input." Emily and Kogane of Shard House, the same day: "after the longer list
// came, more had moved off Emily's screen with the keyboard's place still on it."
//
// WHAT WAS WRONG, seen in this file against the page as it was:
//   · 25 walks under the "walks" chip came as 10, 10, 16, 16 rows: a press that showed nothing, four walks jumped over, and the last five
//     never shown, because one silent fortnight was taken for the end of the record;
//   · 60 walks among 60 marks came with 35 of them missing and 35 shown twice: marks reach back to the town's first day and walks only as
//     far as was fetched, so the list went on without the older walks, and then paged past them when they landed.
//
// Each town here is invented whole, and its walk door answers as the live one does: `since` is a real filter, and `window.count_all` says
// how many it holds. The keyboard's rules on this list are lately-more-on-the-page.test.mjs's; this file adds only where its place is.
//
// FLIPS (each reds the test named), in spectator/viewer.mjs:
//   · § activityFeed: drop the `after` filter                          → WALKS AMONG OLDER MARKS, A QUIET TOWN, the feed
//   · § reachBack: leave the loop after one round                      → A SHORT LIST UNDER A FILTER, A QUIET TOWN
//   · § loadWalkLedger: `whole` when a wider window brought no more    → A SHORT LIST UNDER A FILTER
//   · § loadWalkLedger: drop `if (!json && walksReach.fromDoor)`       → THE DOOR FAILS ONCE
//   · § moreActivity: drop the scrollIntoView                          → THE KEYBOARD'S PLACE
//
//   node --test tools/lately-more-skips-nothing.test.mjs

import { test, after, before } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { createServer as createHttp } from "node:http";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { machinePage } from "./page-machine.mjs";
import { activityFeed } from "../spectator/viewer.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const CLEANUP = [];
after(() => { for (const stop of CLEANUP.reverse()) { try { stop(); } catch { /* already gone */ } } });
const freePort = () => new Promise((ok, no) => { const s = createServer(); s.on("error", no); s.listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => ok(port)); }); });

const DAY = 86_400_000, NOW = Date.now();
const daysAgo = (n) => new Date(NOW - n * DAY - 3_600_000).toISOString();
const walk = (n, i) => ({ iso: daysAgo(n), handle: `walker-${String(n).padStart(3, "0")}${i ? `-${i}` : ""}`, from: { x: 0, y: 0 }, toward: { x: 100 + n, y: -200 }, at: 400 - n * 2, within: null, to: null, pace: null });
const mark = (n) => ({ id: `rig/mark-${String(n).padStart(3, "0")}`, by: "rig", household: "rig", kind: "sited", tier: "market", date: daysAgo(n).slice(0, 10), at: { x: 200 + n * 20, y: 300 }, extent: { w: 4, h: 4 }, body: `Mark ${n}.`, stamps: 0, weight: 0 });
const FRAME = { id: "the-town/let-there-be-light", by: "the-town", household: "the-town", kind: "sited", tier: "constitution", at: { x: 0, y: 0 }, extent: { w: 320000, h: 320000 }, body: "Light.", stamps: 0, weight: 0 };
const SKELETON = { _grid: { cell_m: 1, scale: "5 m per atlas px", origin: "the Origin, synthetic: atlas (485,760)" }, elevation: { fog_ceiling_m: 22, quay_m: 5 },
  light: { dawn_pole_m: { x: 5075, y: 450 }, dark_pole_m: { x: -1900, y: 2150 } }, features: [], far_features: [], physics_registry: {} };

let chromium = null, browser = null;
before(async () => { try { chromium = (await import("playwright")).chromium; } catch { return; } browser = await chromium.launch(); CLEANUP.push(() => browser.close()); });
const SKIP = "NO PLAYWRIGHT: whether \"more\" on the Lately list leaves an entry out is unguarded on this machine";

/** One town: its walks, marks and commits, doors that answer as the live ones do, and a page on it as a Spectator. */
async function openTown({ walks = [], marks = [], commits = [], counts = true, viewport = { width: 1500, height: 950 } }) {
  const dir = mkdtempSync(join(tmpdir(), "lately-more-"));
  CLEANUP.push(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, "world-state.json"), JSON.stringify({ tick: 0, dials: {}, marks: [FRAME, ...marks], parcels: [], determined: {}, vague: [], rivalries: [], portfolios: {}, terrain_weight: {}, errors: [] }));
  writeFileSync(join(dir, "skeleton.json"), JSON.stringify(SKELETON));
  // the frozen era's file, as the site stages it: read only by a page whose office never answered
  writeFileSync(join(dir, "walk-ledger.md"), "# walks\n\n- 2026-08-01T10:00:00.000Z · frozen-walker · from 0,0 · toward 5,5 · at 10.0000\n");
  writeFileSync(join(dir, "enter-exit-ledger.md"), "# crossings\n");
  const officePort = await freePort(), asked = [];
  const door = { fail: false, wait: null };
  const office = createHttp(async (req, res) => {
    const u = new URL(req.url, "http://x");
    for (const h of ["Origin", "Headers", "Methods"]) res.setHeader(`Access-Control-Allow-${h}`, "*");
    if (req.method === "OPTIONS") { res.writeHead(204); return res.end(); }
    const send = (b, code = 200) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(b)); };
    if (u.pathname === "/world2/walks") {
      const since = u.searchParams.get("since") ?? "";
      asked.push(since);
      if (door.wait) await door.wait;
      if (door.fail) return send({ error: "bounce", defect: "the store did not answer" }, 503);
      const got = walks.filter((w) => w.iso >= since);
      return send({ count: got.length, window: { since, last: null, ...(counts ? { count_all: walks.length } : {}) }, walks: got });
    }
    if (u.pathname === "/world/settlements") return send({ current: null, recent: [] });
    if (u.pathname === "/repo/log") {
      const limit = Math.min(Number(u.searchParams.get("limit")) || 30, 200), offset = Number(u.searchParams.get("offset")) || 0;
      const page = commits.slice(offset, offset + limit), next = offset + limit < commits.length ? offset + limit : null;
      return send({ total: commits.length, shown: page.length, count: page.length, limit, offset, complete: next === null, next_offset: next, commits: page });
    }
    send({ error: "bounce", defect: "no such door in the rig" }, 404);
  });
  await new Promise((ok) => office.listen(officePort, "127.0.0.1", ok));
  CLEANUP.push(() => office.close());
  const port = await freePort();
  const proc = spawn(process.execPath, [join(ROOT, "spectator", "server.mjs")], { cwd: ROOT, env: { ...process.env, PORT: String(port), ATLAS_ORIGIN: "http://127.0.0.1:1", WORLD_DIR: dir }, stdio: ["ignore", "pipe", "ignore"] });
  CLEANUP.push(() => proc.kill());
  await new Promise((ok, no) => { const t = setTimeout(() => no(new Error("the rig did not start")), 30_000); proc.stdout.on("data", (b) => { if (String(b).includes(`localhost:${port}`)) { clearTimeout(t); ok(); } }); });
  const page = await machinePage(browser, { viewport });
  // the column the list is in stands open, as the site's own World page opens it
  await page.addInitScript((base) => { try { localStorage.setItem("pm.office.base", base); localStorage.setItem("pm_world_painting_only", "0"); } catch { /* none */ } }, `http://127.0.0.1:${officePort}`);
  await page.goto(`http://localhost:${port}/`, { waitUntil: "domcontentloaded", timeout: 90_000 });
  await page.waitForFunction(() => document.querySelectorAll(".wv-acts .wv-act-line").length > 0, null, { timeout: 60_000 });
  await page.evaluate(() => { const el = document.querySelector(".wv-tour-skip"); if (el && el.offsetParent) el.click(); });
  return { page, asked, door };
}
/** what the list says, one word to a row: a walker's handle, or a mark's name */
const rows = (page) => page.evaluate(() => [...document.querySelectorAll(".wv-acts .wv-act-line")].map((li) => li.dataset.kind === "walk" ? li.querySelector(".who").textContent : li.querySelector("[data-id]")?.dataset.id ?? li.textContent));
const offered = (page) => page.evaluate(() => { const b = document.querySelector(".wv-act-more"); return !!b && !b.hidden; });
/** press "more" once and let it finish; answers the rows after it */
async function press(page) {
  await page.click(".wv-act-more");
  await page.waitForFunction(() => { const b = document.querySelector(".wv-act-more"); return b.hidden || b.getAttribute("aria-disabled") !== "true"; }, null, { timeout: 30_000 });
  await page.waitForTimeout(50);
  return rows(page);
}
/** Press until the button goes; how many rows stood after each. With `want`, what stands is its beginning every time, not only at the end. */
async function pressToTheEnd(page, want = null) {
  const presses = [];
  const look = (got) => { presses.push(got.length); if (want) assert.deepEqual(got, want.slice(0, got.length), `after ${presses.length - 1} presses`); };
  look(await rows(page));
  for (let i = 0; i < 40 && await offered(page); i++) look(await press(page));
  return presses;
}

test("A SHORT LIST UNDER A FILTER: every press shows more, nothing is left out, and the button goes when the record has ended", async (t) => {
  if (!chromium) return t.skip(SKIP);
  // ten walks in the fortnight, two in the next, eight in the third, a silent fortnight, then five more
  const walks = [...[0, 1, 2, 3, 4, 5, 6, 7, 8, 9], 16, 20, ...[29, 30, 31, 32, 33, 34, 35, 36], ...[58, 59, 60, 61, 62]].map((n) => walk(n));
  const { page } = await openTown({ walks, marks: [mark(1)] });
  await page.click('.wv-act-kinds [data-act-kind="walk"]');
  const presses = await pressToTheEnd(page, walks.map((w) => w.handle));
  assert.deepEqual(await rows(page), walks.map((w) => w.handle), "every walk of the record, newest first");
  presses.slice(1).forEach((n, i) => assert.ok(n > presses[i], `press ${i + 1} showed nothing new (${presses.join(", ")})`));
  await page.close();
});

test("WALKS AMONG OLDER MARKS: past the fortnight the walks go on too, each in its own place", async (t) => {
  if (!chromium) return t.skip(SKIP);
  const days = Array.from({ length: 60 }, (_, i) => i);
  const walks = days.map((n) => walk(n)), marks = days.map((n) => mark(n));
  const { page } = await openTown({ walks, marks });
  const want = days.flatMap((n) => [walks[n].handle, marks[n].id]);
  const presses = await pressToTheEnd(page, want);
  const got = await rows(page);
  assert.deepEqual({ missing: want.filter((x) => !got.includes(x)), twice: got.filter((x, i) => got.indexOf(x) !== i) }, { missing: [], twice: [] });
  assert.deepEqual(got, want, "and in their order");
  assert.deepEqual(presses, [14, 28, 42, 56, 70, 84, 98, 112, 120], "a page to a press, to the end");
  await page.close();
});

test("A QUIET TOWN: a first page that runs past what was fetched fills itself, with nothing missing in it", async (t) => {
  if (!chromium) return t.skip(SKIP);
  const walks = [2, 18, 19, 22, 40].map((n) => walk(n)), marks = [1, 5, 16, 20, 21, 30, 41, 42, 43, 44, 45, 46, 47, 48, 49].map(mark);
  const { page } = await openTown({ walks, marks });
  await page.waitForFunction(() => document.querySelectorAll(".wv-acts .wv-act-line").length === 14, null, { timeout: 30_000 });
  const want = [1, 2, 5, 16, 18, 19, 20, 21, 22, 30, 40, 41, 42, 43].map((n) => (walks.find((w) => w.handle === walk(n).handle)?.handle ?? mark(n).id));
  assert.deepEqual(await rows(page), want);
  await page.close();
});

test("STAKES, a page of commits at a time: none is missing among the marks, and commits landing meanwhile repeat none", async (t) => {
  if (!chromium) return t.skip(SKIP);
  // 500 commits over 50 days, every tenth a stake; the page holds 200 at first
  const commits = Array.from({ length: 500 }, (_, i) => ({ sha: `c${i}`, committed_at: daysAgo(i / 10), date: daysAgo(i / 10), author: "rig",
    subject: i % 10 === 0 ? `stake: backer-${String(i / 10).padStart(2, "0")} -> world-mark/rig/mark-001 · 1` : "chore: something else" }));
  const marks = Array.from({ length: 50 }, (_, n) => mark(n));
  const { page } = await openTown({ commits, marks, walks: [walk(0)] });
  await press(page);
  commits.unshift({ sha: "late", committed_at: daysAgo(-0.02), date: daysAgo(-0.02), author: "rig", subject: "chore: landed meanwhile" });
  await pressToTheEnd(page);
  const backers = await page.evaluate(() => [...document.querySelectorAll('.wv-acts .wv-act-line[data-kind="stake"] .who')].map((e) => e.textContent));
  assert.deepEqual(backers, Array.from({ length: 50 }, (_, i) => `backer-${String(i).padStart(2, "0")}`), "every stake once, newest first");
  assert.equal((await rows(page)).length, 101, "and every mark, and the one walk");
  await page.close();
});

test("WHILE IT FETCHES IT SAYS SO; THE DOOR FAILS ONCE: the list stands, it says that too, and the next press goes on", async (t) => {
  if (!chromium) return t.skip(SKIP);
  const walks = Array.from({ length: 30 }, (_, n) => walk(n));
  const { page, door } = await openTown({ walks, marks: [mark(1)] });
  await page.click('.wv-act-kinds [data-act-kind="walk"]');
  const words = () => page.evaluate(() => document.querySelector(".wv-act-state").textContent);
  const before = await rows(page);
  assert.equal(before.length, 14);
  assert.equal(await words(), "");
  let letGo; door.wait = new Promise((ok) => { letGo = ok; }); door.fail = true;
  await page.click(".wv-act-more");
  await page.waitForFunction(() => document.querySelector(".wv-act-state").textContent !== "");
  assert.equal(await words(), "Fetching older entries…");
  assert.equal(await page.getAttribute(".wv-act-state", "role"), "status", "and a screen reader hears it");
  letGo(); door.wait = null;
  await page.waitForFunction(() => document.querySelector(".wv-act-more").getAttribute("aria-disabled") !== "true");
  assert.deepEqual((await rows(page)).slice(0, 14), before, "what was on show stays, and the frozen file is not laid over it");
  if ((await rows(page)).length === 14) assert.equal(await words(), "Older entries couldn't be fetched just now. Press more to try again.");
  assert.equal(await offered(page), true, "the record hasn't ended, so more is still offered");
  door.fail = false;
  await pressToTheEnd(page);
  assert.deepEqual(await rows(page), walks.map((w) => w.handle));
  assert.equal(await words(), "", "and nothing is left said");
  await page.close();
});

test("A DOOR THAT DOESN'T COUNT ends the list as it always did, and never asks for ever", async (t) => {
  if (!chromium) return t.skip(SKIP);
  const walks = Array.from({ length: 40 }, (_, n) => walk(n));
  const { page, asked } = await openTown({ walks, marks: [mark(1)], counts: false });
  await page.click('.wv-act-kinds [data-act-kind="walk"]');
  await pressToTheEnd(page);
  assert.deepEqual(await rows(page), walks.map((w) => w.handle));
  assert.equal(await offered(page), false);
  assert.ok(asked.length < 12, `${asked.length} reads of the walk door`);
  await page.close();
});

// wide, where the column scrolls; and small, where the page does. (720 px and narrower shows no Lately list at all.)
for (const viewport of [{ width: 1500, height: 950 }, { width: 1500, height: 480 }, { width: 800, height: 480 }])
  test(`THE KEYBOARD'S PLACE is on the screen after Enter on more, at ${viewport.width} x ${viewport.height}`, async (t) => {
    if (!chromium) return t.skip(SKIP);
    const days = Array.from({ length: 40 }, (_, i) => i);
    const { page } = await openTown({ walks: days.map((n) => walk(n)), marks: days.map(mark), viewport });
    await page.focus(".wv-act-more");
    assert.equal(await page.evaluate(() => document.activeElement.matches(".wv-act-more")), true, "the premise: the keyboard is on more");
    // what holds the keyboard, and whether it can be seen: its middle is on the window and nothing lies over it
    const place = () => page.evaluate(() => {
      const e = document.activeElement, b = e.getBoundingClientRect(), x = b.x + b.width / 2, y = b.y + b.height / 2, top = document.elementFromPoint(x, y);
      return { what: e.matches(".wv-act-more") ? "more" : e.matches("button.what") ? "a name" : e.dataset?.actKind !== undefined ? "a chip" : e.tagName, seen: !!top && (top === e || e.contains(top)) };
    });
    const seen = [await place()];
    for (let i = 0; i < 12 && await offered(page); i++) {
      const n = (await rows(page)).length;
      await page.keyboard.press("Enter");
      await page.waitForFunction((had) => document.querySelectorAll(".wv-acts .wv-act-line").length > had, n, { timeout: 30_000 });
      await page.waitForFunction(() => document.querySelector(".wv-act-more").getAttribute("aria-disabled") !== "true");
      await page.waitForTimeout(80);
      seen.push(await place());
    }
    assert.ok(seen.length > 4, "several presses were made");
    assert.deepEqual(seen.filter((p) => !p.seen), [], `after each press: ${JSON.stringify(seen)}`);
    assert.deepEqual(seen.at(-1).what, "a name", "and when more has gone, it is on the first name the last press brought");
    await page.close();
  });

test("the feed holds back what its sources don't all reach, and says how much", () => {
  const marks = [mark(1), mark(20)], departures = [walk(2)];
  const all = activityFeed({ marks, departures, limit: 14 });
  assert.equal(all.rows.length, 3); assert.equal(all.held, 0);
  const cut = activityFeed({ marks, departures, limit: 14, after: daysAgo(14).slice(0, 10) });
  assert.deepEqual(cut.rows.map((r) => r.day), [daysAgo(1).slice(0, 10), daysAgo(2).slice(0, 10)]);
  assert.equal(cut.held, 1); assert.equal(cut.total, 2); assert.equal(cut.more, false);
  assert.equal(activityFeed({ marks, departures, limit: 14, after: daysAgo(1).slice(0, 10) }).rows.length, 0, "a day only partly reached is held back too");
});
