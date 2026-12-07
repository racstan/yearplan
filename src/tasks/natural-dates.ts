// Pure: finds date phrases ("tomorrow", "next fri", "on 12 jan", "due friday", "in 3 days") in a line of text using
// chrono-node (MIT, https://github.com/wanasit/chrono). Dates only: times are ignored. No `obsidian` import.
import * as chrono from 'chrono-node';
import { formatIsoDate } from './dates';

export interface NaturalDates {
	/** The text with the date phrases (and a leading "due"/"by"/"on") taken out, whitespace tidied. */
	text: string;
	scheduled?: string;
	due?: string;
}

const LEAD = /(?:\b(due|by)(?:\s+on)?|\bon)\s+$/i;
const TIME_ONLY = /^(?:at\s+)?\d{1,2}(?::\d{2})?\s*(?:am|pm)?$/i;

/**
 * A phrase preceded by "due" or "by" sets Due; any other sets Scheduled. The first phrase of each kind wins; further
 * ones stay in the text. `refDate` is "now" for relative phrases ("tomorrow"); a bare weekday means its next one.
 */
export function parseNaturalDates(text: string, refDate: Date): NaturalDates {
	const found = chrono.parse(text, refDate, { forwardDate: true });
	const cuts: [number, number][] = [];
	const out: NaturalDates = { text };
	for (const r of found) {
		const s = r.start;
		const dated = s.isCertain('day') || s.isCertain('month') || s.isCertain('weekday') || s.isCertain('year');
		if (!dated && TIME_ONLY.test(r.text.trim())) continue;
		const lead = LEAD.exec(text.slice(0, r.index));
		const kind = lead && lead[1] ? 'due' : 'scheduled';
		if (out[kind] !== undefined) continue;
		const d = s.date();
		out[kind] = formatIsoDate(new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())));
		cuts.push([lead ? lead.index : r.index, r.index + r.text.length]);
	}
	let rest = text;
	for (const [from, to] of cuts.sort((a, b) => b[0] - a[0])) rest = rest.slice(0, from) + ' ' + rest.slice(to);
	out.text = rest.replace(/\s{2,}/g, ' ').trim();
	return out;
}
