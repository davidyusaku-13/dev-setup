#!/usr/bin/env node
// PostCompact hook: save the compaction summary (shaped as a handoff by handoff-precompact.js)
// to <project>/.claude/handoff-auto.md. A separate file from .claude/handoff.md, so an automatic
// compaction never overwrites a handoff written on purpose; /pickup reads whichever is newer.
const fs = require("fs");
const path = require("path");

let raw = "";
process.stdin.on("data", (d) => (raw += d));
process.stdin.on("end", () => {
  try {
    const input = JSON.parse(raw);
    let summary = typeof input.compact_summary === "string" ? input.compact_summary : "";
    // Keep only the summary itself if the model's scratch analysis came along
    summary = summary.replace(/<analysis>[\s\S]*?<\/analysis>/g, "");
    const m = summary.match(/<summary>([\s\S]*?)<\/summary>/);
    if (m) summary = m[1];
    summary = summary.trim();
    if (!summary) return;

    const project = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
    const dir = path.join(project, ".claude");
    fs.mkdirSync(dir, { recursive: true });
    const header =
      `<!-- Written automatically at a ${input.trigger || "unknown"} compaction, ` +
      `${new Date().toISOString()}, session ${input.session_id || "unknown"}. Resume with /pickup. -->\n\n`;
    fs.writeFileSync(path.join(dir, "handoff-auto.md"), header + summary + "\n");
  } catch {} // never get in the way of compaction
});
