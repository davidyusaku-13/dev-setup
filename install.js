#!/usr/bin/env node
// Installs the status line, slash commands, hooks and theme into ~/.claude (Windows, Linux, macOS).
// Safe to re-run: files are overwritten, and settings.json only gets the statusLine and theme keys
// and this repo's hook entries set; everything else in it is kept.
const fs = require("fs");
const path = require("path");
const os = require("os");

const src = __dirname;
const dest = path.join(os.homedir(), ".claude");
// Forward slashes work in the hook/statusline command on every OS
const fwd = (p) => p.split(path.sep).join("/");

const copy = (rel) => {
  const to = path.join(dest, rel);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(path.join(src, rel), to);
  if (to.endsWith(".js")) fs.chmodSync(to, 0o755);
  console.log("installed " + to);
};
copy("statusline.js");
for (const dir of ["commands", "hooks", "themes"])
  for (const f of fs.readdirSync(path.join(src, dir))) copy(path.join(dir, f));

// Hooks this repo manages: [event, matcher (null = every trigger), script in ~/.claude/hooks, timeout]
const HOOKS = [
  ["PreToolUse", "Bash|PowerShell", "prefer-uv.js", 10],
  ["PreToolUse", "Bash|PowerShell", "conventional-commit.js", 10],
  ["PreToolUse", "Bash|PowerShell", "commit-message-check.js", 60],
  ["PreCompact", null, "handoff-precompact.js", 30],
  ["PostCompact", null, "handoff-postcompact.js", 30],
];

const settingsPath = path.join(dest, "settings.json");
let settings = {};
if (fs.existsSync(settingsPath)) {
  const raw = fs.readFileSync(settingsPath, "utf8");
  try { settings = JSON.parse(raw); }
  catch (e) { console.error("Could not parse " + settingsPath + "; leaving it untouched."); process.exit(1); }
  // Keep the very first backup (the pre-install settings); later runs don't overwrite it
  if (!fs.existsSync(settingsPath + ".bak")) fs.writeFileSync(settingsPath + ".bak", raw);
}

// Idle compaction off: /keepwarm keeps the cache warm instead
settings.idleCompaction = false;

// Claude Code reads ~/.claude/themes/<slug>.json as custom:<slug>
settings.theme = "custom:catppuccin-mocha";

// Refresh every minute so the countdowns stay current while idle
settings.statusLine = { type: "command", command: `node "${fwd(path.join(dest, "statusline.js"))}"`, refreshInterval: 60 };

settings.hooks = settings.hooks || {};
for (const [event, matcher, file, timeout] of HOOKS) {
  // Drop any earlier entry for this script (e.g. one with another machine's path), then add it fresh
  const entries = (settings.hooks[event] || [])
    .map((e) => ({ ...e, hooks: (e.hooks || []).filter((h) => !String(h.command || "").includes(file)) }))
    .filter((e) => e.hooks.length);
  entries.push({
    ...(matcher ? { matcher } : {}),
    hooks: [{ type: "command", command: `node "${fwd(path.join(dest, "hooks", file))}"`, timeout }],
  });
  settings.hooks[event] = entries;
}

fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2) + "\n");
console.log("updated " + settingsPath + " (pre-install backup: settings.json.bak)");

// Keep handoff files out of every repo through git's global ignore file (no per-repo .gitignore edits).
// Uses core.excludesFile if set, else git's default location, which git reads without any config.
const IGNORES = ["**/.claude/handoff.md", "**/.claude/handoff-auto.md"];
try {
  const { execFileSync } = require("child_process");
  let ignoreFile = "";
  try {
    ignoreFile = execFileSync("git", ["config", "--global", "--get", "core.excludesFile"],
      { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch (e) {
    if (e.code === "ENOENT") throw e; // git not installed
  } // otherwise exit code 1: not set
  if (ignoreFile.startsWith("~")) ignoreFile = path.join(os.homedir(), ignoreFile.slice(1));
  if (!ignoreFile) {
    const xdg = process.env.XDG_CONFIG_HOME || path.join(os.homedir(), ".config");
    ignoreFile = path.join(xdg, "git", "ignore");
  }
  const current = fs.existsSync(ignoreFile) ? fs.readFileSync(ignoreFile, "utf8") : "";
  const have = new Set(current.split(/\r?\n/).map((l) => l.trim()));
  const missing = IGNORES.filter((l) => !have.has(l));
  if (missing.length) {
    fs.mkdirSync(path.dirname(ignoreFile), { recursive: true });
    const sep = current && !current.endsWith("\n") ? "\n" : "";
    fs.appendFileSync(ignoreFile, sep + "# Claude Code handoffs (dev-setup)\n" + missing.join("\n") + "\n");
    console.log("added handoff files to the global git ignore: " + ignoreFile);
  }
} catch (e) {
  console.log("skipped the global git ignore (" + (e.code === "ENOENT" ? "git not found" : e.message) + ")");
}
console.log("Done. Restart Claude Code to pick up the changes.");
