---
# Copied from C:\Programming\design-md designs/product/yearplan/DESIGN.md at commit 5032b9f (racstan/design-md). Edit it there, then copy it back.
# yearplan's look and feel (an Obsidian plugin). Layout and component ideas follow Task Genius's look
# (screenshots of its fluent layout, list and calendar views; look only, no code). Every colour is an Obsidian
# CSS variable so the plugin fits any theme: the hex values below are only Obsidian's default theme, given so
# the collection can preview and check contrast. In code, ALWAYS use the variable named in the comment. 2026-12-06.
version: alpha
name: yearplan
description: "A calm, list-first planner inside Obsidian: a collapsible left rail of periods and goals, a segmented mode switcher on top, airy rows with small tinted chips, and calendar grids drawn in hairlines. All colour comes from the active Obsidian theme; the accent marks today, the chosen mode and progress."
colors:
  light:
    background: "#FFFFFF"        # --background-primary            main panel
    rail: "#F6F6F6"              # --background-secondary          left rail, calendar off-month cells
    surface-2: "#FAFAFA"         # --background-primary-alt        header rows, weekend cells, capture box
    hover: "#EDEDED"             # --background-modifier-hover
    active: "#E3E3E3"            # --background-modifier-active-hover
    border: "#E0E0E0"            # --background-modifier-border    hairlines, grid lines
    border-focus: "#BDBDBD"      # --background-modifier-border-focus
    text: "#222222"              # --text-normal
    text-muted: "#5C5C5C"        # --text-muted                    meta, counts, weekday names
    text-faint: "#ABABAB"        # --text-faint                    done tasks, off-month day numbers
    accent: "#8A5CF5"            # --interactive-accent            today, chosen mode, progress fill, Add button
    on-accent: "#FFFFFF"         # --text-on-accent
    accent-soft: "#EEE8FE"       # --background-modifier-hover mixed with accent: color-mix(in srgb, var(--interactive-accent) 12%, transparent)
    link: "#8A5CF5"              # --text-accent
    danger: "#E93147"            # --text-error / --color-red      overdue chip, highest priority
    warning: "#EC7500"           # --color-orange                  high priority, due soon
    caution: "#E0AC00"           # --color-yellow                  medium priority
    success: "#08B94E"           # --text-success / --color-green  done, goal reached
    info: "#086DDD"              # --color-blue                    scheduled chip, time blocks
    goal: "#7852EE"              # --color-purple                  goal deadlines, goal chips
  dark:
    background: "#1E1E1E"        # --background-primary
    rail: "#262626"              # --background-secondary
    surface-2: "#242424"         # --background-primary-alt
    hover: "#363636"             # --background-modifier-hover
    active: "#3F3F3F"            # --background-modifier-active-hover
    border: "#363636"            # --background-modifier-border
    border-focus: "#4F4F4F"      # --background-modifier-border-focus
    text: "#DADADA"              # --text-normal
    text-muted: "#B3B3B3"        # --text-muted
    text-faint: "#666666"        # --text-faint
    accent: "#8A5CF5"            # --interactive-accent
    on-accent: "#FFFFFF"         # --text-on-accent
    accent-soft: "#2C2440"       # color-mix(in srgb, var(--interactive-accent) 14%, transparent)
    link: "#A68AF9"              # --text-accent
    danger: "#FB464C"            # --color-red
    warning: "#E9973F"           # --color-orange
    caution: "#E0DE71"           # --color-yellow
    success: "#44CF6E"           # --color-green
    info: "#53DFDD"              # --color-cyan (dark theme blue is too dim on blocks)
    goal: "#A882FF"              # --color-purple
  density:                       # Year mode heat cells: accent at rising strength, via color-mix with --interactive-accent
    d0: "transparent"
    d1: "color-mix(in srgb, #8A5CF5 15%, transparent)"
    d2: "color-mix(in srgb, #8A5CF5 35%, transparent)"
    d3: "color-mix(in srgb, #8A5CF5 60%, transparent)"
    d4: "#8A5CF5"
typography:
  family: "var(--font-interface)"   # Obsidian's interface font; never set a font of our own
  mono: "var(--font-monospace)"     # times on the Day timeline use tabular-nums instead
  sizes: { xs: "var(--font-ui-smaller)", s: "var(--font-ui-small)", m: "var(--font-ui-medium)", l: "var(--font-ui-large)" }   # about 12 / 13 / 15 / 20px
  weights: { body: 400, label: 600, title: 700 }
  period-title: { size: "var(--font-ui-large)", weight: 700, letterSpacing: -0.01em }   # "October 2026", "Q2 2026"
  section-label: { size: "var(--font-ui-smaller)", weight: 600, transform: uppercase, letterSpacing: 0.04em, color: text-muted }   # GOALS, PERIODS
spacing: { s1: "var(--size-4-1)", s2: "var(--size-4-2)", s3: "var(--size-4-3)", s4: "var(--size-4-4)", s6: "var(--size-4-6)", s8: "var(--size-4-8)" }   # 4 8 12 16 24 32px
rounded: { s: "var(--radius-s)", m: "var(--radius-m)", l: "var(--radius-l)", pill: 999px }   # 4 / 8 / 12px
borders:
  hairline: "1px solid var(--background-modifier-border)"
  today: "1.5px solid var(--interactive-accent) around the today cell"
shadow: { popover: "var(--shadow-s)" }   # only menus, the capture popover and dragged blocks; panels are flat
motion:
  ease: "ease-out, 120ms for hover and mode switches"
  drag: "a dragged time block lifts with --shadow-s and 0.9 opacity; snaps to 15 min"
  respects: prefers-reduced-motion
---

## Layout

One Obsidian view (an ItemView tab), split in two:

- **Left rail** (240px, `--background-secondary`, hairline right border). Collapsible with a chevron button in
  the top bar; the collapsed state is remembered (on phones the rail starts collapsed and opens as an
  overlay). Sections, each with an uppercase section label and its own collapse caret (remembered):
  1. **Quick capture** button at the top: full-width, `--interactive-accent` fill, "New task +".
  2. **Periods**: Year, Quarter, Month, Week, Day as nav rows (icon + label + count of open Tasks).
     Active row: `accent-soft` fill, `--text-normal`, 600 weight, `--radius-m`.
  3. **Goals**: the goal tree (below).
- **Main panel**: a top bar, then the mode's body.
  - **Top bar** (44px, hairline bottom border): rail toggle, Prev / Today / Next buttons, the period title
    ("October 2026"), then on the right a **segmented mode switcher** (Year · Quarter · Month · Week · Day):
    a `surface-2` track with `--radius-m`, the chosen segment raised in `--background-primary` with a hairline
    border (light) or `active` fill (dark). After it, an icon button "Open journal note" for the period shown.
  - **Body** scrolls; the top bar stays put.

## Modes

- **Year**: 12 month cards in a 4×3 grid (3×4 under 900px, 2×6 on phones). Each card: month name (label 600),
  a 7-column mini calendar of day cells shaded by Task density (`density.d0…d4`, by count of Tasks due or
  scheduled that day), today ringed in accent, and goal deadlines as a small `goal`-coloured dot under the day.
  Under the grid, a strip "Goal deadlines" lists each Goal with its date chip. Click a month → Month mode; click a
  day → Day mode.
- **Quarter**: three month columns side by side, each a list of Milestones (flag icon, `goal` colour) and the
  Tasks due that month grouped by week; a progress bar per Milestone.
- **Month**: classic calendar grid with hairline cells, weekday header row in `text-muted` small caps.
  Off-month cells use `rail` fill and `text-faint` numbers; weekend cells `surface-2`. Each cell shows up to 3
  Task pills, then "+N more". Today: day number in an accent circle (`on-accent` text) and the accent ring.
- **Week**: 7 columns (first day of week from the locale) with an all-day row of Task pills at the top and
  the day timeline below, shared with Day mode.
- **Day**: left, the **time-block timeline** (hour rows 48px tall, hour labels `text-muted` tabular-nums,
  half-hour hairlines dashed at 50%, a red `--color-red` "now" line with a dot). Right (or below on phones),
  an "Unscheduled" list of the day's Tasks to drag onto the timeline.

## Components

- **Task row** (lists, Quarter, Day's unscheduled list): checkbox (Obsidian's own `task-list-item-checkbox`),
  description in `--text-normal`, then a second line of chips. Rows 8px vertical padding, hairline separators,
  hover `hover` fill. Priority as a right-aligned glyph in its colour (highest/high `danger`, medium `caution`,
  low `info`). Done Tasks: `text-faint`, struck through.
- **Chip**: pill radius, `--font-ui-smaller`, 2px 8px padding, tinted fill = its colour at 14% (color-mix) with
  text in the full colour, a leading 12px icon. Kinds: Overdue (`danger`, bold), Due (`warning` if within 2 days,
  else `text-muted` on `surface-2`), Scheduled (`info`), Start (`text-muted`), Estimate (`text-muted`, clock icon),
  Goal (`goal`), tags (`surface-2` with `text-muted`).
- **Task pill** (calendar cells): one line, `--radius-s`, 2px 6px, fill = priority or `info` at 18%, a 3px left
  bar in the full colour, text `--text-normal` at `--font-ui-smaller`; done pills `text-faint` and struck.
- **Time block**: `--radius-m`, fill `info` at 18%, 3px left bar in `info`, title 600 + time range in
  `text-muted` tabular-nums; a 6px resize handle at the bottom edge (cursor `ns-resize`). Hover shows the handle
  bar; while dragging, `--shadow-s` and a ghost outline at the drop slot. Overlapping blocks share the width.
- **Goal tree**: Year Goals (target icon) → Milestones (flag icon) → Tasks (checkbox). 20px indent per level,
  a caret to fold each node (remembered). Each Goal and Milestone row shows a thin progress bar under it (4px,
  `--radius-s`, track `--background-modifier-border`, fill `--interactive-accent`; `success` at 100%) and a
  right-aligned "3/8" count in `text-muted`. Click opens the source line.
- **Quick capture**: a popover under the button (or a modal on phones): one line input, then a row of chips to
  set Due, Scheduled, Goal and Estimate, a live preview of the Markdown line in `--font-monospace` `text-muted`,
  and "Add" (accent) / "Cancel". Enter adds, Esc closes; the input stays focused for the next Task.
- **Buttons**: Obsidian's own `button` and `mod-cta` classes; icon buttons are `clickable-icon`.
- **Empty states**: centred `text-muted` line with a faint 32px icon, e.g. "Nothing planned for this day" and a
  "New task" text button.

## Interaction

- Keyboard: ←/→ previous/next period, T today, 1–5 switch mode, N quick capture.
- Every sidebar and section folds, and remembers its state across restarts.
- Clicking a Task anywhere opens its note at the line; ticking the checkbox completes it in the Markdown.
- Never colour alone: overdue chips say "Overdue", density cells have a tooltip with the count.

## Voice

Short labels in the GLOSSARY's words: Goal, Milestone, Task, Due, Scheduled, Time block. Dates as "Mon 12 Oct",
times 24h "09:30–10:15", estimates "1h 30m".
