#!/usr/bin/env node
// PreToolUse hook (Bash / PowerShell): deny `git commit` when its message isn't a
// Conventional Commit. Commits that bring no new message (--amend --no-edit, --fixup,
// -C <commit>, ...) pass. A message that can't be read here (missing file, pipe) is denied.
const fs = require("fs");
const path = require("path");

const TYPES = ["feat", "fix", "docs", "style", "refactor", "perf", "test", "build", "ci", "chore", "revert"];
const SUBJECT = new RegExp(`^(${TYPES.join("|")})(\\([^()]+\\))?!?: \\S`);

// Words that can stand before the real command
const PREFIX = new Set(["sudo", "time", "env", "command", "exec", "nohup", "winpty", "if", "then", "else", "do", "while", "until", "!", "{"]);
// Options that take the next word as their value
const GIT_VALUE = new Set(["-C", "-c", "--git-dir", "--work-tree", "--namespace", "--config-env"]);
const COMMIT_VALUE = new Set(["--template", "--author", "--date", "--trailer", "--cleanup", "--pathspec-from-file"]);
// Options that take the message from another commit
const REUSE = new Set(["--reuse-message", "--reedit-message", "--fixup", "--squash"]);

// Move heredoc / here-string bodies out to a list, leaving \0<index>\0 in their place
function extractBodies(cmd, ps) {
  const bodies = [];
  const keep = (s) => `\0${bodies.push(s) - 1}\0`;
  const text = ps
    ? cmd.replace(/@(['"])[ \t]*\r?\n([\s\S]*?)\r?\n\1@/g, (_, q, body) => keep(body))
    : cmd.replace(/(?<!<)<<-?[ \t]*(['"]?)([A-Za-z_]\w*)\1([^\n]*)\n([\s\S]*?)(?<=\n)[ \t]*\2[ \t]*(?=\n|$|\))/g,
        (_, q, tag, rest, body) => "<<" + keep(body) + rest);
  return { text, bodies };
}

// Index just past the ")" closing a "$(" at i
function skipSubstitution(s, i) {
  let depth = 0;
  let quote = null;
  for (; i < s.length; i++) {
    const c = s[i];
    if (quote) { if (c === quote) quote = null; else if (c === "\\" && quote === '"') i++; }
    else if (c === "\\") i++;
    else if (c === "'" || c === '"') quote = c;
    else if (c === "(") depth++;
    else if (c === ")" && --depth === 0) return i + 1;
  }
  return i;
}

// Split into command segments (arrays of words), honouring quotes
function segments(s, ps) {
  const esc = ps ? "`" : "\\";
  const out = [];
  let words = [];
  let word = "";
  let has = false;
  let quote = null;
  const endWord = () => { if (has) words.push(word); word = ""; has = false; };
  const endSeg = () => { endWord(); if (words.length) out.push(words); words = []; };

  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quote !== "'" && c === "$" && s[i + 1] === "(") {
      // $(cat <<EOF ... EOF) is the heredoc's text; any other substitution stays as written
      const end = skipSubstitution(s, i + 1);
      const sub = s.slice(i, end);
      const m = sub.match(/^\$\(\s*cat\s+<<(\0\d+\0)\s*\)$/);
      word += m ? m[1] : sub;
      has = true;
      i = end - 1;
    } else if (quote) {
      if (c === quote) quote = null;
      else if (c === esc && quote === '"' && i + 1 < s.length) {
        const n = s[++i];
        word += ps || '"\\$`'.includes(n) ? n : c + n;
      } else word += c;
    } else if (c === esc && i + 1 < s.length) {
      if (s[++i] !== "\n") { word += s[i]; has = true; }
    } else if (c === "'" || c === '"') { quote = c; has = true; }
    else if (c === "#" && !has) { while (i + 1 < s.length && s[i + 1] !== "\n") i++; }
    else if (";|&\n\r()`".includes(c)) endSeg();
    else if (c === " " || c === "\t") endWord();
    else { word += c; has = true; }
  }
  endSeg();
  return out;
}

// The message of a `git commit` segment: null if it isn't one or brings no new message,
// else { text, dir, all }: text is null when it can't be read, dir is the repo folder (-C applied),
// all is true for -a / --all (tracked changes get staged by the commit itself)
function commitMessage(words, bodies, cwd) {
  const expand = (s) => s.replace(/\0(\d+)\0/g, (_, n) => bodies[n]);
  let i = 0;
  while (i < words.length && (PREFIX.has(words[i]) || /^[A-Za-z_]\w*=/.test(words[i]))) i++;
  if (!/^git(\.exe)?$/i.test((words[i] || "").split(/[\\/]/).pop())) return null;
  let dir = cwd;
  for (i++; i < words.length && words[i].startsWith("-"); i++) {
    if (words[i] === "-C") dir = path.resolve(dir, words[i + 1] || "");
    if (GIT_VALUE.has(words[i])) i++;
  }
  if (words[i] !== "commit") return null;

  const messages = [];
  let file = null;
  let reuse = false;
  let all = false;
  for (i++; i < words.length && words[i] !== "--"; i++) {
    const w = words[i];
    if (w.startsWith("--")) {
      const eq = w.indexOf("=");
      const name = eq < 0 ? w : w.slice(0, eq);
      const value = () => (eq < 0 ? words[++i] || "" : w.slice(eq + 1));
      if (name === "--all") all = true;
      else if (name === "--message") messages.push(value());
      else if (name === "--file") file = value();
      else if (REUSE.has(name)) { reuse = true; value(); }
      else if (COMMIT_VALUE.has(name)) value();
    } else if (w.startsWith("-")) {
      // Possibly a cluster such as -am "msg"
      for (let k = 1; k < w.length; k++) {
        const f = w[k];
        if (f === "u" || f === "S") break; // value, if any, is attached
        if (f === "a") all = true;
        if (!"mFCct".includes(f)) continue;
        const value = w.slice(k + 1) || words[++i] || "";
        if (f === "m") messages.push(value);
        else if (f === "F") file = value;
        else if (f !== "t") reuse = true;
        break;
      }
    }
  }
  if (reuse) return null;
  const found = (text) => ({ text, dir, all });
  if (messages.length) return found(expand(messages.join("\n\n")));
  if (file === null) return null;
  if (file === "-") {
    const body = words.map((w) => w.match(/^<<(\0\d+\0)$/)).find(Boolean);
    return found(body ? expand(body[1]) : null);
  }
  try { return found(fs.readFileSync(path.resolve(dir, file), "utf8")); }
  catch { return found(null); }
}

module.exports = { TYPES, SUBJECT, extractBodies, segments, commitMessage };
if (require.main !== module) return;

let raw = "";
process.stdin.on("data", (d) => (raw += d));
process.stdin.on("end", () => {
  let input;
  try { input = JSON.parse(raw); } catch { process.exit(0); }
  const command = input?.tool_input?.command;
  if (typeof command !== "string" || !command) process.exit(0);

  const ps = input.tool_name === "PowerShell";
  const { text, bodies } = extractBodies(command, ps);
  for (const words of segments(text, ps)) {
    const msg = commitMessage(words, bodies, input.cwd || process.cwd());
    if (!msg) continue;
    const subject = msg.text === null ? null : msg.text.split(/\r?\n/).find((l) => l.trim()) || "";
    if (subject !== null && SUBJECT.test(subject)) continue;

    const problem = subject === null
      ? "The commit message can't be read from this command; pass it with `-m` or from a file that already exists."
      : `Commit message "${subject}" is not a Conventional Commit.`;
    process.stdout.write(JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "deny",
        permissionDecisionReason:
          `${problem} Use \`type(optional-scope): description\`, with \`!\` before the colon for a breaking change. ` +
          `Types: ${TYPES.join(", ")}.`,
      },
    }));
    return;
  }
});
