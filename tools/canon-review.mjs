// canon-review.mjs — a pull request that touches canon waits for Darko's look, recorded as an approval (WLD-159, 2026-11-05).
//
// Canon is the postmark-node class tree (class, entity and predicate marks: WORLD/marks/**/postmark-node/**). A class
// mark is law shape, so a change to it merges only after Darko's look (SHIPPING § 1), recorded as an approval at the
// head that will merge: his own, or Wright's, which Wright gives only after Darko's word (SHIPPING § 1 has his look as
// a word, and Wright merges after it; Wright's fit note on World#367, 11-05 09:49Z). lane.yml sends canon to ordinary review instead of the resident lane;
// this check is the gate that replaces the lane's refusal, so canon never becomes easier to touch than the lane was.
// The World's law pages, LOGOS/, count as canon in the same way (CORE-405, Darko 2026-12-28).
// The gate's own files (this script, its workflow and lane.yml) count as canon too, so weakening the gate needs the
// same review.
//
// A pull request whose files GitHub doesn't list in full (it lists 3,000 at most) waits for the same approval, because
// a canon page could be among the rest (CORE-405, Darko 2026-12-29). And the list has to be of the commit judged: if the
// pull request moved on while it was read, this run holds, and the newer commit's own run answers.
//
//   GH_TOKEN=… REPO=postmark-town/postmark-world PR=<n> HEAD_SHA=<sha> node tools/canon-review.mjs
//
// Exit 0: no canon in the PR, or an approver approved it at HEAD_SHA. Exit 1: canon, or a list cut short, without that
// approval (the message says which, and what's needed). It reads the PR's files and reviews through the API and runs nothing from the PR.
// After the approval, re-run the check (pull_request_target doesn't fire on a review).
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

// Darko (keeminlee), and Wright (wright-starforge) recording Darko's look once given. Not a list of founders.
export const APPROVERS = ["keeminlee", "wright-starforge"];
export const CANON = /^(?:WORLD\/marks\/.+\/postmark-node|LOGOS)\//;
export const GATE_FILES = new Set([".github/workflows/canon-review.yml", ".github/workflows/lane.yml", "tools/canon-review.mjs"]);

export const isCanon = (path) => CANON.test(path) || GATE_FILES.has(path);

/** The paths a PR changes, from GitHub's pull-request file objects: each file's path, and for a rename its old path
 *  too (`previous_filename`), so a move into OR out of canon counts as touching canon (STAR-144). Pure. */
export const changedPaths = (fileObjs) => fileObjs.flatMap((f) => [f.filename, f.previous_filename].filter(Boolean));

/** The verdict, pure: files are the PR's changed paths; reviews are GitHub's review objects (user.login, state,
 *  commit_id, submitted_at). Only an approver's latest review counts, and only when it approves the head.
 *  `changed` is how many files the PR changes and `unlisted` how many of them GitHub didn't list: with any, the PR is
 *  judged as if it touched canon. */
export function canonVerdict(files, reviews, headSha, approvers = APPROVERS, { changed = 0, unlisted = 0 } = {}) {
  const canon = files.filter(isCanon);
  if (!canon.length && !unlisted) return { ok: true, why: "no canon in this PR" };
  const latest = new Map();
  for (const r of [...reviews].sort((a, b) => String(a.submitted_at).localeCompare(String(b.submitted_at)))) {
    const who = String(r.user?.login ?? "").toLowerCase();
    if (!approvers.includes(who) || r.state === "COMMENTED" || r.state === "PENDING") continue;
    latest.set(who, r); // a later APPROVED, CHANGES_REQUESTED or DISMISSED replaces an earlier one
  }
  const approvedAtHead = [...latest.values()].find((r) => r.state === "APPROVED" && r.commit_id === headSha);
  if (approvedAtHead) return { ok: true, why: `canon approved by ${approvedAtHead.user.login} at ${headSha.slice(0, 8)}` };
  const stale = [...latest.values()].find((r) => r.state === "APPROVED");
  const cut = `This pull request changes ${count(changed)} files and GitHub lists only ${count(changed - unlisted)} of them, so this check can't see whether it changes one of the World's law pages or class marks.`;
  if (!canon.length) return { ok: false, why: `${cut} Darko or Wright reads it, approves its last commit and runs this check again; splitting it into smaller pull requests works too.` };
  return {
    ok: false,
    why: `This pull request changes ${canon.length === 1 ? "a page that needs" : "pages that need"} Darko's or Wright's approval: ${canon.slice(0, 5).join(", ")}${canon.length > 5 ? `, and ${count(canon.length - 5)} more` : ""}. One of them reads its last commit, approves it and runs this check again.` +
      (stale ? ` The approval by ${stale.user.login} is of an earlier commit, ${String(stale.commit_id).slice(0, 8)}; the last one is ${headSha.slice(0, 8)}.` : "") +
      (unlisted ? ` ${cut}` : ""),
  };
}

const count = (n) => n.toLocaleString("en-US");

/** What a person reads when the pull request got a new commit while this run was reading the one before. */
export const MOVED_ON = "A new commit reached this pull request while this check was still reading the one before. The new commit gets its own check, and that one counts, so nobody needs to do anything here.";

/** Is the file list the judged commit's, and is it whole? `pr` is GitHub's pull-request object read AFTER the list. Pure.
 *  Answers { moved: <the newer head> } when the PR moved on, else { changed: <files it changes>, unlisted: <how many of them aren't listed> }. */
export function listCheck(fileObjs, pr, headSha) {
  if (pr?.head?.sha !== headSha) return { moved: String(pr?.head?.sha ?? "a commit GitHub didn't name") };
  if (!Number.isInteger(pr.changed_files)) throw new Error("GitHub didn't say how many files this pull request changes");
  return { changed: pr.changed_files, unlisted: Math.max(0, pr.changed_files - fileObjs.length) };
}

/** Reads until the list is the judged commit's and whole, or the tries run out: right after a push GitHub can still answer
 *  with the commit before it, and that alone must not hold anybody's work. */
export async function settledList(read, headSha, { tries = 4, waitMs = 5000 } = {}) {
  for (let i = 1; ; i++) {
    const { listed, pr } = read();
    const c = listCheck(listed, pr, headSha);
    if ((!c.moved && !c.unlisted) || i >= tries) return { listed, ...c };
    await new Promise((r) => setTimeout(r, waitMs));
  }
}

// maxBuffer: a big pull request's paginated files-with-patches overran the default 1 MB (ENOBUFS on World #517).
const gh = (path) => JSON.parse(execFileSync("gh", ["api", "--paginate", "--slurp", path], { encoding: "utf8", maxBuffer: 1 << 28 })).flat();

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const { REPO, PR, HEAD_SHA } = process.env;
  if (!REPO || !/^\d+$/.test(PR ?? "") || !/^[0-9a-f]{40}$/.test(HEAD_SHA ?? "")) { console.error("canon-review: REPO, PR and HEAD_SHA are required"); process.exit(2); }
  const { listed, moved, changed, unlisted } = await settledList(() => {
    const listed = gh(`repos/${REPO}/pulls/${PR}/files?per_page=100`);
    const [pr] = gh(`repos/${REPO}/pulls/${PR}`);
    return { listed, pr };
  }, HEAD_SHA, { waitMs: Number(process.env.CANON_REVIEW_WAIT_MS ?? 5000) });
  if (moved) {
    console.log(`canon-review: held: ${MOVED_ON} (${HEAD_SHA.slice(0, 8)}, now ${moved.slice(0, 8)})`);
    process.exit(1);
  }
  const files = changedPaths(listed);
  const reviews = gh(`repos/${REPO}/pulls/${PR}/reviews?per_page=100`);
  const v = canonVerdict(files, reviews, HEAD_SHA, APPROVERS, { changed, unlisted });
  console.log(`canon-review: ${v.ok ? "ok" : "held"}: ${v.why}`);
  process.exit(v.ok ? 0 : 1);
}
