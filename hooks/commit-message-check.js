#!/usr/bin/env node
// PreToolUse hook (Bash / PowerShell): before `git commit`, asks Haiku (through `claude -p`)
// whether the commit message describes the change being committed, and denies the commit with
// Haiku's reason when it clearly doesn't. Messages that aren't Conventional Commits are left to
// conventional-commit.js. Fails open: no repo, no diff, a timeout or any error lets the commit go.
const { spawnSync } = require("child_process");
const { SUBJECT, extractBodies, segments, commitMessage } = require("./conventional-commit.js");

// Set on the nested claude so this hook never checks from inside its own check
const GUARD = "DEV_SETUP_COMMIT_CHECK";
const MODEL = process.env.COMMIT_CHECK_MODEL || "haiku";
const MAX_DIFF = 40000; // characters of diff sent to the model
const CLAUDE_TIMEOUT = 50000; // ms; the hook's own timeout in settings.json is 60 s

if (process.env[GUARD]) process.exit(0);

const git = (dir, args) => {
  const r = spawnSync("git", ["--no-optional-locks", "-C", dir, ...args], { encoding: "utf8", maxBuffer: 64 << 20 });
  return r.status === 0 ? r.stdout : null;
};

// What the commit will contain. `pending` means the command stages files itself (-a or an earlier
// `git add`), so the staged diff isn't final yet: use every change to tracked files instead.
function changes(dir, pending) {
  const hasHead = git(dir, ["rev-parse", "--verify", "-q", "HEAD"]) !== null;
  const range = pending && hasHead ? ["HEAD"] : ["--cached"];
  const stat = git(dir, ["diff", "--stat", ...range]);
  const diff = git(dir, ["diff", "--no-color", "--no-ext-diff", ...range]);
  if (stat === null || diff === null) return null;
  let text = stat.trim() ? `${stat.trim()}\n\n${diff}` : "";
  if (pending) {
    const untracked = (git(dir, ["ls-files", "--others", "--exclude-standard"]) || "").trim();
    if (untracked) text += `\n\nUntracked files the command may also add:\n${untracked}\n`;
  }
  if (!text.trim()) return null;
  if (text.length > MAX_DIFF) text = text.slice(0, MAX_DIFF) + "\n[diff truncated]";
  return text;
}

function ask(message, diff, pending) {
  const prompt = [
    "You check whether a git commit message is consistent with the change it commits.",
    "",
    "The bar is consistency, not quality. A message passes when what it claims is actually in the diff and it",
    "names the main change, even if it's brief, incomplete, or phrased differently than you would. Never block",
    "over wording, style, length, scope naming, missing detail, or because you could write a better message.",
    "",
    "Block only when you can point to a specific contradiction: the message claims work the diff doesn't contain,",
    "the diff's main change is something the message doesn't mention at all, or the type is plainly wrong",
    "(`docs` for a code change, `fix` for a brand-new feature, `test` for non-test code). When in doubt, pass.",
    pending ? "The command stages files itself, so the diff may include changes the command won't commit; judge leniently.\n" : "",
    "Reply with only a JSON object, no code fence:",
    "{\"contradiction\": \"<the specific contradiction, or empty string if none>\", \"ok\": <true if no contradiction>, \"reason\": \"<if ok is false: one sentence on what's wrong and a better message>\"}",
    "",
    "<commit_message>", message.trim(), "</commit_message>",
    "",
    "<diff>", diff, "</diff>",
  ].join("\n");

  const r = spawnSync("claude", ["-p", "--model", MODEL, "--tools", "", "--no-session-persistence", "--output-format", "text"], {
    input: prompt,
    encoding: "utf8",
    timeout: CLAUDE_TIMEOUT,
    env: { ...process.env, [GUARD]: "1" },
    windowsHide: true,
  });
  if (r.status !== 0 || !r.stdout) return null;
  const json = r.stdout.match(/\{[\s\S]*\}/);
  try { return json ? JSON.parse(json[0]) : null; } catch { return null; }
}

let raw = "";
process.stdin.on("data", (d) => (raw += d));
process.stdin.on("end", () => {
  let input;
  try { input = JSON.parse(raw); } catch { process.exit(0); }
  const command = input?.tool_input?.command;
  if (typeof command !== "string" || !/\bcommit\b/.test(command)) process.exit(0);

  const ps = input.tool_name === "PowerShell";
  const { text, bodies } = extractBodies(command, ps);
  let staging = false; // a `git add` earlier in the same command
  for (const words of segments(text, ps)) {
    if (words.includes("git") && words.includes("add")) staging = true;
    const msg = commitMessage(words, bodies, input.cwd || process.cwd());
    if (!msg || msg.text === null) continue;
    const subject = msg.text.split(/\r?\n/).find((l) => l.trim()) || "";
    if (!SUBJECT.test(subject)) continue; // conventional-commit.js denies this one

    const pending = msg.all || staging;
    const diff = changes(msg.dir, pending);
    if (!diff) continue;
    const verdict = ask(msg.text, diff, pending);
    if (!verdict || verdict.ok !== false || !String(verdict.contradiction || "").trim()) continue;

    process.stdout.write(JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "deny",
        permissionDecisionReason:
          `Commit message check (${MODEL}): ${verdict.reason || "the message doesn't match the change."} ` +
          "Rewrite the message to describe what the diff actually changes, then commit again.",
      },
    }));
    return;
  }
});
