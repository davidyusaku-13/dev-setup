# Attribution

The files in this folder are licensed under the Apache License 2.0 ([LICENSE](LICENSE)), except where noted below. Parts of them come from other projects. This is a personal setup, not affiliated with or endorsed by any of them.

## Herdr

`layouts/main-reset.json` and `mods/sheet-side-reset/` are modified copies of files shipped with [herdr-app](https://github.com/herdrdev/herdr-app) 0.1.19, licensed under the Apache License 2.0.

Changes:

- `layouts/main-reset.json`, from `layouts/main.json`: the sidebar's top row uses the `sheet-side-reset` mod.
- `mods/sheet-side-reset/main.js`, from `mods/sheet-side/main.js`: adds the two reset buttons to the top row, and its menus open from this mod.
- `mods/sheet-side-reset/spaces.js`, from `mods/sheet-side/spaces.js`: the space menu opens from this mod.
- `mods/sheet-side-reset/agents.js`, `menus.js` and `sidebar.js` are unmodified copies of the files in `mods/sheet-side/`.
- `mods/sheet-side-reset/mod.json`, from `mods/sheet-side/mod.json`: records what it was cloned from.
- `mods/sheet-side-reset/reset-panels.svg` and `reset-sections.svg` are new.

## Catppuccin

`themes/catppuccin-*.json` use the [Catppuccin](https://github.com/catppuccin/catppuccin) palette: MIT License. See [LICENSE-Catppuccin.txt](licenses/LICENSE-Catppuccin.txt).
