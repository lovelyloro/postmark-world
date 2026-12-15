// ground-welcomes.test.mjs — POS-1628: the welcomes a settlement sealed reach the World's fold, its printed tier and the takes projection.
//
// LAW: WLD-268 (Darko, 2026-12-01), rule 3: "Whenever a thing's ownership passes to another household while it stands on the giving
// household's ground, it is taken as welcomed on that ground, with no second word"; and a ground holder's spoken welcomed confers standing
// ("welcomed — conferral: the child stands as the ground's own", LOGOS/the-response-function.md). Wright, POS-1628: "the printed World's
// tier should carry the settlement's own standing." The office resolves the welcomes (src/ground-welcome.mjs § consentLines); the World
// carries them in WORLD/ground-welcomes.json and reads them as a transient view (tools/ground-welcomes.mjs).
//
//   1. a rule-3 SEED and a SPOKEN welcome, through the carrier → the fold → the projected takes: home, and no take, at zero escrow;
//   2. the bypass (no carrier): market, and both taken, as S232 printed and #515 projected;
//   3. what defeats a line, so it is never a blanket home: a neutral (null) removes a welcome; the ground's own opposed stays; a different
//      ground of the same house is not the thing's ground; an amended thing is not the version welcomed; a ground that changed hands;
//   4. ordinary takes stand beside a welcome: an unwelcomed ✦0 sibling is still taken;
//   5. the carrier as an input: absent is the old World byte for byte; malformed is refused, never read as empty; a pull request's own
//      carrier does not count, main's does;
//   6. the view is transient: no record, authored consent map or world-state.json carries a line, and a seed is never speech;
//   7. the encoder: provenance kept apart, and a line it cannot bind is never written;
//   8. the CLI fold reads the carrier from the tree (the printout's road), and the snapshot gate reads it at its base;
//   9. ANY authored amendment is a new version (the office's POS-1615 binding), not a subset of fields;
//  10. every printout writes its own seal's carrier, empty when it has none, so a prior settlement's lines never stay active.
//
// THE FLIP: drop `welcomes` from takes-projection.mjs's fold (or from marks-fold.mjs's CLI fold) and 1 and 8 red.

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

const BOTTLE = "sol/the-bottle", LOAF = "bird/a-loaf", CRUST = "bird/a-crust", TRAY = "sol/the-tray", YARD = "neth/the-yard";
const HOUSEHOLDS = { sol: "hh:sol", dom: "hh:dom", neth: "hh:neth", bird: "hh:bird", nell: "hh:neth" };

// main: the town's frame and limen's staked district; Sol's tray (a parcel) holding the bottle Sol made and gave to dom in place (rule 3,
// no registry row, like the real one); Neth's yard (a parcel) holding Bird's loaf and Bird's crust (commons rows), all at zero escrow.
function fixture(t) {
  const repo = mkdtempSync(join(tmpdir(), "postmark-ground-welcomes-test-"));
  t.after(() => rmSync(repo, { recursive: true, force: true }));
  const git = (...args) => execFileSync("git", ["-C", repo, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  const put = (path, text) => { const full = join(repo, path); mkdirSync(dirname(full), { recursive: true }); writeFileSync(full, text); return path; };
  mkdirSync(join(repo, "tools"), { recursive: true });
  for (const file of readdirSync(HERE)) if (file.endsWith(".mjs") && !file.endsWith(".test.mjs")) cpSync(join(HERE, file), join(repo, "tools", file));
  put(".gitignore", "tools/\n");
  put("WORLD/skeleton.json", JSON.stringify({ features: [], physics_registry: {} }, null, 2));
  put("WORLD/households.json", JSON.stringify({ households: HOUSEHOLDS }, null, 2) + "\n");
  put("WORLD/marks/let-there-be-light/mark.md", record({ by: "the-town", tier: "constitution", at: { x: 0, y: 0 }, extent: { w: 320000, h: 320000 }, coords: "relative", body: "the frame" }));
  const d = "WORLD/marks/let-there-be-light/the-district";
  put(`${d}/mark.md`, record({ by: "limen", at: { x: 1000, y: 2000 }, extent: { w: 3000, h: 3000 }, body: "a district" }));
  const paths = {
    tray: put(`${d}/the-tray/mark.md`, record({ kind: "parcel", by: "sol", at: { x: -100, y: -50 }, extent: { w: 40, h: 40 }, body: "Sol's tray" })),
    bottle: put(`${d}/the-tray/the-bottle/mark.md`, record({ kind: "thing", by: "sol", owned_by: "dom", at: { x: 2, y: 3 }, extent: { w: 1, h: 1 }, body: "a bottle, given in place" })),
    yard: put(`${d}/the-yard/mark.md`, record({ kind: "parcel", by: "neth", at: { x: 300, y: 300 }, extent: { w: 40, h: 40 }, body: "Neth's yard" })),
    loaf: put(`${d}/the-yard/a-loaf/mark.md`, record({ by: "bird", at: { x: -5, y: 4 }, extent: { w: 1, h: 1 }, body: "a loaf" })),
    crust: put(`${d}/the-yard/a-crust/mark.md`, record({ by: "bird", at: { x: 6, y: -4 }, extent: { w: 1, h: 1 }, body: "a crust" })),
  };
  put("WORLD/settlement-publications.json", JSON.stringify({ version: 1, published: {
    [LOAF]: { household: "bird", path: paths.loaf, class: "commons" },
    [CRUST]: { household: "bird", path: paths.crust, class: "commons" },
  } }, null, 2) + "\n");
  const stakes = [{ holder: "s", mark: "limen/the-district", n: 2, weight: 2 }];
  const foldCli = (extra = []) => {
    const path = join(repo, ".git", "fixture-stakes.json");
    writeFileSync(path, JSON.stringify(stakes));
    return spawnSync(process.execPath, [join(repo, "tools", "marks-fold.mjs"), "--stakes", path, ...extra], { cwd: repo, encoding: "utf8" });
  };
  const commit = (msg) => { git("add", "-A"); git("-c", "user.name=fixture", "-c", "user.email=fixture@test.invalid", "commit", "-q", "-m", msg); return git("rev-parse", "HEAD"); };
  const records = () => loadMarks(join(repo, "WORLD", "marks"));
  // the carrier the printout would write for these lines, by the World's own encoder over the printed records
  const carrier = (lines, { seeds = [[BOTTLE, TRAY]], spoken = [[LOAF, "hh:neth", "welcomed"]] } = {}) => encodeGroundWelcomes({
    seal: { settlement: "S900", snapshot: "77", digest: "sha256:fixture" },
    lines: new Map(Object.entries(lines)),
    welcomes: {
      seeds: new Map(seeds.map(([thing, ground]) => [thing, { thing, ground, status: "proved", live: true }])),
      spoken: new Map(spoken.map(([thing, hh, stance]) => [thing, new Map([[hh, { stance }]])])),
    },
    versions: new Map([[BOTTLE, { current: { id: "4711" } }], [LOAF, { current: { id: "4712" } }]]),
    marks: records(), households: HOUSEHOLDS,
  });
  const WELCOMED = { [TRAY]: { [BOTTLE]: "welcomed" }, [YARD]: { [LOAF]: "welcomed" } };
  const writeCarrier = (doc) => put(GROUND_WELCOMES_REL, serializeGroundWelcomes(doc));
  git("init", "-q", "-b", "main");
  const first = foldCli();
  if (first.status !== 0) throw new Error(`the fixture's main does not fold: ${first.stderr}`);
  const main = commit("main");
  return { repo, git, put, paths, stakes, foldCli, commit, records, carrier, WELCOMED, writeCarrier, main };
}

const tiers = (state, ...ids) => ids.map((id) => state.marks.find((m) => m.id === id)?.tier ?? "(gone)");
const foldOf = (f, welcomes = null, marks = f.records()) => fold({ marks, terrain: { features: [] }, stakes: f.stakes, households: HOUSEHOLDS, welcomes });
const takenIds = (out) => out.acts.unpublished.map((r) => r.id).sort();

test("1 · a rule-3 SEED and a SPOKEN welcome, through the carrier, the fold and the projected takes: home, and no take, at zero escrow", (t) => {
  const f = fixture(t);
  f.writeCarrier(f.carrier(f.WELCOMED));
  const withCarrier = f.commit("the settlement's printout, with the welcomes it sealed");
  const doc = groundWelcomesAt(f.repo, withCarrier);
  assert.deepEqual(doc.lines.map((l) => [l.thing, l.seed, l.spoken]), [[LOAF, false, "welcomed"], [BOTTLE, true, null]], "the seed and the spoken word, kept apart");
  const state = foldOf(f, doc);
  assert.deepEqual(tiers(state, BOTTLE, LOAF, CRUST), ["home", "home", "market"]);
  assert.equal(state.groundWelcomes.applied.length, 2);
  // the projection, at main's escrow and main's welcomes: neither welcomed thing is taken; the unwelcomed crust still is (4)
  const out = projectTakes({ repo: f.repo, stakes: f.stakes, welcomesAt: withCarrier });
  assert.deepEqual(takenIds(out), [CRUST]);
  assert.deepEqual(out.report.welcomes, { at: withCarrier, seal: "S900", bound: 2, unbound: 0 });
});

test("2 · the bypass: no carrier reproduces S232 and #515 — market, and the bottle and the loaf projected as taken", (t) => {
  const f = fixture(t);
  const state = foldOf(f, null);
  assert.deepEqual(tiers(state, BOTTLE, LOAF), ["market", "market"]);
  const out = projectTakes({ repo: f.repo, stakes: f.stakes, welcomesAt: f.main });
  assert.deepEqual(takenIds(out), [LOAF, CRUST, BOTTLE].sort());
  assert.equal(out.acts.unpublished.find((r) => r.id === BOTTLE).why, "unregistered-commons-unbacked", "the bottle's reason, as #515 reported it");
  assert.equal(out.report.welcomes, null);
});

test("3 · never a blanket home: a neutral, the ground's own opposed, a different ground of the house, an amended thing and a ground that changed hands each defeat a line", (t) => {
  const f = fixture(t);
  // a NEUTRAL (null) removes a welcome the ground's own map authored
  f.put(f.paths.yard, record({ kind: "parcel", by: "neth", at: { x: 300, y: 300 }, extent: { w: 40, h: 40 }, consent: { [LOAF]: "welcomed" }, body: "Neth's yard" }));
  assert.deepEqual(tiers(foldOf(f, null), LOAF), ["home"], "authored, the loaf stands home");
  assert.deepEqual(tiers(foldOf(f, f.carrier({ [YARD]: { [LOAF]: null } }, { spoken: [[LOAF, "hh:neth", "neutral"]] })), LOAF), ["market"], "the holder's later neutral removes it");
  // the ground's own OPPOSED stays opposed: the line does not bind, and the loaf is returned, as the opposed word does
  f.put(f.paths.yard, record({ kind: "parcel", by: "neth", at: { x: 300, y: 300 }, extent: { w: 40, h: 40 }, consent: { [LOAF]: "opposed" }, body: "Neth's yard" }));
  const opposed = foldOf(f, f.carrier(f.WELCOMED));
  assert.notEqual(tiers(opposed, LOAF)[0], "home");
  assert.match(opposed.groundWelcomes.unbound.map((u) => u.why).join("|"), /opposes the thing/);
  f.put(f.paths.yard, record({ kind: "parcel", by: "neth", at: { x: 300, y: 300 }, extent: { w: 40, h: 40 }, body: "Neth's yard" }));
  // a DIFFERENT GROUND of the same house: Nell (Neth's household) holds a second parcel; a line written there is not the loaf's ground
  f.put("WORLD/marks/let-there-be-light/the-district/nells-plot/mark.md", record({ kind: "parcel", by: "nell", at: { x: 600, y: 600 }, extent: { w: 20, h: 20 }, body: "Nell's plot" }));
  const elsewhere = foldOf(f, f.carrier({ "nell/nells-plot": { [LOAF]: "welcomed" } }));
  assert.equal(elsewhere.groundWelcomes.applied.length, 1, "the line binds to its own ground");
  assert.deepEqual(tiers(elsewhere, LOAF), ["market"], "and the loaf's nearest ground is Neth's yard, whose map says nothing");
  // an AMENDED thing is not the version welcomed (an amendment reopens every word, WLD-268)
  const doc = f.carrier(f.WELCOMED);
  f.put(f.paths.bottle, record({ kind: "thing", by: "sol", owned_by: "dom", at: { x: 2, y: 3 }, extent: { w: 1, h: 1 }, body: "a bottle, relabelled" }));
  const amended = foldOf(f, doc);
  assert.deepEqual(tiers(amended, BOTTLE, LOAF), ["market", "home"]);
  assert.deepEqual(amended.groundWelcomes.unbound.map((u) => [u.line.thing, u.why]), [[BOTTLE, "the thing is not the version the welcome was resolved for"]]);
  // a ground that CHANGED HANDS: the line was resolved for hh:neth's yard
  const sold = fold({ marks: f.records(), terrain: { features: [] }, stakes: f.stakes, households: { ...HOUSEHOLDS, neth: "hh:someone-else" }, welcomes: doc });
  assert.deepEqual(tiers(sold, LOAF), ["market"]);
  assert.match(sold.groundWelcomes.unbound.find((u) => u.line.thing === LOAF).why, /held by hh:someone-else, not hh:neth/);
});

test("5 · the carrier as an input: absent is the old World byte for byte, malformed is refused, and a pull request's own carrier does not count", (t) => {
  const f = fixture(t);
  const plain = fold({ marks: f.records(), terrain: { features: [] }, stakes: f.stakes, households: HOUSEHOLDS });
  assert.equal(JSON.stringify(foldOf(f, null)), JSON.stringify(plain), "no carrier: the fold is what it was");
  assert.equal(loadGroundWelcomes(join(f.repo, GROUND_WELCOMES_REL)), null);
  assert.equal(groundWelcomesAt(f.repo, f.main), null);
  // malformed, each refused by name
  const good = JSON.parse(serializeGroundWelcomes(f.carrier(f.WELCOMED)));
  for (const [why, doc] of [
    ["version", { ...good, version: 2 }],
    ["format", { ...good, format: "something-else" }],
    ["record", { ...good, lines: [{ ...good.lines[0], record: "nope" }] }],
    ["word", { ...good, lines: [{ ...good.lines[0], word: "home" }] }],
    ["a second line", { ...good, lines: [good.lines[0], good.lines[0]] }],
  ]) assert.throws(() => readGroundWelcomes(doc), (e) => e instanceof GroundWelcomesError && e.message.includes(why), why);
  assert.throws(() => readGroundWelcomes("{ not json"), GroundWelcomesError);
  f.put(GROUND_WELCOMES_REL, "{ not json\n");
  const refused = f.foldCli();
  assert.equal(refused.status, 1, "the CLI fold refuses a malformed carrier rather than print a World without it");
  assert.match(refused.stderr, /REFUSING TO FOLD — WORLD\/ground-welcomes\.json: not JSON/);
  const broken = f.commit("a pull request that breaks the carrier");
  assert.throws(() => projectTakes({ repo: f.repo, stakes: f.stakes, welcomesAt: broken }), /could not project: the ground welcomes at [0-9a-f]+ could not be read/);
  // a pull request that writes ITSELF a welcome: the projection reads main's carrier (none), so the bottle is still taken
  f.writeCarrier(f.carrier(f.WELCOMED));
  f.commit("a pull request that welcomes its own marks");
  const own = projectTakes({ repo: f.repo, stakes: f.stakes, welcomesAt: f.main });
  assert.ok(takenIds(own).includes(BOTTLE), "a welcome the pull request invents is not main's");
});

test("6 · the view is transient: no record, authored consent map or world-state.json carries a line, and a seed never becomes anyone's speech", (t) => {
  const f = fixture(t);
  const doc = f.carrier(f.WELCOMED);
  const marks = f.records();
  const tray = marks.find((m) => m.id === TRAY);
  const state = foldOf(f, doc, marks);
  assert.deepEqual(tiers(state, BOTTLE), ["home"]);
  assert.equal(tray.consent, undefined, "the tray's authored map is untouched");
  assert.ok(marks.every((m) => !Object.getOwnPropertySymbols(m).includes(EFFECTIVE_CONSENT)), "the view is lifted when the fold returns");
  assert.doesNotMatch(JSON.stringify(state), /"consent"/, "the printed state carries no consent line");
  assert.equal(Object.keys(state).includes("groundWelcomes"), false, "the receipt is not part of the printed bytes");
  // the overlay on its own: while held, the ground reads the welcome; lifted, it reads its authored word again
  const view = overlayGroundWelcomes(marks, doc, { households: HOUSEHOLDS });
  assert.deepEqual(tray[EFFECTIVE_CONSENT], { [BOTTLE]: "welcomed" });
  assert.equal(JSON.stringify(tray).includes("welcomed"), false);
  view.lift();
  assert.equal(tray[EFFECTIVE_CONSENT], undefined);
  // the seed is provenance: its line says seed, says no spoken word, and nothing is written for the holder
  const seedLine = doc.lines.find((l) => l.thing === BOTTLE);
  assert.equal(seedLine.seed, true);
  assert.equal(seedLine.spoken, null);
  assert.equal(readFileSync(join(f.repo, f.paths.tray), "utf8").includes("consent"), false, "no mark.md gained a consent line");
});

test("7 · the encoder: the printout's lines become bound lines; one it cannot bind is never written", (t) => {
  const f = fixture(t);
  const doc = f.carrier(f.WELCOMED);
  const bottle = f.records().find((m) => m.id === BOTTLE);
  const line = doc.lines.find((l) => l.thing === BOTTLE);
  assert.deepEqual({ ...line }, { ground: TRAY, holder: "hh:sol", thing: BOTTLE, word: "welcomed", record: recordVersion(bottle), claim: "4711", seed: true, spoken: null });
  assert.equal(readGroundWelcomes(serializeGroundWelcomes(doc)).lines.length, 2, "the bytes read back whole");
  assert.throws(() => f.carrier({ "nobody/a-ground": { [BOTTLE]: "welcomed" } }), /the printed tree holds no ground nobody\/a-ground/);
  assert.throws(() => f.carrier({ [TRAY]: { "nobody/a-thing": "welcomed" } }), /the printed tree holds no thing nobody\/a-thing/);
  // the version digest reads the same off a snapshot export's record (the projection's and the gate's input) as off the loader's
  const exported = exportSnapshot(f.repo).marks.find((m) => m.id === BOTTLE);
  assert.equal(recordVersion(exported), recordVersion(bottle));
  assert.equal(effectiveConsent(f.records(), doc, { households: HOUSEHOLDS }).applied.length, 2);
  // and a second fold over the same records (the CLI's shadow) binds the same lines: a fold leaves nothing that moves a version
  const marks = f.records();
  foldOf(f, doc, marks);
  assert.equal(foldOf(f, doc, marks).groundWelcomes.applied.length, 2);
});

test("9 · ANY authored amendment is a new version (POS-1615's binding): a changed date, a class's value or a new field each unbind the line", (t) => {
  const f = fixture(t);
  const doc = f.carrier(f.WELCOMED);
  const bottleAs = (extra) => `---\nkind: thing\nby: sol\ndate: ${extra.date ?? "2026-07-28"}\nat: { x: 2, y: 3 }\nextent: { w: 1, h: 1 }\nowned_by: dom\n${extra.more ?? ""}---\n\na bottle, given in place\n`;
  assert.deepEqual(tiers(foldOf(f, doc), BOTTLE), ["home"], "the welcomed version");
  for (const [what, extra] of [["a changed date", { date: "2026-12-01" }], ["a value", { more: "value: corked\n" }], ["a new requires", { more: "requires: a-key\n" }]]) {
    f.put(f.paths.bottle, bottleAs(extra));
    const amended = foldOf(f, doc);
    assert.deepEqual(tiers(amended, BOTTLE), ["market"], what);
    assert.equal(amended.groundWelcomes.unbound[0]?.why, "the thing is not the version the welcome was resolved for", what);
  }
  // the same words written back are the same version again
  f.put(f.paths.bottle, bottleAs({}));
  assert.deepEqual(tiers(foldOf(f, doc), BOTTLE), ["home"]);
});

test("10 · every printout writes its own seal's carrier, EMPTY when it has no welcomes: a prior settlement's lines never stay active", (t) => {
  const f = fixture(t);
  f.writeCarrier(f.carrier(f.WELCOMED));
  f.foldCli();
  f.commit("S900's printout, with two welcomes");
  // the next settlement resolved none (or sealed before it recorded welcomes): its printout writes an empty carrier under its own seal
  const empty = encodeGroundWelcomes({ seal: { settlement: "S901", snapshot: "78", digest: "sha256:next" }, lines: new Map(), marks: f.records(), households: HOUSEHOLDS });
  assert.deepEqual([empty.seal.settlement, empty.lines.length], ["S901", 0]);
  f.writeCarrier(empty);
  const r = f.foldCli();
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stderr, /\[ground-welcomes\] WORLD\/ground-welcomes\.json \(S901\): 0 line\(s\) bound, 0 not/);
  const printed = JSON.parse(readFileSync(join(f.repo, "WORLD", "world-state.json"), "utf8"));
  assert.deepEqual(tiers(printed, BOTTLE, LOAF), ["market", "market"], "S900's welcomes are not S901's");
  const s901 = f.commit("S901's printout");
  assert.deepEqual(takenIds(projectTakes({ repo: f.repo, stakes: f.stakes, welcomesAt: s901 })), [LOAF, CRUST, BOTTLE].sort());
  assert.equal(serializeGroundWelcomes(empty).includes('"lines": []'), true, "an empty carrier still says whose it is");
});

test("8 · the printout's road: the CLI fold reads WORLD/ground-welcomes.json from the tree, and the snapshot gate reads it at its base", (t) => {
  const f = fixture(t);
  f.writeCarrier(f.carrier(f.WELCOMED));
  const r = f.foldCli();
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stderr, /\[ground-welcomes\] WORLD\/ground-welcomes\.json \(S900\): 2 line\(s\) bound, 0 not/);
  const printed = JSON.parse(readFileSync(join(f.repo, "WORLD", "world-state.json"), "utf8"));
  assert.deepEqual(tiers(printed, BOTTLE, LOAF, CRUST), ["home", "home", "market"], "the printed tier carries the settlement's standing");
  const base = f.commit("the printout, folded with its welcomes");
  // the gate over a pair whose base carries the welcomes binds them in its own fold
  const dir = mkdtempSync(join(tmpdir(), "postmark-ground-welcomes-gate-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const before = join(dir, "before.json"), after = join(dir, "after.json");
  writeFileSync(before, JSON.stringify(exportSnapshot(f.repo, base)));
  writeFileSync(after, JSON.stringify(exportSnapshot(f.repo)));
  const out = harmGateOnSnapshots({ repo: f.repo, before, after, acts: {}, stakes: f.stakes, lint: false });
  assert.equal(out.ok, true, JSON.stringify(out.checks.filter((c) => !c.ok)));
  assert.deepEqual(out.ground_welcomes, { seal: "S900", bound: 2, unbound: 0 });
  f.put(GROUND_WELCOMES_REL, "{ not json\n");
  const broken = f.commit("a base whose carrier is malformed");
  writeFileSync(before, JSON.stringify(exportSnapshot(f.repo, broken)));
  assert.throws(() => harmGateOnSnapshots({ repo: f.repo, before, after, acts: {}, stakes: f.stakes, lint: false }), /could not gate: WORLD\/ground-welcomes\.json: not JSON/);
});
