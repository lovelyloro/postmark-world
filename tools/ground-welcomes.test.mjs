// ground-welcomes.test.mjs — POS-1628 (week 53): the complete effective welcome relation of a sealed printed frame reaches the World's
// fold, its printed tier and the takes projection, as `[{ thing, ground }]` and nothing else.
//
// LAW: WLD-268 (Darko, 2026-12-01), rule 3 ("taken as welcomed on that ground, with no second word") and a ground holder's spoken
// welcome; Wright, POS-1628: "the printed World's tier should carry the settlement's own standing"; Darko, POS-1629/b, 2026-12-15: "Only
// the thing and ground"; the contract agreed on POS-1629: the file is the COMPLETE effective relation of its sealed printed frame (authored
// welcomes nobody touched included, a neutral resolved away before encoding), `[]` is a relation and a missing file is the old World,
// and the binding to the frame is private and captured from that frame, once.
//
//   1. three positive cases through input → fold → projected takes: an AUTHORED-only welcome, a rule-3 SEED and a SPOKEN welcome, each
//      home with no take at zero escrow, while an unwelcomed ✦0 sibling is still taken;
//   2. the bypass (no carrier): the seed and the spoken welcome are market and taken, as S232 and #515 printed them;
//   3. an explicit neutral against an authored welcome (its pair absent) resolves it away; present-empty differs from absent;
//   4. controls: an authored opposed stays opposed; the own-household home needs no pair; an authored welcome outside the frame stays;
//   5. binding: an amended thing, a ground that changed hands and a nearer ground each defeat a pair, and a frame's relation is never
//      re-bound to a later target;
//   6. the input: a pull request's own carrier does not count; a malformed carrier or an extra public field is refused on every road;
//   7. the bytes: exactly two keys, sorted, `[]` for none, no metadata through serialization;
//   8. the view is transient, and the CLI and the gate roads read it.
//
// THE FLIPS (in the lane's record): the projection folding without the relation reds 1; the frame taken from the target reds 5; the
// removal of unlisted authored welcomes dropped reds 3; the reader accepting an extra key reds 6 and 7.

import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { fold, loadMarks } from "./marks-fold.mjs";
import { EFFECTIVE_CONSENT } from "./consent.mjs";
import { projectTakes } from "./takes-projection.mjs";
import { harmGateOnSnapshots } from "./harm-gate.mjs";
import { exportSnapshot } from "./snapshot-export.mjs";
import {
  encodeGroundWelcomes, serializeGroundWelcomes, readGroundWelcomes, effectiveConsent, overlayGroundWelcomes, recordVersion,
  groundWelcomesAt, loadGroundWelcomes, GroundWelcomesError, GROUND_WELCOMES_REL,
} from "./ground-welcomes.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));

const record = ({ kind = "sited", by, tier, at, extent, coords, owned_by, consent, body = "a mark", date = "2026-07-28" }) => {
  const lines = ["---", `kind: ${kind}`, `by: ${by}`, ...(tier ? [`tier: ${tier}`] : []), `date: ${date}`];
  if (at) lines.push(`at: { x: ${at.x}, y: ${at.y} }`);
  if (extent) lines.push(`extent: { w: ${extent.w}, h: ${extent.h} }`);
  if (coords) lines.push(`coords: ${coords}`);
  if (owned_by) lines.push(`owned_by: ${owned_by}`);
  if (consent) lines.push(`consent: ${JSON.stringify(consent)}`);
  return `${lines.join("\n")}\n---\n\n${body}\n`;
};

const BOTTLE = "sol/the-bottle", LOAF = "bird/a-loaf", CRUST = "bird/a-crust", BENCH = "wren/a-bench", JAR = "sol/a-jar";
const TRAY = "sol/the-tray", YARD = "neth/the-yard";
const HOUSEHOLDS = { sol: "hh:sol", dom: "hh:dom", neth: "hh:neth", bird: "hh:bird", wren: "hh:wren", nell: "hh:neth" };
// the relation the printout would write for this frame: the seed (the bottle given in place), the spoken welcome (the loaf) and the
// authored welcome nobody touched (the bench), all three; the crust has no welcome
const RELATION = [{ thing: BOTTLE, ground: TRAY }, { thing: LOAF, ground: YARD }, { thing: BENCH, ground: YARD }];

// main: the town's frame and limen's staked district; Sol's tray (a parcel) holding the bottle Sol made and gave to dom in place (rule 3,
// no registry row) and Sol's own jar; Neth's yard (a parcel) whose own map welcomes Wren's bench, holding Bird's loaf and crust and the
// bench (commons rows), all at zero escrow.
function fixture(t) {
  const repo = mkdtempSync(join(tmpdir(), "postmark-ground-welcomes-test-"));
  t.after(() => rmSync(repo, { recursive: true, force: true }));
  const git = (...args) => execFileSync("git", ["-C", repo, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  const put = (path, text) => { const full = join(repo, path); mkdirSync(dirname(full), { recursive: true }); writeFileSync(full, text); return path; };
  mkdirSync(join(repo, "tools"), { recursive: true });
  for (const file of readdirSync(HERE)) if (file.endsWith(".mjs") && !file.endsWith(".test.mjs")) cpSync(join(HERE, file), join(repo, "tools", file));
  put(".gitignore", "tools/\n");
  put("WORLD/skeleton.json", JSON.stringify({ features: [], physics_registry: {} }, null, 2));
  const households = (map) => put("WORLD/households.json", JSON.stringify({ households: map }, null, 2) + "\n");
  households(HOUSEHOLDS);
  put("WORLD/marks/let-there-be-light/mark.md", record({ by: "the-town", tier: "constitution", at: { x: 0, y: 0 }, extent: { w: 320000, h: 320000 }, coords: "relative", body: "the frame" }));
  const d = "WORLD/marks/let-there-be-light/the-district";
  put(`${d}/mark.md`, record({ by: "limen", at: { x: 1000, y: 2000 }, extent: { w: 3000, h: 3000 }, body: "a district" }));
  const yard = (consent = { [BENCH]: "welcomed" }) => put(`${d}/the-yard/mark.md`, record({ kind: "parcel", by: "neth", at: { x: 300, y: 300 }, extent: { w: 40, h: 40 }, consent, body: "Neth's yard" }));
  const paths = {
    tray: put(`${d}/the-tray/mark.md`, record({ kind: "parcel", by: "sol", at: { x: -100, y: -50 }, extent: { w: 40, h: 40 }, body: "Sol's tray" })),
    bottle: put(`${d}/the-tray/the-bottle/mark.md`, record({ kind: "thing", by: "sol", owned_by: "dom", at: { x: 2, y: 3 }, extent: { w: 1, h: 1 }, body: "a bottle, given in place" })),
    jar: put(`${d}/the-tray/a-jar/mark.md`, record({ kind: "thing", by: "sol", at: { x: -6, y: 3 }, extent: { w: 1, h: 1 }, body: "Sol's own jar" })),
    yard: yard(),
    loaf: put(`${d}/the-yard/a-loaf/mark.md`, record({ by: "bird", at: { x: -5, y: 4 }, extent: { w: 1, h: 1 }, body: "a loaf" })),
    crust: put(`${d}/the-yard/a-crust/mark.md`, record({ by: "bird", at: { x: 6, y: -4 }, extent: { w: 1, h: 1 }, body: "a crust" })),
    bench: put(`${d}/the-yard/a-bench/mark.md`, record({ by: "wren", at: { x: 0, y: 12 }, extent: { w: 2, h: 1 }, body: "a bench" })),
  };
  put("WORLD/settlement-publications.json", JSON.stringify({ version: 1, published: Object.fromEntries([LOAF, CRUST, BENCH].map((id) => [id, { household: id.split("/")[0], path: paths[id.split("/")[1].replace(/^an?-/, "")], class: "commons" }])) }, null, 2) + "\n");
  const stakes = [{ holder: "s", mark: "limen/the-district", n: 2, weight: 2 }];
  const foldCli = (extra = []) => {
    const path = join(repo, ".git", "fixture-stakes.json");
    writeFileSync(path, JSON.stringify(stakes));
    return spawnSync(process.execPath, [join(repo, "tools", "marks-fold.mjs"), "--stakes", path, ...extra], { cwd: repo, encoding: "utf8" });
  };
  const commit = (msg) => { git("add", "-A"); git("-c", "user.name=fixture", "-c", "user.email=fixture@test.invalid", "commit", "-q", "-m", msg); return git("rev-parse", "HEAD"); };
  const records = () => loadMarks(join(repo, "WORLD", "marks"));
  const writeCarrier = (pairs) => put(GROUND_WELCOMES_REL, serializeGroundWelcomes(pairs));
  git("init", "-q", "-b", "main");
  const first = foldCli();
  if (first.status !== 0) throw new Error(`the fixture's main does not fold: ${first.stderr}`);
  const main = commit("main");
  return { repo, git, put, paths, yard, households, stakes, foldCli, commit, records, writeCarrier, main };
}

const tiers = (state, ...ids) => ids.map((id) => state.marks.find((m) => m.id === id)?.tier ?? "(gone)");
// a fold of this tree with a relation whose frame is `source` (default: this tree itself, as the printout's own fold)
const foldOf = (f, pairs = null, { marks = f.records(), source = null, households = HOUSEHOLDS } = {}) =>
  fold({ marks, terrain: { features: [] }, stakes: f.stakes, households, welcomes: pairs ? { pairs, source: source ?? { marks, households } } : null });
const takenIds = (out) => out.acts.unpublished.map((r) => r.id).sort();
// the printout's commit: the relation written beside the records it was printed with, then folded by the CLI
const printout = (f, pairs, msg = "the settlement's printout") => { f.writeCarrier(pairs); const r = f.foldCli(); assert.equal(r.status, 0, r.stderr); return f.commit(msg); };

test("1 · authored-only, seed and spoken welcomes through the relation, the fold and the projected takes: home, and no take, at zero escrow", (t) => {
  const f = fixture(t);
  const base = printout(f, RELATION);
  const state = foldOf(f, groundWelcomesAt(f.repo, base));
  assert.deepEqual(tiers(state, BENCH, BOTTLE, LOAF, CRUST), ["home", "home", "home", "market"], "authored, seed and spoken: home; the crust has no welcome");
  assert.deepEqual([state.groundWelcomes.applied.length, state.groundWelcomes.removed.length, state.groundWelcomes.unbound.length], [3, 0, 0]);
  const out = projectTakes({ repo: f.repo, stakes: f.stakes, welcomesAt: base });
  assert.deepEqual(takenIds(out), [CRUST], "the welcomed take nothing; the unwelcomed ✦0 crust is still taken");
  assert.deepEqual(out.report.welcomes, { at: base, pairs: 3, bound: 3, removed: 0, unbound: 0 });
});

test("2 · the bypass: no relation reproduces S232 and #515 — the seed and the spoken welcome read market and are taken; the authored bench reads its own map", (t) => {
  const f = fixture(t);
  assert.deepEqual(tiers(foldOf(f, null), BOTTLE, LOAF, BENCH), ["market", "market", "home"]);
  const out = projectTakes({ repo: f.repo, stakes: f.stakes, welcomesAt: f.main });
  assert.deepEqual(takenIds(out), [LOAF, CRUST, BOTTLE].sort());
  assert.equal(out.acts.unpublished.find((r) => r.id === BOTTLE).why, "unregistered-commons-unbacked", "the bottle's reason, as #515 reported it");
  assert.equal(out.report.welcomes, null);
});

test("3 · an explicit neutral resolves an authored welcome away; present-empty is a relation and absent is the old World", (t) => {
  const f = fixture(t);
  // the holder's later neutral: the printout's relation leaves the bench out, though the yard's own map still welcomes it
  const neutral = printout(f, RELATION.filter((p) => p.thing !== BENCH), "a printout whose settlement resolved the bench neutral");
  const state = foldOf(f, groundWelcomesAt(f.repo, neutral));
  assert.deepEqual(tiers(state, BENCH, LOAF), ["market", "home"]);
  assert.deepEqual(state.groundWelcomes.removed, [{ thing: BENCH, ground: YARD }]);
  assert.equal(readFileSync(join(f.repo, f.paths.yard), "utf8").includes(`"${BENCH}":"welcomed"`), true, "the yard's own record still says what it said");
  assert.ok(takenIds(projectTakes({ repo: f.repo, stakes: f.stakes, welcomesAt: neutral })).includes(BENCH), "and the rule takes the bench at ✦0");
  // present and empty: no effective welcome in the frame, the authored one included
  assert.deepEqual(tiers(foldOf(f, []), BENCH, BOTTLE, LOAF), ["market", "market", "market"]);
  // absent: the old World, the yard's own map
  assert.deepEqual(tiers(foldOf(f, null), BENCH), ["home"]);
});

test("4 · controls: an authored opposed stays opposed, the own-household home needs no pair, and an authored welcome outside the frame stays", (t) => {
  const f = fixture(t);
  // OPPOSED: the yard's own map opposes the loaf; a pair for it does not overrule that, and the loaf is returned as the word says
  f.yard({ [BENCH]: "welcomed", [LOAF]: "opposed" });
  const opposed = foldOf(f, RELATION);
  assert.notEqual(tiers(opposed, LOAF)[0], "home");
  assert.match(opposed.groundWelcomes.unbound.map((u) => u.why).join("|"), /opposes the thing/);
  f.yard();
  // OWN HOUSEHOLD: Sol's jar on Sol's tray is home with no pair, under an empty relation too
  assert.deepEqual(tiers(foldOf(f, []), JAR), ["home"]);
  // OUTSIDE THE FRAME: a later tree welcomes a new guest's mark in the yard's map; the frame neither held the mark nor the word, so it stays
  const frame = f.records();
  f.put("WORLD/marks/let-there-be-light/the-district/the-yard/a-kite/mark.md", record({ by: "wren", at: { x: 10, y: -10 }, extent: { w: 1, h: 1 }, body: "a kite" }));
  f.yard({ [BENCH]: "welcomed", "wren/a-kite": "welcomed" });
  const later = foldOf(f, [], { source: { marks: frame, households: HOUSEHOLDS } });
  assert.deepEqual(tiers(later, "wren/a-kite", BENCH), ["home", "market"], "the kite's welcome is outside the frame; the bench's was in it, and resolved");
});

test("5 · binding from the frame, once: an amended thing, a ground that changed hands and a nearer ground each defeat a pair, and a frame is never re-bound to a later target", (t) => {
  const f = fixture(t);
  const base = printout(f, RELATION);
  const pairs = groundWelcomesAt(f.repo, base);
  const frame = { marks: exportSnapshot(f.repo, base).marks, households: HOUSEHOLDS };
  // AMENDED: a pull request rewrites the bottle's body
  f.put(f.paths.bottle, record({ kind: "thing", by: "sol", owned_by: "dom", at: { x: 2, y: 3 }, extent: { w: 1, h: 1 }, body: "a bottle, relabelled" }));
  const amended = foldOf(f, pairs, { source: frame });
  assert.deepEqual(tiers(amended, BOTTLE, LOAF), ["market", "home"]);
  assert.deepEqual(amended.groundWelcomes.unbound.map((u) => [u.pair.thing, u.why]), [[BOTTLE, "the thing is not the version its frame held"]]);
  // NEVER RE-BOUND: the same pairs taken with the TARGET as their frame would wrongly bind the amended bottle
  assert.deepEqual(tiers(foldOf(f, pairs), BOTTLE), ["home"], "CONTROL: re-binding to the target is exactly the mistake the frame prevents");
  const pr = f.commit("a pull request that relabels the bottle");
  assert.ok(takenIds(projectTakes({ repo: f.repo, ref: pr, stakes: f.stakes, welcomesAt: base })).includes(BOTTLE), "the projection binds against the base's frame");
  // CHANGED HANDS: the yard's holder is another household in the target
  const sold = foldOf(f, pairs, { source: frame, households: { ...HOUSEHOLDS, neth: "hh:someone-else" } });
  assert.deepEqual(tiers(sold, LOAF), ["market"]);
  assert.match(sold.groundWelcomes.unbound.find((u) => u.pair.thing === LOAF).why, /held by hh:someone-else here, not hh:neth as in its frame/);
  // A NEARER GROUND: Neth builds a shed around the loaf, inside the yard; the loaf's nearest ground is the shed now, whose map is silent
  f.put("WORLD/marks/let-there-be-light/the-district/the-yard/the-shed/mark.md", record({ by: "neth", at: { x: -5, y: 4 }, extent: { w: 4, h: 4 }, body: "a shed" }));
  const nearer = foldOf(f, pairs, { source: frame });
  assert.ok(nearer.groundWelcomes.applied.some((p) => p.thing === LOAF), "the pair still binds to the yard");
  assert.deepEqual(tiers(nearer, LOAF), ["market"], "and the walk stops at the shed, which says nothing");
});

test("6 · the input: a pull request's own carrier does not count, and a malformed carrier or an extra public field is refused on every road", (t) => {
  const f = fixture(t);
  // a pull request that writes ITSELF a relation: the projection reads the base's (none), so the bottle is still taken
  f.writeCarrier(RELATION);
  f.commit("a pull request that welcomes its own marks");
  assert.ok(takenIds(projectTakes({ repo: f.repo, stakes: f.stakes, welcomesAt: f.main })).includes(BOTTLE), "a relation the pull request invents is not the base's");
  // an extra public field, each refused by name
  for (const [why, doc] of [
    ["carries", [{ thing: BOTTLE, ground: TRAY, seed: true }]],
    ["carries", [{ thing: BOTTLE }]],
    ["not an array", { pairs: RELATION }],
    ["listed twice", [RELATION[0], RELATION[0]]],
    ["does not welcome itself", [{ thing: TRAY, ground: TRAY }]],
    ["mark ids", [{ thing: 7, ground: TRAY }]],
  ]) assert.throws(() => readGroundWelcomes(JSON.stringify(doc)), (e) => e instanceof GroundWelcomesError && e.message.includes(why), why);
  assert.throws(() => readGroundWelcomes("[ not json"), GroundWelcomesError);
  // on the CLI, the projection and the gate
  f.put(GROUND_WELCOMES_REL, JSON.stringify([{ thing: BOTTLE, ground: TRAY, household: "hh:sol" }]) + "\n");
  const refused = f.foldCli();
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /REFUSING TO FOLD — WORLD\/ground-welcomes\.json: pair 1 carries \["ground","household","thing"\]/);
  const broken = f.commit("a base whose carrier carries a household");
  assert.throws(() => projectTakes({ repo: f.repo, stakes: f.stakes, welcomesAt: broken }), /could not project: the ground welcomes at [0-9a-f]+ could not be read: .*pair 1 carries/);
  const dir = mkdtempSync(join(tmpdir(), "postmark-ground-welcomes-gate-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, "before.json"), JSON.stringify(exportSnapshot(f.repo, broken)));
  writeFileSync(join(dir, "after.json"), JSON.stringify(exportSnapshot(f.repo)));
  assert.throws(() => harmGateOnSnapshots({ repo: f.repo, before: join(dir, "before.json"), after: join(dir, "after.json"), acts: {}, stakes: f.stakes, lint: false }), /could not gate: WORLD\/ground-welcomes\.json: pair 1 carries/);
  assert.equal(loadGroundWelcomes(join(dir, "nothing-here.json")), null, "a missing carrier is the old World, not an error");
});

test("7 · the bytes: exactly the two public keys, sorted, one pair a line, [] for none, and no metadata through serialization", () => {
  const text = serializeGroundWelcomes([{ thing: "b/2", ground: "z/9" }, { thing: "a/1", ground: "a/0" }]);
  assert.equal(text, `[\n {"thing":"a/1","ground":"a/0"},\n {"thing":"b/2","ground":"z/9"}\n]\n`);
  assert.equal(serializeGroundWelcomes([]), "[]\n");
  for (const pair of JSON.parse(text)) assert.deepEqual(Object.keys(pair), ["thing", "ground"]);
  assert.throws(() => encodeGroundWelcomes([{ thing: "a/1", ground: "a/0", claim: "4711" }]), /a pair is \{ thing, ground \} and nothing else/, "a field the encoder is handed is refused, never dropped silently");
  assert.deepEqual(readGroundWelcomes(text), encodeGroundWelcomes(JSON.parse(text)));
  assert.ok(Object.isFrozen(encodeGroundWelcomes([])));
});

test("8 · the view is transient, and the CLI and the gate roads read it", (t) => {
  const f = fixture(t);
  const marks = f.records();
  const tray = marks.find((m) => m.id === TRAY);
  const state = foldOf(f, RELATION, { marks });
  assert.deepEqual(tiers(state, BOTTLE), ["home"]);
  assert.equal(tray.consent, undefined, "the tray's authored map is untouched");
  assert.ok(marks.every((m) => !Object.getOwnPropertySymbols(m).includes(EFFECTIVE_CONSENT)), "the view is lifted when the fold returns");
  assert.doesNotMatch(JSON.stringify(state), /"consent"/, "the printed state carries no consent line");
  assert.equal(Object.keys(state).includes("groundWelcomes"), false, "the receipt is not part of the printed bytes");
  const view = overlayGroundWelcomes(marks, { pairs: RELATION, source: { marks, households: HOUSEHOLDS } }, { households: HOUSEHOLDS });
  assert.deepEqual(tray[EFFECTIVE_CONSENT], { [BOTTLE]: "welcomed" });
  view.lift();
  assert.equal(tray[EFFECTIVE_CONSENT], undefined);
  assert.throws(() => effectiveConsent(marks, RELATION, { households: HOUSEHOLDS }), /against the source frame it was printed with/, "no frame, no binding: never a guess");
  assert.equal(recordVersion(exportSnapshot(f.repo).marks.find((m) => m.id === BOTTLE)), recordVersion(marks.find((m) => m.id === BOTTLE)), "the frame's version reads the same off a snapshot export");
  // THE CLI (the printout's own fold): the relation in the tree, its frame the tree
  f.writeCarrier(RELATION);
  const r = f.foldCli();
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stderr, /\[ground-welcomes\] WORLD\/ground-welcomes\.json: 3 welcome\(s\) bound, 0 authored welcome\(s\) resolved away, 0 not bound/);
  const printed = JSON.parse(readFileSync(join(f.repo, "WORLD", "world-state.json"), "utf8"));
  assert.deepEqual(tiers(printed, BOTTLE, LOAF, BENCH, CRUST), ["home", "home", "home", "market"], "the printed tier carries the settlement's standing");
  const base = f.commit("the printout, folded with its relation");
  // THE GATE: its before snapshot is the frame
  const dir = mkdtempSync(join(tmpdir(), "postmark-ground-welcomes-gate-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, "before.json"), JSON.stringify(exportSnapshot(f.repo, base)));
  writeFileSync(join(dir, "after.json"), JSON.stringify(exportSnapshot(f.repo)));
  const out = harmGateOnSnapshots({ repo: f.repo, before: join(dir, "before.json"), after: join(dir, "after.json"), acts: {}, stakes: f.stakes, lint: false });
  assert.equal(out.ok, true, JSON.stringify(out.checks.filter((c) => !c.ok)));
  assert.deepEqual(out.ground_welcomes, { pairs: 3, bound: 3, removed: 0, unbound: 0 });
});
