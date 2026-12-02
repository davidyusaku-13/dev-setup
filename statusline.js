// Claude Code status line, e.g.
// ~\tmp │ main* ↑1 ↓2 │ #12 │ Opus 5.5 medium │ ctx ▰▱▱▱▱▱ 6% │ cache 42m │ 5h ━━━━━━ 28% 4h2m │ wk ━━━━━━ 4% 3d19h
const { execFileSync } = require("child_process");
const os = require("os");
const fs = require("fs");
const path = require("path");

const num = (v) => (typeof v === "number" && isFinite(v) ? v : null);

// ANSI styling: wrap text in one or more SGR codes
const sgr = (codes, s) => (s ? "\x1b[" + codes + "m" + s + "\x1b[0m" : "");
const dim = (s) => sgr("2", s);

// Green below 50%, yellow below 80%, red from 80%
const level = (pct) => (pct >= 80 ? "31" : pct >= 50 ? "33" : "32");

// Meter styles: the context window is a different kind of thing from the rate limits, so it looks different
const LIMIT = { label: "1;34", full: "━", empty: "━" };
const CONTEXT = { label: "1", full: "▰", empty: "▱" };

// 6-cell meter: filled cells take the level color, the rest are dark gray
function bar(pct, style) {
  const width = 6;
  const p = Math.min(100, Math.max(0, pct));
  let fill = Math.round((p / 100) * width);
  if (p > 0 && fill === 0) fill = 1;
  return sgr(level(p), style.full.repeat(fill)) + dim(style.empty.repeat(width - fill));
}

// "ctx ━━━━━━ 6%" with an optional grey note after it
function meter(label, pct, note, style = LIMIT) {
  const lab = sgr(style.label, label);
  if (pct === null) return note ? lab + " " + sgr("90", note) : "";
  const out = lab + " " + bar(pct, style) + " " + sgr(level(pct), Math.round(pct) + "%");
  return note ? out + " " + sgr("90", note) : out;
}

// Accepts epoch seconds, epoch milliseconds or an ISO date string; returns ms or null
function toMs(v) {
  if (typeof v === "number" && isFinite(v)) return v < 1e12 ? v * 1000 : v;
  if (typeof v === "string" && v) {
    const t = /^\d+(\.\d+)?$/.test(v) ? toMs(Number(v)) : Date.parse(v);
    return isFinite(t) ? t : null;
  }
  return null;
}

// Time left until a moment: 3d4h, 2h13m, 45m
function until(v) {
  const ms = toMs(v);
  if (ms === null) return "";
  let m = Math.max(0, Math.round((ms - Date.now()) / 60000));
  const d = Math.floor(m / 1440); m -= d * 1440;
  const h = Math.floor(m / 60); m -= h * 60;
  if (d) return d + "d" + h + "h";
  if (h) return h + "h" + m + "m";
  return m + "m";
}

// Columns a styled string takes on screen
const width = (s) => s.replace(/\x1b\[[0-9;]*m/g, "").length;

// More than two folders deep: keep the last two, as …/two/folders (the ~, / or C:\ at the start isn't a folder)
function lastTwo(dir) {
  const sep = dir.includes("\\") ? "\\" : "/";
  const parts = dir.split(sep);
  return parts.length > 3 ? ["…", ...parts.slice(-2)].join(sep) : dir;
}

// Keep the end of a path that's too long: …end/of/path
const tail = (s, max) => (s.length > max ? "…" + s.slice(1 - max) : s);

let raw = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (d) => (raw += d));
process.stdin.on("end", () => {
  if (process.env.STATUSLINE_DUMP) { try { fs.writeFileSync(process.env.STATUSLINE_DUMP, raw); } catch (e) {} }
  let j = {};
  try { j = JSON.parse(raw); } catch (e) {}
  const cwd = (j.workspace && j.workspace.current_dir) || j.cwd || process.cwd();

  // Directory, with the home folder shortened to ~
  const home = os.homedir();
  let dir = cwd;
  if (dir.toLowerCase() === home.toLowerCase()) dir = "~";
  else if (dir.toLowerCase().startsWith(home.toLowerCase() + "\\") || dir.toLowerCase().startsWith(home.toLowerCase() + "/"))
    dir = "~" + dir.slice(home.length);

  dir = lastTwo(dir);

  // Git branch (short hash on a detached HEAD, nothing outside a repo), with * for uncommitted changes
  // and how far it is ahead of and behind its upstream
  let branch = "", dirty = false, sync = "";
  try {
    const out = execFileSync("git", ["--no-optional-locks", "-C", cwd, "status", "--porcelain=v2", "--branch"],
      { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 3000, maxBuffer: 16 * 1024 * 1024 });
    const head = (/^# branch\.head (.*)$/m.exec(out) || [])[1] || "";
    const oid = (/^# branch\.oid (.*)$/m.exec(out) || [])[1] || "";
    branch = head === "(detached)" ? oid.slice(0, 7) : head;
    dirty = /^[^#\n]/m.test(out);
    const ab = /^# branch\.ab \+(\d+) -(\d+)$/m.exec(out); // absent without an upstream
    if (ab) sync = (ab[1] !== "0" ? " ↑" + ab[1] : "") + (ab[2] !== "0" ? " ↓" + ab[2] : "");
  } catch (e) {}

  // Open pull request for the branch, colored by review state
  const PR = { approved: "32", pending: "33", changes_requested: "31", draft: "90" };
  const pr = j.pr && num(j.pr.number) !== null ? sgr(PR[j.pr.review_state] || "34", "#" + j.pr.number) : "";

  const effort = (j.effort && typeof j.effort.level === "string" && j.effort.level) || "";
  const name = (j.model && j.model.display_name) || "";

  // Context window usage
  const cw = j.context_window || {};
  // Absent until the session's first API call; a new session's context is effectively empty
  const ctx = meter("ctx", num(cw.used_percentage) ?? 0, "", CONTEXT);

  // Time left on the main conversation's prompt cache; absent until the first API call
  const pc = j.prompt_cache;
  let cache = "";
  if (pc && pc.caching_observed !== false) {
    const ms = toMs(pc.expires_at);
    const left = ms === null ? 0 : ms - Date.now();
    const total = pc.ttl === "1h" ? 3600000 : 300000;
    // Green while warm, yellow in the last fifth of its life, gray once cold
    cache = sgr("1", "cache") + " " +
      (pc.warm && left > 0 ? sgr(left < total / 5 ? "33" : "32", until(ms)) : sgr("90", "cold"));
  }

  // Rate limits (only present on subscription plans): share used, then time until reset.
  // They're also absent until the first API call, so remember the last ones seen (they're
  // account-wide) and show those at startup.
  const cacheFile = path.join(os.homedir(), ".claude", "statusline-cache.json");
  let rl = j.rate_limits;
  if (rl && (rl.five_hour || rl.seven_day)) {
    const next = JSON.stringify({ five_hour: rl.five_hour, seven_day: rl.seven_day });
    try { if (fs.readFileSync(cacheFile, "utf8") !== next) throw 0; }
    catch (e) { try { fs.writeFileSync(cacheFile, next); } catch (e2) {} }
  } else {
    try { rl = JSON.parse(fs.readFileSync(cacheFile, "utf8")); } catch (e) { rl = {}; }
  }
  const limit = (label, o, showLeft) => {
    if (!o) return "";
    const ms = toMs(o.resets_at);
    // A window whose reset time has passed has started over
    if (ms !== null && ms <= Date.now()) return meter(label, 0, "");
    const t = until(o.resets_at);
    return meter(label, num(o.used_percentage), showLeft ? t : "");
  };

  // Too wide for the terminal? Each step shortens or drops one more thing, least important first. Claude Code
  // sets COLUMNS and needs 4 of them for its own spacing; without it, show everything.
  const max = (Number(process.env.COLUMNS) || Infinity) - 4;
  const line = (step) => [
    step >= 9 ? "" : sgr("1;36", step >= 1 ? tail(dir, 20) : dir),
    step >= 8 || !branch ? "" : sgr("34", step >= 1 ? tail(branch, 20) : branch) + (dirty ? sgr("33", "*") : "") +
      (step >= 6 ? "" : sgr("34", sync)),
    step >= 6 ? "" : pr,
    step >= 7 || !name ? "" : sgr("1;35", name) + (effort && step < 4 ? " " + sgr("35", effort) : ""),
    ctx,
    step >= 5 ? "" : cache,
    limit("5h", rl.five_hour, step < 3),
    step >= 10 ? "" : limit("wk", rl.seven_day, step < 2),
  ].filter(Boolean).join(dim(" │ "));
  let step = 0;
  while (step < 10 && width(line(step)) > max) step++;
  process.stdout.write(line(step));
});
