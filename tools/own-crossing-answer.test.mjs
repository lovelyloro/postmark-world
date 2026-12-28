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
// the reader; the page draws that at once and holds it beside the ledger until a read holds the reader's acts (§ heldOwnCrossings). The
// pure rules first; then the page, in a real browser: a stub office that plays the door and a ledger held deliberately OLD for the whole
// run, the reader stepping out and in again twice within one minute by the page's own buttons, each press behind a barrier that holds
// the World's reads unanswered until the crossing is seen drawn (and the working line with it).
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
import { chainOf, effectiveCrossings, heldOwnCrossings, olderRead, ownCrossingActs, OWN_CROSSING_HOLD_MS, townRegionMarks } from "../spectator/viewer.mjs";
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
  const acts = effectiveCrossings(INSIDE, { handle: ME, seen: 1, pending: [{ within: [], acts: ownCrossingActs(INSIDE, { handle: ME, within: [], at: 401 }), atMs: 0 }] });
  assert.deepEqual(chainOf(acts, ME), []);
  assert.equal(occupancyAt(acts, 401).get(ME), undefined, "and at the page's clock too");
});

const T = (m) => `2026-12-23T01:${String(m).padStart(2, "0")}:00.000Z`;
// out of the house, then in again, both answered while the read is the kept copy (one act of the reader's: inside)
const outAndIn = () => {
  const out1 = { within: [], acts: ownCrossingActs(INSIDE, { handle: ME, within: [], at: 401 }), atMs: 1000 };
  const own1 = { handle: ME, seen: 1, pending: [out1] };
  const in2 = { within: [HOUSE], acts: ownCrossingActs(effectiveCrossings(INSIDE, own1), { handle: ME, within: [HOUSE], at: 401.1 }), atMs: 2000 };
  return { ...own1, pending: [out1, in2] };
};

test("held while a read holds none of the reader's acts past it; released as reads catch up, answer by answer; the record wins past them", () => {
  const own2 = outAndIn();
  assert.deepEqual(chainOf(effectiveCrossings(INSIDE, own2), ME), [HOUSE], "out and in again: inside");
  // the kept copy, read again: nothing of the reader's past it, so both are held
  assert.equal(heldOwnCrossings(own2, INSIDE, { handle: ME, nowMs: 3000 }), own2);
  // another reader's acts in the read move nothing of this one's
  const NEIGHBOUR = ledger(line(T(0), ME, "enters", HOUSE, 400), line(T(1), "rig-neighbour", "enters", HALL, 401));
  assert.equal(heldOwnCrossings(own2, NEIGHBOUR, { handle: ME, nowMs: 3000 }), own2);
  // the record catches up with the exit only: the exit is released, the enter kept
  const OUT = ledger(line(T(0), ME, "enters", HOUSE, 400), line(T(1), ME, "exits", HOUSE, 401));
  const caught = heldOwnCrossings(own2, OUT, { handle: ME, nowMs: 3000 });
  assert.deepEqual(caught.pending.map((p) => p.within), [[HOUSE]]);
  assert.equal(caught.seen, 2, "the exit's act is now beneath what is held");
  assert.deepEqual(chainOf(effectiveCrossings(OUT, caught), ME), [HOUSE], "the enter still drawn over the caught-up read");
  assert.equal(heldOwnCrossings(caught, OUT, { handle: ME, nowMs: 3000 }), caught, "and that read again is a kept copy of it");
  // both landed: nothing left to hold
  const BOTH = ledger(line(T(0), ME, "enters", HOUSE, 400), line(T(1), ME, "exits", HOUSE, 401), line(T(2), ME, "enters", HOUSE, 401.1));
  assert.equal(heldOwnCrossings(own2, BOTH, { handle: ME, nowMs: 3000 }), null);
  assert.equal(heldOwnCrossings(caught, BOTH, { handle: ME, nowMs: 3000 }), null);
  // the office's own rows, however many, land an answer where they fold to its `within` (here a nested room left by two rows)
  const DEEP = ledger(line(T(0), ME, "enters", HOUSE, 400), line(T(0), ME, "enters", HALL, 400));
  const leave = { within: [], acts: ownCrossingActs(DEEP, { handle: ME, within: [], at: 401 }), atMs: 1000 };
  const back = { within: [HOUSE], acts: [], atMs: 2000 };
  const left = heldOwnCrossings({ handle: ME, seen: 2, pending: [leave, back] }, ledger(line(T(0), ME, "enters", HOUSE, 400),
    line(T(0), ME, "enters", HALL, 400), line(T(1), ME, "exits", HALL, 401), line(T(1), ME, "exits", HOUSE, 401)), { handle: ME, nowMs: 3000 });
  assert.deepEqual([left.seen, left.pending.map((p) => p.within)], [4, [[HOUSE]]], "the leaving landed by its two rows; the way back is held");
  // a record that moved somewhere neither answer said: the record wins
  const ELSEWHERE = ledger(line(T(0), ME, "enters", HOUSE, 400), line(T(1), ME, "enters", HALL, 401));
  assert.equal(heldOwnCrossings(own2, ELSEWHERE, { handle: ME, nowMs: 3000 }), null);
  // past the hold, the read is believed as read
  assert.equal(heldOwnCrossings(own2, INSIDE, { handle: ME, nowMs: 1000 + OWN_CROSSING_HOLD_MS + 1 }), null);
  assert.ok(OWN_CROSSING_HOLD_MS > 60_000 + 30_000, "longer than the front door's copy plus a crossings tick");
  // another reader on this page: nothing of the last one's is held
  assert.equal(heldOwnCrossings(own2, INSIDE, { handle: "someone-else", nowMs: 3000 }), null);
});

// A genuine move back to the chain the page left is not a kept copy (the independent review of 7b0ab0fd, its falsifiers A and B): before,
// the hold compared chains alone, and both drew the reader inside a house the record had them outside of, for up to 180 s.
test("falsifier A: one enter answered, then a genuine exit from elsewhere lands; the record wins, and the page draws the reader outside", () => {
  const own = { handle: ME, seen: 0, pending: [{ within: [HOUSE], acts: ownCrossingActs([], { handle: ME, within: [HOUSE], at: 401 }), atMs: 1000 }] };
  assert.deepEqual(chainOf(effectiveCrossings([], own), ME), [HOUSE], "drawn inside from the answer");
  const FRESH = ledger(line(T(1), ME, "enters", HOUSE, 401), line(T(2), ME, "exits", HOUSE, 401.1));
  const held = heldOwnCrossings(own, FRESH, { handle: ME, nowMs: 3000 });
  assert.equal(held, null);
  assert.deepEqual(chainOf(effectiveCrossings(FRESH, held), ME), [], "outside, as the record says");
});

test("falsifier B: out and in again answered, both land, then a genuine exit; the record wins on this read and the next", () => {
  const own2 = outAndIn();
  const FRESH = ledger(line(T(0), ME, "enters", HOUSE, 400), line(T(1), ME, "exits", HOUSE, 401), line(T(2), ME, "enters", HOUSE, 401.1),
    line(T(3), ME, "exits", HOUSE, 401.2));
  const held = heldOwnCrossings(own2, FRESH, { handle: ME, nowMs: 3000 });
  assert.equal(held, null);
  assert.deepEqual(chainOf(effectiveCrossings(FRESH, held), ME), [], "outside, as the record says");
  assert.equal(heldOwnCrossings(held, FRESH, { handle: ME, nowMs: 63_000 }), null, "the read 60 s on holds nothing either");
  // the same genuine exit read before the reader's own acts have all landed: still the record's
  const EARLY = ledger(line(T(0), ME, "enters", HOUSE, 400), line(T(1), ME, "exits", HOUSE, 401), line(T(3), ME, "enters", HALL, 401.2));
  assert.equal(heldOwnCrossings(own2, EARLY, { handle: ME, nowMs: 3000 }), null);
});

test("a fresh read is not overwritten by an older one: a strict prefix of the read held is older, and is not landed", () => {
  const OLD = ledger(line(T(0), ME, "enters", HOUSE, 400));
  const FRESH = ledger(line(T(0), ME, "enters", HOUSE, 400), line(T(1), ME, "exits", HOUSE, 401));
  assert.equal(olderRead(FRESH, OLD), true, "the kept copy arriving after the fresh read");
  assert.equal(olderRead(FRESH, FRESH), false, "the same read lands (nothing changes)");
  assert.equal(olderRead(OLD, FRESH), false, "a longer read is newer");
  assert.equal(olderRead([], OLD), false, "the first read always lands");
  assert.equal(olderRead(FRESH, ledger(line(T(5), "rig-neighbour", "enters", HALL, 402))), false, "a shorter read that is not a prefix is the record's, and lands");
  // why it matters: the reader's exit lands with the fresh read and nothing is held any more, so the kept copy, had it landed after,
  // would have painted them back inside
  const out = { handle: ME, seen: 1, pending: [{ within: [], acts: ownCrossingActs(OLD, { handle: ME, within: [], at: 401 }), atMs: 1000 }] };
  const own = heldOwnCrossings(out, FRESH, { handle: ME, nowMs: 3000 });
  assert.equal(own, null);
  assert.deepEqual(chainOf(effectiveCrossings(FRESH, own), ME), [], "the fresh read: outside");
  assert.deepEqual(chainOf(effectiveCrossings(OLD, heldOwnCrossings(own, OLD, { handle: ME, nowMs: 4000 })), ME), [HOUSE], "the older read, landed: inside");
  // [pin] the ledger's load checks it before it lands anything
  const load = SOURCE.slice(SOURCE.indexOf("async function loadEnterExitLedger()"), SOURCE.indexOf("function renderEnterExitPanel()"));
  const skip = load.indexOf("if (olderRead(enterExitRead.acts, parsed.acts))");
  assert.ok(skip > 0 && skip < load.indexOf("enterExitRead = { acts: parsed.acts"), "an older read returns before it replaces the held one");
  assert.ok(skip < load.indexOf("ownCrossings = heldOwnCrossings("), "and before it reconciles the held answers");
});

// THE REFRESHED COPY (independent review of daa6e00c): another actor writes the reader's rows (an agent, another tab), the reader's
// own exit is accepted after them, and the front door's copy refreshes between the two, so the read holds those rows and not the
// exit. Whether a read covers an answer is a question of ORDER, and the office's public enter/exit answer carries nothing that orders
// it against the rows: on the single-log road its `ledger` is null, so the lines it wrote (crossing-exec's `lines`) are not in it, and
// neither is a sequence the ledger's rows carry. Below, two reads that are the same act for act and mark, from the same answer, with
// opposite truths: no rule over the read and that answer can draw both right; (b) holds today and (a) does not. SKIPPED, never counted
// as passing, until the answer carries its own rows: then it is the regression to turn on. (Skipped rather than todo: the throttle
// sweep reads every `not ok` as red, a todo's included.)
test("the refreshed copy: rows written before the reader's accepted exit, read without it, must not paint them back", { skip: "contract gap: the public answer does not say which rows it wrote (ledger is null on the single-log road)" }, () => {
  const exit = { handle: ME, seen: 1, pending: [{ within: [], acts: ownCrossingActs(INSIDE, { handle: ME, within: [], at: 401 }), atMs: 1000 }] };
  // (a) an agent stepped the reader out and in again, THEN the page's exit was written; the copy refreshed between: truly outside
  const BEFORE_IT = ledger(line(T(0), ME, "enters", HOUSE, 400), line(T(1), ME, "exits", HOUSE, 401), line(T(2), ME, "enters", HOUSE, 401.1));
  // (b) the page's exit was written, THEN an agent stepped the reader back in: truly inside
  const AFTER_IT = ledger(line(T(0), ME, "enters", HOUSE, 400), line(T(1), ME, "exits", HOUSE, 401), line(T(2), ME, "enters", HOUSE, 401.1));
  const drawn = (read) => chainOf(effectiveCrossings(read, heldOwnCrossings(exit, read, { handle: ME, nowMs: 3000 })), ME);
  assert.deepEqual(drawn(AFTER_IT), [HOUSE], "(b) a genuinely later move wins");
  assert.deepEqual(drawn(BEFORE_IT), [], "(a) the accepted exit is kept until a read covers it");
});

test("other readers' crossings are the ledger's alone: held acts are the reader's own, after the read", () => {
  const OTHERS = ledger(line("2026-12-23T01:00:00.000Z", ME, "enters", HOUSE, 400), line("2026-12-23T01:00:30.000Z", "rig-neighbour", "enters", HOUSE, 400.5));
  const own = { handle: ME, seen: 1, pending: [{ within: [], acts: ownCrossingActs(OTHERS, { handle: ME, within: [], at: 401 }), atMs: 0 }] };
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
// The World's own reads are slow (2-6.5 s on the live town); this file does not make them faster. Outside a press the standpoint reads
// answer after READ_DELAY_MS; across each press every read, the ledger's too, is held unanswered behind the barrier (§ bootRig) until the
// crossing is seen drawn.
const READ_DELAY_MS = 2500;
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
  // THE READ BARRIER: while `holding`, no read of the World is answered at all, the ledger's kept copy and the standpoint reads alike
  // (those asked before it too: each is parked when its delay runs out); `release` answers every parked one. So a press made behind it
  // is drawn, or not, with no read answered.
  const door = { inside: true, acts: [], refused: [], ledgerReads: 0, holding: false, held: [], answered: 0 };
  // It can also hold one kind only (`hold("ledger")`), and let some parked reads go while it keeps the rest (`release(keep)`: each
  // parked read carries its kind and its place in the order parked, `n`; it goes on holding while any stay), so two presses' reads can
  // be answered apart.
  let parked = 0;
  const answerRead = (reply, kind) => {
    if (door.holding === true || door.holding === kind) return void door.held.push(Object.assign(reply, { kind, n: ++parked }));
    door.answered += 1; reply();
  };
  door.parked = () => parked;
  door.hold = (kind = true) => { door.holding = kind; };
  door.release = (keep = () => false) => {
    const go = door.held.filter((r) => !keep(r));
    door.held = door.held.filter(keep);
    if (!door.held.length) door.holding = false;
    for (const reply of go) { door.answered += 1; reply(); }
  };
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
    if (url.pathname === "/world/enter-exit-ledger") { door.ledgerReads += 1; return answerRead(() => send({ ledger: OLD_LEDGER }), "ledger"); }
    if (url.pathname === "/world/apex" && req.method === "GET") { const inside = door.inside; return void setTimeout(() => answerRead(() => send(readFor(inside)), "standpoint"), READ_DELAY_MS); }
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

/** Behind the barrier, as the crossing is seen drawn: the working line, the reads answered since the press (`answered` before it), and
 *  the reads the page has asked and is still waiting on. */
async function stillUnanswered(page, rig, answered) {
  const working = (await seen(page)).working;
  const drawn = Date.now();   // the read after the act may reach the stub a moment after the render that drew it
  while (!rig.door.held.length && Date.now() - drawn < 5000) await sleep(50);
  return { held: rig.door.held.length, answered: rig.door.answered - answered, working };
}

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
      const exit = page.locator(`.wv-int-exit-btn[data-mark="${HOUSE}"]:visible`).first();
      await exit.waitFor({ timeout: 60_000 });
      rig.door.hold();
      const answeredOut = rig.door.answered;
      await exit.click({ timeout: 60_000 });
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
      const barrierOut = await stillUnanswered(page, rig, answeredOut);
      const workingOut = barrierOut.working;
      await shot(page, `${label}-${round}a-outside-working`);
      rig.door.release();
      await until(page, ([house]) => !!document.querySelector(`[data-enter="${house}"]`), [HOUSE], 30_000);
      await until(page, () => { const w = document.querySelector("#wv-crossing-working"); return !w || w.hidden; }, null, 30_000);
      const settledOut = Date.now() - clickedOut;
      const afterOut = await seen(page);
      await shot(page, `${label}-${round}b-outside`);
      steps.push({ step: `out ${round}`, drawn_ms: drawnOut, barrier: barrierOut, settled_ms: settledOut, working: workingOut, after: afterOut });
      // STEP INSIDE: as a reader does it, the house picked on the map, then the way in on its card
      // (picked only when its card is not already open: a second pick of a selected mark closes it)
      if (!(await page.locator(`[data-enter="${HOUSE}"]:visible`).count()))
        await page.locator(`#wv-overlay [data-id="${HOUSE}"]`).first().click({ timeout: 60_000, force: true });
      const enter = page.locator(`[data-enter="${HOUSE}"]:visible`).first();
      await enter.waitFor({ timeout: 60_000 });
      rig.door.hold();
      const answeredIn = rig.door.answered;
      await enter.click({ timeout: 60_000 });
      const clickedIn = Date.now();
      await until(page, isInside, [HOUSE], 20_000);
      const drawnIn = Date.now() - clickedIn;
      const barrierIn = await stillUnanswered(page, rig, answeredIn);
      const workingIn = barrierIn.working;
      await shot(page, `${label}-${round}c-inside-working`);
      rig.door.release();
      await until(page, ([house]) => !!document.querySelector(`.wv-int-exit-btn[data-mark="${house}"]`), [HOUSE], 30_000);
      await until(page, () => { const w = document.querySelector("#wv-crossing-working"); return !w || w.hidden; }, null, 30_000);
      const settledIn = Date.now() - clickedIn;
      const afterIn = await seen(page);
      await shot(page, `${label}-${round}d-inside`);
      steps.push({ step: `in ${round}`, drawn_ms: drawnIn, barrier: barrierIn, settled_ms: settledIn, working: workingIn, after: afterIn });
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
      // drawn from the answer, behind the barrier: no read of the World answered since the press, and the page still waiting on its reads
      assert.equal(s.barrier.answered, 0, `${s.step}: drawn with no read answered since the press`);
      assert.ok(s.barrier.held >= 1, `${s.step}: and the read after the act still unanswered while it is drawn (${s.barrier.held} held)`);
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

// TWO PRESSES OVERLAPPING: out, then in again before the exit's reads have landed. The working line is the later press's; the earlier
// press settling (its ledger read answered, its reads landed) must not take it away while the later press's ledger read is still
// unanswered. Behind the barrier, holding the ledger reads only: the exit's is let go first, the enter's stays held.
test("TWO PRESSES OVERLAPPING (desktop): the first press settling leaves the second press's working line while its read is unanswered", { timeout: 240_000 }, async (t) => {
  if (!chromium) return t.skip(SKIP);
  const rig = await bootRig();
  const { page, errors } = await openPage(rig, { width: 1500, height: 950 });
  try {
    await until(page, isInside, [HOUSE], 90_000);
    await readsSettled(page);
    // (a crossings tick may ask the ledger too while it is held: the reads are told apart by when they were parked, never counted)
    const ledgersHeld = (after = 0) => rig.door.held.filter((r) => r.kind === "ledger" && r.n > after).length;
    const waitHeld = async (after) => { const from = Date.now(); while (!ledgersHeld(after) && Date.now() - from < 10_000) await sleep(50); return ledgersHeld(after); };
    rig.door.hold("ledger");
    await page.locator(`.wv-int-exit-btn[data-mark="${HOUSE}"]:visible`).first().click({ timeout: 60_000 });
    await until(page, isOutside, [HOUSE], 20_000);
    assert.ok(await waitHeld(0) >= 1, "the exit's ledger read is asked, and held");
    if (!(await page.locator(`[data-enter="${HOUSE}"]:visible`).count()))
      await page.locator(`#wv-overlay [data-id="${HOUSE}"]`).first().click({ timeout: 60_000, force: true });
    const enter = page.locator(`[data-enter="${HOUSE}"]:visible`).first();
    await enter.waitFor({ timeout: 60_000 });
    const beforeEnter = rig.door.parked();
    await enter.click({ timeout: 60_000 });
    await until(page, isInside, [HOUSE], 20_000);
    assert.ok(await waitHeld(beforeEnter) >= 1, "the enter's ledger read is asked too, and held: the two presses overlap");
    assert.match(String((await seen(page)).working), /You're inside/, "the line is the later press's");
    // every read parked before the enter is answered (the exit's ledger read among them); the enter's is not. The exit's press settles:
    // its standpoint read (asked after the exit's render, answered after READ_DELAY_MS) and the moment it gives a read to be asked both
    // fall inside this window
    const answered = rig.door.answered;
    rig.door.release((r) => r.n > beforeEnter);
    assert.ok(ledgersHeld(beforeEnter) >= 1, "the enter's ledger read is still held");
    const watched = [];
    const until_ = Date.now() + READ_DELAY_MS + 3000;
    while (Date.now() < until_) { watched.push((await seen(page)).working); await sleep(100); }
    assert.ok(rig.door.answered - answered >= 2, `the exit's ledger read and a standpoint read were answered in the window (${rig.door.answered - answered})`);
    const gone = watched.findIndex((w) => !/You're inside/.test(String(w)));
    assert.equal(gone, -1, `the second press's working line stayed while its ledger read was unanswered (gone at sample ${gone} of ${watched.length})`);
    await shot(page, "overlap-a-second-press-still-working");
    // the enter's read answered: its press settles, and the line goes
    rig.door.release();
    await until(page, () => !document.querySelector("#wv-crossing-working"), null, 30_000);
    const after = await seen(page);
    assert.deepEqual([after.scene, after.exitButton], [true, true], "inside, with the way out, as the last press left the reader");
    assert.deepEqual(rig.door.acts.map((a) => a.act), ["exit", "enter"]);
    assert.deepEqual(rig.door.refused, [], "neither press was refused");
    assert.deepEqual(errors, [], "no page error");
    t.diagnostic(`overlap: ${watched.length} samples over ${READ_DELAY_MS + 3000} ms after the first press's read, the line held throughout`);
  } finally {
    await page.close().catch(() => {});
  }
});
