// Pure: the Journal's own settings shape and defaults. Empty string / null means "inherit".
import { PERIODS, type Period } from './period';

/** Which Carry-over mode the user prefers; on/off is the `journal.carryOver` switch. */
export type CarryOverMode = 'show' | 'copy';

/**
 * The Carry-over mode that applies: 'off' when the switch is off, 'copy' only when the copy switch is on and the
 * chosen mode is 'copy', else 'show'.
 */
export function effectiveCarryOver(mode: CarryOverMode, carryOverOn: boolean, copyOn: boolean): 'show' | 'copy' | 'off' {
	if (!carryOverOn) return 'off';
	return copyOn && mode === 'copy' ? 'copy' : 'show';
}

export interface OwnPeriodSetting {
	/** null: inherit from Periodic Notes, else on. */
	enabled: boolean | null;
	folder: string;
	format: string;
	template: string;
}

export interface JournalSettings {
	periods: Record<Period, OwnPeriodSetting>;
	carryOver: CarryOverMode;
	lookbackDays: number;
	/** Which period groups are open in the settings tab. */
	openSections: Record<Period, boolean>;
}

const emptyPeriod = (): OwnPeriodSetting => ({ enabled: null, folder: '', format: '', template: '' });

export function defaultJournalSettings(): JournalSettings {
	const periods = {} as Record<Period, OwnPeriodSetting>;
	const openSections = {} as Record<Period, boolean>;
	for (const p of PERIODS) {
		periods[p] = emptyPeriod();
		openSections[p] = p === 'day';
	}
	return { periods, carryOver: 'show', lookbackDays: 30, openSections };
}

/** Fills in anything missing from saved data (settings are merged one level deep by the plugin). */
export function normalizeJournalSettings(saved: Partial<JournalSettings> | null | undefined): JournalSettings {
	const d = defaultJournalSettings();
	if (!saved) return d;
	for (const p of PERIODS) {
		d.periods[p] = { ...d.periods[p], ...(saved.periods?.[p] ?? {}) };
		d.openSections[p] = saved.openSections?.[p] ?? d.openSections[p];
	}
	if (saved.carryOver === 'copy') d.carryOver = 'copy'; // 'off' (the old third mode) is the switch now; it reads as 'show'
	if (typeof saved.lookbackDays === 'number' && saved.lookbackDays >= 0) d.lookbackDays = Math.floor(saved.lookbackDays);
	return d;
}
