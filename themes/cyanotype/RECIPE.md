# Cyanotype

One sheet of blueprint paper. Every session is a view on the drawing, and the main terminal is the enlarged
detail of the selected view.

## What you see

Paper with a fine grid and uneven exposure (`blueprint-paper.jpg`, made from `art/paper.html`), zone
letters and numbers along the edges, white lines, hand lettering in Architects Daughter. The ring layout has
no gaps: cells and the main terminal leave space around their frames for marks.

## How it behaves

- running: a cyan pen traces the view's outline clockwise (6s, 9s around the detail), and section lines grow
  under the title every 3s.
- needs you: a yellow revision cloud around the view blinks; the label alternates between `NEEDS YOU` and the
  waiting time.
- done: `✓ DONE`, and a green approval stamp in the tall cells.
- selected: a second outline around the view, and arrow A pointing to the detail.
- empty: dashed outline with a target; click it to start a session there.
- both terminals are see-through: the paper shows behind their text under a light navy tint.
- Herdr's own pane header shows when the pointer is at the top of the main terminal.

## Built from

- `mods/ring-cyanotype/page.js`: works out where every layout block is, in sheet coordinates.
- `mods/ring-cyanotype/main.js`: draws each mark in sheet coordinates. A block clips its mod, so every block
  draws the marks that touch it and together they make one picture.
- `"terminal_opacity"` in `theme.json`: how strong that tint is (0 is bare paper). The `ansi` colours there are
  brighter than usual so that they read on blue.
- `"page"` in `theme.json`: the space around the frames, used by `scripts/build.py`.

## Watch out

- Layout nodes must not have gaps or dividers: even one pixel between blocks breaks the marks.
- Motion is read from the clock, so the pieces of one mark stay in step. Do not give a view its own start time.
- The pen moves at the display's refresh rate, so running sessions cost noticeably more CPU than idle ones.
