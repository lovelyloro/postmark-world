// ground-welcomes.mjs — THE WELCOMES A SEALED SETTLEMENT STANDS ON, CARRIED INTO THE WORLD'S FOLD (POS-1628; WLD-268, Darko 2026-12-01).
//
// THE GAP. A thing stands `home` on another household's ground when that ground welcomes it (mark-standing.mjs § groundVerdict reads
// the nearest ground's consent map, through consent.mjs § consentMap). Since POS-1316 the office's settlement knows welcomes no record of
// the World carries: a ground holder's spoken welcomed, and rule 3's seed ("whenever a thing's ownership passes to another household
// while it stands on the giving household's ground, it is taken as welcomed on that ground, with no second word"), and a spoken
// neutral that ends an authored welcome. The office merges them onto the fold's input (office src/ground-welcome.mjs § withWelcomes), so
// the store says `home`; the printed World's fold never had them, and S232 printed the bottle and 73 welcomed marks `market` (POS-1628).
//
// THE CARRIER (Darko, POS-1629/b, 2026-12-15: "Only the thing and ground"; the contract agreed on POS-1629). WORLD/ground-welcomes.json
// is a JSON array of `{ "thing": <mark id>, "ground": <mark id> }` and nothing else: no envelope, seal, household, digest, internal id,
// word, or whether a welcome was spoken or a gift made in place. It is the COMPLETE EFFECTIVE WELCOME RELATION of the sealed printed
// frame, as the office resolved it after its existing merge: every thing that stands welcomed on a ground in that frame, the authored
// welcomes nobody touched included, and a welcome the settlement resolved away (a later neutral) simply absent. So:
//
//   present        within the frame it was printed for, a ground welcomes a thing exactly when the pair is listed. An authored welcome
//                  in that frame with no pair is resolved away; a pair with no authored welcome is the settlement's own.
//   present, []    no effective welcomes in that frame (authored welcomes in it included).
//   absent         the old World: every ground reads its own authored map, as before POS-1628.
//   malformed      refused by name, never read as empty or as absent (a second key, a non-string, a duplicate, a ground welcoming itself).
//
// Opposition is not a welcome and is never touched: an authored `opposed` stays opposed whatever the relation lists. The own-household
// home is the walk's own rule (mark-standing.mjs § groundVerdict) and needs no pair. An authored welcome outside the frame (a mark, or a
// word, the printed frame did not hold) is read as authored. No authored record is changed.
//
// THE BINDING IS PRIVATE, AND IT IS CAPTURED FROM THE SOURCE FRAME, ONCE. The file says only which pairs; whether a pair still describes
// the records in front of a fold is this file's to check, and it is never written down. The SOURCE FRAME is the tree the relation was
// printed with (the printout's own records and household registry, read beside the file); the TARGET is whatever is being folded. A pair
// applies to the target only while, between the two:
//
//   · the thing is the same version: every authored field of its record, read off the loader (§ recordVersion; an amendment reopens
//     every word, WLD-268 and POS-1615's binding);
//   · the ground is held by the same household (§ householdIn, the fold's own grain);
//
// and the same binding scopes a removal: an authored welcome the source frame held, with no pair, is resolved away on the target only
// while that thing and ground still bind. A nearer or different ground is the standing walk's to see: it reads only the thing's nearest
// ground, so a pair on a ground that is no longer the nearest decides nothing. A relation is never re-bound to a later target as if that
// target were its frame: each caller names its source (the fold's CLI, its own fresh printout; the projection, the records committed
// beside the file; the gate, its before snapshot).
//
// THE APPLICATION IS A TRANSIENT READ VIEW (§ overlayGroundWelcomes): for one fold, each named ground's effective map sits beside its own
// consent map as a non-enumerable symbol (consent.mjs § EFFECTIVE_CONSENT), which consentMap reads and no record, JSON or clone carries;
// lifted when the fold returns. A seed never becomes anyone's speech, and nothing is written into a mark.md.
//
// PURE but for the readers at the end (a file, or a committed ref).

import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { CONSENT_FIELD, EFFECTIVE_CONSENT } from "./consent.mjs";

export const GROUND_WELCOMES_REL = "WORLD/ground-welcomes.json";
const PAIR_KEYS = Object.freeze(["thing", "ground"]);

export class GroundWelcomesError extends Error {}
const bad = (message) => { throw new GroundWelcomesError(`${GROUND_WELCOMES_REL}: ${message}`); };
const isStr = (x) => typeof x === "string" && x.length > 0;
const isObj = (x) => x != null && typeof x === "object" && !Array.isArray(x);

/** The relation, checked whole: an array of `{ thing, ground }` with exactly those two keys, no duplicate, no ground welcoming itself. */
function checked(pairs) {
  if (!Array.isArray(pairs)) bad("not an array of { thing, ground } pairs");
  const seen = new Set();
  return pairs.map((p, i) => {
    const at = `pair ${i + 1}`;
    if (!isObj(p)) bad(`${at} is not an object`);
    const keys = Object.keys(p).sort();
    if (keys.length !== 2 || keys[0] !== "ground" || keys[1] !== "thing") bad(`${at} carries ${JSON.stringify(keys)}: a pair is { thing, ground } and nothing else`);
    if (!isStr(p.thing) || !isStr(p.ground)) bad(`${at}: thing and ground are mark ids`);
    if (p.thing === p.ground) bad(`${at}: a ground does not welcome itself`);
    const key = `${p.ground}\u0000${p.thing}`;
    if (seen.has(key)) bad(`${at}: ${p.thing} on ${p.ground} is listed twice`);
    seen.add(key);
    return Object.freeze({ thing: p.thing, ground: p.ground });
  });
}
const byGroundThenThing = (a, b) => (a.ground === b.ground ? (a.thing < b.thing ? -1 : a.thing > b.thing ? 1 : 0) : a.ground < b.ground ? -1 : 1);

/**
 * THE ENCODER, for the settlement's printout (office world2/tools/settlement-printout.mjs, before its fold): the complete effective
 * relation of the frame it prints, `[{ thing, ground }]`, as its own merge resolved it. → the same pairs, checked and sorted. Throws on
 * anything that is not exactly that. An empty array is a relation (no effective welcomes), and the printout writes it so.
 */
export function encodeGroundWelcomes(pairs) {
  return Object.freeze(checked(pairs).sort(byGroundThenThing));
}

/** The carrier's bytes: one pair per line, sorted, so a printout's diff shows which welcomes moved. `[]` for none. */
export function serializeGroundWelcomes(pairs) {
  const sorted = encodeGroundWelcomes(pairs);
  if (!sorted.length) return "[]\n";
  return `[\n${sorted.map((p) => ` ${JSON.stringify({ thing: p.thing, ground: p.ground })}`).join(",\n")}\n]\n`;
}

/** THE READER: the carrier (or its text), validated whole. Throws GroundWelcomesError; never reads a malformed carrier as empty. */
export function readGroundWelcomes(input) {
  let pairs = input;
  if (typeof input === "string") { try { pairs = JSON.parse(input); } catch (e) { bad(`not JSON (${e.message})`); } }
  return encodeGroundWelcomes(pairs);
}

/** The carrier in a tree: null when there is none (the old World), the pairs when there are, a throw when it is malformed. */
export function loadGroundWelcomes(path) {
  if (!existsSync(path)) return null;
  return readGroundWelcomes(readFileSync(path, "utf8"));
}

const git = (repo, args) => execFileSync("git", ["-C", repo, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 28 });

/** The carrier committed at `ref`: null when that commit has none; a throw when it is malformed or the ref is not a commit. */
export function groundWelcomesAt(repo, ref) {
  try { git(repo, ["rev-parse", "--verify", "-q", `${ref}^{commit}`]); }
  catch { bad(`${ref} is not a commit in ${repo}, so whether it carries welcomes cannot be read`); }
  try { git(repo, ["cat-file", "-e", `${ref}:${GROUND_WELCOMES_REL}`]); } catch { return null; }
  let text;
  try { text = git(repo, ["show", `${ref}:${GROUND_WELCOMES_REL}`]); }
  catch (e) { bad(`at ${ref} could not be read (${String(e.stderr ?? e.message).trim().slice(0, 160)})`); }
  return readGroundWelcomes(text);
}

/**
 * A THING'S VERSION, as the binding compares it: a digest of every authored field of the loader's record (body, geometry, owner,
 * holder, value, requires, date, any data a class adds). Left out are where the record is FILED and not what it says: the id and slug,
 * `household` (the loader's copy of `by`), `parent` (the directory's edge, which the office's comparison leaves out too) and every
 * `_`-prefixed working field. The position is the WORLD position the loader composes, so a framing change that keeps it (the reparent
 * verb) keeps the version. Read the same off the loader and off a snapshot export (the loader's records as JSON).
 */
const FILED_NOT_SAID = new Set(["id", "slug", "household", "parent"]);
export function recordVersion(mark) {
  const canon = (v) => {
    if (Array.isArray(v)) return v.map((x) => (x === undefined ? null : canon(x)));
    if (v && typeof v === "object") {
      const out = {};
      for (const k of Object.keys(v).sort()) if (v[k] !== undefined && typeof v[k] !== "function") out[k] = canon(v[k]);
      return out;
    }
    return typeof v === "number" && !Number.isFinite(v) ? null : v;
  };
  const said = {};
  for (const k of Object.keys(mark ?? {}).sort()) {
    if (k.startsWith("_") || FILED_NOT_SAID.has(k) || mark[k] === undefined) continue;
    said[k] = canon(mark[k]);
  }
  return createHash("sha256").update(JSON.stringify(said)).digest("hex");
}

/** A mark's household in a fold over `households`: marks-fold.mjs § the household grain, `credHh(ownedBy(mk) ?? mk.household)`. */
export function householdIn(mark, households = null) {
  if (mark?.declared_household) return mark.declared_household;
  const handle = mark?.owned_by ?? mark?.household ?? mark?.by;
  if (handle == null) return null;
  return households?.[handle] ?? `solo:${handle}`;
}

const indexOf = (marks) => { const m = new Map(); for (const r of marks ?? []) if (r?.id && !r._error && !m.has(r.id)) m.set(r.id, r); return m; };
const authoredOf = (mark) => (isObj(mark?.[CONSENT_FIELD]) ? mark[CONSENT_FIELD] : {});

/**
 * THE EFFECTIVE CONSENT of a target's grounds under a relation and its source frame. PURE.
 *   target      the records being folded; `households` the registry the fold reads
 *   pairs       the relation (§ readGroundWelcomes)
 *   source      `{ marks, households }`: the frame the relation was printed with
 * → `{ consent: Map(groundId → effective map), applied: [pair], removed: [pair], unbound: [{ pair, why }] }`. `applied` are the pairs that
 * welcome on the target; `removed`, the source frame's authored welcomes the relation resolved away there.
 */
export function effectiveConsent(target, pairs, { households = null, source } = {}) {
  const consent = new Map(), applied = [], removed = [], unbound = [];
  if (!pairs) return { consent, applied, removed, unbound };
  if (!source || !Array.isArray(source.marks)) bad("a relation is applied against the source frame it was printed with, and none was given");
  const was = indexOf(source.marks), now = indexOf(target);
  const why = (p) => {
    const sg = was.get(p.ground), st = was.get(p.thing), tg = now.get(p.ground), tt = now.get(p.thing);
    if (!sg || !st) return "the pair names a mark its own frame does not hold";
    if (!tg || !tt) return "the thing or the ground is not in this tree";
    if (householdIn(sg, source.households) !== householdIn(tg, households)) return `the ground is held by ${householdIn(tg, households)} here, not ${householdIn(sg, source.households)} as in its frame`;
    if (recordVersion(st) !== recordVersion(tt)) return "the thing is not the version its frame held";
    return null;
  };
  const mapOf = (groundId) => { if (!consent.has(groundId)) consent.set(groundId, { ...authoredOf(now.get(groundId)) }); return consent.get(groundId); };
  const listed = new Set(pairs.map((p) => `${p.ground}\u0000${p.thing}`));
  // the frame's own authored welcomes the relation does not list: resolved away (a neutral), where the pair still binds
  for (const [groundId, ground] of was) {
    for (const [thing, word] of Object.entries(authoredOf(ground))) {
      if (word !== "welcomed" || listed.has(`${groundId}\u0000${thing}`)) continue;
      const pair = { thing, ground: groundId };
      const w = why(pair);
      if (w) { if (now.has(groundId) && now.has(thing)) unbound.push({ pair, why: w }); continue; }
      const map = mapOf(groundId);
      if (map[thing] === "welcomed") { delete map[thing]; removed.push(pair); }
    }
  }
  // the listed pairs: a welcome on the target where the pair still binds; an authored `opposed` there stays opposed
  for (const pair of pairs) {
    const w = why(pair);
    if (w) { unbound.push({ pair, why: w }); continue; }
    const map = mapOf(pair.ground);
    if (map[pair.thing] === "opposed") { unbound.push({ pair, why: "the ground's own map opposes the thing" }); continue; }
    map[pair.thing] = "welcomed";
    applied.push(pair);
  }
  return { consent, applied, removed, unbound };
}

/**
 * THE FOLD'S VIEW (marks-fold.mjs § fold, `welcomes: { pairs, source }`): each named ground's effective map laid beside its own consent
 * map, where consent.mjs § consentMap reads it, for as long as the caller holds the view. `lift()` takes every one away again. The
 * records' own fields are not touched: the view is a non-enumerable symbol property, which no JSON, spread or structured clone carries.
 */
export function overlayGroundWelcomes(marks, welcomes, { households = null } = {}) {
  const { consent, applied, removed, unbound } = effectiveConsent(marks, welcomes?.pairs ?? null, { households, source: welcomes?.source });
  const laid = [];
  for (const m of marks ?? []) {
    if (!m?.id || !consent.has(m.id) || Object.prototype.hasOwnProperty.call(m, EFFECTIVE_CONSENT)) continue;
    Object.defineProperty(m, EFFECTIVE_CONSENT, { value: Object.freeze({ ...consent.get(m.id) }), configurable: true, enumerable: false, writable: false });
    laid.push(m);
  }
  return { applied, removed, unbound, lift() { for (const m of laid) delete m[EFFECTIVE_CONSENT]; laid.length = 0; } };
}
