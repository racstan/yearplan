# Plan with AI

Feature switches: `ai` (Plan with AI) and one per Backend: `ai.claudian`, `ai.ohMyClaudian`, `ai.copilot`, all in the AI settings tab. The command, the rail button and the window show only while `ai` is on and at least one switched-on Backend plugin is installed and enabled (Claudian and Oh My Claudian only on desktop, `Platform.isDesktopApp`). Yearplan never calls an AI provider and holds no keys.

## Files (`src/ai/`)

- `backend-core.ts` (pure): Backend ids and info, reply text from a chat message, Claudian's error lines and model list.
- `backends.ts`: drives the Backend plugins through their internals (duck-typed, from AI Scheduler): `isBackendInstalled`, `backendModels`, `sendToBackend` (sends one at a time; 10 minute limit; abortable).
- `prompt.ts` (pure): `buildPrompt(request, tasks, today, max)` lists open Tasks nearest date first as `[t1] <line> (in path)` and the reply format.
- `change-set.ts` (pure): `parseChangeSet(reply, refs)` reads the ```json `{ summary, changes }` into checked changes (create, update, complete, delete, move, journal); bad ones go to `errors`, and a Task is changed at most once per set. `previewChange` gives before/after lines; `changeEdits` + `applyNoteEdits` turn approved changes into note text (replacements bottom-up, each guarded by the line as read; appends last).
- `ai-settings.ts` (pure): `settings.ai` (backend, Claudian model `profile:…` or '' = first chat tab, max Tasks), `availableBackends`, `pickBackend`.
- `ai-service.ts`: `AiPlanner` (available Backends, `propose`, `apply`: new Tasks go to the named note or the Daily note of their date; journal entries to the Periodic note; missing notes are created).
- `plan-modal.ts`: one window: request → waiting (Cancel) → Approval list with a checkbox per change → Apply writes only the checked ones. Closing writes nothing.
- `ai-settings-tab.ts`: the AI settings tab.

## Testing without a Backend

Put a fake Copilot on `app.plugins.plugins.copilot` with `chatManager.sendMessage/getLLMMessage` and `chainOwner.getCurrentChainManager().runChain(msg, abort, onStream, onDone)` calling `onDone({ content })`, then `plugin.refreshViews()`.
