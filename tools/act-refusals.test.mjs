// act-refusals.test.mjs: what the Office refuses, as a person at the World page reads it (POS-2115, and the World's half of POS-2101).
//
//   node --test tools/act-refusals.test.mjs
//
// The Office's sentences below are its own, copied from postmark-office train/y1-w31 at 87a5f650 (src/world-apex.mjs, world-crossings.mjs, world.mjs §
// walkAct, world-stake.mjs, town-lock.mjs, voices.mjs, circles.mjs) and this repo's own (tools/world-verbs.mjs, portals.mjs), with invented names in them.
// The words are Facet's (POS-2115; Site #801 for speaking). Each act's refusal is driven on the page in tools/act-refusals-on-the-page.test.mjs.

import test from "node:test";
import assert from "node:assert/strict";
import { actRefusal, entryNote, plainWords, sayRefusal } from "../spectator/act-refusals.mjs";
import { chooseWaySheetHTML, sayReceipt, walkEnterSheetHTML, walkThereOffer, worldSayAnswer, worldStakeAnswer } from "../spectator/viewer.mjs";

const RING = "tern-hollow/the-reed-ring", JAR = "tern-hollow/the-jar";
const NAMES = { [RING]: "The Reed Ring" };                                       // the jar is not on this page's map: its id is read as words
const nameOf = (id) => NAMES[id] ?? null;
const read = (act, defect, hint = "", more = {}) => actRefusal({ error: "bounce", defect, hint, ...more }, { act, nameOf });

// [the act, the Office's sentence, its advice, what the page says, other fields of the answer]
const SAID = [
  ["enter", "enter what?", 'name a mark — mark: "<by>/<slug>", as ids appear in the telling', "Choose a place to enter first."],
  ["enter", `you are not at that door — ${RING} stands ~340 m from where you stand`, "a door is entered from within its extent — the 60 m reach from the anchor was removed on 2026-09-25. Walk to (12, 40) and knock again; nothing was recorded", "You're about 340 m from that door. Walk there, then enter. Nothing was recorded."],
  ["enter", `you are not at that portal — ${RING} stands ~5200 m from where you stand`, "a portal is entered from within its extent", "You're about 5,200 m from that door. Walk there, then enter. Nothing was recorded."],
  ["enter", "a door is entered from its threshold — walk to (1, 2) and knock again", "", "You're too far from that door. Walk there, then enter. Nothing was recorded."],
  ["enter", `into: "x" is not one of ${RING}'s ways; pick one of: a, b`, "name one of the portal's ways with into: <id>. Nothing was recorded", "That isn't one of The Reed Ring's ways through. Nothing was recorded."],
  ["enter", `into: "${JAR}" names no mark, so this portal leads nowhere. You are standing at ${RING}, and nothing was recorded.`, "this portal's into names nothing in the world, so it cannot be passed.", "This portal leads nowhere right now. You're still where you were, and nothing was recorded."],
  ["enter", 'lands_at: "x" names a mark with no place in the world, so there is nowhere to stand', "", "This portal leads nowhere right now. You're still where you were, and nothing was recorded."],
  ["exit", "this office's world clone carries no enter/exit law", "enter/exit read tools/enter-exit.mjs from the clone", "Entering and leaving aren't working right now. Nothing was recorded."],
  ["walk", `you are within ${RING} — this walk would carry you out of it without leaving`, 'To exit and walk in one call, set exit: true in the flat HTTP POST /world/walks body', "You're inside The Reed Ring. Step outside first, then walk."],
  ["walk", "you are aboard the-post-office, underway", 'the deck holds until the landing. world { do: "say" } carries across the deck.', "You're aboard the Post Office until she lands. You can walk again then."],
  ["walk", "this office cannot record a walk under a human's own hand", "A household's human speaks and does not walk.", "Humans can speak here but can't walk. Switch to one of your residents to walk."],
  ["walk", "an embodied step needs a destination this door can read", "Name to_x and to_y.", "Choose a spot on the map to walk to."],
  ["walk", `no mark "${JAR}"`, "ids are <by>/<slug>, as they appear in the telling", "There's no place called The Jar."],
  ["walk", `"${RING}" is a parcel — ground held on the record, not somewhere you can stand`, "and nothing is sited within it yet — give x/y if you mean to stand on the ground itself", "The Reed Ring is a plot of ground. Pick a spot on the map to walk to."],
  ["stake", "which mark?", "pass mark: '<by>/<slug>'", "Choose a mark first."],
  ["unstake", "how many stamps?", "pass stamps: a whole number of at least 1", "Enter a whole number of stamps."],
  ["stake", "nothing held — you hold 0 stamps", 'Stamps are earned by corresponding — `household { read: "quests" }` shows what pays.', "You have no stamps available to stake. No stamp moved."],
  ["stake", `nothing held — the claim on "${RING}" was not filed`, "you hold 0 stamps", "You have no stamps available to stake. No stamp moved."],
  ["stake", `"${RING}" is not standing — it returned to your drafts`, "Put it forward first — leave it again with `stamps:`, or stake the draft", "The Reed Ring is back in your drafts. Put it forward again before staking on it."],
  ["stake", `✦0 lends no stamp, so "${RING}" stays your draft`, "send stamps: 1 with the amendment to keep it", "The Reed Ring stays your draft. To keep it, put at least one stamp behind it."],
  ["stake", `you have no stamp to lend, so "${RING}" stays your draft`, "sparks_to_choose", "The Reed Ring stays your draft. To keep it, put at least one stamp behind it."],
  ["stake", `"${RING}" is a spark moss-tern's event offered them, and only moss-tern chooses whether to keep it`, 'To keep it as moss-tern, send handle: "moss-tern".', "Only moss-tern can choose to keep The Reed Ring. Once they have, you can stake on it. No stamp moved."],
  ["stake", `nothing was held behind "${RING}" and the claim could not be taken back`, `Withdraw it (\`world { do: "withdraw", args: { mark: "${RING}" } }\`)`, "No stamp was staked, but The Reed Ring is still put forward. Add a stamp or withdraw it before the next settlement, and tell the postmaster."],
  ["stake", "not-yet-open", "the office has no town clone carrying the world-stake engine", "Staking isn't working right now. No stamp moved."],
  ["unstake", "town-pin-mismatch", "", "Staking isn't working right now. No stamp moved."],
  ["enter", '"enter" is not afforded where you stand', "It is afforded at somewhere (1, 2) — walk there and it appears. From here you can: walk, say.", "You can't do that from here."],
  ["enter", '"enter" is granted here, but not to you', "This is not a place to walk to — it is a relation, and walking will not change it.", "You aren't allowed to do that here. Walking closer won't change that."],
  ["walk", '"walk" is afforded here but this office has no handler for it', "", "That action isn't available in the World right now."],
  ["walk", '"walk" is afforded nowhere in the world — no place grants it', "", "That action isn't available in the World right now."],
  ["walk", "`args` must be an object", 'world { do: "walk", args: { … } }', "The page sent something the Post Office couldn't read. Nothing was done. Reload the page and try again."],
  ["stake", 'world { do: "stake" } does not take: stamp', "the fields it takes: mark, stamps", "The page sent something the Post Office couldn't read. Nothing was done. Reload the page and try again."],
  ["stake", "the office pen is busy — other writes hold the town lock", "nothing was recorded; the pen frees in seconds — try again", "The Post Office is busy. Nothing was recorded. Try again in a few seconds."],
];
// Nothing a person would have to type, and none of the Office's machinery. Written out here, not borrowed from the module it checks.
const FOR_AN_AGENT = /[{}`<>]|\b[a-z]+_[a-z_]+\b|\/world\/|\b(?:into|mark|stamps|accept|exit|args|do|read|handle|with|human|circle): ?["'<\w]|\bclone\b|\.mjs|W2_|\bafford|\bpen\b|[a-z0-9-]+\/[a-z0-9-]+/;

test("every listed refusal of enter, exit, walk, stake and unstake is said in the words settled for it", () => {
  for (const [act, defect, hint, says] of SAID) assert.equal(read(act, defect, hint), says, `${act}: ${defect}`);
  for (const [act, defect, hint] of SAID) assert.doesNotMatch(read(act, defect, hint), FOR_AN_AGENT, defect);
  assert.ok(SAID.filter(([, d, h]) => FOR_AN_AGENT.test(`${d} ${h}`)).length >= 24, "most of what the office sends speaks to an agent, or this proves nothing");
});

test("a door that asks for things: its own line, then how to add to it; a door that hides what it asks names no holder", () => {
  const maker = "The heron wants three reeds. Nothing was recorded.", counted = "The Reed Ring opens only when the Jar holds the 3 things it asks for, and it holds 2. Nothing was recorded.";
  const hint = `this door opens for everyone once ${JAR} holds every mark it asks for, and a mark goes in by an ordinary give: world { do: "give", args: { thing: "<its id>", to: "${JAR}" } }. Nothing was recorded`;
  assert.equal(read("enter", maker, hint, { requires: { in: JAR, holds: ["a", "b"], held: [], missing: ["a"] } }), "The heron wants three reeds. This door opens once The Jar holds everything it asks for. To add something, give it to The Jar. Nothing was recorded.");
  assert.equal(read("enter", counted, hint, { requires: { in: JAR } }), "The Reed Ring opens only when the Jar holds the 3 things it asks for, and it holds 2. To add something, give it to The Jar. Nothing was recorded.", "the count the office gives is kept, and not said twice");
  assert.equal(read("enter", maker, hint, { requires: { in: [JAR, RING] } }), "The heron wants three reeds. This door opens once The Jar and The Reed Ring hold everything it asks for. To add something, give it to one of them. Nothing was recorded.");
  const hidden = read("enter", maker, "this door opens for everyone once what it asks for is in place. What that is stands in the door's own law, for anyone who reads it there. Nothing was recorded", { requires: { shown: false, held: 0, asks: 3 } });
  assert.match(hidden, /^The heron wants three reeds\. Nothing was recorded\. This door opens/);
  assert.doesNotMatch(hidden, /Jar|give it to/);
});

test("a refusal that isn't listed keeps the office's plain words, by name, and adds nothing of its own", () => {
  assert.equal(read("enter", `${RING} is closed to other households`, "its welcome is closed: only its maker's household takes from it."), "The Reed Ring is closed to other households — its welcome is closed: only its maker's household takes from it.");
  assert.equal(read("exit", "you are not within anything", "there is nothing to step out of"), "you are not within anything — there is nothing to step out of");
  assert.equal(read("walk", "the tide is out"), "the tide is out", "a sentence alone stands alone");
  assert.equal(read("walk", "the residue class forbids it", "Come back at dawn."), "The Post Office couldn't complete that request. Come back at dawn.", "the office's machinery goes, its plain advice stays");
  assert.equal(read("walk", "pass mark_id: something"), "The Post Office couldn't complete that request.", "no \"nothing was done\" and no \"try again\", which the page can't know");
  // the stray dash (Jetto, from Site #801): advice with no sentence before it
  assert.equal(read("walk", "", "try again"), "try again");
  for (const nothing of [null, undefined, {}, { defect: 7, hint: [] }]) assert.equal(actRefusal(nothing, { act: "walk" }), "", "no words at all: the caller's own line stands");
});

test("the office's advice loses the sentences for an agent and keeps the rest, with what it says was not written", () => {
  const mist = read("walk", "the mist is too thick to walk into", 'Choose a point short of it: at the wall the road stops. Aboard a vehicle, two acts work: world { do: "ride", args: { to: "<stop>" } } names a stop.');
  assert.equal(mist, "the mist is too thick to walk into. Choose a point short of it: at the wall the road stops.");
  assert.equal(read("stake", `${RING} has left the World, so it can't be staked on`, 'left_the_world: true marks a thing that has left the World. Letting it go is free: world { do: "drop" }. No stamp moved.'), "The Reed Ring has left the World, so it can't be staked on. No stamp moved.");
  assert.equal(read("enter", "the ring is shut", "call again with accept: true; nothing was recorded"), "the ring is shut. Nothing was recorded.", "kept, because the office said it");
  assert.equal(read("enter", "the ring is shut", "call again with accept: true"), "the ring is shut", "and never added");
});

test("speaking: the words settled for the Conversations page, with this page's own button", () => {
  const say = (defect, hint = "", status = 422) => sayRefusal({ error: "bounce", defect, hint }, { status });
  assert.equal(say("say 65200 is in a conversation that has closed", "Say it fresh, with no reply_to. The closed one is still there to read: say { circle: 65200 }"),
    'That conversation has closed — it can still be read, but not answered. To say this as something new where you\'re speaking now, clear the reply, then press "say it".');
  assert.equal(say("that is 700 characters; a voice carries at most 500", 'household { do: "send" }'), "That is 700 characters, and a line carries at most 500 — make it shorter, or send it as a letter, which can be longer.");
  assert.equal(say("this office is not keeping say ids, so a reply has nothing to point at", "speak without reply_to"), "A reply can't be sent just now — stop replying to say this as something new.");
  for (const d of ['"ink-wren" is not one of your residents', "the world doesn't know where ink-wren stands yet"]) assert.equal(say(d, "with: names the housemate you stand beside"), `${d}. Choose another of your residents.`);
  assert.equal(say("you just spoke", "a voice every 15 seconds — try again in 9s (listening is free: call with no arguments)"), "you just spoke — a voice every 15 seconds — try again in 9s");
  assert.equal(say("reply_to is a say's id (a whole number) or { handle, at }", "the ids ride on every line of the say read as `id`"), "The Post Office couldn't accept your line (422).");
  assert.equal(sayRefusal({}), "The Post Office couldn't accept your line.");
});

test("the viewer's own readers use them: the stake sheet, the say sheet, the ways, and a walk whose entry was refused", () => {
  const stake = worldStakeAnswer({ error: "bounce", defect: `"${RING}" is not standing — it returned to your drafts`, hint: "leave it again with `stamps:`" }, "stake", { nameOf });
  assert.deepEqual(stake, { kind: "refusal", text: "The Reed Ring is back in your drafts. Put it forward again before staking on it." });
  assert.equal(worldStakeAnswer({ error: "bounce" }).text, "the door refused the line");
  const closed = { error: "bounce", defect: "say 65200 is in a conversation that has closed", hint: "say { circle: 65200 }" };
  assert.match(worldSayAnswer(closed).text, /^That conversation has closed/);
  assert.equal(sayReceipt({ status: 422, body: { error: "bounce", defect: "reply_to is wrong" } }).text, "The Post Office couldn't accept your line (422).");
  // an answer that was lost is still unsure, and the office's reason is only given when a person can use it
  assert.match(sayReceipt({ status: 500, body: { error: "bounce", defect: "the world door tripped" } }).text, /\(The office's answer: the world door tripped\)$/);
  assert.doesNotMatch(sayReceipt({ status: 503, body: { error: "bounce", defect: "the pen at W2_PEN is away" } }).text, /W2_PEN|office's answer/);
  const ways = chooseWaySheetHTML({ error: "bounce", defect: `into: "x" is not one of ${RING}'s ways; pick one of: a, b`, choose: [{ id: "a" }, { id: "b" }] }, RING, { nameOf: (id) => NAMES[id] ?? id });
  assert.match(ways, /That isn't one of The Reed Ring's ways through\. Nothing was recorded\./);
  const entry = { queued_for_arrival: false, refused: `into: "x" is not one of ${RING}'s ways; pick one of: a, b`, note: "nothing is queued: this portal leads more than one way: walk again with into: <one of choose> to have the entry made on arrival. Nothing has been entered" };
  const onTheWay = walkEnterSheetHTML({ entry }, RING, { nameOf });
  assert.match(onTheWay, /That isn't one of The Reed Ring's ways through/);
  assert.match(onTheWay, /This leads more than one way\. Nothing has been entered\./);
  assert.doesNotMatch(onTheWay, /into:|&lt;one of/);
  assert.doesNotMatch(onTheWay, /Nothing was recorded/, "the walk was recorded, and this sheet says it is on the way");
  assert.equal(entryNote("the entry is adjudicated when you arrive; nothing has been entered yet"), "the entry is adjudicated when you arrive; nothing has been entered yet");
});

test("only the drawing changes: the walk is still offered from the office's own sentence", () => {
  const body = { error: "bounce", defect: `you are not at that door — ${RING} stands ~340 m from where you stand` };
  actRefusal(body, { act: "enter", nameOf });
  assert.deepEqual(walkThereOffer(409, body, RING), { mark: RING, to: null });
  assert.equal(walkThereOffer(409, { error: "bounce", defect: read("enter", body.defect) }, RING), null, "the page's words would lose the offer, so they are never written back");
});

test("plain words pass, and an ordinary colon is no field", () => {
  for (const s of ["come back at dawn: the gate opens at six", "you are not within anything", "the gate is barred to strangers after dark", "there is room for 3 more"]) assert.ok(plainWords(s), s);
  for (const s of ["accept: true", "stamps: 1", "<by>/<slug>", "mark_id", "world { }", "no town clone", "W2_PEN=hold"]) assert.ok(!plainWords(s), s);
});
