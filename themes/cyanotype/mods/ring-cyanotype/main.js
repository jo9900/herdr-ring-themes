// Cyanotype: the window is one blueprint sheet. Every session is a view on it (FIG. 01) and the main
// terminal is the enlarged detail of the selected one. Running: a pen traces the view's outline and section
// lines grow under its title. Needs you: a blinking revision cloud surrounds the view.
// Parts (props().part): "cell" (default, props().slot), "title", "main" (the detail's caption), "side" (the
// title block above the side terminal), "margin" (the space around frames, props().node is its layout id).
// props().sample shows made-up sessions.

import { View, div, svg, image } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { props, settings, window, checking } from "herdr";
import { ringState, elapsed, Preview, keepTimeCurrent, asSessionCell, asEmptyCell } from "./ring.js";
import { sheetBoxes, inset, grow, touches, reportSize, heightBesideRuler } from "./page.js";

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
const ARC = 14;
const DRAWING = { w: 242, h: 190, top: 46 };
const STAMP = { w: 180, h: 86, top: 249, end: 340 };
const TARGET = { w: 140, h: 104 };
// Space between a cell's block and its frame: top, right, bottom, left.
const TOP_ROW = [11, 12, 11, 12];
const SIDE_COLUMN = [11, 12, 9, 12];
const BOTTOM_ROW = [11, 12, 10, 12];
const CELL_MARGIN = [TOP_ROW, TOP_ROW, TOP_ROW, SIDE_COLUMN, BOTTOM_ROW, BOTTOM_ROW, SIDE_COLUMN];
const RING = [0, 1, 2, 3, 4, 5, 6];

// Motion is read off the clock, so all pieces of one mark move together. A trace takes a fifth of its
// period per side, rests, then fades; START_MS lets a fresh element be drawn at its start first.
const CELL_TRACE_MS = 6000;
const MAIN_TRACE_MS = 9000;
const HATCH_MS = 3000;
const BLINK_MS = 400;
const START_MS = 40;
const FADE_AT = 0.85;
const IDLE_CHECK_MS = 500;

const figure = (slot) => `FIG. ${String(slot + 1).padStart(2, "0")}`;

// JetBrains Mono text with space between its letters (in em), which Herdr has no property for.
const spaced = (text, size, space) => h_flex().flex_none().font_family(MONO).text_size(size)
  .children([...text].map(c => div().flex_none().w(size * ((c > "\u2fff" ? 1 : 0.6) + space)).child(c)));

const placed = (element, box) => element.absolute().left(box.x).top(box.y).w(box.w).h(box.h);

const tinted = (name, w, h, color) => svg(`${ART}/${name}.svg`).flex_none().w(w).h(h).text_color(color);

const picture = (name, box) => placed(image(`${ART}/${name}.svg`), box);

const tag = (text, size, line, pad) => div().flex_none().px(pad).border(1).border_color(WHITE).font_family(HAND)
  .text_size(size).line_height(`${line}px`).text_color(WHITE).child(text);

function status(session, size) {
  const time = elapsed(session.since);
  const row = (color) => h_flex().flex_none().items_center().gap(6).text_color(color);
  const word = (text) => spaced(text, size, 0.06);
  if (session.status === "working") {
    return row(CYAN).child(tinted("spinner", 12, 12, CYAN).spin(2400)).child(word(time ? `RUNNING · ${time}` : "RUNNING"));
  }
  if (session.status === "blocked") {
    const second = Math.floor(Date.now() / BLINK_MS) % 4 >= 2;
    return row(YELLOW).child(tinted("triangle", 12, 11, YELLOW))
      .child(word(second ? (time ? `WAITING · ${time}` : "WAITING") : "NEEDS YOU"));
  }
  if (session.status === "done") return row(GREEN).child(word("✓ DONE"));
  return row(PALE).child(word("IDLE"));
}

// Section lines that grow along the bottom of a title bar.
function hatch(id, width) {
  const now = Date.now();
  const started = now % HATCH_MS >= START_MS;
  return div().id(`${id}-hatch-${Math.floor(now / HATCH_MS)}`).absolute().left(0).bottom(0).h(5).overflow_hidden()
    .w(started ? width : 0).transition("width", { duration: HATCH_MS * 0.75, easing: "linear" })
    .child(tinted("hatch", 1600, 5, CYAN));
}

// A bright line with a soft edge. `grows` is the property that changes while the pen draws it.
function stroke(id, grows, length, duration) {
  const level = (inset, color) => {
    const bar = div().absolute().rounded(3).bg(color);
    return grows === "width" ? bar.left(0).right(0).top(inset).bottom(inset) : bar.top(0).bottom(0).left(inset).right(inset);
  };
  const line = div().id(id).absolute().transition(grows, { duration, easing: "linear" })
    .child(level(0, `${CYAN}0a`)).child(level(2, `${CYAN}16`)).child(level(4, `${CYAN}30`)).child(level(6, CYAN));
  return grows === "width" ? line.h(15).w(length) : line.w(15).h(length);
}

// The pen going clockwise around a box, at whatever point the clock says.
function trace(id, box, period) {
  const now = Date.now();
  const lap = `${id}-${Math.floor(now / period)}`;
  const at = now % period;
  const side = period / 5;
  const step = at < START_MS ? 0 : Math.min(5, 1 + Math.floor(at / side));
  const drawn = (index, length) => (step > index ? length : 0);
  const fading = at >= period * FADE_AT;
  const corner = [[0, 0], [1, 0], [1, 1], [0, 1], [0, 0], [0, 0]][step];
  const ride = { duration: side, easing: "linear" };
  return placed(div().id(`${lap}-trace`), box)
    .child(div().id(`${lap}-lines`).absolute().inset_0().opacity(fading ? 0 : 1)
      .transition("opacity", { duration: period * (1 - FADE_AT), easing: "linear" })
      .child(stroke(`${lap}-top`, "width", drawn(0, box.w), side).left(0).top(-6))
      .child(stroke(`${lap}-right`, "height", drawn(1, box.h), side).right(-6).top(0))
      .child(stroke(`${lap}-bottom`, "width", drawn(2, box.w), side).right(0).bottom(-6))
      .child(stroke(`${lap}-left`, "height", drawn(3, box.h), side).left(-6).bottom(0)))
    .child(div().id(`${lap}-pen`).absolute().size(30).left(corner[0] * box.w - 13.5).top(corner[1] * box.h - 13.5)
      .transition("left", ride).transition("top", ride)
      .child(image(`${ART}/pen.svg`).size(30)));
}

const outline = (box) => placed(div(), box).border(1).border_color(WHITE);

// Arcs around a box, spaced so that a whole number of them fits each side.
function cloud(box) {
  const across = Math.round(box.w / ARC);
  const down = Math.round(box.h / ARC);
  const arcs = (count, draw) => Array.from({ length: count }, (_, i) => draw(i));
  const on = Math.floor(Date.now() / BLINK_MS) % 2 === 0;
  return placed(div(), box).opacity(on ? 1 : 0.12)
    .children(arcs(across, i => tinted("cloud-top", ARC, 8, YELLOW).absolute().top(0).left(i * box.w / across)))
    .children(arcs(across, i => tinted("cloud-bottom", ARC, 8, YELLOW).absolute().bottom(0).left(i * box.w / across)))
    .children(arcs(down, i => tinted("cloud-left", 8, ARC, YELLOW).absolute().left(0).top(i * box.h / down)))
    .children(arcs(down, i => tinted("cloud-right", 8, ARC, YELLOW).absolute().right(0).top(i * box.h / down)));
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

// The width of the detail, measured below it.
function dimension(main) {
  const box = { x: main.x, y: main.y + main.h + 9, w: main.w, h: 14 };
  const line = () => div().flex_1().h(1).bg(`${WHITE}e6`);
  const end = () => div().flex_none().w(1).h(13).bg(`${WHITE}e6`);
  const head = (side) => image(`${ART}/dimension-${side}.svg`).flex_none().w(8).h(14);
  return { box, draw: () => placed(h_flex(), box).items_center().child(end()).child(head("left")).child(line())
    .child(div().flex_none().px(20).font_family(HAND).text_size(11).line_height("13px").text_color(WHITE)
      .child(`${Math.round(main.w)} · DETAIL A · SCALE 2:1`))
    .child(line()).child(head("right")).child(end()) };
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
  const list = [...rulers(boxes.root), dimension(main), { box: grow(main, 7), draw: () => outline(grow(main, 7)) }];
  for (const slot of RING) {
    const session = ring.sessions[slot];
    if (!session) continue;
    const cell = cellFrame(boxes, slot);
    if (session.selected) list.push({ box: grow(cell, 8), draw: () => outline(grow(cell, 8)) }, ...arrow(slot, cell, main));
    if (session.status === "working") list.push({ box: grow(cell, 14), moves: CELL_TRACE_MS, draw: () => trace(`cell-${slot}`, grow(cell, 4), CELL_TRACE_MS) });
    if (session.status === "blocked") {
      const around = grow(cell, 12);
      list.push({ box: around, moves: BLINK_MS, draw: () => cloud(around) });
    }
  }
  if (ring.shown?.status === "working") {
    list.push({ box: grow(main, 14), moves: MAIN_TRACE_MS, draw: () => trace("main", grow(main, 4), MAIN_TRACE_MS) });
  }
  return list;
}

// How long until the next moment at which something with one of these periods changes course.
function msToNextStep(periods) {
  const now = Date.now();
  const waits = periods.flatMap(period => {
    const at = now % period;
    const steps = period === BLINK_MS ? [period]
      : period === HATCH_MS ? [START_MS, period]
      : [START_MS, period * 0.2, period * 0.4, period * 0.6, period * 0.8, period * FADE_AT, period];
    return steps.filter(step => step > at).slice(0, 1).map(step => step - at);
  });
  return Math.max(1, Math.ceil(Math.min(...waits)));
}

export default class Cyanotype extends View {
  init(_props, cx) {
    const options = props() ?? {};
    this.part = options.part ?? "cell";
    this.slot = options.slot ?? 0;
    this.node = options.node ?? `cell-${this.slot + 1}`;
    this.sample = Boolean(options.sample);
    this.sampleStartedAt = Date.now();
    this.periods = new Set();
    this.preview = new Preview();
    if (this.part === "cell") this.preview.start(cx);
    keepTimeCurrent(cx);
    this.keepMoving(cx);
  }

  // Redraws at each turn of whatever moves here; `periods` is filled by render.
  keepMoving(cx) {
    if (checking()) return;
    const periods = [...this.periods];
    cx.timer.after(periods.length ? msToNextStep(periods) : IDLE_CHECK_MS, (cx) => {
      if (periods.length && window()?.visible !== false) cx.notify();
      this.keepMoving(cx);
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
    for (const mark of visible) if (mark.moves) this.periods.add(mark.moves);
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
    const blocked = session.status === "blocked";
    const working = session.status === "working";
    const border = blocked ? 2 : 1.5;
    const drawing = frame.h >= 300;
    const stamped = drawing && session.status === "done";
    if (working) this.periods.add(HATCH_MS);
    if (blocked) this.periods.add(BLINK_MS);
    const above = stamped ? STAMP.end : drawing ? DRAWING.top + DRAWING.h : HEADER + 4;
    const lines = this.preview.lines(Math.floor((frame.h - 2 * border - above - 7) / ROW));
    const cell = v_flex().id(`cyanotype-cell-${this.slot}`).border(border).border_color(blocked ? YELLOW : WHITE).overflow_hidden()
      .when(drawing, el => el.child(picture("terminal", { x: (frame.w - DRAWING.w) / 2, y: DRAWING.top, w: DRAWING.w, h: DRAWING.h })))
      .when(stamped, el => el.child(picture("stamp", { x: (frame.w - STAMP.w) / 2, y: STAMP.top, w: STAMP.w, h: STAMP.h })))
      .child(h_flex().relative().h(HEADER).flex_none().items_center().gap(8).px(10).border_b(1).border_color(PALE).text_color(WHITE)
        .child(tag(figure(this.slot), 12, 16, 5))
        .child(spaced(session.program.toUpperCase(), 12, 0.08).font_family(MONO_BOLD))
        .child(div().flex_1().min_w(0).truncate().font_family(SANS).text_size(12.5).child(session.title))
        .child(status(session, 11))
        .when(working, el => el.child(hatch(`cell-${this.slot}`, frame.w))))
      .child(v_flex().flex_1().min_h(0).overflow_hidden().justify_end().px(10).pb(7).font_family(MONO).text_size(11).line_height(`${ROW}px`).text_color(TEXT)
        .children(lines.map(line => div().h(ROW).flex_none().whitespace_nowrap().overflow_hidden()
          .when(blocked && line.includes("?"), el => el.text_color(YELLOW)).child(line || " "))));
    return asSessionCell(cell, session);
  }

  renderCell(boxes, ring, cx) {
    const session = ring.sessions[this.slot];
    this.preview.follow(session, cx);
    const frame = cellFrame(boxes, this.slot);
    const cell = session ? this.renderSession(session, frame) : this.renderEmpty(frame);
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

  renderMain(session, boxes) {
    const bar = h_flex().relative().size_full().items_center().gap(10).px(16).border_b(1).border_color(WHITE).text_color(WHITE)
      .child(tag("DETAIL A", 13, 18, 6));
    if (!session) return bar;
    const working = session.status === "working";
    if (working) this.periods.add(HATCH_MS);
    if (session.status === "blocked") this.periods.add(BLINK_MS);
    return bar
      .child(spaced(session.program.toUpperCase(), 12.5, 0.1).font_family(MONO_BOLD))
      .child(div().min_w(0).truncate().font_family(SANS).text_size(13).child(session.title))
      .child(h_flex().flex_1().min_w(0).items_center().gap(5).font_family(MONO).text_size(12).text_color(PALE)
        .when(Boolean(session.branch), el => el.child(tinted("branch", 12, 12, PALE)).child(div().min_w(0).truncate().child(session.branch))))
      .child(status(session, 11.5))
      .when(working, el => el.child(hatch("main", boxes ? boxes.centre.w : 600)));
  }

  renderSide() {
    const entry = (name, value, first) => v_flex().flex_1().min_w(0).h_full().justify_center().px(8)
      .when(!first, el => el.border_l(1).border_color(WHITE))
      .child(div().font_family(SANS).text_size(9).line_height("11px").text_color(PALE).child(h_flex().gap(0.9).children([...name].map(c => div().flex_none().child(c)))))
      .child(div().font_family(MONO).text_size(11).line_height("15px").text_color(WHITE).truncate().child(value));
    return h_flex().size_full().border_b(1).border_color(WHITE)
      .child(entry("DWG NO.", "HR-0482", true)).child(entry("DRAWN", "herdr")).child(entry("SHELL", "zsh · local")).child(entry("SHEET", "1 / 1"));
  }

  render(cx) {
    this.periods.clear();
    if (this.part === "side") return this.renderSide();
    const ring = ringState(this.sample, this.sampleStartedAt);
    if (this.part === "title") return this.renderTitle(ring.counts);
    const boxes = sheetBoxes();
    if (this.part === "main") return this.renderMain(ring.shown, boxes);
    const block = div().relative().size_full().overflow_hidden().bg(CLEAR).on_size_change((size) => this.measure(size));
    if (!boxes) return block;
    return block.child(this.part === "cell" ? this.renderCell(boxes, ring, cx) : this.sheetPiece(boxes, ring));
  }
}
