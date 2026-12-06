// Adapted from obsidian-tasks (https://github.com/obsidian-tasks-group/obsidian-tasks), MIT License.
// Copyright (c) 2021 Clare Macrae, Ilyas Landikov and Martin Schenck

export interface Recurrence {
	/** The rule text after the signifier, e.g. 'every week on Monday' (without 'when done'). */
	rule: string;
	/** True for '… when done': the next date counts from the completion date, not the old date. */
	whenDone: boolean;
}

export function recurrenceToText(r: Recurrence): string {
	return r.whenDone ? `${r.rule} when done` : r.rule;
}

export function parseRecurrenceText(text: string): Recurrence | null {
	const m = /^([a-zA-Z0-9, !]+?)( when done)?$/i.exec(text.trim());
	if (!m) return null;
	const rule = m[1].trim();
	return rule ? { rule, whenDone: m[2] !== undefined } : null;
}
