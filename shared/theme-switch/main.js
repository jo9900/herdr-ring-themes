// Quick switching between layouts ("themes"). Copied into each theme by scripts/build.py; edit
// shared/theme-switch, never the copies.
//
// As a popup (mod.open:theme-switch, e.g. bound to cmd-shift-t) it lists every layout by its title:
// click one, use up/down/enter, or press the digit beside it.
// As a layout block it draws a button that opens the popup. The block's props style the button:
// { bg, ink, border, font, radius } (all optional; unset ones follow the Herdr theme).

import { View, div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { layouts, appHome, readTextFile, run, shared, props, closeOverlay, theme, checking } from "herdr";

export default class ThemeSwitch extends View {
  init(_props, cx) {
    this.overlay = props()?.overlay ?? null;
    this.titles = {};
    if (checking()) return;
    this.loadTitles(cx);
    if (!this.overlay) return;
    this.at = Math.max(0, layouts().indexOf(shared("layout")));
    this.handle = cx.focus_handle();
    this.handle.focus();
    cx.timer.after(100, () => this.handle.focus());
  }

  // A layout's display name is the "title" at the root of its file.
  loadTitles(cx) {
    cx.spawn(async (cx) => {
      for (const name of layouts()) {
        const text = await readTextFile(`${appHome()}/layouts/${name}.json`).catch(() => null);
        try {
          this.titles[name] = JSON.parse(text ?? "{}").title ?? name;
        } catch {
          this.titles[name] = name;
        }
      }
      cx.notify();
    });
  }

  titleOf(name) {
    return this.titles[name] ?? name;
  }

  choose(name) {
    closeOverlay(this.overlay);
    if (name !== shared("layout")) run("layout.switch", { name });
  }

  renderButton() {
    const t = theme();
    const look = props() ?? {};
    return h_flex().size_full().items_center().justify_end()
      .child(div().id("theme-switch-button").flex_none().h(20).px(8).flex().items_center().rounded(look.radius ?? 3)
        .bg(look.bg ?? t.chrome).text_color(look.ink ?? t.muted).text_size(11.5)
        .when(Boolean(look.font), el => el.font_family(look.font))
        .when(Boolean(look.border), el => el.border(1).border_color(look.border))
        .cursor_pointer().hover(s => s.opacity(0.8))
        .tooltip("Switch theme")
        .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
        .on_click(() => run("mod.open", { name: "theme-switch" }))
        .child(`${this.titleOf(shared("layout") ?? "")} ▾`));
  }

  renderMenu() {
    const t = theme();
    const list = layouts();
    const current = shared("layout");
    this.at = Math.min(this.at, list.length - 1);
    return v_flex().id("theme-switch").track_focus(this.handle).size_full().p(12).gap(2).bg(t.popover).text_size(13)
      .on_key_down((e, cx) => {
        const key = e.key;
        if (key === "escape") return closeOverlay(this.overlay);
        if (key === "enter") return this.choose(list[this.at]);
        if (/^[1-9]$/.test(key) && Number(key) <= list.length) return this.choose(list[Number(key) - 1]);
        if (key === "down") this.at = (this.at + 1) % list.length;
        else if (key === "up") this.at = (this.at + list.length - 1) % list.length;
        else return;
        cx.stop_propagation();
        cx.notify();
      })
      .child(div().h(26).flex_none().px(8).flex().items_center().text_size(11.5).text_color(t.dim).child("Switch theme"))
      .children(list.map((name, i) => h_flex().id(`theme-${name}`).h(30).flex_none().px(8).gap(10).items_center().rounded(7)
        .when(i === this.at, el => el.bg(t.hover))
        .hover(s => s.bg(t.hover)).cursor_pointer()
        .on_click(() => this.choose(name))
        .child(div().w(14).flex_none().text_size(11).text_color(t.dim).child(i < 9 ? String(i + 1) : ""))
        .child(div().flex_1().truncate().text_color(t.foreground).when(name === current, el => el.font_semibold()).child(this.titleOf(name)))
        .when(name === current, el => el.child(div().flex_none().text_size(11).text_color(t.accent).child("current")))));
  }

  render() {
    return this.overlay ? this.renderMenu() : this.renderButton();
  }
}
