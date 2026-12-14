#!/usr/bin/env python3
"""Builds every theme from its sources.

For each themes/<name>/theme.json this writes themes/<name>/layouts/<name>.json and copies the shared
modules (shared/ring.js, shared/theme-switch/) into the theme, so that each theme folder is complete
on its own.

    python3 scripts/build.py                 build all themes
    python3 scripts/build.py --install       also copy them into the Herdr app folder
    python3 scripts/build.py --install --sample NAME
                                             also install "<NAME>-sample", a copy of that layout that
                                             shows made-up sessions (for screenshots)
"""
import argparse
import json
import os
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
APP_HOME = Path(os.environ.get("HERDR_APP_HOME", Path.home() / ".config" / "herdr-app"))

# The seven session cells, clockwise from the top-left, and the direction of the main terminal from each.
TOP = [(0, "down"), (1, "down"), (2, "down")]
RIGHT = (3, "left")
BOTTOM = [(5, "up"), (4, "up")]     # left to right
LEFT = (6, "right")


def layout(theme, sample=False):
    name = theme["name"]
    gap = theme["gap"]
    # Space between the rows; a theme whose frames already sit below the block edge wants less of it.
    row_gap = theme.get("row_gap", gap)
    grab = {"width": 1, "color": "#00000000", "hover": theme["grab"], "active": theme["grab"]}

    def part(node_id, part_name, **extra):
        props = {"part": part_name, **({"sample": True} if sample else {})}
        return {"id": node_id, "type": "block", "content": {"mod": name, "props": props}, **extra}

    def cell(slot_toward, **extra):
        slot, toward = slot_toward
        props = {"slot": slot, "toward": toward, **({"sample": True} if sample else {})}
        return {"id": f"cell-{slot + 1}", "type": "block", "content": {"mod": name, "props": props}, **extra}

    third = {"size": {"weight": 1}}
    main = {
        "id": "main", "type": "block", "background": "border",
        "content": {"tab": "active", "pane": {
            "header": {"content": {"mod": "sheet-pane"}, "height": 32, "program_background": True},
            "background": "background", "border": {"width": 1, "color": "background"},
            "focus": {"width": 1, "color": "background"}, "focus_lone": False, "veil": 0.15, "gap": 1, "lone": True}},
    }
    centre = {"id": "centre", "type": "column", "resizable": False, "children": [part("main-bar", "main", size={"px": theme["main_bar"]}), main]}
    for key in ("border", "radius"):
        if theme["main"].get(key) is not None:
            centre[key] = theme["main"][key]
    side = {"id": "side-terminal", "type": "block", "content": {"terminal": "side"}}
    for key in ("border", "radius"):
        if theme["side"].get(key) is not None:
            side[key] = theme["side"][key]
    # A theme whose cells draw their top line below the block edge (to fit a label on it) can push the
    # two terminals' frames down by the same amount, so every frame in a row starts on the same line.
    top_inset = theme.get("frame_top_inset")

    def framed(node_id, node, **size):
        if not top_inset:
            return {**node, **size}
        spacer = {"id": f"{node_id}-spacer", "type": "row", "children": [], "size": {"px": top_inset}}
        return {"id": node_id, "type": "column", "resizable": False, "children": [spacer, node], **size}

    return {
        "id": "root", "title": theme["title"] + (" (sample)" if sample else ""), "type": "column",
        "gap": row_gap, "padding": [0, theme["padding"]], "divider": grab,
        "children": [
            {"id": "title-row", "type": "row", "size": {"px": theme["title_bar"]}, "resizable": False, "children": [
                part("title", "title", window_drag=True),
                {"id": "theme-button", "type": "block", "size": {"px": 230}, "window_drag": True,
                 "content": {"mod": "theme-switch", "props": theme["switch_button"]}}]},
            {"id": "top", "type": "row", "size": {"px": theme["top"]}, "min": 64, "gap": gap, "divider": grab,
             "children": [cell(c, **third) for c in TOP]},
            {"id": "middle", "type": "row", "gap": gap, "divider": grab, "children": [
                cell(LEFT, size={"px": theme["left"]}, min=150, max=480), framed("centre-frame", centre), cell(RIGHT, size={"px": theme["right"]}, min=160, max=600)]},
            {"id": "bottom", "type": "row", "size": {"px": theme["bottom"]}, "min": 80, "gap": gap, "divider": grab,
             "children": [cell(c, **third) for c in BOTTOM] + [framed("side-frame", side, **third)]},
            {"id": "bottom-pad", "type": "row", "children": [], "size": {"px": theme["padding"]}},
        ],
        "background": theme["background"], "theme": theme["herdr_theme"], "colors": theme["colors"],
        "terminal_padding": [6, 18], "titlebar": "none", "traffic_lights": [12, max(4, theme["title_bar"] // 2 - 7)],
    }


def page_layout(theme, sample=False):
    """The ring drawn on one sheet: nothing between blocks, so marks can run across them.

    Every block leaves the space around its frame to the theme's mod, whose "margin" parts (and cells) each
    draw their piece of the marks that surround the frames.
    """
    page = theme["page"]
    root = layout({**theme, "gap": 0, "padding": 0}, sample)
    name = theme["name"]

    def margin(node_id, px):
        props = {"part": "margin", "node": node_id, **({"sample": True} if sample else {})}
        return {"id": node_id, "type": "block", "size": {"px": px}, "content": {"mod": name, "props": props}}

    def surrounded(node, margins, **size):
        top, right, bottom, left = margins
        node_id = node["id"]
        size = size or {"size": node.pop("size", {"weight": 1})}
        return {"id": f"{node_id}-frame", "type": "column", "resizable": False, **size, "children": [
            margin(f"{node_id}-top", top),
            {"id": f"{node_id}-row", "type": "row", "resizable": False, "children": [
                margin(f"{node_id}-left", left), node, margin(f"{node_id}-right", right)]},
            margin(f"{node_id}-bottom", bottom)]}

    title, top, middle, bottom, _ = root["children"]
    left, centre, right = middle["children"]
    # The detail's caption already names the session; Herdr's own pane header shows on hover only.
    main = centre["children"][1]
    pane = main["content"]["pane"]
    pane["header"]["reveal"] = "hover"
    # Only split panes get a header and a frame: a single one already sits in the detail's frame.
    pane["lone"] = False
    # See-through terminals: nothing solid between them and the paper.
    if "terminal_opacity" in theme:
        root["terminal_opacity"] = theme["terminal_opacity"]
        del main["background"]
        for part in (pane, pane["border"], pane["focus"]):
            part["background" if part is pane else "color"] = "#00000000"
    title["children"][1]["size"] = {"px": page["switch_width"]}
    title["children"].append({"id": "title-end", "type": "row", "children": [], "size": {"px": 14}})
    middle["children"] = [left, surrounded(centre, page["main_margin"]), right]
    terminal = bottom["children"][2]
    frame = {"id": "side", "type": "column", "resizable": False, "border": terminal.pop("border"), "children": [
        {"id": "side-bar", "type": "block", "size": {"px": page["side_bar"]},
         "content": {"mod": name, "props": {"part": "side"}}},
        terminal]}
    del terminal["size"]
    bottom["children"][2] = surrounded(frame, page["side_margin"], size={"weight": 1})
    # A divider would take a pixel between blocks and break the marks that cross them.
    for node in (root, top, middle, bottom):
        del node["divider"]
    rulers = page["rulers"]
    sheet = {"id": "sheet", "type": "column", "children": [top, middle, bottom]}
    body = {"id": "body", "type": "row", "resizable": False, "children": [
        margin("ruler-left", rulers["side"]), sheet, margin("ruler-right", rulers["side"])]}
    return {**root, "resizable": False, "children": [title, body, margin("ruler-bottom", rulers["bottom"])]}


def layout_of(theme, sample=False):
    return page_layout(theme, sample) if "page" in theme else layout(theme, sample)


def write_json(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")


def build(theme_dir):
    theme = json.loads((theme_dir / "theme.json").read_text(encoding="utf-8"))
    name = theme["name"]
    write_json(theme_dir / "layouts" / f"{name}.json", layout_of(theme))
    shutil.copyfile(ROOT / "shared" / "ring.js", theme_dir / "mods" / name / "ring.js")
    switch = theme_dir / "mods" / "theme-switch"
    shutil.rmtree(switch, ignore_errors=True)
    shutil.copytree(ROOT / "shared" / "theme-switch", switch)
    return theme


def install(theme_dir, theme, sample):
    name = theme["name"]
    for mod in (name, "theme-switch"):
        target = APP_HOME / "mods" / mod
        staging = APP_HOME / "mods" / f".{mod}.new"
        shutil.rmtree(staging, ignore_errors=True)
        shutil.copytree(theme_dir / "mods" / mod, staging)
        shutil.rmtree(target, ignore_errors=True)
        staging.rename(target)
    shutil.copyfile(theme_dir / "layouts" / f"{name}.json", APP_HOME / "layouts" / f"{name}.json")
    if sample == name:
        write_json(APP_HOME / "layouts" / f"{name}-sample.json", layout_of(theme, sample=True))


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--install", action="store_true")
    parser.add_argument("--sample", metavar="NAME")
    parser.add_argument("--only", metavar="NAME", help="build one theme only")
    args = parser.parse_args()
    for theme_dir in sorted(p for p in (ROOT / "themes").iterdir() if (p / "theme.json").exists()):
        if args.only and theme_dir.name != args.only:
            continue
        theme = build(theme_dir)
        if args.install:
            install(theme_dir, theme, args.sample)
        print("built", theme["name"], "(installed)" if args.install else "")


if __name__ == "__main__":
    main()
