// Pure: which folder, format and template each Periodic note uses, and whether it is enabled.
// Precedence per field: the own yearplan setting, else Periodic Notes, else core Daily Notes (day only), else default.
import type { OwnPeriodSetting } from './journal-settings';
import { DEFAULT_FORMATS, PERIODS, type Period } from './period';

export interface ResolvedPeriodConfig {
	enabled: boolean;
	folder: string;
	format: string;
	/** '' when no template is set (the built-in default is used). */
	templatePath: string;
}

const PN_KEYS: Record<Period, string> = { day: 'daily', week: 'weekly', month: 'monthly', quarter: 'quarterly', year: 'yearly' };

export interface Inherited {
	enabled?: boolean;
	folder?: string;
	format?: string;
	template?: string;
}

const str = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() !== '' ? v.trim() : undefined);
const rec = (v: unknown): Record<string, unknown> | undefined => (v && typeof v === 'object' ? (v as Record<string, unknown>) : undefined);

/** Reads the Periodic Notes plugin's settings, current nested shape or the older flat one (`weeklyNoteFormat`…). */
export function fromPeriodicNotes(settings: unknown, period: Period): Inherited | undefined {
	const s = rec(settings);
	if (!s) return undefined;
	const key = PN_KEYS[period];
	const nested = rec(s[key]);
	if (nested) {
		return {
			enabled: typeof nested.enabled === 'boolean' ? nested.enabled : undefined,
			folder: str(nested.folder),
			format: str(nested.format),
			template: str(nested.template),
		};
	}
	const folder = str(s[`${key}NoteFolder`]);
	const format = str(s[`${key}NoteFormat`]);
	const template = str(s[`${key}NoteTemplate`]);
	if (folder === undefined && format === undefined && template === undefined) return undefined;
	return { folder, format, template };
}

/** Reads core Daily Notes' options (`folder`, `format`, `template`). */
export function fromCoreDailyNotes(options: unknown): Inherited | undefined {
	const o = rec(options);
	if (!o) return undefined;
	return { folder: str(o.folder), format: str(o.format), template: str(o.template) };
}

/** What the other plugins say for `period` (used as the placeholder in settings too). */
export function inheritedFor(period: Period, periodicNotes: unknown, core: unknown): Inherited {
	const pn = fromPeriodicNotes(periodicNotes, period);
	const cd = period === 'day' ? fromCoreDailyNotes(core) : undefined;
	return {
		enabled: pn?.enabled,
		folder: pn?.folder ?? cd?.folder,
		format: pn?.format ?? cd?.format,
		template: pn?.template ?? cd?.template,
	};
}

export function resolvePeriodConfig(
	own: Record<Period, OwnPeriodSetting>,
	periodicNotes: unknown,
	core: unknown,
): Record<Period, ResolvedPeriodConfig> {
	const out = {} as Record<Period, ResolvedPeriodConfig>;
	for (const p of PERIODS) {
		const o = own[p];
		const inh = inheritedFor(p, periodicNotes, core);
		out[p] = {
			enabled: p === 'year' ? true : (o.enabled ?? inh.enabled ?? true),
			folder: str(o.folder) ?? inh.folder ?? '',
			format: str(o.format) ?? inh.format ?? DEFAULT_FORMATS[p],
			templatePath: str(o.template) ?? inh.template ?? '',
		};
	}
	return out;
}
