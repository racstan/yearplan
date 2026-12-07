// The task details window: what a Task says (status, priority, dates, recurrence, estimate, Reminders, tags, where
// it lives), with Mark done, Add reminder and Open note. Opened by tapping or clicking a Task anywhere in the view.
import { Modal, setIcon, type App } from 'obsidian';
import { m as moment } from '../journal/moment';
import { formatEstimate, formatReminder } from '../tasks/fields';
import { recurrenceToText } from '../tasks/recurrence-rule';
import { isDone, type Task } from '../tasks/task';
import { defaultViewState } from './view-state';
import { showReminderMenu } from './reminder-menu';
import { stripTimeRange } from './time-block';
import type { TaskActions } from './task-actions';
import type { ViewContext } from './view-context';

const STATUS_NAMES: Record<Task['status']['type'], string> = {
	TODO: 'To do',
	IN_PROGRESS: 'In progress',
	DONE: 'Done',
	CANCELLED: 'Cancelled',
};

const PRIORITY_NAMES: Record<Task['priority'], string> = {
	highest: 'Highest',
	high: 'High',
	medium: 'Medium',
	none: 'None',
	low: 'Low',
	lowest: 'Lowest',
};

/** Ctrl/Cmd+click opens the note at the Task's line; any other click or tap opens the task details window. */
export function openTask(task: Task, ctx: ViewContext, e?: MouseEvent): void {
	if ((e && (e.ctrlKey || e.metaKey)) || !ctx.taskDetails) void ctx.actions.open(task, true);
	else new TaskDetailsModal(task, ctx).open();
}

/**
 * Opens the task details window outside the yearplan view (from a Reminder notice): builds the minimal context the
 * window and the Reminder menu read. `reminderTime` is 'HH:mm'.
 */
export function openTaskDetails(app: App, task: Task, actions: TaskActions, reminderTime: string, reminders = true): void {
	const today = moment().format('YYYY-MM-DD');
	const ctx: ViewContext = {
		m: moment,
		today,
		date: today,
		tasks: [task],
		actions,
		app,
		reminderTime,
		reminders,
		quickCapture: false,
		taskDetails: true,
		goTo: () => {},
		capture: () => {},
		view: defaultViewState(),
		patchView: () => {},
		isFolded: () => false,
		setFolded: () => {},
	};
	new TaskDetailsModal(task, ctx).open();
}

export class TaskDetailsModal extends Modal {
	constructor(
		private readonly task: Task,
		private readonly ctx: ViewContext,
	) {
		super(ctx.app);
	}

	onOpen(): void {
		const { task, ctx } = this;
		this.modalEl.addClass('yearplan-details');
		this.setTitle(stripTimeRange(task.description) || task.description || 'Task');
		const el = this.contentEl;

		const list = el.createDiv({ cls: 'yearplan-details-list' });
		const row = (icon: string, label: string, value: string | null | undefined) => {
			if (!value) return;
			const r = list.createDiv({ cls: 'yearplan-details-row' });
			setIcon(r.createSpan({ cls: 'yearplan-details-icon' }), icon);
			r.createSpan({ cls: 'yearplan-details-label', text: label });
			r.createSpan({ cls: 'yearplan-details-value', text: value });
		};
		const date = (iso: string | null) => (iso ? ctx.m(iso, 'YYYY-MM-DD').format('ddd D MMM YYYY') : null);
		const overdue = !isDone(task) && task.dueDate !== null && task.dueDate < ctx.today;

		row('circle-check', 'Status', STATUS_NAMES[task.status.type]);
		if (task.priority !== 'none') row('flag', 'Priority', PRIORITY_NAMES[task.priority]);
		row('play', 'Start', date(task.startDate));
		row('calendar-clock', 'Scheduled', date(task.scheduledDate));
		row(overdue ? 'calendar-x' : 'calendar', 'Due', task.dueDate ? `${date(task.dueDate)}${overdue ? ' · Overdue' : ''}` : null);
		row('check', 'Done', date(task.doneDate));
		row('ban', 'Cancelled', date(task.cancelledDate));
		row('repeat', 'Recurrence', task.recurrence ? recurrenceToText(task.recurrence) : null);
		row('timer', 'Effort estimate', task.estimateMinutes !== null ? formatEstimate(task.estimateMinutes) : null);
		if (ctx.reminders) row('bell', task.reminders.length === 1 ? 'Reminder' : 'Reminders', task.reminders.map(formatReminder).join(', ') || null);
		row('tag', 'Tags', task.tags.join(' ') || null);
		const where = task.path.replace(/\.md$/, '') + (task.sectionHeading ? ` › ${task.sectionHeading}` : '');
		row('file-text', 'Note', where);
		if (overdue) list.addClass('is-overdue');

		const buttons = el.createDiv({ cls: 'modal-button-container' });
		if (!isDone(task)) {
			const done = buttons.createEl('button', { cls: 'mod-cta', text: 'Mark done' });
			done.addEventListener('click', () => {
				void ctx.actions.complete(task);
				this.close();
			});
			if (ctx.reminders) {
				const remind = buttons.createEl('button', { text: 'Add reminder' });
				remind.addEventListener('click', (e) => {
					showReminderMenu(task, ctx, e);
					this.close();
				});
			}
		}
		const open = buttons.createEl('button', { text: 'Open note' });
		open.addEventListener('click', () => {
			this.close();
			void ctx.actions.open(task);
		});
	}

	onClose(): void {
		this.contentEl.empty();
	}
}
