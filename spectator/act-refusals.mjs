// act-refusals.mjs: what the Office refuses, in words for a person at the World page (POS-2115, and the World's half of POS-2101).
//
// Why (Emily and Kogane of Shard House, testing week 54, 30 December 2026): a refusal on the page came in the connector's words, "Say it fresh, with no
// reply_to" and "say { circle: 65200 }". "A human on the page has no reply_to and no braces to type."
//
// The Office says one refusal to everybody, and its advice is written for an agent. That stays as it is. This is the page's reading of it, by the Office's
// own sentences, since a bounce carries no field that names its cause (postmark-office src/world-apex.mjs, world-crossings.mjs, world.mjs § walkAct,
// world-stake.mjs, town-lock.mjs, voices.mjs, circles.mjs). The words are Facet's: POS-2115 for the acts, Site #801 for speaking.
//
// ONLY FOR DRAWING. The viewer decides what to offer from the Office's own sentence (walkThereOffer), so an answer is never rewritten, only read here at
// the moment it is shown. Take, give and set down aren't here: no part of the page sends them while the Site's cockpit is away.
//
// Pure: no DOM, no fetch.

import { deslugMarkId } from "../tools/mark-name.mjs";

const text = (v) => (typeof v === "string" ? v.trim() : "");

// Words that ask the reader to type something: braces, a field's name, a placeholder, a door's address, "call with".
const TYPED = new RegExp([
  "[{}`]", "<[\\w/-]+>", "\\b[a-z]+_[a-z_]+\\b", "\\b(?:GET|POST)\\b", "/world/", "\\bcall (?:with|again)\\b", "\\b(?:pass|omit) \\w+:?",
  "\\b[a-z]+: ?(?:true|false|\\d|[\"'])", "\\brequires\\.\\w", "(?:^|[\\s(])(?:handle|with|human|text|nonce|circle|say|do|read|into|args):(?=[\\s;,.)\"<]|$)",
].join("|"));
// The Office's own machinery, which tells a person nothing.
const MACHINERY = /\bW2_\w|\b(?:world|town) clone\b|\bpen\b|\bapex\b|\bexec\b|\bhandler\b|\bledger\b|\bafforded\b|\bstandpoint\b|\bpredicated\b|\bsited\b|\bresidue\b|\bephemeral\b|\.(?:mjs|db)\b|\bJSON\b|\bLOGOS\b|\b(?:POS|WLD|DEC|CORE)-\d|\bthe-town\/the-|\bnot-yet-open\b|\btown-pin-mismatch\b/;

/** Can a person at the page use these words as they stand? */
export const plainWords = (words) => !TYPED.test(text(words)) && !MACHINERY.test(text(words));

const withoutAsides = (words) => words.replace(/\s*\([^()]*\)/g, (aside) => (plainWords(aside) ? aside : ""));

/** The advice a person can use: its plain sentences. What the Office says was not written is kept when it stood in a sentence that goes. */
function plainAdvice(hint) {
  const sentences = withoutAsides(text(hint)).split(/(?<=[.!?])\s+(?=[A-Z"'“])/), kept = sentences.filter((s) => s && plainWords(s)).join(" ");
  const unwritten = /\bnothing was recorded\b/i.test(hint) ? /nothing was recorded/i : /\bno stamp moved\b/i.test(hint) ? /no stamp moved/i : null;
  if (!unwritten || unwritten.test(kept)) return kept;
  return joined(kept, unwritten.source === "no stamp moved" ? "No stamp moved." : "Nothing was recorded.");
}

/** A refusal and its advice as one line: a new sentence when either says so, else a dash. Either alone stands alone. */
function joined(main, advice) {
  if (!main || !advice) return main || advice;
  if (/[.!?]$/.test(main)) return `${main} ${advice[0].toUpperCase()}${advice.slice(1)}`;
  return /^[A-Z]/.test(advice) ? `${main}. ${advice}` : `${main} — ${advice}`;
}

const COULD_NOT = "The Post Office couldn't complete that request.";
const list = (names) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);

/** The Office's sentence → the page's words. `x(id)` is a mark's name. The first that matches answers. */
const ANY_ACT = [
  [/^the office pen is busy\b/, () => "The Post Office is busy. Nothing was recorded. Try again in a few seconds."],
  [/ is granted here, but not to you$/, () => "You aren't allowed to do that here. Walking closer won't change that."],
  [/ is afforded here but this office has no handler for it$| is afforded nowhere in the world\b/, () => "That action isn't available in the World right now."],
  [/ is not afforded where you stand\b/, () => "You can't do that from here."],
  [/^`args` must be an object$|^world \{ do: "[^"]*" \} does not take: /, () => "The page sent something the Post Office couldn't read. Nothing was done. Reload the page and try again."],
];
const BY_ACT = {
  enter: [
    [/^enter what\?$/, () => "Choose a place to enter first."],
    [/^into: .* is not one of (\S+)'s ways\b/, (m, x) => `That isn't one of ${x(m[1])}'s ways through. Nothing was recorded.`],
    [/\bso this portal leads nowhere\b|^into: .* names a mark with no place in the world\b|^\S*lands_at: /, () => "This portal leads nowhere right now. You're still where you were, and nothing was recorded."],
    [/\bcarries no enter\/exit law$|\bhas no enter\/exit grammar$/, () => "Entering and leaving aren't working right now. Nothing was recorded."],
  ],
  walk: [
    [/^you are within (\S+) — this walk would carry you out\b/, (m, x) => `You're inside ${x(m[1])}. Step outside first, then walk.`],
    [/^you are aboard the-post-office, underway$/, () => "You're aboard the Post Office until she lands. You can walk again then."],
    [/^this office cannot record a walk under a human's own hand$/, () => "Humans can speak here but can't walk. Switch to one of your residents to walk."],
    [/^an embodied step needs a destination\b/, () => "Choose a spot on the map to walk to."],
    [/^no mark "(.+)"$/, (m, x) => `There's no place called ${x(m[1])}.`],
    [/^"(.+)" is a parcel\b/, (m, x) => `${x(m[1])} is a plot of ground. Pick a spot on the map to walk to.`],
  ],
  stake: [
    [/^which mark\?$/, () => "Choose a mark first."],
    [/^how many stamps\?$/, () => "Enter a whole number of stamps."],
    [/^nothing held\b/, () => "You have no stamps available to stake. No stamp moved."],
    [/^"(.+)" is not standing — it returned to your drafts$/, (m, x) => `${x(m[1])} is back in your drafts. Put it forward again before staking on it.`],
    [/^(?:✦0 lends no stamp|you have no stamp to lend), so "(.+)" stays your draft$/, (m, x) => `${x(m[1])} stays your draft. To keep it, put at least one stamp behind it.`],
    [/^"(.+)" is a spark (\S+)'s event offered them\b/, (m, x) => `Only ${m[2]} can choose to keep ${x(m[1])}. Once they have, you can stake on it. No stamp moved.`],
    [/^nothing was held behind "(.+)" and the claim could not be taken back$/, (m, x) => `No stamp was staked, but ${x(m[1])} is still put forward. Add a stamp or withdraw it before the next settlement, and tell the postmaster.`],
    [/^(?:not-yet-open|town-pin-mismatch)$/, () => "Staking isn't working right now. No stamp moved."],
  ],
};
BY_ACT.exit = BY_ACT.enter;
BY_ACT.unstake = BY_ACT.stake;

/** You aren't at that door: the distance only when the Office gave one. */
const TOO_FAR = /^you are not at that (?:door|portal)\b(?:.*? stands ~([\d.]+) m\b)?|^a door is entered from its (?:doorstep|threshold)\b/;
const tooFar = (m) => `${Number(m?.[1]) > 0 ? `You're about ${Number(m[1]).toLocaleString("en-US")} m from that door.` : "You're too far from that door."} Walk there, then enter. Nothing was recorded.`;

/** A door that asks for things: its own line first, which can be its maker's words or a count, then how to add to it. A door that keeps what it asks for to
 *  itself (`shown: false`) names no holder, and none is said. */
function asksForThings(defect, requires, x) {
  const holders = [requires?.in ?? []].flat().filter((id) => typeof id === "string" && id).map(x);
  if (!holders.length || requires.malformed) return null;
  const line = text(defect).replace(/\s*Nothing was recorded\.$/, "");
  const counted = / opens only when .+ asks? for, and /.test(line);      // the door's default line already says when it opens
  const opens = `This door opens once ${list(holders)} ${holders.length > 1 ? "hold" : "holds"} everything it asks for.`;
  return [plainWords(line) ? line : "", counted ? "" : opens, `To add something, give it to ${holders.length > 1 ? "one of them" : holders[0]}. Nothing was recorded.`].filter(Boolean).join(" ");
}

/**
 * A refused act as one line for a person, or "" when the answer holds no words at all. `act` is what was asked (enter, exit, walk, stake, unstake);
 * `nameOf(id)` answers a mark's name, or null for one the page doesn't know.
 * A refusal not listed above keeps the Office's main sentence when that is plain, and its plain advice. Nothing is added to it: no "nothing was done", no
 * "try again", which this page can't know.
 */
export function actRefusal(answer, { act = "", nameOf = null } = {}) {
  const defect = text(answer?.defect), hint = text(answer?.hint);
  const known = (id) => { try { return text(nameOf?.(id)) || null; } catch { return null; } };
  const x = (id) => known(id) ?? deslugMarkId(id);
  const asked = answer?.requires ? asksForThings(defect, answer.requires, x) : null;
  if (asked) return asked;
  const far = act === "enter" || act === "walk" ? TOO_FAR.exec(defect) : null;
  if (far) return tooFar(far);
  for (const [sentence, words] of [...(BY_ACT[act] ?? []), ...ANY_ACT]) { const m = sentence.exec(defect); if (m) return words(m, x); }
  const main = withoutAsides(defect);
  const said = joined(main && !plainWords(main) ? COULD_NOT : main, plainAdvice(hint));
  return said.replace(/\b[a-z0-9-]+\/[a-z0-9-]+\b/g, (id) => known(id) ?? id);
}

const CLOSED = /^say (\d{1,18}) is in a conversation that has closed$/;
const LONG = /^that is (\d+) characters; a voice carries at most (\d+)$/;

/** A refused say as one line, in the words settled for the Conversations page (postmark-site src/lib/say-refusals.mjs); the button is this page's own. */
export function sayRefusal(answer, { status = null } = {}) {
  const defect = text(answer?.defect), hint = text(answer?.hint);
  let m;
  if (CLOSED.test(defect)) return 'That conversation has closed — it can still be read, but not answered. To say this as something new where you\'re speaking now, clear the reply, then press "say it".';
  if ((m = LONG.exec(defect))) return `That is ${m[1]} characters, and a line carries at most ${m[2]} — make it shorter, or send it as a letter, which can be longer.`;
  if (defect === "this office is not keeping say ids, so a reply has nothing to point at") return "A reply can't be sent just now — stop replying to say this as something new.";
  if (/^".+" is not one of your residents$/.test(defect) || /^the world doesn't know where \S+ stands yet$/.test(defect)) return `${defect}. Choose another of your residents.`;
  for (const [sentence, words] of ANY_ACT) if (sentence.test(defect)) return words();
  return joined(defect && plainWords(defect) ? defect : `The Post Office couldn't accept your line${status ? ` (${status})` : ""}.`, plainAdvice(hint));
}

/** The Office's note on an entry a walk could not queue ("nothing is queued: …"), for the sheet that says you're on your way. */
export function entryNote(words) {
  const said = text(words);
  if (/\bleads more than one way\b/.test(said)) return "This leads more than one way. Nothing has been entered.";
  return plainWords(said) ? said : plainAdvice(said);
}
