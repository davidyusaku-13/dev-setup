// Claude Code status line, e.g.
// ~\tmp │ main │ Fable 5.2 medium │ ctx ━━━━━━ 6% │ 5h ━━━━━━ 28% 4h2m left │ wk ━━━━━━ 4% 3d19h left
const { execFileSync } = require("child_process");
const os = require("os");
const fs = require("fs");

const num = (v) => (typeof v === "number" && isFinite(v) ? v : null);

// ANSI styling: wrap text in one or more SGR codes
const sgr = (codes, s) => (s ? "\x1b[" + codes + "m" + s + "\x1b[0m" : "");
const dim = (s) => sgr("2", s);
const bold = (s) => sgr("1", s);

// Green below 50%, yellow below 80%, red from 80%
const level = (pct) => (pct >= 80 ? "31" : pct >= 50 ? "33" : "32");

// Thin 6-cell meter: filled cells take the level color, the rest are dark gray
function bar(pct) {
  const width = 6;
  const p = Math.min(100, Math.max(0, pct));
  let fill = Math.round((p / 100) * width);
  if (p > 0 && fill === 0) fill = 1;
  return sgr(level(p), "━".repeat(fill)) + dim("━".repeat(width - fill));
}

// "ctx ━━━━━━ 6%" with an optional grey note after it
function meter(label, pct, note) {
  const lab = sgr("1;34", label);
  if (pct === null) return note ? lab + " " + sgr("90", note) : "";
  const out = lab + " " + bar(pct) + " " + sgr(level(pct), Math.round(pct) + "%");
  return note ? out + " " + sgr("90", note) : out;
}

// 1234 -> 1.2k, 1234567 -> 1.2M
function tokens(n) {
  if (n >= 1e6) return (n / 1e6).toFixed(1) + "M";
  if (n >= 1e3) return (n / 1e3).toFixed(1) + "k";
  return String(Math.round(n));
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

// Time left until a reset: 3d4h, 2h13m, 45m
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

  // Git branch (short hash on a detached HEAD, nothing outside a repo)
  let branch = "";
  try {
    // branch --show-current also works in a fresh repo with no commits; empty on detached HEAD
    branch = execFileSync("git", ["--no-optional-locks", "-C", cwd, "branch", "--show-current"],
      { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 3000 }).trim();
    if (!branch) {
      branch = execFileSync("git", ["--no-optional-locks", "-C", cwd, "rev-parse", "--short", "HEAD"],
        { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 3000 }).trim();
    }
  } catch (e) { branch = ""; }

  // Model name with the reasoning effort level dimmed after it
  const effort = (j.effort && typeof j.effort.level === "string" && j.effort.level) || "";
  const name = (j.model && j.model.display_name) || "";
  const model = name ? sgr("1;35", name) + (effort ? " " + sgr("33", effort) : "") : "";

  // Context window usage
  const cw = j.context_window || {};
  const ctx = meter("ctx", num(cw.used_percentage), "");

  // Rate limits (only present on subscription plans): share used, then time until reset
  const rl = j.rate_limits || {};
  const limit = (label, o) => {
    const t = until(o && o.resets_at);
    return meter(label, num(o && o.used_percentage), t ? t + " left" : "");
  };
  const five = limit("5h", rl.five_hour);
  const week = limit("wk", rl.seven_day);

  const parts = [sgr("1;36", dir), sgr("35", branch), model, ctx, five, week];
  process.stdout.write(parts.filter(Boolean).join(dim(" │ ")));
});
