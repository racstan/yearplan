// Pure: diff the moments we want queued on ntfy against what we queued before.
import { fnv1a36, type ReminderMoment } from './schedule';

export interface QueuedEntry {
	/** Moment time in ms. */
	at: number;
	hash: string;
}
/** Keyed by sequence ID (the moment key). */
export type QueueState = Record<string, QueuedEntry>;

export function contentHash(m: ReminderMoment): string {
	return fnv1a36(`${m.title}\n${m.body}\n${m.priority}`);
}

export function planSync(
	state: QueueState,
	wanted: ReminderMoment[],
	now: Date,
	horizonHours: number,
): { publish: ReminderMoment[]; cancel: string[]; next: QueueState } {
	const nowMs = now.getTime();
	const limit = nowMs + horizonHours * 3_600_000;
	const publish: ReminderMoment[] = [];
	const next: QueueState = {};
	for (const m of wanted) {
		const at = m.at.getTime();
		if (at <= nowMs || at > limit) continue;
		const entry: QueuedEntry = { at, hash: contentHash(m) };
		const old = state[m.key];
		if (!old || old.at !== entry.at || old.hash !== entry.hash) publish.push(m);
		next[m.key] = entry;
	}
	const cancel: string[] = [];
	for (const [id, e] of Object.entries(state)) {
		if (id in next) continue;
		if (e.at > nowMs) cancel.push(id);
	}
	return { publish, cancel, next };
}
