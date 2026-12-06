// Dates are plain 'YYYY-MM-DD' strings; arithmetic is done in UTC so it never depends on the local time zone.

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAY_MS = 86_400_000;

/** Parses 'YYYY-MM-DD' to a UTC-midnight Date, or null when it is not a real calendar date. */
export function parseIsoDate(iso: string): Date | null {
	const m = ISO_DATE.exec(iso);
	if (!m) return null;
	const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
	const date = new Date(Date.UTC(y, mo - 1, d));
	if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return null;
	return date;
}

export function isValidIsoDate(iso: string): boolean {
	return parseIsoDate(iso) !== null;
}

export function formatIsoDate(date: Date): string {
	const y = String(date.getUTCFullYear()).padStart(4, '0');
	const m = String(date.getUTCMonth() + 1).padStart(2, '0');
	const d = String(date.getUTCDate()).padStart(2, '0');
	return `${y}-${m}-${d}`;
}

export function addDays(iso: string, days: number): string {
	const date = parseIsoDate(iso);
	if (!date) throw new Error(`Invalid date: ${iso}`);
	return formatIsoDate(new Date(date.getTime() + days * DAY_MS));
}

/** Whole days from `a` to `b` (positive when b is later). */
export function diffDays(a: string, b: string): number {
	const da = parseIsoDate(a);
	const db = parseIsoDate(b);
	if (!da || !db) throw new Error(`Invalid date: ${a} or ${b}`);
	return Math.round((db.getTime() - da.getTime()) / DAY_MS);
}
