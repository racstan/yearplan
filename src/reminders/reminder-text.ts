// Pure helpers for the reminder service and settings tab: escalation steps as text, obsidian:// links, the fired list.
import type { ReminderMoment } from './schedule';

/** '1d, 1d, 12h, 90m' → minutes; null when any part is malformed or the list is empty. */
export function parseSteps(text: string): number[] | null {
	const parts = text.split(/[,;]/).map((p) => p.trim()).filter((p) => p !== '');
	if (parts.length === 0) return null;
	const out: number[] = [];
	for (const p of parts) {
		const m = /^(\d+)\s*([mhd])$/i.exec(p);
		if (!m || Number(m[1]) < 1) return null;
		out.push(Number(m[1]) * { m: 1, h: 60, d: 1440 }[m[2].toLowerCase() as 'm' | 'h' | 'd']);
	}
	return out;
}

export function formatSteps(steps: number[]): string {
	return steps.map((s) => (s % 1440 === 0 ? `${s / 1440}d` : s % 60 === 0 ? `${s / 60}h` : `${s}m`)).join(', ');
}

/** `obsidian://open?vault=…&file=…`, both encoded. */
export function obsidianLink(vault: string, path: string): string {
	return `obsidian://open?vault=${encodeURIComponent(vault)}&file=${encodeURIComponent(path)}`;
}

/** 'yearplan-' plus 16 base36 characters taken from `bytes` (at least 16). */
export function randomTopic(bytes: ArrayLike<number>): string {
	let out = 'yearplan-';
	for (let i = 0; i < 16; i++) out += (bytes[i] % 36).toString(36);
	return out;
}

/** What is stored in `fired`: the time plus the key, so a moment that moved fires again. */
export function firedId(m: Pick<ReminderMoment, 'key' | 'at'>): string {
	return `${m.at.getTime()}|${m.key}`;
}

/** Drops entries whose moment is more than `days` old. Unreadable entries are dropped too. */
export function pruneFired(fired: string[], now: Date, days = 2): string[] {
	const floor = now.getTime() - days * 86_400_000;
	return fired.filter((id) => {
		const at = Number(id.split('|')[0]);
		return Number.isFinite(at) && at >= floor;
	});
}
