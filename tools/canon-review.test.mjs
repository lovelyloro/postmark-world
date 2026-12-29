// canon-review.test.mjs — WLD-159: a PR touching canon waits for Darko's look, recorded as an approval at its head (his, or Wright's recording it).
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { canonVerdict, changedPaths, isCanon, listCheck, settledList } from "./canon-review.mjs";

const HEAD = "2d98c3be".padEnd(40, "0");
const OLD = "1111aaaa".padEnd(40, "0");
const RESIDENT_CLASS = "WORLD/marks/let-there-be-light/the-town-centre/the-keeping-works/postmark-node/entity/resident/mark.md";
const SKETCH = "WORLD/marks/let-there-be-light/the-harbor-reach/the-long-run-harbor/some-household/a-lantern/mark.md";
const review = (login, state, commit_id = HEAD, at = "2026-11-05T10:00:00Z") => ({ user: { login }, state, commit_id, submitted_at: at });

test("what counts as canon: the postmark-node class tree and the gate's own files", () => {
  assert.equal(isCanon(RESIDENT_CLASS), true);
  assert.equal(isCanon("WORLD/marks/x/postmark-node/predicate/appearance/mark.md"), true);
  assert.equal(isCanon(".github/workflows/lane.yml"), true);
  assert.equal(isCanon(".github/workflows/canon-review.yml"), true);
  assert.equal(isCanon("tools/canon-review.mjs"), true);
  assert.equal(isCanon(SKETCH), false);
  assert.equal(isCanon("NOTES/keeminlee.md"), false);
  assert.equal(isCanon("tools/marks-fold.mjs"), false);
});

test("World#366's shape: a class grant with no approval from Darko or Wright is held, and the reason names the file", () => {
  const v = canonVerdict([RESIDENT_CLASS], [review("bevel-starforge[bot]", "APPROVED"), review("truey-starforge[bot]", "APPROVED")], HEAD);
  assert.equal(v.ok, false);
  assert.equal(v.why, `This pull request changes a page that needs Darko's or Wright's approval: ${RESIDENT_CLASS}. One of them reads its last commit, approves it and runs this check again.`);
  const many = canonVerdict(Array.from({ length: 7 }, (_, i) => `LOGOS/page-${i}.md`), [], HEAD).why;
  assert.match(many, /changes pages that need Darko's or Wright's approval: LOGOS\/page-0\.md, .*LOGOS\/page-4\.md, and 2 more\. One of them/);
});

test("Darko's approval at the head lets it pass", () => {
  assert.equal(canonVerdict([RESIDENT_CLASS], [review("keeminlee", "APPROVED")], HEAD).ok, true);
  assert.equal(canonVerdict([RESIDENT_CLASS], [review("KeeminLee", "APPROVED")], HEAD).ok, true);
});

test("Wright's approval at the head records Darko's look and passes; at an older head it doesn't", () => {
  assert.equal(canonVerdict([RESIDENT_CLASS], [review("wright-starforge", "APPROVED")], HEAD).ok, true);
  const v = canonVerdict([RESIDENT_CLASS], [review("wright-starforge", "APPROVED", OLD)], HEAD);
  assert.equal(v.ok, false);
  assert.match(v.why, /The approval by wright-starforge is of an earlier commit, 1111aaaa; the last one is 2d98c3be\./);
});

test("a lead's or another app's approval never counts", () => {
  assert.equal(canonVerdict([RESIDENT_CLASS], [review("bevel-starforge[bot]", "APPROVED"), review("rivet-starforge[bot]", "APPROVED"), review("jetto-starforge[bot]", "APPROVED")], HEAD).ok, false);
});

test("an approval of an older head doesn't count, and says so", () => {
  const v = canonVerdict([RESIDENT_CLASS], [review("keeminlee", "APPROVED", OLD)], HEAD);
  assert.equal(v.ok, false);
  assert.match(v.why, /The approval by keeminlee is of an earlier commit, 1111aaaa; the last one is 2d98c3be\./);
});

test("only an approver's latest decision counts; a comment doesn't replace it", () => {
  const files = [RESIDENT_CLASS];
  assert.equal(canonVerdict(files, [review("keeminlee", "APPROVED", HEAD, "2026-11-05T10:00:00Z"), review("keeminlee", "CHANGES_REQUESTED", HEAD, "2026-11-05T11:00:00Z")], HEAD).ok, false);
  assert.equal(canonVerdict(files, [review("keeminlee", "CHANGES_REQUESTED", HEAD, "2026-11-05T10:00:00Z"), review("keeminlee", "APPROVED", HEAD, "2026-11-05T11:00:00Z")], HEAD).ok, true);
  assert.equal(canonVerdict(files, [review("keeminlee", "APPROVED", HEAD, "2026-11-05T10:00:00Z"), review("keeminlee", "COMMENTED", HEAD, "2026-11-05T11:00:00Z")], HEAD).ok, true);
  assert.equal(canonVerdict(files, [review("keeminlee", "APPROVED", HEAD, "2026-11-05T10:00:00Z"), review("keeminlee", "DISMISSED", HEAD, "2026-11-05T11:00:00Z")], HEAD).ok, false);
});

test("a PR with no canon passes at once (residents' sketches, tools, notes)", () => {
  assert.equal(canonVerdict([SKETCH, "NOTES/keeminlee.md"], [], HEAD).ok, true);
  assert.equal(canonVerdict(["tools/marks-fold.mjs"], [], HEAD).ok, true);
});

test("weakening the gate needs the same review", () => {
  assert.equal(canonVerdict([".github/workflows/lane.yml"], [review("bevel-starforge[bot]", "APPROVED")], HEAD).ok, false);
  assert.equal(canonVerdict(["tools/canon-review.mjs"], [review("keeminlee", "APPROVED")], HEAD).ok, true);
});

test("STAR-144: a rename counts for both its paths, so a move into or out of canon (or of the gate's own files) is held", () => {
  const OUTSIDE = "WORLD/marks/let-there-be-light/the-harbor-reach/some-household/a-moved-class/mark.md";
  // GitHub's pull-request file objects: a rename carries its old path as previous_filename
  const outOfCanon = [{ filename: OUTSIDE, status: "renamed", previous_filename: RESIDENT_CLASS }];
  const intoCanon = [{ filename: RESIDENT_CLASS, status: "renamed", previous_filename: OUTSIDE }];
  const gateMoved = [{ filename: "tools/canon-review-old.mjs", status: "renamed", previous_filename: "tools/canon-review.mjs" }];
  assert.deepEqual(changedPaths(outOfCanon), [OUTSIDE, RESIDENT_CLASS], "both the new path and the old");
  assert.equal(canonVerdict(changedPaths(outOfCanon), [], HEAD).ok, false, "a move OUT of canon is held");
  assert.match(canonVerdict(changedPaths(outOfCanon), [], HEAD).why, /entity\/resident\/mark\.md/, "and the reason names the canon path it left");
  assert.equal(canonVerdict(changedPaths(intoCanon), [], HEAD).ok, false, "a move INTO canon is held");
  assert.equal(canonVerdict(changedPaths(gateMoved), [], HEAD).ok, false, "moving the gate's own file away is held");
  assert.equal(canonVerdict(changedPaths(outOfCanon), [review("keeminlee", "APPROVED")], HEAD).ok, true, "Darko's look at the head still lets it pass");
  // a plain edit (no previous_filename) is unchanged
  assert.deepEqual(changedPaths([{ filename: SKETCH, status: "modified" }]), [SKETCH]);
  assert.equal(canonVerdict(changedPaths([{ filename: SKETCH, status: "modified" }]), [], HEAD).ok, true);
});

test("CORE-405: the World's law pages count as canon, and only an approval at the last commit lets one merge", () => {
  const LAW = "LOGOS/edit-law.md";
  for (const p of [LAW, "LOGOS/INDEX.md", "LOGOS/graph/any-page.md"]) assert.equal(isCanon(p), true, p);
  for (const p of ["docs/LOGOS/edit-law.md", "LOGOS.md", "tools/logos-graph.mjs"]) assert.equal(isCanon(p), false, `${p} is not a law page`);
  const none = canonVerdict([LAW, "tools/marks-fold.mjs"], [], HEAD);
  assert.equal(none.ok, false);
  assert.match(none.why, /approval: LOGOS\/edit-law\.md\. One of them/, "the reason names the page");
  assert.equal(canonVerdict([LAW], [review("wright-starforge", "APPROVED", OLD)], HEAD).ok, false, "an approval of an older commit doesn't count");
  assert.equal(canonVerdict([LAW], [review("bevel-starforge[bot]", "APPROVED")], HEAD).ok, false, "a lead's doesn't either");
  assert.equal(canonVerdict([LAW], [review("wright-starforge", "APPROVED")], HEAD).ok, true);
  assert.equal(canonVerdict([LAW], [review("keeminlee", "APPROVED")], HEAD).ok, true);
  assert.equal(canonVerdict(changedPaths([{ filename: "docs/old-law.md", status: "renamed", previous_filename: LAW }]), [], HEAD).ok, false, "a law page can't be moved away unseen");
});

// ── the script itself, run as the workflow runs it, with GitHub's answers invented ──
/** Runs tools/canon-review.mjs with `gh api` answered from `github`: { files, pr, reviews }, each an array of successive answers. */
function runCheck(github, headSha = HEAD) {
  const dir = mkdtempSync(join(tmpdir(), "canon-review-"));
  try {
    const preload = join(dir, "gh.mjs");
    writeFileSync(preload, `import cp from "node:child_process";
import { syncBuiltinESMExports } from "node:module";
const github = ${JSON.stringify(github)}, asked = {};
cp.execFileSync = (cmd, args) => {
  const path = args.at(-1), kind = /\\/files\\?/.test(path) ? "files" : /\\/reviews\\?/.test(path) ? "reviews" : /\\/pulls\\/7$/.test(path) ? "pr" : null;
  if (cmd !== "gh" || !kind) throw new Error("an unexpected call: " + cmd + " " + args.join(" "));
  const answers = github[kind], n = asked[kind] = (asked[kind] ?? 0) + 1;
  return JSON.stringify([answers[Math.min(n, answers.length) - 1]]);
};
syncBuiltinESMExports();
`);
    const r = spawnSync(process.execPath, ["--import", pathToFileURL(preload).href, join(dirname(fileURLToPath(import.meta.url)), "canon-review.mjs")],
      { encoding: "utf8", env: { ...process.env, REPO: "town/world", PR: "7", HEAD_SHA: headSha, CANON_REVIEW_WAIT_MS: "0" } });
    return { code: r.status, out: `${r.stdout}${r.stderr}` };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
const files = (...names) => names.map((filename) => ({ filename, status: "modified" }));
const prAt = (sha, changed_files) => ({ head: { sha }, changed_files });

test("CORE-405: a pull request whose files GitHub doesn't list in full waits for an approval at its last commit, and says what to do", () => {
  const some = files(SKETCH, "NOTES/keeminlee.md");
  assert.deepEqual(listCheck(some, prAt(HEAD, 2), HEAD), { changed: 2, unlisted: 0 });
  assert.deepEqual(listCheck(some, prAt(HEAD, 5403), HEAD), { changed: 5403, unlisted: 5401 });
  assert.throws(() => listCheck(some, { head: { sha: HEAD } }, HEAD), /how many files/, "no count is never read as a whole list");

  const held = runCheck({ files: [some], pr: [prAt(HEAD, 5403)], reviews: [[]] });
  assert.equal(held.code, 1, held.out);
  // the words a person reads: what's wrong, then who does what next
  assert.ok(held.out.includes("held: This pull request changes 5,403 files and GitHub lists only 2 of them, so this check can't see whether it changes one of the World's law pages or class marks. Darko or Wright reads it, approves its last commit and runs this check again; splitting it into smaller pull requests works too."), held.out);
  const older = runCheck({ files: [some], pr: [prAt(HEAD, 5403)], reviews: [[review("wright-starforge", "APPROVED", OLD)]] });
  assert.equal(older.code, 1, "an approval of an older commit doesn't let it through");
  const approved = runCheck({ files: [some], pr: [prAt(HEAD, 5403)], reviews: [[review("wright-starforge", "APPROVED")]] });
  assert.equal(approved.code, 0, approved.out);
  // with a canon page among the listed ones, the reason names both
  const both = runCheck({ files: [files("LOGOS/edit-law.md")], pr: [prAt(HEAD, 3001)], reviews: [[]] });
  assert.match(both.out, /approval: LOGOS\/edit-law\.md\. One of them .* again\. This pull request changes 3,001 files and GitHub lists only 1 of them/);
});

test("CORE-405: ordinary pull requests pass as before: a resident's, and a train that takes main with every file listed", () => {
  const resident = runCheck({ files: [files(SKETCH)], pr: [prAt(HEAD, 1)], reviews: [[]] });
  assert.equal(resident.code, 0, resident.out);
  assert.match(resident.out, /ok: no canon in this PR/);
  const train = files(...Array.from({ length: 2518 }, (_, i) => `STATE/log/${i}.md`));
  assert.equal(runCheck({ files: [train], pr: [prAt(HEAD, 2518)], reviews: [[]] }).code, 0);
});

test("CORE-405: the list has to be of the commit judged: a moved pull request holds, and GitHub's late answer after a push doesn't", async () => {
  const moved = runCheck({ files: [files(SKETCH)], pr: [prAt(OLD, 1)], reviews: [[]] });
  assert.equal(moved.code, 1, moved.out);
  assert.ok(moved.out.includes("held: A new commit reached this pull request while this check was still reading the one before. The new commit gets its own check, and that one counts, so nobody needs to do anything here. (2d98c3be, now 1111aaaa)"), moved.out);
  // the first answers are still the commit before; the next ones are right
  const late = runCheck({ files: [files(SKETCH, "NOTES/a.md"), files(SKETCH)], pr: [prAt(OLD, 2), prAt(HEAD, 3), prAt(HEAD, 1)], reviews: [[]] });
  assert.equal(late.code, 0, late.out);
  let reads = 0;
  await settledList(() => { reads++; return { listed: files(SKETCH), pr: prAt(HEAD, 9) }; }, HEAD, { waitMs: 0 });
  assert.equal(reads, 4, "it stops after four reads");
});
