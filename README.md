# herdr-ring-themes

Themes for the [Herdr](https://herdr.dev) desktop app that share one layout, the **ring**: your main
terminal in the middle, seven session cells around it, and one small fixed shell in the bottom-right
corner. Click a cell and that session moves into the middle.

Each cell shows which program is running, what it is working on, the last lines of its terminal, and its
status.

## Cyanotype

![Cyanotype](themes/cyanotype/preview.png)

Your sessions as views on one sheet of blueprint paper, with the main terminal as the enlarged detail.

Every view has one thin frame. Its status is a dimension line along the bottom:

| Status | What you see |
|---|---|
| Running | cyan ticks, with light moving along them from both ends to `RUNNING · 12m` |
| Needs you | yellow ticks that grow towards `NEEDS YOU · 3m`, with light spreading out from it |
| Done | a plain green line with `DONE` |
| Idle | no line, only `IDLE` in the corner |
| Selected | a brighter, thicker frame, and an arrow to the main terminal |
| Empty | a dashed frame with a target; click it to start a session there |

The dimension line under the main terminal shows the status of the session in it.

Only cells that are running or need you move. Each redraws itself 7 to 9 times a second, which costs far less
than Herdr's own transitions: those redraw the whole window at the display's refresh rate.

## Install

Requires Herdr 0.1.21 or later.

1. Start the fixed shell the bottom-right corner shows. It only has to be done once; herdr-core keeps it:

   ```sh
   hc run --bg --keep --no-parent --name side
   ```

2. Copy the theme into Herdr's folder:

   ```sh
   python3 scripts/build.py --install
   ```

   To install by hand instead, copy a theme's `layouts/` and `mods/` folders into `~/.config/herdr-app/`.

3. Pick the layout in Settings > Look, or press `cmd-shift-l` to step through layouts.

The theme has a button in its top-right corner that opens a list of all your layouts. To open that list
from the keyboard, add this to the `global` section of `~/.config/herdr-app/keys.json`:

```json
"cmd-shift-t": "mod.open:theme-switch"
```

## How cells work

- A session is a tab. A tab keeps its cell until you close it, across restarts too.
- Click an empty cell to start a session in that cell.
- With more than seven tabs, the extra ones have no cell; reach them with Herdr's own picker (`cmd-p`).
- All themes read the same assignment, so a session stays in the same place when you switch theme.

## Repository layout

```
shared/ring.js          which session is in which cell, its status, the terminal preview
shared/theme-switch/    the layout list and its button
themes/<name>/
  theme.json            colours and sizes; the layout file is generated from it
  mods/<mod>/main.js    how the theme draws a cell, the title line and the main bar
  mods/<mod>/ring.js    copy of shared/ring.js (generated)
  mods/theme-switch/    copy of shared/theme-switch (generated)
  layouts/<mod>.json    the layout (generated)
  RECIPE.md             the brief for rebuilding the theme from scratch
scripts/build.py        regenerates the generated files; --install copies themes into Herdr
```

Herdr mods cannot import from each other's folders, so the shared modules are copied into every theme.
Edit the sources under `shared/` and in `theme.json`, then run `python3 scripts/build.py`. Each theme
folder is complete on its own and can be shared separately.

To see a theme with made-up sessions (for screenshots, or to look at every status at once):

```sh
python3 scripts/build.py --install --sample ring-cyanotype   # then switch to "Cyanotype (sample)"
```

## Writing a new theme

Copy a theme folder, rename the mod and the `name` in `theme.json`, and rewrite `main.js`. A theme's
mod draws three parts, chosen by `props().part`: a session cell, the title line, and the bar above the
main terminal. `ring.js` gives it everything else:

```js
const ring = ringState(sample, sampleStartedAt);
ring.sessions[slot]   // { program, title, status, since, selected, branch, … } or null
ring.shown            // the session in the main terminal
ring.counts           // { total, working, blocked, done }
```

Herdr can animate opacity, width, height, left and top (back and forth), spin an SVG, and step through
text frames. All of these redraw the whole window at the display's refresh rate. To spend less, redraw one
cell a few times a second with a timer and `cx.notify()`, as `keepStepping` in Cyanotype's `main.js` does.

## License

Apache-2.0. See `LICENSE` and `NOTICE`.
