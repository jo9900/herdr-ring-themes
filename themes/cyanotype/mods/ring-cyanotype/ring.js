// Shared by every ring theme: which session sits in which cell, what a cell needs to know about
// its session, the terminal preview, and sample sessions for previewing a theme.
// This file is copied into each mod by scripts/build.py. Edit shared/ring.js, never the copies.
//
// A session is a tab. The ring has SLOT_COUNT cells, numbered clockwise from the top-left. A tab keeps
// its cell until it closes; a tab created from an empty cell goes into that cell. The assignment lives
// in shared state, so every ring theme shows the same session in the same cell.

import { spaces, machines, panes, agents, run, hc, home, openOverlay, settings, shared, setShared, window, checking } from "herdr";

export const SLOT_COUNT = 7;
const SLOTS_KEY = "ring.slots";
const PENDING_KEY = "ring.pendingSlot";
const PENDING_MS = 8000;
const PREVIEW_MS = 2500;
const MINUTE_MS = 60000;
const DEPART_MS = 60;
const RULE = /^\s*─{20,}/;

const SAMPLES = [
  { program: "claude", title: "refactor payment webhook", status: "working", ago: 12, branch: "feat/webhook-retry",
    text: "● Edit src/payments/webhook.ts\n  ⎿ updated 3 signature checks\n● Bash pnpm test webhook\n  ⎿ 18 passed, 2 running…" },
  { program: "codex", title: "review #482", status: "blocked", ago: 3, branch: "main",
    text: "Proposed patch: api/rate_limit.go\n  +41 −7 across 2 files\nAllow command?  go test ./api/...\n› Yes   No   Always" },
  { program: "zsh", title: "~/work/shop-api", status: null, ago: 0, branch: "main",
    text: "$ git status -sb\n## feat/webhook-retry...origin\n M src/payments/webhook.ts\n$ " },
  { program: "pi", title: "add unit tests", status: "done", ago: 0, branch: "tests",
    text: "wrote tests/cart.spec.ts\nwrote tests/coupon.spec.ts\nall 46 tests green\n✓ finished in 4m 12s" },
  { program: "nvim", title: "README.md", status: null, ago: 0, branch: "docs",
    text: "## Deploy\n1. pnpm build\n2. fly deploy --ha=false\n-- INSERT --" },
  { program: "claude", title: "migrate orders table", status: "working", ago: 4, branch: "feat/orders-v2",
    text: "● Write migrations/0042_orders_v2.sql\n  ⎿ 3 tables, 2 indexes\n● Bash pnpm db:migrate --dry-run\n  ⎿ applying 0042…" },
];

const clean = (s) => (s ?? "").replace(/^[^\p{L}\p{N}\p{Ps}\p{Pi}]+/u, "").replace(/^\[ [!.] \] /, "").trim();

// A tab nobody named follows its agent's live title; a name the person gave stays.
// (Adapted from Herdr's own tabs mod, Apache-2.0.)
function tabLabel(tab, lead) {
  const programName = lead?.program?.name;
  const base = tab.named ? tab.name : programName ?? "terminal";
  if (!lead?.program?.agent) return base;
  const live = clean(lead.title);
  const isPath = /^[~/]|^[A-Za-z]:\\/.test((lead.title ?? "").replace(/^[^\p{L}\p{N}~/]+/u, ""));
  const telling = live && live !== lead.terminal && live !== programName && !isPath && !live.includes("@") && live.toLowerCase() !== lead.program.key;
  return (tab.name === programName || !tab.named) && telling ? live : base;
}

function shortFolder(cwd) {
  if (!cwd) return "";
  const h = home();
  if (cwd === h) return "~";
  return cwd.startsWith(h + "/") ? "~" + cwd.slice(h.length) : cwd;
}

// Whether the tab list a tab id belongs to has loaded: this computer's once it has any space,
// another machine's (ids carry a "machine/" prefix) once its layout is ready.
function tabListLoaded(id, allSpaces) {
  if (!id.includes("/")) return allSpaces.some(space => space.machine === null);
  const machine = id.split("/")[0];
  return machines().some(m => m.name === machine && m.layout === "ready");
}

// Which tab each cell shows. A closed tab frees its cell, but only once its tab list has loaded, so
// cells survive a restart. A new tab goes to the empty cell that was just clicked, if any, else to
// the first free cell.
function assignSlots(tabIds, allSpaces) {
  const saved = shared(SLOTS_KEY);
  const current = Array.from({ length: SLOT_COUNT }, (_, i) => (Array.isArray(saved) ? saved[i] ?? null : null));
  const live = new Set(tabIds);
  const next = current.map(id => (id !== null && !live.has(id) && tabListLoaded(id, allSpaces) ? null : id));
  const pending = shared(PENDING_KEY);
  const fresh = Boolean(pending) && Date.now() - pending.at < PENDING_MS;
  let wanted = fresh ? pending.slot : null;
  for (const id of tabIds) {
    if (next.includes(id)) continue;
    const target = wanted !== null && next[wanted] === null ? wanted : next.indexOf(null);
    if (target < 0) break;
    if (target === wanted) wanted = null;
    next[target] = id;
  }
  if (pending && (!fresh || wanted === null)) setShared(PENDING_KEY, null);
  if (!Array.isArray(saved) || next.some((id, i) => id !== current[i])) setShared(SLOTS_KEY, next);
  return next;
}

function describe(space, tab, slot, allPanes, allAgents) {
  const lead = allPanes.find(p => p.tab === tab.id && p.program?.agent) ?? allPanes.find(p => p.tab === tab.id && p.terminal);
  const program = lead?.program;
  const status = tab.status === "idle" ? null : tab.status;
  const agentSince = allAgents.find(a => a.tab === tab.id && a.status === tab.status)?.since ?? null;
  const label = tabLabel(tab, lead);
  const sameAsProgram = label.toLowerCase() === (program?.name ?? "").toLowerCase();
  return {
    slot,
    tabId: tab.id,
    spaceId: space.id,
    spaceActive: space.active,
    selected: space.active && tab.active,
    program: (program?.name ?? "terminal").toLowerCase(),
    title: sameAsProgram ? shortFolder(lead?.cwd) || label : label,
    status,
    since: status === "working" ? tab.working_since ?? agentSince : status === "blocked" ? agentSince : null,
    terminal: lead?.terminal ?? null,
    branch: lead?.branch ?? "",
    sampleText: null,
  };
}

function sampleSession(slot, startedAt) {
  const sample = SAMPLES[slot];
  if (!sample) return null;
  return {
    slot,
    tabId: null,
    spaceId: null,
    spaceActive: true,
    selected: slot === 0,
    program: sample.program,
    title: sample.title,
    status: sample.status,
    since: sample.ago ? startedAt - sample.ago * MINUTE_MS : null,
    terminal: null,
    branch: sample.branch,
    sampleText: sample.text,
  };
}

function tally(sessions) {
  const count = (status) => sessions.filter(s => s && s.status === status).length;
  return { total: sessions.filter(Boolean).length, working: count("working"), blocked: count("blocked"), done: count("done") };
}

// The ring as it is now: `sessions[slot]` is the session in that cell or null, `shown` is the session
// in the main terminal (its slot is -1 if it has no cell), `counts` tallies sessions by status.
// With `sample` set, returns made-up sessions instead, for previews and screenshots.
export function ringState(sample, sampleStartedAt) {
  if (sample) {
    const sessions = Array.from({ length: SLOT_COUNT }, (_, slot) => sampleSession(slot, sampleStartedAt));
    return { sessions, shown: sessions[0], counts: tally(sessions) };
  }
  const allSpaces = spaces();
  const tabs = allSpaces.flatMap(space => space.tabs.map(tab => ({ space, tab })));
  const slots = assignSlots(tabs.map(e => e.tab.id), allSpaces);
  const allPanes = panes();
  const allAgents = agents();
  const sessionOf = (entry) => describe(entry.space, entry.tab, slots.indexOf(entry.tab.id), allPanes, allAgents);
  const sessions = slots.map(id => {
    const entry = tabs.find(e => e.tab.id === id);
    return entry ? sessionOf(entry) : null;
  });
  const shownEntry = tabs.find(e => e.space.active && e.tab.active);
  return { sessions, shown: shownEntry ? sessionOf(shownEntry) : null, counts: tally(tabs.map(sessionOf)) };
}

// Shows a session in the main terminal.
export function selectSession(session) {
  if (!session.tabId) return;
  if (!session.spaceActive) run("space.select", { id: session.spaceId });
  run("tab.select", { id: session.tabId });
}

// Opens Herdr's tab menu (rename, close, …) for a session at the pointer.
export function openSessionMenu(session) {
  if (!session.tabId) return;
  openOverlay({ mod: "menu", kind: "popup", width: 200, props: { tab: "tab", target: { id: session.tabId, space: session.spaceId } } });
}

// Starts a session that will land in the given cell.
export function startSessionIn(slot) {
  setShared(PENDING_KEY, { slot, at: Date.now() });
  run("tab.new");
}

// "12m", "1h05m", or "" when the start is unknown.
export function elapsed(since) {
  if (!since) return "";
  const total = Math.max(0, Math.floor((Date.now() - since) / MINUTE_MS));
  return total >= 60 ? `${Math.floor(total / 60)}h${String(total % 60).padStart(2, "0")}m` : `${total}m`;
}

// The last lines of one session's terminal, re-read every few seconds while the window is visible.
export class Preview {
  constructor() {
    this.terminal = null;
    this.text = "";
    this.loaded = false;
  }

  // Call once from init().
  start(cx) {
    if (checking()) return;
    cx.timer.every(PREVIEW_MS, (cx) => this.refresh(cx));
  }

  // Call on every render with the session the cell shows (or null).
  follow(session, cx) {
    if (session?.sampleText) {
      this.terminal = null;
      this.text = session.sampleText;
      return;
    }
    const terminal = session?.terminal ?? null;
    if (terminal === this.terminal) return;
    this.terminal = terminal;
    this.text = "";
    this.loaded = false;
    if (terminal && !checking()) this.refresh(cx);
  }

  refresh(cx) {
    const terminal = this.terminal;
    // A window the system isn't presenting keeps what it has; a cell that never loaded still reads once.
    if (!terminal || (this.loaded && window()?.visible === false)) return;
    cx.spawn(async (cx) => {
      let text = "";
      try {
        text = (await hc(["read", terminal])).stdout ?? "";
      } catch {
        return;
      }
      if (terminal !== this.terminal) return;
      this.loaded = true;
      if (text === this.text) return;
      this.text = text;
      cx.notify();
    });
  }

  // The last `count` lines.
  lines(count) {
    return count > 0 ? this.text.replace(/\s+$/, "").split("\n").slice(-count) : [];
  }

  // The last `count` lines of what the program wrote: no blank lines, and without an agent's input box
  // (a prompt between two rules) and the status lines under it.
  outputLines(count) {
    if (count <= 0) return [];
    const all = this.text.split("\n");
    const rules = all.flatMap((line, i) => (RULE.test(line) ? [i] : []));
    const [top, bottom] = rules.slice(-2);
    const hasInputBox = bottom !== undefined && /^\s*[❯>]/.test(all[top + 1] ?? "");
    return (hasInputBox ? all.slice(0, top) : all).filter(line => line.trim()).slice(-count);
  }
}

// Re-renders the view once a minute so elapsed times stay current. Call once from init().
export function keepTimeCurrent(cx) {
  if (checking()) return;
  cx.timer.every(MINUTE_MS / 2, (cx) => { if (window()?.visible !== false) cx.notify(); });
}

// One-way motion. Herdr's loops only swing back and forth, so a ride in one direction is a transition
// restarted by a slow timer: every `periodMs` the view gets a new `trip` number with `departed`
// false (draw a fresh element at its start), and a moment later `departed` true (move its target to
// the end). Only ticks while `view.running` is true. Call once from init().
export function runTrips(view, cx, periodMs) {
  view.trip = 0;
  view.departed = false;
  view.running = false;
  if (checking()) return;
  cx.timer.every(periodMs, (cx) => {
    if (!view.running || window()?.visible === false) return;
    view.trip += 1;
    view.departed = false;
    cx.notify();
    cx.timer.after(DEPART_MS, (cx) => {
      view.departed = true;
      cx.notify();
    });
  });
}

// An on_size_change handler that keeps the view's `width` and `height` in layout px.
export function trackSize(view) {
  return (size, cx) => {
    const zoom = settings().zoom ?? 1;
    const width = size.width / zoom;
    const height = size.height / zoom;
    if (Math.abs(width - (view.width ?? 0)) < 1 && Math.abs(height - (view.height ?? 0)) < 1) return;
    view.width = width;
    view.height = height;
    cx.notify();
  };
}

// Makes an element behave like a session cell: click shows the session, right-click opens its menu.
export function asSessionCell(element, session) {
  return element.cursor_pointer()
    .on_click(() => selectSession(session))
    .on_mouse_down("right", (_e, cx) => {
      cx.stop_propagation();
      openSessionMenu(session);
    });
}

// Makes an element behave like an empty cell: click starts a session there.
export function asEmptyCell(element, slot, sample) {
  return element.cursor_pointer().on_click(() => { if (!sample) startSessionIn(slot); });
}
