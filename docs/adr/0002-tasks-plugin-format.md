# Tasks live as Tasks-plugin-format Markdown lines

Every Task is a Markdown checkbox line written in the Tasks plugin's format (emoji signifiers such as `📅 2026-03-01`, or its Dataview `[due:: 2026-03-01]` variant), so existing vaults work at once and the Tasks plugin can sit alongside yearplan. yearplan does not require the Tasks plugin: it carries its own port of the parser and serializer. Fields Tasks has no signifier for (Reminders, Effort estimate, Goal link) use Dataview-style inline fields (`[remind:: …]`, `[estimate:: 3h]`, `[goal:: …]`), which Tasks leaves untouched. There is no separate task database: the vault is the source of truth and yearplan's index is rebuilt from it.

## Considered Options

- Our own format with durable ids (Operon's approach): stronger identity, but breaks every existing Tasks vault and Operon's code is GPL.
- Requiring the Tasks plugin: less code, but ties yearplan to another plugin's release cycle and private APIs.
