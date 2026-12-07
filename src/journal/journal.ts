// Thin Obsidian adapter: creates and opens Periodic notes, and registers their commands and ribbon icon.
import { Notice, TFile, type App, type Plugin } from 'obsidian';
import { m as moment } from './moment';
import { carryOverCopySection } from './carry-over';
import { resolvePeriodConfig, type ResolvedPeriodConfig } from './config';
import { dateFromPath, foldersOf, linkTarget, notePath } from './note-path';
import { parentDate, parentPeriods, nextPeriod, PERIODS, PERIOD_NAMES, previousPeriod, startOfPeriod, type Moment, type Period } from './period';
import { defaultTemplate, renderTemplate } from './template';
import { runTemplater } from './templater';
import { effectiveCarryOver, type JournalSettings } from './journal-settings';
import { isFeatureOn, type FeatureId, type Features } from '../features';
import type { TaskIndex } from '../index/task-index';

export interface OpenOptions {
	/** Create the note when it does not exist (default true). */
	create?: boolean;
	/** Open in a new tab instead of the active one (default false). */
	newLeaf?: boolean;
}

interface JournalHost extends Plugin {
	settings: { journal: JournalSettings; features: Features };
	index: TaskIndex;
}

const ISO = 'YYYY-MM-DD';

type Loose = { plugins?: { getPlugin?: (id: string) => { settings?: unknown } | null }; internalPlugins?: { getPluginById?: (id: string) => { instance?: { options?: unknown } } | undefined } };

export class Journal {
	constructor(
		private readonly app: App,
		private readonly plugin: JournalHost,
	) {}

	start(): void {
		const names: Record<Period, string> = { day: "today's daily note", week: "this week's Weekly note", month: "this month's Monthly note", quarter: "this quarter's Quarterly note", year: "this year's Yearly note" };
		for (const period of PERIODS) {
			this.plugin.addCommand({
				id: `open-${period}`,
				name: `Open ${names[period]}`,
				checkCallback: (checking) => {
					if (!this.featureOn(`journal.${period}`)) return false;
					if (!checking) void this.openPeriodicNote(period);
					return true;
				},
			});
		}
		this.plugin.addCommand({ id: 'open-previous', name: 'Open previous periodic note', checkCallback: (c) => this.navigate(c, 'prev') });
		this.plugin.addCommand({ id: 'open-next', name: 'Open next periodic note', checkCallback: (c) => this.navigate(c, 'next') });
		this.plugin.addCommand({ id: 'open-parent', name: 'Open parent periodic note', checkCallback: (c) => this.navigate(c, 'parent') });
	}

	/** A feature switch (a child is off while its parent is off). */
	featureOn(id: FeatureId): boolean {
		return isFeatureOn(this.plugin.settings.features, id);
	}

	/** Whether the topbar and commands may open the `period` note: the Journal and that period's switch are on. */
	periodOn(period: Period): boolean {
		return this.configs()[period].enabled;
	}

	/** Own settings, Periodic Notes and core Daily Notes, resolved; `enabled` also needs the period's feature switch. */
	configs(): Record<Period, ResolvedPeriodConfig> {
		const host = this.app as unknown as Loose;
		const pn = host.plugins?.getPlugin?.('periodic-notes')?.settings;
		const core = host.internalPlugins?.getPluginById?.('daily-notes')?.instance?.options;
		const out = resolvePeriodConfig(this.plugin.settings.journal.periods, pn, core);
		for (const p of PERIODS) out[p].enabled = out[p].enabled && this.featureOn(`journal.${p}`);
		return out;
	}

	/** The period and date a note's path stands for, if it is a Periodic note. */
	detect(path: string): { period: Period; date: Moment } | null {
		const configs = this.configs();
		for (const period of PERIODS) {
			const cfg = configs[period];
			if (!cfg.enabled) continue;
			const date = dateFromPath(moment, path, cfg);
			if (date) return { period, date };
		}
		return null;
	}

	/** 'YYYY-MM-DD' of a Daily note path, or null. */
	dailyDate(path: string): string | null {
		const cfg = this.configs().day;
		if (!cfg.enabled) return null;
		return dateFromPath(moment, path, cfg)?.format(ISO) ?? null;
	}

	pathFor(period: Period, date: Moment): string {
		return notePath(date, this.configs()[period]);
	}

	/** Opens the Periodic note, creating it from its template first if needed. */
	async openPeriodicNote(period: Period, date: Moment = moment(), opts: OpenOptions = {}): Promise<TFile | null> {
		const file = await this.ensureNote(period, date, opts.create !== false);
		if (!file) return null;
		await this.app.workspace.getLeaf(opts.newLeaf ?? false).openFile(file);
		return file;
	}

	/** The Periodic note for `date`, created from its template when missing (unless `create` is false); not opened. */
	async ensureNote(period: Period, date: Moment = moment(), create = true): Promise<TFile | null> {
		const cfg = this.configs()[period];
		if (!cfg.enabled) {
			new Notice(`The ${PERIOD_NAMES[period]} note is turned off in the settings.`);
			return null;
		}
		const path = notePath(date, cfg);
		const existing = this.app.vault.getAbstractFileByPath(path);
		if (existing instanceof TFile) return existing;
		if (!create) return null;
		return this.createNote(period, date, path);
	}

	private async createNote(period: Period, date: Moment, path: string): Promise<TFile> {
		for (const folder of foldersOf(path)) {
			if (!this.app.vault.getAbstractFileByPath(folder)) await this.app.vault.createFolder(folder);
		}
		const template = await this.readTemplate(this.configs()[period].templatePath);
		const start = startOfPeriod(date, period);
		let content = renderTemplate(template ?? defaultTemplate(period), {
			period,
			date: start,
			title: path.slice(path.lastIndexOf('/') + 1).replace(/\.md$/, ''),
			now: moment(),
			links: this.linksFor(period, start),
		});
		if (period === 'day' && this.carryOverMode() === 'copy' && start.isSame(moment(), 'day')) {
			const section = carryOverCopySection(this.plugin.index.store.all(), start.format(ISO), (p) => this.dailyDate(p));
			if (section) content = `${content.replace(/\s*$/, '')}\n\n${section}`;
		}
		const file = await this.app.vault.create(path, content);
		if (this.featureOn('journal.templater')) await runTemplater(this.app, file, content);
		return file;
	}

	/** 'copy' only while Carry-over and its Copy mode are on and the mode is 'copy'. */
	carryOverMode(): 'show' | 'copy' | 'off' {
		return effectiveCarryOver(this.plugin.settings.journal.carryOver, this.featureOn('journal.carryOver'), this.featureOn('journal.carryOver.copy'));
	}

	private async readTemplate(templatePath: string): Promise<string | null> {
		if (!templatePath) return null;
		const file = this.app.metadataCache.getFirstLinkpathDest(templatePath.replace(/\.md$/, ''), '');
		if (!file) {
			new Notice(`Template "${templatePath}" not found; using the built-in one.`);
			return null;
		}
		return this.app.vault.cachedRead(file);
	}

	/** Link targets for `{{up}}`, `{{prev}}`, `{{next}}` and `{{year}}` of the note for `date`. */
	private linksFor(period: Period, date: Moment): { up?: string; prev: string; next: string; year: string } {
		const configs = this.configs();
		const target = (p: Period, d: Moment) => linkTarget(d, configs[p]);
		const up = this.parentOf(period, date, configs);
		return {
			up: up ? target(up.period, up.date) : undefined,
			prev: target(period, previousPeriod(date, period)),
			next: target(period, nextPeriod(date, period)),
			year: target('year', date),
		};
	}

	/** The nearest enabled parent Periodic note (the Yearly note at the latest). */
	private parentOf(period: Period, date: Moment, configs = this.configs()): { period: Period; date: Moment } | null {
		const candidates = parentPeriods(period);
		const found = candidates.find((p) => configs[p].enabled) ?? (period === 'year' ? undefined : 'year');
		return found ? { period: found, date: parentDate(date, period) } : null;
	}

	private navigate(checking: boolean, dir: 'prev' | 'next' | 'parent'): boolean {
		if (!this.featureOn('journal')) return false;
		const active = this.app.workspace.getActiveFile();
		const here = active ? this.detect(active.path) : null;
		if (!here) return false;
		if (dir === 'parent' && !this.parentOf(here.period, here.date)) return false;
		if (checking) return true;
		if (dir === 'parent') {
			const up = this.parentOf(here.period, here.date);
			if (up) void this.openPeriodicNote(up.period, up.date);
		} else {
			const step = dir === 'prev' ? previousPeriod : nextPeriod;
			void this.openPeriodicNote(here.period, step(here.date, here.period));
		}
		return true;
	}
}
