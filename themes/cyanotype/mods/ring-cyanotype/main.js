// Cyanotype: the window is one blueprint sheet. Every session is a view on it (FIG. 01) and the main
// terminal is the enlarged detail of the selected one. Every view has one thin frame and nothing else is boxed;
// the selected one's frame is brighter and thicker. The status is a coloured dimension line along the bottom of
// the view. Running: light moves along its ticks from both ends to the label. Needs you: the ticks grow towards
// the label and light spreads out from it. Done: a plain line.
// Each cell redraws only itself, a few times a second: Herdr's own transitions redraw the whole window at the
// display's refresh rate.
// Parts (props().part): "cell" (default, props().slot), "title", "main" (the detail's caption), "side" (the
// title block above the side terminal), "margin" (the space around frames, props().node is its layout id).
// props().sample shows made-up sessions.

import { View, div, svg, image } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { props, settings, window as appWindow, checking } from "herdr";
import { ringState, elapsed, Preview, keepTimeCurrent, asSessionCell, asEmptyCell } from "./ring.js";
import { sheetBoxes, inset, touches, reportSize, heightBesideRuler } from "./page.js";

const ART = "mods/ring-cyanotype";
const HAND = "Architects Daughter";
const MONO = "JetBrains Mono";
// JetBrains Mono Bold under its own name: Herdr ships the family without a bold face for mods.
const MONO_BOLD = "Cyanotype Mono Bold";
const SANS = "Geist";
const WHITE = "#eef4ff";
const PALE = "#b9d2f5";
const TEXT = "#d4e4fb";
const CYAN = "#7ee8ff";
const YELLOW = "#ffd84a";
const GREEN = "#9ff0b4";
const CLEAR = "#00000000";

const ROW = 16;
const HEADER = 30;
const DRAWING = { w: 242, h: 190, top: 46 };
const TARGET = { w: 140, h: 104 };
// Space between a cell's block and its frame: top, right, bottom, left.
const TOP_ROW = [11, 12, 11, 12];
const SIDE_COLUMN = [11, 12, 9, 12];
const BOTTOM_ROW = [11, 12, 10, 12];
const CELL_MARGIN = [TOP_ROW, TOP_ROW, TOP_ROW, SIDE_COLUMN, BOTTOM_ROW, BOTTOM_ROW, SIDE_COLUMN];
const RING = [0, 1, 2, 3, 4, 5, 6];

const STILL_CHECK_MS = 500;
// How each status is drawn: its colour, its label and, if it moves, how often.
const LOOK = {
  working: { color: CYAN, label: "RUNNING", stepMs: 150 },
  blocked: { color: YELLOW, label: "NEEDS YOU", stepMs: 110 },
  done: { color: GREEN, label: "DONE" },
};
const GAUGE = { height: 18, bottom: 7, side: 10, font: 16 };
const TICK = { gap: 9, width: 1.5, height: 9, strip: 990 };
// How bright the ticks are that move towards the label, the first one leading.
const LIT_TICKS = [1, 0.85, 0.65, 0.4, 0.2];
// The ticks of a call grow from the first to the second height, and one wave of light spans this many of them.
const CALL = { low: 2, high: 17, wave: 12 };

const figure = (slot) => `FIG. ${String(slot + 1).padStart(2, "0")}`;

// JetBrains Mono text with space between its letters (in em), which Herdr has no property for.
const spaced = (text, size, space) => h_flex().flex_none().font_family(MONO).text_size(size)
  .children([...text].map(c => div().flex_none().w(size * (0.6 + space)).child(c)));

const placed = (element, box) => element.absolute().left(box.x).top(box.y).w(box.w).h(box.h);

const tinted = (name, w, h, color) => svg(`${ART}/${name}.svg`).flex_none().w(w).h(h).text_color(color);

const picture = (name, box) => placed(image(`${ART}/${name}.svg`), box);

const lettering = (text, size, line) => div().flex_none().font_family(HAND)
  .text_size(size).line_height(`${line}px`).text_color(WHITE).child(text);

const needsYou = (session) => session?.status === "blocked";

const lookOf = (session) => LOOK[session?.status] ?? null;

// Read off the clock, so sessions with the same status move together.
const stepNow = (look) => Math.floor(Date.now() / look.stepMs);

const labelOf = (look, session) => [look.label, elapsed(session.since)].filter(Boolean).join(" · ");

// One half of a running gauge: dim ticks, and bright ones moving from the outer end towards the label.
function ticks(look, length, mirrored) {
  const from = (element, x) => (mirrored ? element.right(x) : element.left(x));
  const places = Math.max(1, Math.floor(length / TICK.gap)) + LIT_TICKS.length;
  const lead = stepNow(look) % places;
  const bright = LIT_TICKS.map((opacity, i) => ({ opacity, at: lead - i })).filter(tick => tick.at >= 0);
  return div().relative().flex_1().min_w(0).h(TICK.height).overflow_hidden()
    .child(from(tinted("ticks", TICK.strip, TICK.height, look.color).absolute().top(0).opacity(0.6), mirrored ? TICK.width - TICK.gap : 0))
    .children(bright.map(({ opacity, at }) =>
      from(div().absolute().top(0).w(TICK.width + 1).h(TICK.height).bg(WHITE).opacity(opacity), at * TICK.gap)));
}

// One half of a needs-you gauge: ticks that grow towards the label, with light spreading out from it.
function call(look, length, mirrored, moves) {
  const count = Math.max(1, Math.floor(length / TICK.gap));
  const tick = (i) => {
    const near = 1 - i / count;
    const height = CALL.low + (CALL.high - CALL.low) * near ** 2;
    const behind = (((stepNow(look) - i) % CALL.wave) + CALL.wave) % CALL.wave;
    const bar = div().absolute().top((GAUGE.height - height) / 2).w(2).h(height).bg(look.color)
      .opacity(moves ? Math.max(0.5, 1 - behind / (CALL.wave - 3)) : 1);
    return mirrored ? bar.left(i * TICK.gap) : bar.right(i * TICK.gap);
  };
  return div().relative().flex_1().min_w(0).h(GAUGE.height).overflow_hidden().children(Array.from({ length: count }, (_, i) => tick(i)));
}

// A dimension line whose label is the status of a session.
function gauge(look, label, width, { moves = true } = {}) {
  const running = moves && look === LOOK.working;
  const half = (width - label.length * GAUGE.font * 0.62 - 60) / 2;
  const text = div().flex_none().px(12).font_family(HAND).text_size(GAUGE.font).line_height(`${GAUGE.height}px`).text_color(look.color).child(label);
  if (look === LOOK.blocked) {
    return h_flex().items_center().child(call(look, half, false, moves)).child(text).child(call(look, half, true, moves));
  }
  const line = (mirrored) => (running ? ticks(look, half, mirrored) : div().flex_1().h(2).bg(look.color));
  const cap = () => div().flex_none().w(2).h(15).bg(look.color);
  const head = (side) => tinted(`dimension-${side}`, 8, 14, look.color);
  return h_flex().items_center().child(cap()).child(head("left")).child(line(false))
    .child(text).child(line(true)).child(head("right")).child(cap());
}

// The arrow from the selected view to the detail, with its letter.
function arrow(slot, cell, main) {
  const middleY = cell.y + cell.h * 0.6;
  const across = { 0: 0.833, 1: 0.5, 2: 0.167, 4: 0.3, 5: 0.833 }[slot];
  const x = cell.x + cell.w * (across ?? 0);
  const spot = slot <= 2 ? { name: "down", x, y: (cell.y + cell.h + main.y) / 2 + 3 }
    : slot === 3 ? { name: "left", x: (main.x + main.w + cell.x) / 2, y: middleY }
    : slot === 6 ? { name: "right", x: (cell.x + cell.w + main.x) / 2, y: middleY }
    : { name: "up", x, y: (main.y + main.h + cell.y) / 2 };
  const letter = spot.name === "left" || spot.name === "right" ? { x: spot.x - 4, y: spot.y - 28 } : { x: spot.x + 12, y: spot.y - 10 };
  const box = { x: spot.x - 12, y: spot.y - 12, w: 24, h: 24 };
  return [
    { box, draw: () => picture(`arrow-${spot.name}`, box) },
    { box: { ...letter, w: 12, h: 16 }, draw: () => div().absolute().left(letter.x).top(letter.y).font_family(HAND).text_size(13).line_height("16px").text_color(WHITE).child("A") },
  ];
}

// Below the detail: its status, or its width while nothing happens in it. Still, as it crosses several blocks.
function dimension(main, session) {
  const box = { x: main.x, y: main.y + main.h + 9, w: main.w, h: 14 };
  const look = lookOf(session) ?? { color: WHITE };
  const label = session && lookOf(session) ? labelOf(look, session) : `${Math.round(main.w)} · DETAIL A · SCALE 2:1`;
  return { box, draw: () => placed(gauge(look, label, main.w, { moves: false }), box) };
}

// Zone letters down both sides and numbers along the bottom.
function rulers(sheet) {
  const top = 36;
  const high = (sheet.h - 20) / 4;
  const wide = sheet.w / 8;
  const label = (text, x, y) => ({ box: { x, y, w: 8, h: 10 }, draw: () => div().absolute().left(x).top(y).font_family(MONO).text_size(9).line_height("10px").text_color(PALE).child(text) });
  const tick = (x, y, w, h) => ({ box: { x, y, w, h }, draw: () => placed(div(), { x, y, w, h }).bg(PALE) });
  const sides = [4, sheet.w - 10].flatMap(x => ["A", "B", "C", "D"].map((letter, i) => label(letter, x, top + high * (i + 0.47))));
  const sideTicks = [2, sheet.w - 10].flatMap(x => [1, 2, 3].map(i => tick(x, top + high * i, 8, 1)));
  const numbers = [0, 1, 2, 3, 4, 5, 6, 7].map(i => label(String(i + 1), wide * (i + 0.5) - 3, sheet.h - 12));
  const numberTicks = [1, 2, 3, 4, 5, 6, 7].map(i => tick(wide * i, sheet.h - 10, 1, 8));
  return [...sides, ...sideTicks, ...numbers, ...numberTicks];
}

const cellFrame = (boxes, slot) => inset(boxes[`cell-${slot + 1}`], ...CELL_MARGIN[slot]);

// Every mark on the sheet that is not inside a frame: the box it covers and how to draw it.
function marks(boxes, ring) {
  const main = boxes.centre;
  const list = [...rulers(boxes.root), dimension(main, ring.shown)];
  for (const slot of RING) {
    const session = ring.sessions[slot];
    if (!session) continue;
    const cell = cellFrame(boxes, slot);
    if (session.selected) list.push(...arrow(slot, cell, main));
  }
  return list;
}

export default class Cyanotype extends View {
  init(_props, cx) {
    const options = props() ?? {};
    this.part = options.part ?? "cell";
    this.slot = options.slot ?? 0;
    this.node = options.node ?? `cell-${this.slot + 1}`;
    this.sample = Boolean(options.sample);
    this.sampleStartedAt = Date.now();
    this.stepMs = 0;
    this.preview = new Preview();
    keepTimeCurrent(cx);
    if (this.part !== "cell") return;
    this.preview.start(cx);
    this.keepStepping(cx);
  }

  // Redraws this cell alone at every step while something in it moves; render sets `stepMs`.
  keepStepping(cx) {
    if (checking()) return;
    cx.timer.after(this.stepMs ? this.stepMs - Date.now() % this.stepMs + 1 : STILL_CHECK_MS, (cx) => {
      if (this.stepMs && appWindow()?.visible !== false) cx.notify();
      this.keepStepping(cx);
    });
  }

  measure(size) {
    const zoom = settings().zoom ?? 1;
    if (this.node === "ruler-bottom") reportSize({ w: size.width / zoom });
    if (this.node === "ruler-left") reportSize({ h: size.height / zoom + heightBesideRuler() });
  }

  // This block's piece of the sheet.
  sheetPiece(boxes, ring) {
    const own = boxes[this.node];
    const visible = marks(boxes, ring).filter(mark => touches(mark.box, own));
    return div().absolute().left(-own.x).top(-own.y).w(boxes.root.w).h(boxes.root.h).children(visible.map(mark => mark.draw()));
  }

  renderEmpty(frame) {
    const corner = () => div().absolute().size(12).border_color(WHITE);
    const centreY = (frame.h - 24) / 2;
    const cell = div().id(`cyanotype-empty-${this.slot}`).border(1.5).border_dashed().border_color(PALE).hover(s => s.bg(`${PALE}14`))
      .child(corner().left(2).top(2).border_l(1.5).border_t(1.5))
      .child(corner().right(2).top(2).border_r(1.5).border_t(1.5))
      .child(corner().left(2).bottom(2).border_l(1.5).border_b(1.5))
      .child(corner().right(2).bottom(2).border_r(1.5).border_b(1.5))
      .child(picture("target", { x: (frame.w - TARGET.w) / 2 - 1.5, y: centreY - TARGET.h / 2 - 1.5, w: TARGET.w, h: TARGET.h }))
      .child(div().absolute().left(16).bottom(14).font_family(HAND).text_size(14).line_height("18px").text_color(WHITE)
        .child(figure(this.slot)));
    return asEmptyCell(cell, this.slot, this.sample);
  }

  renderSession(session, frame) {
    const look = lookOf(session);
    const drawing = frame.h >= 300;
    const above = drawing ? DRAWING.top + DRAWING.h : HEADER + 4;
    const below = look ? GAUGE.height + GAUGE.bottom + 2 : 7;
    const lines = this.preview.outputLines(Math.floor((frame.h - 3 - above - below) / ROW));
    const { side } = GAUGE;
    const cell = v_flex().id(`cyanotype-cell-${this.slot}`).border(session.selected ? 2 : 1.5).border_color(session.selected ? WHITE : PALE).overflow_hidden()
      .when(drawing, el => el.child(picture("terminal", { x: (frame.w - DRAWING.w) / 2, y: DRAWING.top, w: DRAWING.w, h: DRAWING.h })))
      .child(h_flex().h(HEADER).flex_none().items_center().gap(10).px(10).text_color(WHITE)
        .child(lettering(figure(this.slot), 14, 18))
        .child(spaced(session.program.toUpperCase(), 12, 0.08).font_family(MONO_BOLD))
        .child(div().flex_1().min_w(0).truncate().font_family(SANS).text_size(12.5).child(session.title))
        .when(!look, el => el.child(spaced("IDLE", 11, 0.06).text_color(PALE))))
      .child(v_flex().flex_1().min_h(0).overflow_hidden().justify_end().px(10).pb(below).font_family(MONO).text_size(11).line_height(`${ROW}px`).text_color(TEXT)
        .children(lines.map(line => div().h(ROW).flex_none().whitespace_nowrap().overflow_hidden()
          .when(needsYou(session) && line.includes("?"), el => el.text_color(YELLOW)).child(line || " "))))
      .when(Boolean(look), el => el.child(gauge(look, labelOf(look, session), frame.w - 2 * side)
        .absolute().left(side).right(side).bottom(GAUGE.bottom).h(GAUGE.height)));
    return asSessionCell(cell, session);
  }

  renderCell(boxes, ring, cx) {
    const session = ring.sessions[this.slot];
    this.preview.follow(session, cx);
    const frame = cellFrame(boxes, this.slot);
    const cell = session ? this.renderSession(session, frame) : this.renderEmpty(frame);
    const look = lookOf(session);
    this.stepMs = look?.stepMs ?? 0;
    return this.sheetPiece(boxes, ring).child(placed(cell, frame));
  }

  renderTitle(counts) {
    const note = (text, color) => spaced(text, 10.5, 0.1).text_color(color);
    return h_flex().size_full().items_center().gap(14).pl(86).pr(14)
      .child(div().flex_none().font_family(HAND).text_size(15).line_height("18px").text_color(WHITE).child("HERDR · RING ASSEMBLY"))
      .child(note(`DWG HR-0482 · REV C · ${counts.total} VIEWS · CYANOTYPE`, PALE))
      .child(div().flex_1())
      .when(counts.blocked > 0, el => el.child(h_flex().flex_none().items_center().gap(6).child(tinted("triangle", 11, 10, YELLOW))
        .child(note(`${counts.blocked} REVISION${counts.blocked > 1 ? "S" : ""} PENDING`, YELLOW))))
      .child(note("THIRD ANGLE · SCALE 1:1", PALE))
      .child(tinted("projection", 38, 16, WHITE));
  }

  renderMain(session) {
    const bar = h_flex().size_full().items_center().gap(12).px(16).text_color(WHITE)
      .child(lettering("DETAIL A", 16, 20));
    if (!session) return bar;
    return bar
      .child(spaced(session.program.toUpperCase(), 12.5, 0.1).font_family(MONO_BOLD))
      .child(div().min_w(0).truncate().font_family(SANS).text_size(13).child(session.title))
      .when(Boolean(session.branch), el => el.child(h_flex().min_w(0).items_center().gap(5).font_family(MONO).text_size(12).text_color(PALE)
        .child(tinted("branch", 12, 12, PALE)).child(div().min_w(0).truncate().child(session.branch))));
  }

  renderSide() {
    const entry = (name, value) => v_flex().flex_1().min_w(0).h_full().justify_center().px(8)
      .child(div().font_family(SANS).text_size(9).line_height("11px").text_color(PALE).child(h_flex().gap(0.9).children([...name].map(c => div().flex_none().child(c)))))
      .child(div().font_family(MONO).text_size(11).line_height("15px").text_color(WHITE).truncate().child(value));
    return h_flex().size_full()
      .child(entry("DWG NO.", "HR-0482")).child(entry("DRAWN", "herdr")).child(entry("SHELL", "zsh · local")).child(entry("SHEET", "1 / 1"));
  }

  render(cx) {
    this.stepMs = 0;
    if (this.part === "side") return this.renderSide();
    const ring = ringState(this.sample, this.sampleStartedAt);
    if (this.part === "title") return this.renderTitle(ring.counts);
    if (this.part === "main") return this.renderMain(ring.shown);
    const boxes = sheetBoxes();
    const block = div().relative().size_full().overflow_hidden().bg(CLEAR).on_size_change((size) => this.measure(size));
    if (!boxes) return block;
    return block.child(this.part === "cell" ? this.renderCell(boxes, ring, cx) : this.sheetPiece(boxes, ring));
  }
}
