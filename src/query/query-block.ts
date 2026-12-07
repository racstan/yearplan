// Thin Obsidian adapter: the ```yearplan code block, a live list of Tasks from a query (see query.ts). The block
// listens to the Task index only while the Query blocks switch is on; `plugin.applyFeatures()` calls every open
// block's `sync` so a switch change shows or hides the list without reopening the note.
import { MarkdownRenderChild, type Plugin } from 'obsidian';
import type { Features } from '../features';
import type { TaskIndex } from '../index/task-index';
import type { Journal } from '../journal/journal';
import { m as moment } from '../journal/moment';
import { isFeatureOn } from '../features';
import { renderTaskGroups } from '../task-views/render-task-view';
import { renderTaskRow } from '../views/render-task';
import { TaskActions } from '../views/task-actions';
import { standaloneContext } from '../views/task-details';
import { countTasks, parseQuery, runQuery } from './query';

export const QUERY_BLOCK = 'yearplan';

interface Host extends Plugin {
	settings: { features: Features };
	index: TaskIndex;
	journal: Journal;
	reminderTime: () => string;
	remindersOn: () => boolean;
	/** Open blocks, so a switch change can redraw them. */
	queryBlocks: Set<() => void>;
}

export function registerQueryBlock(plugin: Host): void {
	plugin.registerMarkdownCodeBlockProcessor(QUERY_BLOCK, (source, el, ctx) => {
		ctx.addChild(new QueryBlock(plugin, el, source));
	});
}

class QueryBlock extends MarkdownRenderChild {
	private stop: (() => void) | null = null;
	private timer: number | null = null;
	private readonly actions: TaskActions;
	private readonly sync = (): void => this.render();

	constructor(
		private readonly plugin: Host,
		private readonly host: HTMLElement,
		private readonly source: string,
	) {
		super(host);
		this.actions = new TaskActions(plugin.app, plugin.journal);
	}

	onload(): void {
		this.plugin.queryBlocks.add(this.sync);
		this.render();
	}

	onunload(): void {
		this.plugin.queryBlocks.delete(this.sync);
		this.unsubscribe();
	}

	private unsubscribe(): void {
		this.stop?.();
		this.stop = null;
		if (this.timer !== null) window.clearTimeout(this.timer);
		this.timer = null;
	}

	private on(id: Parameters<typeof isFeatureOn>[1]): boolean {
		return isFeatureOn(this.plugin.settings.features, id);
	}

	private render(): void {
		const el = this.host;
		el.empty();
		el.addClass('yearplan-query-block');
		if (!this.on('queryBlocks')) {
			this.unsubscribe();
			el.createDiv({ cls: 'yearplan-muted', text: 'Query blocks are off in Yearplan settings.' });
			return;
		}
		this.stop ??= this.plugin.index.onChange(() => {
			if (this.timer !== null) window.clearTimeout(this.timer);
			this.timer = window.setTimeout(() => this.render(), 150);
		});

		const query = parseQuery(this.source);
		if (query.errors.length > 0) el.createDiv({ cls: 'yearplan-query-errors', text: query.errors.join('\n') });
		const tasks = this.plugin.index.store.all();
		const today = moment().format('YYYY-MM-DD');
		const groups = runQuery(query, tasks, today, moment);
		const ctx = standaloneContext(this.plugin.app, this.actions, this.plugin.reminderTime(), this.plugin.remindersOn(), {
			tasks,
			taskDetails: this.on('taskDetails'),
			postpone: this.on('postpone'),
			subtasks: this.on('subtasks'),
			dependencies: this.on('dependencies'),
			timeTracking: this.on('timeTracking'),
			pinned: this.on('tasks.pinned'),
		});
		if (groups.length === 0) {
			el.createDiv({ cls: 'yearplan-muted', text: 'No tasks match.' });
		} else if (query.groupBy) {
			renderTaskGroups(el.createDiv({ cls: 'yearplan-query-groups' }), ctx, 'qb', groups, 'filter', '');
		} else {
			const list = el.createDiv({ cls: 'yearplan-query-rows' });
			for (const t of groups[0].tasks) renderTaskRow(list, t, ctx);
		}
		const n = countTasks(groups);
		el.createDiv({ cls: 'yearplan-muted yearplan-query-count', text: n === 1 ? '1 task' : `${n} tasks` });
	}
}
