# claude-code-setup

My Claude Code status line plus the `/handoff` and `/pickup` commands.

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
- Sets only the `statusLine` key in `~/.claude/settings.json` (other settings are kept; a `.bak` copy is written first)

## Commands

- `/handoff` writes `.claude/handoff.md` in the current project so a fresh session can continue the work
- `/pickup` reads that file, checks it against the repo, and resumes from the first next step

## Editing

Edit the files in this repo, not in `~/.claude`, then re-run `install.js` and push.
