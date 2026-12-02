# Attribution

The files in this folder are licensed under the Apache License 2.0 ([LICENSE](LICENSE)), except where noted below. Parts of them come from other projects. This is a personal setup, not affiliated with or endorsed by any of them.

## Herdr

`layouts/main-reset.json` and `mods/chrome-reset/` are modified copies of files shipped with [herdr-app](https://github.com/herdrdev/herdr-app) 0.1.18, licensed under the Apache License 2.0.

Changes:

- `layouts/main-reset.json`, from `layouts/main.json`: the sidebar header uses the `chrome-reset` mod; reformatted.
- `mods/chrome-reset/main.js`, from `mods/workspace-chrome/main.js`: adds the two reset buttons, keeps the logo at full size and truncates the name in a narrow sidebar, and uses its own asset paths.
- `mods/chrome-reset/mod.json`, from `mods/workspace-chrome/mod.json`: records what it was cloned from.
- `mods/chrome-reset/reset-panels.svg` and `reset-sections.svg` are new.

## Lucide

The other icons in `mods/chrome-reset/` come with Herdr, which credits them to [Lucide](https://lucide.dev): ISC License, with Feather-derived icons under MIT. See [LICENSE-Lucide.txt](licenses/LICENSE-Lucide.txt).

## Catppuccin

`themes/catppuccin-*.json` use the [Catppuccin](https://github.com/catppuccin/catppuccin) palette: MIT License. See [LICENSE-Catppuccin.txt](licenses/LICENSE-Catppuccin.txt).
