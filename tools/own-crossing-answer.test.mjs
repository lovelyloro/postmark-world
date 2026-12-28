// own-crossing-answer.test.mjs — POS-1812: your own crossing is drawn from the office's answer, so a kept old ledger cannot paint you back.
//
//   node --test tools/own-crossing-answer.test.mjs
//   POS1812_SHOTS=<dir> node --test tools/own-crossing-answer.test.mjs   (also writes the whole-frame evidence, desktop and phone)
//
// Darko, 2026-12-23: "step outside and inside is REALLY spotty from a UI pov. like it either hangs on what looks like a call, or when it
// goes through the page doesn't properly update until you hard refresh." The page learned its own crossing only by reading the
// enter-exit ledger again, and the office's front door keeps that read for 60 s, serving the kept copy while it fetches again. So the page
// was told the reader was where they had just left, and a second press was refused (422: already outside).
//
// THE FIX (spectator/viewer.mjs § ownCrossingAnswered): an accepted enter or exit answers `within`, the chain the record now holds for
// the reader; the page draws that at once and holds it beside the ledger until a read moves (§ heldOwnCrossings). The pure rules first;
// then the page, in a real browser: a stub office that plays the door and a ledger held deliberately OLD for the whole run, the reader
// stepping out and in again twice within one minute by the page's own buttons, its reads delayed so the working line is seen.
//
// Every world here is synthetic. Nothing reads a record. No human credential: the key is the rig's own made-up string.

import { test, after, before } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { createServer as createHttp } from "node:http";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chainOf, effectiveCrossings, heldOwnCrossings, ownCrossingActs, OWN_CROSSING_HOLD_MS, townRegionMarks } from "../spectator/viewer.mjs";
import { parseEnterExitLedger, occupancyAt } from "./enter-exit.mjs";
import { machinePage, readsSettled } from "./page-machine.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SOURCE = readFileSync(join(ROOT, "spectator", "viewer.mjs"), "utf8");

// ── THE RULES, PURE ─────────────────────────────────────────────────────────
const ME = "rig-reader", HOUSE = "rig-home/the-house", HALL = "rig-home/the-hall";
const line = (iso, who, act, mark, at) => `- ${iso} · ${who} · ${act} ${mark} · at ${at.toFixed(4)}${act === "enters" ? " · word neutral" : ""}`;
const ledger = (...rows) => parseEnterExitLedger(`# crossings\n\n${rows.join("\n")}\n`).acts;
const INSIDE = ledger(line("2026-12-23T01:00:00.000Z", ME, "enters", HOUSE, 400));

test("an exit's answer is one exit act, an enter's one enter per mark past where the chains part; nothing when they agree", () => {
  assert.deepEqual(ownCrossingActs(INSIDE, { handle: ME, within: [], at: 401.12345, iso: "t" }).map((a) => [a.act, a.mark, a.at, a.own]),
    [["exits", HOUSE, 401.1234, true]], "stamped at the floor, as every writer stamps");
  assert.deepEqual(ownCrossingActs([], { handle: ME, within: [HOUSE, HALL], at: 401, iso: "t" }).map((a) => [a.act, a.mark]),
    [["enters", HOUSE], ["enters", HALL]]);
  assert.deepEqual(ownCrossingActs(INSIDE, { handle: ME, within: [HOUSE, HALL], at: 401, iso: "t" }).map((a) => [a.act, a.mark]), [["enters", HALL]]);
  assert.deepEqual(ownCrossingActs(INSIDE, { handle: ME, within: [HOUSE], at: 401 }), [], "already where the answer says");
  assert.deepEqual(ownCrossingActs(INSIDE, { handle: ME, within: undefined, at: 401 }), [], "an answer naming no `within` holds nothing");
  // folded with the ledger, the acts put the reader exactly where the answer said
  const acts = effectiveCrossings(INSIDE, { handle: ME, stale: [HOUSE], pending: [{ within: [], acts: ownCrossingActs(INSIDE, { handle: ME, within: [], at: 401 }), atMs: 0 }] });
  assert.deepEqual(chainOf(acts, ME), []);
  assert.equal(occupancyAt(acts, 401).get(ME), undefined, "and at the page's clock too");
});

test("held while a read still says the crossing before; released as reads catch up, act by act; the record wins on any other move", () => {
  const out1 = { within: [], acts: ownCrossingActs(INSIDE, { handle: ME, within: [], at: 401 }), atMs: 1000 };
  const own1 = { handle: ME, stale: [HOUSE], pending: [out1] };
  const in2 = { within: [HOUSE], acts: ownCrossingActs(effectiveCrossings(INSIDE, own1), { handle: ME, within: [HOUSE], at: 401.1 }), atMs: 2000 };
  const own2 = { ...own1, pending: [out1, in2] };
  assert.deepEqual(chainOf(effectiveCrossings(INSIDE, own2), ME), [HOUSE], "out and in again: inside");
  // the kept copy, read again: it still says the crossing before, so both are held
  assert.equal(heldOwnCrossings(own2, INSIDE, { handle: ME, nowMs: 3000 }), own2);
  // the record catches up with the exit only: the exit is released, the enter kept
  const OUT = ledger(line("2026-12-23T01:00:00.000Z", ME, "enters", HOUSE, 400), line("2026-12-23T01:01:00.000Z", ME, "exits", HOUSE, 401));
  const caught = heldOwnCrossings(own2, OUT, { handle: ME, nowMs: 3000 });
  assert.deepEqual(caught.pending.map((p) => p.within), [[HOUSE]]);
  assert.deepEqual(chainOf(effectiveCrossings(OUT, caught), ME), [HOUSE], "the enter still drawn over the caught-up read");
  // a record that moved somewhere neither answer said: the record wins
  const ELSEWHERE = ledger(line("2026-12-23T01:00:00.000Z", ME, "enters", HALL, 400));
  assert.equal(heldOwnCrossings(own2, ELSEWHERE, { handle: ME, nowMs: 3000 }), null);
  // past the hold, the read is believed as read
  assert.equal(heldOwnCrossings(own2, INSIDE, { handle: ME, nowMs: 1000 + OWN_CROSSING_HOLD_MS + 1 }), null);
  assert.ok(OWN_CROSSING_HOLD_MS > 60_000 + 30_000, "longer than the front door's copy plus a crossings tick");
  // another reader on this page: nothing of the last one's is held
  assert.equal(heldOwnCrossings(own2, INSIDE, { handle: "someone-else", nowMs: 3000 }), null);
});

test("other readers' crossings are the ledger's alone: held acts are the reader's own, after the read", () => {
  const OTHERS = ledger(line("2026-12-23T01:00:00.000Z", ME, "enters", HOUSE, 400), line("2026-12-23T01:00:30.000Z", "rig-neighbour", "enters", HOUSE, 400.5));
  const own = { handle: ME, stale: [HOUSE], pending: [{ within: [], acts: ownCrossingActs(OTHERS, { handle: ME, within: [], at: 401 }), atMs: 0 }] };
  const acts = effectiveCrossings(OTHERS, own);
  assert.deepEqual(acts.slice(0, OTHERS.length), OTHERS, "the read, untouched, first");
  assert.ok(acts.slice(OTHERS.length).every((a) => a.handle === ME && a.own));
  assert.deepEqual(chainOf(acts, "rig-neighbour"), [HOUSE], "the neighbour is where the record has them");
});

test("[pin] the answer is drawn only for an accepted crossing: after the door's sheets, the walk-there offer and the dungeon's ask", () => {
  const cross = SOURCE.slice(SOURCE.indexOf("async function crossInto("), SOURCE.indexOf("async function walkThereAndEnter("));
  const draw = cross.indexOf("ownCrossingAnswered(answer)");
  assert.ok(draw > 0, "crossInto draws its answer");
  for (const earlier of ["walkThereOffer(", "chooseWaySheetHTML(", 'if (answer.error === "bounce") throw', "const sheet = enterSheetHTML("])
    assert.ok(cross.indexOf(earlier) >= 0 && cross.indexOf(earlier) < draw, `${earlier} returns before the answer is drawn`);
  const out = SOURCE.slice(SOURCE.indexOf("async function stepOutside("), SOURCE.indexOf("async function stepOutside(") + 6000);
  const drawOut = out.indexOf("ownCrossingAnswered(answer)");
  assert.ok(drawOut > out.indexOf("const ask = exitConfirmSheetHTML("), "the dungeon's ask returns before an exit is drawn");
  assert.ok(drawOut > out.indexOf('if (answer.error === "bounce") throw'), "and a refusal never reaches it");
  // the exit frames the doorway with the camera and writes no walk: the resident stands where they stood
  assert.doesNotMatch(out.slice(0, out.indexOf("} catch (err)")), /apexAct\("walk"/);
  // the read after an act still lands the crossings through the one thresholds rule (fix 03)
  assert.match(SOURCE, /for \(const k of readsAcrossThresholds\(kept, \(h\) => stacksBefore\.get\(h\), enterStackOf\)\) readCache\.delete\(k\);/);
});

// ── THE PAGE, IN A REAL BROWSER ─────────────────────────────────────────────
const TOWN = { x: 0, y: 0 };
const REGION = { id: "rig-town/the-town-centre", kind: "sited", tier: "constitution", by: "rig-town", at: TOWN, extent: { w: 1400, h: 1400 }, body: "a synthetic region",
  points: [{ x: -700, y: -700 }, { x: 700, y: -700 }, { x: 700, y: 700 }, { x: -700, y: 700 }] };
const FRAME = { id: "rig-town/let-there-be-light", kind: "sited", tier: "constitution", by: "rig-town", at: TOWN, extent: { w: 40000, h: 40000 }, body: "the world frame" };
const STANDPOINT = { x: 200, y: 100 };
const THE_HOUSE = { id: HOUSE, kind: "sited", tier: "home", by: "rig-home", at: STANDPOINT, extent: { w: 60, h: 60 }, body: "an invented house anyone may step into" };
const INSIDE_MARKS = [
  { id: "rig-home/the-lamp", kind: "sited", tier: "home", by: "rig-home", at: { x: 190, y: 92 }, extent: { w: 6, h: 6 }, body: "a lamp, seen only from inside" },
  { id: "rig-home/the-table", kind: "sited", tier: "home", by: "rig-home", at: { x: 212, y: 110 }, extent: { w: 8, h: 8 }, body: "a table, seen only from inside" },
];
const plot = (who, at) => ({ id: `${who}/the-plot`, kind: "parcel", tier: "home", by: who, household: who, at, extent: { w: 25, h: 25 }, body: `${who}'s plot` });
const OUTSIDE_MARKS = [[-300, -200], [-150, 260], [40, -340], [380, 220]].map(([x, y], i) => plot(`rig-neighbour-${i + 1}`, { x, y }));
const MARKS = [FRAME, REGION, THE_HOUSE, ...INSIDE_MARKS, ...OUTSIDE_MARKS];
const FOLD = { tick: 0, dials: {}, marks: MARKS, parcels: OUTSIDE_MARKS.map((p) => ({ id: p.id, household: p.household, at: p.at, extent: p.extent })),
  determined: {}, vague: [], rivalries: [], portfolios: {}, terrain_weight: {}, errors: [] };
const SKELETON = { _grid: { cell_m: 1, scale: "5 m per atlas px", origin: "synthetic" }, elevation: { fog_ceiling_m: 22, quay_m: 5 },
  light: { dawn_pole_m: { x: 5075, y: 450 }, dark_pole_m: { x: -1900, y: 2150 } }, features: [], far_features: [], physics_registry: {} };
// THE KEPT COPY: the reader inside the house, as the front door last fetched it. It is served for the whole run. Its crossing is the
// one 2026-12-23T01:00Z falls in (388: the ferry's clock, two a day from 2026-06-12), so the page's clock has passed it.
const OLD_LEDGER = `# crossings\n\n${line("2026-12-23T01:00:00.000Z", ME, "enters", HOUSE, 388)}\n`;
const READ_DELAY_MS = 2500;   // the World's own reads are slow (2-6.5 s on the live town); this file does not make them faster
const rowOf = (m) => ({ id: m.id, at: m.at, kind: m.kind, tier: m.tier, distance_m: Math.round(Math.hypot(m.at.x - STANDPOINT.x, m.at.y - STANDPOINT.y)), bearing: "N" });
const readFor = (inside) => ({
  handle: ME, standpoint: { ...STANDPOINT, name: "the rig's standpoint" },
  within: inside ? [{ id: HOUSE }] : [],
  nearby: (inside ? [THE_HOUSE, ...INSIDE_MARKS] : [THE_HOUSE, ...OUTSIDE_MARKS]).map(rowOf),
  records: Object.fromEntries([...townRegionMarks(MARKS), THE_HOUSE, ...(inside ? INSIDE_MARKS : OUTSIDE_MARKS)].map((m) => [m.id, m])),
  telling: inside ? "The house is quiet." : "The rig's air is clear.",
  present: { residents: [] },
  actions: [{ action: "enter" }, { action: "exit" }, { action: "walk" }],
});

const CLEANUP = [];
after(() => { for (const stop of CLEANUP.reverse()) { try { stop(); } catch { /* already gone */ } } });
const freePort = () => new Promise((resolve, reject) => {
  const probe = createServer();
  probe.on("error", reject);
  probe.listen(0, "127.0.0.1", () => { const { port } = probe.address(); probe.close(() => resolve(port)); });
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** The rig: the page server over a synthetic WORLD_DIR, and a stub office that plays the door. `door.inside` is the truth; every act is
 *  answered in the office's own shape (src/world-crossings.mjs: `within` the chain after the act, `ledger: null` as the single-log road
 *  answers it); the ledger, office leg and file alike, is the kept copy for the whole run. */
async function bootRig() {
  const dir = mkdtempSync(join(tmpdir(), "pos1812-world-"));
  CLEANUP.push(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, "world-state.json"), JSON.stringify(FOLD));
  writeFileSync(join(dir, "skeleton.json"), JSON.stringify(SKELETON));
  writeFileSync(join(dir, "walk-ledger.md"), "# walks\n\nsynthetic: nobody has walked in the rig\n");
  writeFileSync(join(dir, "enter-exit-ledger.md"), OLD_LEDGER);
  const door = { inside: true, acts: [], refused: [], ledgerReads: 0 };
  const officePort = await freePort();
  const office = createHttp((req, res) => {
    const url = new URL(req.url, `http://127.0.0.1:${officePort}`);
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Headers", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
    if (req.method === "OPTIONS") { res.writeHead(204); return res.end(); }
    const send = (b, status = 200) => { res.writeHead(status, { "content-type": "application/json" }); res.end(JSON.stringify(b)); };
    if (url.pathname === "/ops/whoami") return send({ principal: "rig", handles: [ME] });
    if (url.pathname === "/world/my-marks") return send({ drafts: [], docket: [], published: [], backed: [], counts: { drafts: 0, docket: 0, published: 0, backed: 0 }, complete: true });
    if (url.pathname === "/world/enter-exit-ledger") { door.ledgerReads += 1; return send({ ledger: OLD_LEDGER }); }
    if (url.pathname === "/world/apex" && req.method === "GET") { const inside = door.inside; return void setTimeout(() => send(readFor(inside)), READ_DELAY_MS); }
    if (url.pathname === "/world/apex" && req.method === "POST") {
      let raw = "";
      req.on("data", (c) => { raw += c; });
      req.on("end", () => {
        let body = {};
        try { body = JSON.parse(raw); } catch { /* an unreadable act is an empty one */ }
        const act = body.do;
        door.acts.push({ act, args: body.args ?? {} });
        // the office's own refusals, by its own words: exiting where you are not, entering where you already are
        if (act === "exit" && !door.inside) { door.refused.push(act); return send({ error: "bounce", defect: `you are not within ${HOUSE}` }, 422); }
        if (act === "enter" && door.inside) { door.refused.push(act); return send({ error: "bounce", defect: `you are already within ${HOUSE}` }, 422); }
        if (act === "exit") {
          door.inside = false;
          return setTimeout(() => send({ did: "exit", result: { handle: ME, target: HOUSE, left: [HOUSE], within: [], into: null, ledger: null,
            note: "your side of the edge is nullified; the derivation mints nothing for it from this passage on." } }), 400);
        }
        if (act === "enter") {
          door.inside = true;
          return setTimeout(() => send({ did: "enter", result: { handle: ME, target: HOUSE, via: HOUSE, into: null, chain: [HOUSE], adjudications: [{ mark: HOUSE, word: "neutral" }],
            exited: [], entered: [HOUSE], within: [HOUSE], portals: [], terms: [], ledger: null, note: `you passed through ${HOUSE}.` } }), 400);
        }
        return send({ error: "bounce", defect: "the rig's office takes only an enter or an exit" }, 422);
      });
      return;
    }
    send({ error: "bounce", defect: "no such door in the rig" }, 404);
  });
  await new Promise((resolve) => office.listen(officePort, "127.0.0.1", resolve));
  CLEANUP.push(() => office.close());
  const atlasPort = await freePort();
  const SHEET = '<!doctype html><html><body><svg id="map-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1500 2400"><rect x="0" y="0" width="1500" height="2400" fill="#101418"/></svg></body></html>';
  const atlas = createHttp((req, res) => {
    if (req.url.startsWith("/atlas/")) { res.writeHead(200, { "content-type": "text/html" }); return res.end(SHEET); }
    res.writeHead(404); res.end("");
  });
  await new Promise((resolve) => atlas.listen(atlasPort, "127.0.0.1", resolve));
  CLEANUP.push(() => atlas.close());
  const port = await freePort();
  const proc = spawn(process.execPath, [join(ROOT, "spectator", "server.mjs")], {
    cwd: ROOT, env: { ...process.env, PORT: String(port), ATLAS_ORIGIN: `http://127.0.0.1:${atlasPort}`, WORLD_DIR: dir }, stdio: ["ignore", "pipe", "pipe"],
  });
  CLEANUP.push(() => proc.kill());
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("the rig did not announce itself in 30s")), 30_000);
    proc.stdout.on("data", (b) => { if (String(b).includes(`localhost:${port}`)) { clearTimeout(timer); resolve(); } });
    proc.on("exit", (code) => { clearTimeout(timer); reject(new Error(`the rig exited ${code} before serving`)); });
  });
  return { port, officePort, door };
}

let chromium = null, browser = null;
before(async () => {
  try { chromium = (await import("playwright")).chromium; } catch { chromium = null; }
  if (!chromium) return;
  browser = await chromium.launch();
  CLEANUP.push(() => browser.close());
});
const SKIP = "NO PLAYWRIGHT: whether the open World page believes its own crossing over a kept old ledger is unguarded on this machine";

async function openPage(rig, viewport) {
  const page = await machinePage(browser, { viewport, ...(viewport.width < 600 ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}) });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message.slice(0, 200)));
  await page.addInitScript((base) => { try { localStorage.setItem("pm.office.base", base); localStorage.setItem("pm_key", "rig-key-not-a-secret"); localStorage.setItem("pm.world.act_as", "rig-reader"); } catch { /* storage refused */ } },
    `http://127.0.0.1:${rig.officePort}`);
  await page.goto(`http://localhost:${rig.port}/`, { waitUntil: "domcontentloaded", timeout: 90_000 });
  await page.waitForSelector(".wv-telling-pane", { state: "attached", timeout: 90_000 });
  await page.evaluate(() => { const el = document.querySelector(".wv-tour-skip"); if (el && el.offsetParent) el.click(); });
  return { page, errors };
}
/** What the reader can see: the room scene mounted or not, the chip's entered marks, the way out and the way in on the page. */
const seen = (page) => page.evaluate((house) => {
  const q = (s) => document.querySelector(s);
  const visible = (el) => !!el && !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length);
  const working = q("#wv-crossing-working");
  return {
    scene: !!q(".wv-minimap.is-scene-mark"),
    chip: q(".wv-root-mark")?.getAttribute("aria-label") ?? null,
    exitButton: visible(q(`.wv-int-exit-btn[data-mark="${house}"]`)),
    enterButton: visible(q(`[data-enter="${house}"]`)),
    working: working && !working.hidden ? working.textContent : null,
    workingShown: !!working && getComputedStyle(working).display !== "none",
  };
}, HOUSE);
const until = (page, fn, arg, timeout) => page.waitForFunction(fn, arg, { timeout, polling: 50 });
// INSIDE: the room scene mounted and its way out on the page; OUTSIDE: neither (the chip, which names the mounted room, is read alongside)
const isOutside = ([house]) => !document.querySelector(".wv-minimap.is-scene-mark") && !document.querySelector(`.wv-int-exit-btn[data-mark="${house}"]`);
const isInside = ([house]) => !!document.querySelector(".wv-minimap.is-scene-mark") && !!document.querySelector(`.wv-int-exit-btn[data-mark="${house}"]`);
const SHOTS = process.env.POS1812_SHOTS ?? null;
const shot = async (page, name) => { if (!SHOTS) return; mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: join(SHOTS, `${name}.png`), fullPage: false }); };

/** Out and in again, twice, by the page's own buttons, the ledger old throughout. Returns each step's timing and what was seen. */
async function outAndInTwice(t, viewport, label) {
  const rig = await bootRig();
  const { page, errors } = await openPage(rig, viewport);
  const steps = [];
  try {
    try { await until(page, isInside, [HOUSE], 90_000); }
    catch (e) {
      const state = await seen(page).catch(() => null);
      const html = await page.evaluate(() => document.querySelector(".wv-telling-pane")?.innerText?.slice(0, 600) ?? null).catch(() => null);
      if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: join(SHOTS, `${label}-boot-failed.png`) }).catch(() => {}); }
      throw new Error(`the page never stood the reader inside the house at boot: ${JSON.stringify(state)}; telling: ${JSON.stringify(html)}; errors: ${JSON.stringify(errors)}`);
    }
    await readsSettled(page);
    await shot(page, `${label}-0-inside`);
    const started = Date.now();
    for (const round of [1, 2]) {
      // STEP OUTSIDE: the room card's own button. On a phone the house's card, opened to step in, covers the room as a sheet; a reader
      // closes it first, and so does this (the layout is the page's own, unchanged)
      const close = page.locator(".wv-homecol-close:visible, .wv-bubble-close:visible, .wv-act-close:visible").first();
      if (await close.count()) await close.click({ timeout: 10_000 });
      await page.locator(`.wv-int-exit-btn[data-mark="${HOUSE}"]:visible`).first().click({ timeout: 60_000 });
      const clickedOut = Date.now();
      try { await until(page, isOutside, [HOUSE], 20_000); }
      catch {
        // THE OLD VIEWER (the falsifier): the act was accepted, and the page, believing the kept copy, still draws the reader inside
        const stuck = await seen(page);
        await shot(page, `${label}-${round}a-still-inside-20s-after-the-click`);
        steps.push({ step: `out ${round}`, drawn_ms: null, stuck_after_ms: Date.now() - clickedOut, after: stuck, acts: rig.door.acts.map((a) => a.act) });
        throw new Error(`out ${round}: 20 s after an accepted exit the page still draws the reader inside: ${JSON.stringify(stuck)}`);
      }
      const drawnOut = Date.now() - clickedOut;
      const workingOut = (await seen(page)).working;
      await shot(page, `${label}-${round}a-outside-working`);
      await until(page, ([house]) => !!document.querySelector(`[data-enter="${house}"]`), [HOUSE], 30_000);
      await until(page, () => { const w = document.querySelector("#wv-crossing-working"); return !w || w.hidden; }, null, 30_000);
      const settledOut = Date.now() - clickedOut;
      const afterOut = await seen(page);
      await shot(page, `${label}-${round}b-outside`);
      steps.push({ step: `out ${round}`, drawn_ms: drawnOut, settled_ms: settledOut, working: workingOut, after: afterOut });
      // STEP INSIDE: as a reader does it, the house picked on the map, then the way in on its card
      // (picked only when its card is not already open: a second pick of a selected mark closes it)
      if (!(await page.locator(`[data-enter="${HOUSE}"]:visible`).count()))
        await page.locator(`#wv-overlay [data-id="${HOUSE}"]`).first().click({ timeout: 60_000, force: true });
      await page.locator(`[data-enter="${HOUSE}"]:visible`).first().click({ timeout: 60_000 });
      const clickedIn = Date.now();
      await until(page, isInside, [HOUSE], 20_000);
      const drawnIn = Date.now() - clickedIn;
      const workingIn = (await seen(page)).working;
      await shot(page, `${label}-${round}c-inside-working`);
      await until(page, ([house]) => !!document.querySelector(`.wv-int-exit-btn[data-mark="${house}"]`), [HOUSE], 30_000);
      await until(page, () => { const w = document.querySelector("#wv-crossing-working"); return !w || w.hidden; }, null, 30_000);
      const settledIn = Date.now() - clickedIn;
      const afterIn = await seen(page);
      await shot(page, `${label}-${round}d-inside`);
      steps.push({ step: `in ${round}`, drawn_ms: drawnIn, settled_ms: settledIn, working: workingIn, after: afterIn });
    }
    const total = Date.now() - started;
    // and a crossings tick's read of the kept copy, after the last act, paints nothing back
    const ticks = rig.door.ledgerReads;
    await sleep(1500);
    const still = await seen(page);
    return { rig, steps, total, ticks, still, errors };
  } finally {
    if (SHOTS) mkdirSync(SHOTS, { recursive: true });
    if (SHOTS) writeFileSync(join(SHOTS, `${label}-steps.json`), JSON.stringify({ steps, acts: rig.door.acts, refused: rig.door.refused, ledgerReads: rig.door.ledgerReads }, null, 1));
    await page.close().catch(() => {});
  }
}

for (const [label, viewport] of [["desktop", { width: 1500, height: 950 }], ["phone", { width: 390, height: 844 }]]) {
  test(`OUT AND IN AGAIN, TWICE IN A MINUTE, OVER A KEPT OLD LEDGER (${label}): each press changes the room and its controls without a reload, and none is refused`, { timeout: 240_000 }, async (t) => {
    if (!chromium) return t.skip(SKIP);
    const { rig, steps, total, ticks, still, errors } = await outAndInTwice(t, viewport, label);
    t.diagnostic(`${label}: ${steps.map((s) => `${s.step} drawn ${s.drawn_ms} ms, settled ${s.settled_ms} ms`).join("; ")}; total ${total} ms; ledger reads ${ticks}`);
    assert.deepEqual(rig.door.acts.map((a) => a.act), ["exit", "enter", "exit", "enter"], "four presses, four acts, in order");
    assert.deepEqual(rig.door.refused, [], "no press was refused: the page never offered a door the record had already closed");
    assert.ok(rig.door.ledgerReads >= 4, `the page read the kept copy after its acts (${rig.door.ledgerReads}), and was not painted back by it`);
    assert.ok(total < 60_000, `twice out and in within a minute (${total} ms)`);
    for (const s of steps) {
      assert.ok(s.drawn_ms < READ_DELAY_MS, `${s.step}: drawn from the answer before the slow read landed (${s.drawn_ms} ms < ${READ_DELAY_MS} ms)`);
      assert.match(String(s.working), /the office has recorded it/, `${s.step}: the page said it was still working`);
    }
    // outside: the room gone and its way out with it; the way in is the house's own card (on a phone, once the house is picked), and the
    // next step goes in through it
    for (const s of steps.filter((x) => x.step.startsWith("out"))) assert.deepEqual([s.after.scene, s.after.exitButton], [false, false], `${s.step}: outside`);
    if (label === "desktop") for (const s of steps.filter((x) => x.step.startsWith("out"))) assert.equal(s.after.enterButton, true, `${s.step}: the way in on the page`);
    for (const s of steps) assert.equal(s.after.workingShown, false, `${s.step}: the working line is gone once its reads have landed`);
    for (const s of steps.filter((x) => x.step.startsWith("in"))) assert.deepEqual([s.after.scene, s.after.exitButton], [true, true], `${s.step}: inside, with the way out`);
    assert.deepEqual([still.scene, still.exitButton], [true, true], "a later read of the kept copy left the reader inside, as the last act did");
    const chips = new Set(steps.map((s) => s.after.chip));
    assert.equal(chips.size, 2, `the chip names the house inside and the town outside: ${[...chips].join(" / ")}`);
    for (const s of steps) assert.equal(s.after.chip, steps[s.step.startsWith("out") ? 0 : 1].after.chip, `${s.step}: the chip says the same as the first ${s.step.split(" ")[0]}`);
    assert.deepEqual(errors, [], "no page error");
  });
}
