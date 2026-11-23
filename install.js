#!/usr/bin/env node
// Installs the status line and slash commands into ~/.claude.
// Safe to re-run: files are overwritten, settings.json only gets its statusLine key set.
const fs = require("fs");
const path = require("path");
const os = require("os");

const src = __dirname;
const dest = path.join(os.homedir(), ".claude");
fs.mkdirSync(path.join(dest, "commands"), { recursive: true });

const copy = (rel) => {
  fs.copyFileSync(path.join(src, rel), path.join(dest, rel));
  console.log("installed " + path.join(dest, rel));
};
copy("statusline.js");
for (const f of fs.readdirSync(path.join(src, "commands"))) copy(path.join("commands", f));

const settingsPath = path.join(dest, "settings.json");
let settings = {};
if (fs.existsSync(settingsPath)) {
  const raw = fs.readFileSync(settingsPath, "utf8");
  try { settings = JSON.parse(raw); }
  catch (e) { console.error("Could not parse " + settingsPath + "; leaving it untouched. Add statusLine manually."); process.exit(1); }
  fs.writeFileSync(settingsPath + ".bak", raw);
}
const script = path.join(dest, "statusline.js").split(path.sep).join("/");
settings.statusLine = { type: "command", command: `node "${script}"` };
fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2) + "\n");
console.log("set statusLine in " + settingsPath + " (backup: settings.json.bak)");
console.log("Done. Restart Claude Code to pick up the changes.");
