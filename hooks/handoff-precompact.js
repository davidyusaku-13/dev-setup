#!/usr/bin/env node
// PreCompact hook: shape the compaction summary as a handoff doc, and give the summarizer the
// exact record of what changed this session, so the handoff doesn't rely on memory or git:
//   1. files changed through Write/Edit tool calls, read from the transcript JSONL
//   2. other files in the project modified since the session started (shell commands, scripts,
//      builds), found by a bounded scan of file modification times
// Neither costs tokens. handoff-postcompact.js saves the resulting summary.
// Plain-text stdout from a PreCompact hook becomes extra summary instructions (10k-char limit).
const fs = require("fs");
const path = require("path");
const os = require("os");

const EDIT_TOOLS = { Write: "written", Edit: "edited", MultiEdit: "edited", NotebookEdit: "edited" };
const MAX_LISTED = 100; // per list, keeps the output well under the 10k-char limit
// Not project work: session scratchpads and Claude's own memory files
const NOISE = /\/scratchpad\/|\/\.claude\/projects\/[^/]+\/memory\//i;
// Folders the mtime scan never enters: VCS data, dependencies, caches, build output
const SKIP_DIRS = new Set([
  ".git", ".hg", ".svn", ".claude", "node_modules", ".venv", "venv", "env", "__pycache__",
  ".pytest_cache", ".mypy_cache", ".ruff_cache", ".tox", ".cache", ".next", ".nuxt", ".turbo",
  ".gradle", ".idea", "dist", "build", "out", "target", "coverage", "vendor", ".dart_tool",
]);
const SCAN_MAX_ENTRIES = 30000;
const SCAN_MAX_MS = 2000;

const slash = (p) => p.split("\\").join("/");
const key = (p) => (process.platform === "win32" ? p.toLowerCase() : p); // for de-duplication

function relTo(base, p) {
  const rel = path.relative(base, p);
  return slash(!rel || rel.startsWith("..") || path.isAbsolute(rel) ? p : rel);
}

// Write/Edit calls and the session start time, from one pass over the transcript
function readTranscript(transcript, base) {
  const edits = new Map(); // relative path -> Set of actions, in first-touched order
  let startMs = null;
  for (const line of fs.readFileSync(transcript, "utf8").split("\n")) {
    if (startMs === null) {
      const m = line.match(/"timestamp":"([^"]+)"/);
      const t = m && Date.parse(m[1]);
      if (t) startMs = t;
    }
    if (!line.includes('"tool_use"')) continue; // cheap skip for the bulk of the file
    let j;
    try { j = JSON.parse(line); } catch { continue; }
    const content = j.type === "assistant" && j.message && j.message.content;
    if (!Array.isArray(content)) continue;
    for (const b of content) {
      const action = b && b.type === "tool_use" && EDIT_TOOLS[b.name];
      const p = action && b.input && (b.input.file_path || b.input.notebook_path);
      if (typeof p !== "string" || !p || NOISE.test(slash(p))) continue;
      const rel = relTo(base, p);
      if (!edits.has(rel)) edits.set(rel, new Set());
      edits.get(rel).add(action);
    }
  }
  return { edits, startMs };
}

// Files under base modified at or after sinceMs; bounded so a huge folder can't stall compaction
function modifiedSince(base, sinceMs) {
  const found = [];
  const deadline = Date.now() + SCAN_MAX_MS;
  let seen = 0;
  let complete = true;
  const stack = [base];
  while (stack.length) {
    if (seen > SCAN_MAX_ENTRIES || Date.now() > deadline) { complete = false; break; }
    const dir = stack.pop();
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { continue; }
    for (const e of entries) {
      seen++;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) { if (!SKIP_DIRS.has(e.name)) stack.push(full); continue; }
      if (!e.isFile()) continue;
      try { if (fs.statSync(full).mtimeMs >= sinceMs) found.push(relTo(base, full)); } catch {}
    }
  }
  return { found: found.sort(), complete };
}

function bullets(items, more) {
  const shown = items.slice(0, MAX_LISTED);
  if (items.length > MAX_LISTED) shown.push(`...and ${items.length - MAX_LISTED} more${more || ""}`);
  return shown.map((s) => "- " + s).join("\n");
}

let raw = "";
process.stdin.on("data", (d) => (raw += d));
process.stdin.on("end", () => {
  let input = {};
  try { input = JSON.parse(raw); } catch {}
  const base = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();

  let record = "";
  try {
    const { edits, startMs } = input.transcript_path
      ? readTranscript(input.transcript_path, base)
      : { edits: new Map(), startMs: null };

    if (edits.size) {
      record +=
        "\n\nFiles changed through Write/Edit tool calls this session (exact, from the transcript):\n" +
        bullets([...edits].map(([p, a]) => `${p} (${[...a].join(", ")})`));
    }

    // Never scan a home folder or drive root: too big, and not a project
    const resolved = path.resolve(base);
    const scannable = startMs && resolved !== path.resolve(os.homedir()) && resolved !== path.parse(resolved).root;
    if (scannable) {
      const listed = new Set([...edits.keys()].map(key));
      const { found, complete } = modifiedSince(base, startMs);
      const others = found.filter((p) => !listed.has(key(p)));
      if (others.length) {
        record +=
          "\n\nOther files in the project modified since this session started (by shell commands, scripts or builds, or possibly by the user or another program; deleted files can't show here):\n" +
          bullets(others) +
          (complete ? "" : "\n(Scan stopped early on a large folder, so this list may be incomplete.)");
      }
    }

    if (record) {
      record +=
        "\n\nUse these lists for Key files: one line on what changed in each, based on the conversation. Leave out files that were only temporary or that you don't recognize as this session's work, and add any deletions you can see in the conversation.";
    }
  } catch {} // the format instructions below still go out

  process.stdout.write(
    `Write the summary as a handoff doc: a brand-new session with no memory of this one must be able to continue the work from it alone (it is also saved to .claude/handoff-auto.md for /pickup). Write current state, not a story of the session. Be concrete and terse: exact paths, commands, error messages, function names. If a section has nothing, write "None". Use these sections:

1. **Goal**: the objective and what "done" means
2. **Current state**: what works, what's in progress, uncommitted changes, build/test status
3. **Decisions**: each decision with its reason
4. **Dead ends**: approaches tried that failed, and why, specific enough that they aren't retried
5. **Key files**: every file created, modified or deleted this session, with one line on what changed; then any other files the next session must read, with one line on their role
6. **Next steps**: ordered list; the first item is the immediate next action
7. **Open questions**: anything waiting on the user` + record
  );
});
