# Reminders

`src/reminders/`. Turns open Tasks from `plugin.index` into Reminder moments and delivers them through the Delivery channels: an Obsidian notice, a desktop notification (desktop app only) and ntfy. Pure modules have no `obsidian` import and are tested in `tests/reminders-*.test.ts`.

## Switches

Each part has a feature switch in `settings.features` (`src/features.ts`): `reminders`, and under it `reminders.notice`, `reminders.desktop`, `reminders.ntfy`, `reminders.leadTime`, `reminders.escalation`, `reminders.digest`. A child is on only while `reminders` is on. Off hides the part everywhere and stops its work:

- `reminders` off: no bell button, reminder chip, reminder menu or Add reminder in the task details window; the settings show only the switch; both commands are hidden; the service neither delivers nor catches up, and the next sync cancels everything still queued on ntfy.
- A channel off: it delivers nothing; `reminders.ntfy` off also hides the ntfy settings and the sync command and cancels the queue.
- Lead time, escalation or digest off: the scheduler makes none of them (`ReminderParts`), its settings are hidden, and the digest command is hidden.

## Kinds of Reminder

- **Fixed** `[remind:: 2026-04-08 09:00]`: that moment, never moved (also not by quiet hours: the user chose it).
- **Relative** `[remind:: due-1d@09:00]`: an offset from the Due, Scheduled or Start date; moves with the date.
- **Default rules**: relative specs from settings applied to a Task that has a Due date and no `[remind::]` of its own.
- **Lead time**: from the Effort estimate and Due date: start `ceil(estimate / focus hours per day)` working days (plus a buffer) before the Due date, at the default reminder time.
- **Escalation**: an overdue open Task is reminded again at growing frequency (settings: the steps, e.g. 1d, 1d, 12h, …, and a cap per day).
- **Upcoming digest**: at the digest time (daily or weekly), a summary of Tasks due or scheduled in the next 1–4 weeks.

Quiet hours move every non-fixed moment that falls inside them to the end of the quiet window.

## ntfy facts (checked 2026-12-06 against ntfy's `docs/publish.md` and `docs/config.md` on main)

- Publish: `POST <server>/` with a JSON body (`topic`, `message`, `title`, `tags`, `priority` 1–5, `click` URL, `delay`, `sequence_id`) or `POST <server>/<topic>` with headers.
- Scheduled delivery: `delay` field / `X-Delay` header (aliases `Delay`, `X-At`, `At`, `X-In`, `In`). Accepts a Unix timestamp, an RFC 3339 time, a duration (`30m`) or natural language. yearplan always sends a **Unix timestamp**, so no timezone header is needed.
- Limits: minimum delay **10 seconds**, maximum **3 days** by default; the server option `message-delay-limit` changes the maximum. A self-hosted server may allow more, so the queue horizon is a setting (default 3 days, never sent beyond it). A moment less than 10 s away is sent without a delay.
- Scheduled messages stay in the server cache until delivered plus the cache duration (12 h by default); scheduling needs the server cache on.
- **Update** a scheduled message: publish again with the same `sequence_id`; the server deletes the original scheduled message and keeps the new one.
- **Cancel** a scheduled message: `DELETE <server>/<topic>/<sequence_id>` (or `GET <server>/<topic>/<sequence_id>/delete`). It is removed and never delivered; subscribers get a `message_delete` event. The same call on a message already delivered deletes the notification from the phone, so yearplan only cancels moments still in the future.
- Topic and sequence ID: `[-_A-Za-z0-9]`, up to 64 characters.
- Auth: `Authorization: Bearer tk_…` (access token). The token lives in plugin settings and is never logged or shown in notices.
- Rate limits (server defaults): a burst of 60 requests per visitor, then one more every 5 s. yearplan therefore syncs by difference: it keeps the queued set in plugin data and only publishes new or changed moments and cancels removed ones.
- Requests go through Obsidian's `requestUrl` (no CORS issue, works on mobile).

Checked live on 2026-12-06 against ntfy.sh with a throwaway topic (`NtfyClient` from `src/reminders/ntfy.ts`): a delayed message cancelled by DELETE was never delivered (subscribers got `message_delete`); a delayed message published again with the same sequence ID was delivered once, with the new content only; a wrong token gave 401 and the error did not contain it.

## Sync with ntfy

While Obsidian runs, every few minutes and on index changes (debounced), the service works out the moments in the next horizon (default 3 days) and compares them with what it queued before (stored in plugin data: sequence ID → moment and content hash):
new → publish with delay; changed content or time → publish again with the same sequence ID (replaces); gone (Task moved, completed, deleted) and still in the future → cancel. The sequence ID is the moment key: a hash of the Task identity (path + description), the Reminder kind and its index (`digest-YYYYMMDDHHmm` for the digest), so a line moving inside its note keeps its ID.

Since ntfy delivers queued moments itself, the in-Obsidian channels skip nothing: the notice and desktop notification fire locally; ntfy fires on the phone.

## Catch-up

The service stores the last time it ran. On start, moments between then and now that are no older than the catch-up window (setting, default 12 h) are delivered once, marked as missed; older ones are dropped.

## Files and state

Pure (tested): `reminder-settings.ts` (settings, defaults, normalising), `schedule.ts` (moments, quiet hours, digest, catch-up), `ntfy.ts` (client with injected transport), `ntfy-queue.ts` (queue diff), `reminder-text.ts` (escalation steps as text, `obsidian://` links, random topic, the fired list), `quick-reminders.ts`.

Obsidian-facing (thin): `reminder-service.ts` (30 s tick, catch-up, ntfy sync every 5 min and 10 s after index changes, notice and desktop delivery), `ntfy-http.ts` (`requestUrl` transport), `reminder-settings-tab.ts` (settings section), plus `openTaskDetails` in `src/views/task-details.ts` for notice clicks.

State: the plugin's `data.json` holds the settings and, under `reminderState`, `{ lastRun, ntfyQueue, ntfyTarget, fired }` in one object. `YearplanPlugin.saveSettings` writes `{ ...settings, reminderState }`, so saving settings never wipes the state. `fired` holds `<ms>|<key>` ids of moments delivered locally and is pruned after 2 days. A sync makes at most 30 ntfy calls (ntfy's default burst is 60) and saves the queue after each one, so a failure (429, offline) keeps what was done; the rest wait for the next sync. Turning ntfy off cancels everything queued that is still in the future. An ntfy error shows one notice an hour. `ntfyTarget` is the server and topic the queue was made on: when either changes, the next sync cancels what is still queued on the old one (best effort) and queues afresh on the new one. A cancel that gets 404 (already gone) counts as done.

Commands: "Send upcoming digest now" and "Sync reminders with ntfy now".
