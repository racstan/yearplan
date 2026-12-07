// Pure: Saved filters, named query texts (see query.ts) kept in the settings. Written for Yearplan.

export interface SavedFilter {
	name: string;
	query: string;
}

/** Saved data with bad entries dropped (no name, duplicate name ignoring case); the query text is kept as typed. */
export function normalizeSavedFilters(saved: unknown): SavedFilter[] {
	if (!Array.isArray(saved)) return [];
	const out: SavedFilter[] = [];
	for (const raw of saved) {
		if (!raw || typeof raw !== 'object') continue;
		const r = raw as Record<string, unknown>;
		const name = typeof r.name === 'string' ? r.name.trim() : '';
		if (!name || out.some((f) => f.name.toLowerCase() === name.toLowerCase())) continue;
		out.push({ name, query: typeof r.query === 'string' ? r.query : '' });
	}
	return out;
}

/** The query text a Table view's filter box and sort stand for: `description includes <word>` per word, plus the sort. */
export function tableQueryText(filter: string, sort: string | null, dir: 'asc' | 'desc', showDone: boolean): string {
	const lines: string[] = [];
	if (!showDone) lines.push('not done');
	for (const w of filter.split(/\s+/).filter(Boolean)) lines.push(`description includes ${w}`);
	const keys: Record<string, string> = { task: 'description', priority: 'priority', scheduled: 'scheduled', due: 'due', start: 'start', note: 'path' };
	if (sort && keys[sort]) lines.push(`sort by ${keys[sort]}${dir === 'desc' ? ' reverse' : ''}`);
	return lines.join('\n');
}
