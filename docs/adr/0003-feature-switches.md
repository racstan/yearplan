# 0003: Feature switches

## Context

Yearplan is modular: users want to run only the parts they need. Hiding a feature half-way (a button gone, its command or background timer still there) is confusing and wastes work.

## Decision

- One pure registry, `src/features.ts`, lists every feature as an id with a name, an area and an optional parent (`view`, `view.day`, `journal.carryOver.copy`, `reminders.ntfy`, …). Every new feature adds its id there.
- Switches live in `settings.features`, all on by default. A child is on only while its parent is on (`isEnabled(settings, id)`).
- Off hides everything the feature owns (rail entry, view mode, command, ribbon icon, menu item, settings section) and stops its background work. Commands answer `false` in `checkCallback` so they leave the palette.
- Switches are applied live: `plugin.applyFeatures()` re-renders views, adds or removes ribbon icons and syncs reminder work after every change; no reload.
- One Features page in the settings lists every switch grouped by area, children indented and greyed out while their parent is off. A feature's own settings section shows only while it is on and has no second switch.
- Old flags migrate once, when no switch is saved yet: the reminder `enabled` flags, and Carry-over `'off'` (now the `journal.carryOver` switch; the mode setting keeps `show` | `copy`).

## Consequences

- A disabled feature costs nothing at runtime and the UI stays small.
- Every feature must be wired to its switch in each place it appears; the registry is the checklist.
- Open notes keep a rendered carry-over block until they are re-rendered.
