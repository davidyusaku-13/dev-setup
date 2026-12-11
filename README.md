# dev-setup

My Claude Code status line, the `/handoff` and `/pickup` commands, hooks that make Claude run Python through uv and write Conventional Commits (all on Windows, Linux and macOS), and my [Herdr](#herdr) customizations.

```
~\tmp │ main* ↑1 ↓2 │ #12 │ Opus 5.5 medium │ ctx ▰▱▱▱▱▱ 6% │ cache 42m │ 5h ━━━━━━ 28% 4h2m │ wk ━━━━━━ 4% 3d19h
```

## Status line

From left to right:

- **Folder**: home becomes `~`. Paths more than two folders deep keep only the last two (`…/dev/project`).
- **Branch** (blue): a short commit hash on a detached HEAD, nothing outside a repo. `*` (yellow) means uncommitted changes, and `↑n ↓n` are commits ahead of and behind the upstream.
- **Pull request**: `#12` for the branch's open PR. Green when approved, yellow while review is pending, red when changes were requested, gray for a draft.
- **Model and effort** (magenta).
- **ctx**: how full the context window is.
- **cache**: time left on the prompt cache. Green while warm, yellow in the last fifth of its lifetime, `cold` once it has expired.
- **5h / wk**: subscription rate-limit usage and the time until each resets. The last values seen are saved, so they show even before the session's first message.

Meters are green below 50%, yellow below 80% and red from 80%. The line refreshes every 60 seconds. If it's wider than the terminal, it first cuts the folder and branch to 20 characters, then drops the least important parts: reset timers, effort, cache, ahead/behind and the PR, then the model, branch and folder.

## Install on a new machine

Requires `git`, `node` and `gh`. The commands below work in Bash, Zsh and PowerShell.

```sh
gh repo clone davidyusaku-13/dev-setup "$HOME/dev-setup"
node "$HOME/dev-setup/install.js"
```

## Update

```sh
git -C "$HOME/dev-setup" pull
node "$HOME/dev-setup/install.js"
```

## What the installer does

- Copies `statusline.js` to `~/.claude/statusline.js`
- Copies `commands/*.md` to `~/.claude/commands/`
- Copies `hooks/*.js` to `~/.claude/hooks/`
- Copies `themes/*.json` to `~/.claude/themes/`
- Adds `**/.claude/handoff.md` and `**/.claude/handoff-auto.md` to your global git ignore file (`core.excludesFile`, or git's default `~/.config/git/ignore`), so handoffs never show up in any repo
- Sets `idleCompaction: false`, `theme` (Catppuccin Mocha) and the `statusLine` key (refreshed every 60 seconds), and registers the hooks (PreToolUse, PreCompact, PostCompact) in `~/.claude/settings.json` with this machine's paths. Other settings and hooks are kept, re-running never duplicates entries, and the first run saves the original as `settings.json.bak` (later runs leave that backup alone).

## Commands

- `/handoff` writes `.claude/handoff.md` in the current project so a fresh session can continue the work
- `/pickup` reads that file (or `.claude/handoff-auto.md`, whichever is newer), checks it against the repo, and resumes from the first next step
- `/keepwarm [hours]` sends a tiny keepalive turn every 30 minutes so the 1-hour prompt cache never expires while you're away. It stops itself after `hours` (default 4) with no real message; `/keepwarm stop` ends it early. Session-only: run it in each session you want kept warm. Each ping is a cached read of the whole context (about 0.1x input price), so for a 200k context, ~20 pings cost about one cache miss.

## Hooks

- `prefer-uv.js` (PreToolUse on Bash/PowerShell) denies raw `python`, `python3`, `py` and `pip` calls and tells Claude to use `uv run`, `uv pip` or `uvx` instead. Commands already going through uv pass.
- `conventional-commit.js` (PreToolUse on Bash/PowerShell) denies `git commit` when the message isn't a [Conventional Commit](https://www.conventionalcommits.org) (`type(optional-scope): description`) or can't be read from the command. Commits with no new message (`--amend --no-edit`, `--fixup`, ...) pass. It only covers commits Claude makes, not ones you type in a terminal.
- `commit-message-check.js` (PreToolUse on Bash/PowerShell) asks Haiku, through `claude -p --model haiku` with no tools, whether a Conventional Commit message is consistent with the change. It denies the commit only for a clear contradiction: the message claims work the diff doesn't contain, misses the main change, or has a plainly wrong type. Wording and style never block. It sends the staged diff, or every tracked change plus untracked file names when the command stages files itself (`-a` or an earlier `git add`), capped at 40k characters. Each check takes about 3 seconds and counts toward your Claude usage. It fails open: no diff, a timeout, an error or no `claude` on the PATH lets the commit through. Set `COMMIT_CHECK_MODEL` to use another model.
- `handoff-precompact.js` + `handoff-postcompact.js` make every compaction (automatic or `/compact`) write its summary as a handoff doc to `.claude/handoff-auto.md`. Before compacting, the PreCompact hook reads the transcript JSONL with a script (no tokens spent) and gives the summarizer the exact list of files changed through Write/Edit calls, plus every other project file modified since the session started (a bounded scan that skips `.git`, `node_modules`, build output and similar), so the change record is right even without git and includes shell-made changes. It's a separate file from `.claude/handoff.md`, so an automatic compaction never overwrites a handoff you wrote yourself.

## Editing

Edit the files in this repo, not in `~/.claude`, then re-run `install.js` and push.

## Herdr

`herdr/` mirrors the customized files in `~/.config/herdr-app`:

- `layouts/main-reset.json`: Herdr's default layout (0.1.19) using the top row below, with [GeistMono Nerd Font Mono](https://github.com/ryanoasis/nerd-fonts/releases) as the terminal font (Herdr falls back to JetBrains Mono where it isn't installed)
- `mods/sheet-side-reset/`: the sidebar's top row plus two icons beside search, one resetting the left and right panel widths, one evening out Spaces and Agents
- `themes/catppuccin-*.json`: Mocha, Macchiato, Frappé and Latte

`install.js` doesn't touch these. With Herdr running, copy them on Linux, macOS or Git Bash:

```sh
cp -r "$HOME/dev-setup/herdr/layouts" "$HOME/dev-setup/herdr/mods" "$HOME/dev-setup/herdr/themes" "$HOME/.config/herdr-app/"
```

or in PowerShell:

```powershell
Copy-Item -Recurse -Force "$HOME/dev-setup/herdr/layouts", "$HOME/dev-setup/herdr/mods", "$HOME/dev-setup/herdr/themes" "$HOME/.config/herdr-app/"
```

Then, in either:

```sh
herdr-app do layout.switch --name main-reset
herdr-app do app.theme --name catppuccin-mocha
```

The layout and mod are modified from [herdr-app](https://github.com/herdrdev/herdr-app) (Apache-2.0). Licenses and credits for everything in `herdr/` are in [herdr/ATTRIBUTION.md](herdr/ATTRIBUTION.md).

## Theme

`themes/catppuccin-mocha.json` gives Claude Code the same [Catppuccin](https://github.com/catppuccin/catppuccin) Mocha palette and mauve accent as the Herdr theme. Change it with `/theme`; re-running `install.js` sets it back.

## License

[MIT](LICENSE), except `herdr/`, which has its own licenses (see [herdr/ATTRIBUTION.md](herdr/ATTRIBUTION.md)). `themes/` uses the Catppuccin palette (MIT, [license](herdr/licenses/LICENSE-Catppuccin.txt)).
