#!/usr/bin/env node
// PreCompact hook: shape the compaction summary as a handoff doc, and give the summarizer the
// exact list of files changed this session (read from the transcript's Write/Edit calls, so it
// costs no tokens and doesn't rely on memory). handoff-postcompact.js saves the result.
// Plain-text stdout from a PreCompact hook becomes extra summary instructions (10k-char limit).
const fs = require("fs");
const path = require("path");

const EDIT_TOOLS = { Write: "written", Edit: "edited", MultiEdit: "edited", NotebookEdit: "edited" };
const MAX_FILES = 150;
// Not project work: session scratchpads and Claude's own memory files
const NOISE = /\/scratchpad\/|\/\.claude\/projects\/[^/]+\/memory\//i;

function changedFiles(transcript, cwd) {
  const files = new Map(); // path -> Set of actions, in first-touched order
  for (const line of fs.readFileSync(transcript, "utf8").split("\n")) {
    if (!line.includes('"tool_use"')) continue; // cheap skip for the bulk of the file
    let j;
    try { j = JSON.parse(line); } catch { continue; }
    const content = j.type === "assistant" && j.message && j.message.content;
    if (!Array.isArray(content)) continue;
    for (const b of content) {
      const action = b && b.type === "tool_use" && EDIT_TOOLS[b.name];
      const p = action && b.input && (b.input.file_path || b.input.notebook_path);
      if (typeof p !== "string" || !p || NOISE.test(p.split("\\").join("/"))) continue;
      let rel = cwd ? path.relative(cwd, p) : p;
      if (!rel || rel.startsWith("..") || path.isAbsolute(rel)) rel = p;
      rel = rel.split(path.sep).join("/");
      if (!files.has(rel)) files.set(rel, new Set());
      files.get(rel).add(action);
    }
  }
  return files;
}

let raw = "";
process.stdin.on("data", (d) => (raw += d));
process.stdin.on("end", () => {
  let input = {};
  try { input = JSON.parse(raw); } catch {}

  let fileList = "";
  try {
    if (input.transcript_path) {
      const files = [...changedFiles(input.transcript_path, input.cwd)];
      if (files.length) {
        const shown = files.slice(0, MAX_FILES).map(([p, a]) => `- ${p} (${[...a].join(", ")})`);
        if (files.length > MAX_FILES) shown.push(`- ...and ${files.length - MAX_FILES} more`);
        fileList =
          "\n\nFiles changed this session through Write/Edit tool calls (exact, from the transcript):\n" +
          shown.join("\n") +
          "\nUse this list for Key files, adding one line on what changed in each. Also add any files changed through shell commands (mv, rm, sed -i, generated output) that you can see in the conversation.";
      }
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
7. **Open questions**: anything waiting on the user` + fileList
  );
});
