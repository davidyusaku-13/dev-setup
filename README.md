# claude-code-setup

My Claude Code status line, the `/handoff` and `/pickup` commands, and a hook that makes Claude run Python through uv. Works on Windows, Linux and macOS.

```
~\tmp │ main │ Opus 5.5 medium │ ctx ━━━━━━ 6% │ 5h ━━━━━━ 28% 4h2m left │ wk ━━━━━━ 4% 3d19h left
```

## Install on a new machine

Requires `git` and `node`.

```sh
gh repo clone davidyusaku-13/claude-code-setup ~/claude-code-setup
node ~/claude-code-setup/install.js
```

## Update

```sh
git -C ~/claude-code-setup pull && node ~/claude-code-setup/install.js
```

## What the installer does

- Copies `statusline.js` to `~/.claude/statusline.js`
- Copies `commands/*.md` to `~/.claude/commands/`
- Copies `hooks/*.js` to `~/.claude/hooks/`
- Sets the `statusLine` key and registers the hooks under `hooks.PreToolUse` in `~/.claude/settings.json` with this machine's paths. Other settings and hooks are kept, re-running never duplicates entries, and the first run saves the original as `settings.json.bak` (later runs leave that backup alone).

## Commands

- `/handoff` writes `.claude/handoff.md` in the current project so a fresh session can continue the work
- `/pickup` reads that file, checks it against the repo, and resumes from the first next step

## Hooks

- `prefer-uv.js` (PreToolUse on Bash/PowerShell) denies raw `python`, `python3`, `py` and `pip` calls and tells Claude to use `uv run`, `uv pip` or `uvx` instead. Commands already going through uv pass.

## Editing

Edit the files in this repo, not in `~/.claude`, then re-run `install.js` and push.
