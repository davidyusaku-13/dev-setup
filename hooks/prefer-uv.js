#!/usr/bin/env node
// PreToolUse hook (Bash / PowerShell): deny raw python/pip invocations and
// tell Claude to go through uv instead. Anything already run via uv/uvx passes.

const BLOCKED = /^(python(\d+(\.\d+)?)?w?|py|pip(\d+(\.\d+)?)?)$/;
// Words that merely prefix the real command.
const WRAPPERS = new Set(['sudo', 'time', 'env', 'command', 'exec', 'nohup', 'winpty']);

function stripHereDocs(cmd) {
  return cmd
    // bash heredoc: <<EOF ... EOF, <<-'EOF' ... EOF
    .replace(/<<-?\s*(['"]?)([A-Za-z_]\w*)\1[^\n]*\n[\s\S]*?\n[ \t]*\2[ \t]*(?=\n|$)/g, ' ')
    // PowerShell here-strings: @' ... '@ and @" ... "@
    .replace(/@(['"])[ \t]*\r?\n[\s\S]*?\r?\n\1@/g, ' ');
}

// Split into command segments (arrays of words), honouring quotes so that
// separators inside strings (e.g. a commit message) don't start a "command".
function segments(cmd) {
  const out = [];
  let words = [];
  let word = '';
  let has = false;
  let quote = null;
  const endWord = () => { if (has) words.push(word); word = ''; has = false; };
  const endSeg = () => { endWord(); if (words.length) out.push(words); words = []; };

  for (let i = 0; i < cmd.length; i++) {
    const c = cmd[i];
    if (quote) {
      if (c === quote) quote = null;
      else if (c === '\\' && quote === '"' && i + 1 < cmd.length && '"\\$`'.includes(cmd[i + 1])) word += cmd[++i];
      else word += c;
      continue;
    }
    if (c === '"' || c === "'") { quote = c; has = true; }
    else if (';|&\n\r(){}`'.includes(c)) endSeg();
    else if (c === ' ' || c === '\t') endWord();
    else { word += c; has = true; }
  }
  endSeg();
  return out;
}

function commandName(words) {
  for (const w of words) {
    if (/^[A-Za-z_]\w*=/.test(w)) continue;          // VAR=value prefix
    const base = w.split(/[\\/]/).pop().toLowerCase().replace(/\.exe$/, '');
    if (WRAPPERS.has(base)) continue;
    return base;
  }
  return null;
}

let raw = '';
process.stdin.on('data', (d) => (raw += d));
process.stdin.on('end', () => {
  let command = '';
  try { command = JSON.parse(raw).tool_input?.command ?? ''; } catch { process.exit(0); }
  if (typeof command !== 'string' || !command) process.exit(0);

  const hit = segments(stripHereDocs(command)).map(commandName).find((n) => n && BLOCKED.test(n));
  if (!hit) process.exit(0);

  const hint = hit.startsWith('pip')
    ? 'Use `uv pip <args>` (or `uv add <pkg>` in a uv project, `uvx <tool>` for one-off CLI tools).'
    : 'Use `uv run python <args>` or `uv run <script.py>` (add `--with <pkg>` for ad-hoc deps, `uvx <tool>` for CLI tools).';

  process.stdout.write(JSON.stringify({
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: 'deny',
      permissionDecisionReason: `Raw \`${hit}\` is blocked: this user runs Python through uv. ${hint}`,
    },
  }));
});
