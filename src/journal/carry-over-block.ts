// Thin Obsidian adapter: the `yearplan-carryover` code block, listing earlier unfinished Tasks in today's Daily note.
import { MarkdownRenderChild, Notice, TFile, type App, type Plugin } from 'obsidian';
import { m as moment } from './moment';
import { completeTask } from '../tasks/recurrence';
import type { Task } from '../tasks/task';
import { carryOverTasks, groupByNote } from './carry-over';
import type { Journal } from './journal';
import type { TaskIndex } from '../index/task-index';
import type { JournalSettings } from './journal-settings';
import type { Features } from '../features';

interface Host extends Plugin {
	settings: { journal: JournalSettings; features: Features };
	index: TaskIndex;
	journal: Journal;
}

export const CARRY_OVER_BLOCK = 'yearplan-carryover';

export function registerCarryOverBlock(plugin: Host): void {
	plugin.registerMarkdownCodeBlockProcessor(CARRY_OVER_BLOCK, (_source, el, ctx) => {
		ctx.addChild(new CarryOverBlock(plugin.app, plugin, el, ctx.sourcePath));
	});
}

class CarryOverBlock extends MarkdownRenderChild {
	private stop: (() => void) | null = null;
	private timer: number | null = null;

	constructor(
		private readonly app: App,
		private readonly plugin: Host,
		private readonly host: HTMLElement,
		private readonly sourcePath: string,
	) {
		super(host);
	}

	onload(): void {
		this.render();
		this.stop = this.plugin.index.onChange(() => {
			if (this.timer !== null) window.clearTimeout(this.timer);
			this.timer = window.setTimeout(() => this.render(), 150);
		});
	}

	onunload(): void {
		this.stop?.();
		if (this.timer !== null) window.clearTimeout(this.timer);
	}

	private render(): void {
		const el = this.host;
		el.empty();
		el.addClass('yearplan-carryover');
		const today = moment().format('YYYY-MM-DD');
		const mode = this.plugin.journal.carryOverMode();
		if (mode === 'off') return;
		const noteDate = this.plugin.journal.dailyDate(this.sourcePath);
		if (mode !== 'show' || noteDate !== today) {
			if (mode === 'show') el.createDiv({ cls: 'yearplan-carryover-muted', text: "Carry-over is shown in today's Daily note only." });
			return;
		}
		const tasks = carryOverTasks(this.plugin.index.store.all(), today, {
			dailyDate: (p) => this.plugin.journal.dailyDate(p),
			lookbackDays: this.plugin.settings.journal.lookbackDays,
		});
		if (tasks.length === 0) {
			el.createDiv({ cls: 'yearplan-carryover-muted', text: 'Nothing carried over.' });
			return;
		}
		for (const group of groupByNote(tasks)) {
			const section = el.createDiv({ cls: 'yearplan-carryover-group' });
			const title = section.createDiv({ cls: 'yearplan-carryover-note' });
			const name = group.path.replace(/^.*\//, '').replace(/\.md$/, '');
			const link = title.createEl('a', { cls: 'internal-link', text: name, href: group.path });
			link.addEventListener('click', (e) => {
				e.preventDefault();
				void this.app.workspace.openLinkText(group.path, this.sourcePath, false);
			});
			const list = section.createEl('ul', { cls: 'contains-task-list' });
			for (const task of group.tasks) {
				const li = list.createEl('li', { cls: 'task-list-item' });
				const box = li.createEl('input', { cls: 'task-list-item-checkbox', type: 'checkbox' });
				box.addEventListener('change', () => void this.complete(task, today));
				li.createSpan({ text: ` ${task.description}` });
			}
		}
	}

	/** Completes the Task on its own line in the source note (and adds the next occurrence when it recurs). */
	private async complete(task: Task, today: string): Promise<void> {
		const file = this.app.vault.getAbstractFileByPath(task.path);
		if (!(file instanceof TFile)) return;
		let ok = true;
		await this.app.vault.process(file, (data) => {
			const eol = data.includes('\r\n') ? '\r\n' : '\n';
			const lines = data.split(eol);
			if (lines[task.lineNumber] !== task.originalMarkdown) {
				ok = false;
				return data;
			}
			lines.splice(task.lineNumber, 1, ...completeTask(task, today));
			return lines.join(eol);
		});
		if (!ok) new Notice('That task has changed in its note; nothing was done.');
	}
}
