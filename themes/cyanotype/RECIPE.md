# Cyanotype

One sheet of blueprint paper. Every session is a view on the drawing, and the main terminal is the enlarged
detail of the selected view.

![Cyanotype](preview.png)

## What you see

Paper with a fine grid and uneven exposure (`blueprint-paper.jpg`, made from `art/paper.html`), zone
letters and numbers along the edges, white lines, hand lettering in Architects Daughter. The ring layout has
no gaps: cells and the main terminal leave space around their frames for marks.

## How it behaves

- every view has one thin frame, and nothing inside it is boxed. The status is a dimension line along the bottom
  of the view, with the status and its time as the label. Colour is used for nothing else in the frame.
- running: cyan ticks. Five brighter ones move from both ends towards `RUNNING`, one tick every 150 ms.
- needs you: yellow ticks that grow towards `NEEDS YOU`. A wave of light spreads out from the label, one tick
  every 110 ms. The line of the preview that asks the question is yellow too.
- done: a plain green line with `DONE`.
- idle: no line; `IDLE` at the right of the title.
- the line under the detail shows the status of the session in it, and does not move.
- selected: a brighter and thicker frame, and arrow A pointing to the detail.
- empty: a dashed frame with corner marks and a target; click it to start a session there.
- the preview leaves out an agent's input box and status lines, so a small cell shows what it wrote.
- both terminals are see-through: the paper shows behind their text under a light navy tint.
- Herdr's own pane headers show only when the main terminal is split, when the pointer is at the top of a pane.

## Built from

- `mods/ring-cyanotype/page.js`: works out where every layout block is, in sheet coordinates.
- `mods/ring-cyanotype/main.js`: draws each mark in sheet coordinates. A block clips its mod, so every block
  draws the marks that touch it and together they make one picture.
- `"terminal_opacity"` in `theme.json`: how strong that tint is (0 is bare paper). The `ansi` colours there are
  brighter than usual so that they read on blue.
- `"page"` in `theme.json`: the space around the frames, used by `scripts/build.py`.

## Watch out

- Layout nodes must not have gaps or dividers: even one pixel between blocks breaks the marks.
- Do not use Herdr's transitions or spinning pictures: one of them redraws the whole window at the display's
  refresh rate. A timer redraws one cell with `cx.notify()` instead, and stops while nothing in it moves.
- The steps are read from the clock, so views with the same status move together.
- The dashes of a native border get shorter and closer as it gets thinner; 1.5 is the thinnest that looks right.
- A picture wider than 4096 device pixels is cut off: keep `ticks.svg` short.
- The bottom-right corner shows the terminal named `side`. Start it once, or that corner stays empty:
  `hc run --bg --keep --no-parent --name side`.
- `mods/ring-cyanotype/ring.js` reads the last lines of each terminal with `hc read`. Nothing uses the network.

## Done when

- `herdr-app check` passes for `ring-cyanotype` and `theme-switch`.
- Clicking a cell moves that session into the main terminal, and arrow A points from its cell.
- Clicking an empty cell starts a session in that cell.
- A running session has moving cyan ticks, and one that asks a question has yellow ones.
- With no session running or waiting, nothing moves.
- The dimension line under the detail crosses from one block to the next without a break.
