// A Task's Reminder menu in the yearplan view: common Reminders one click away, a custom one, and removing one.
import { Menu, Modal, Notice, Setting, type App } from 'obsidian';
import { quickReminders } from '../reminders/quick-reminders';
import { formatReminder, parseReminder } from '../tasks/fields';
import type { Task } from '../tasks/task';
import type { ViewContext } from './view-context';

export function showReminderMenu(task: Task, ctx: ViewContext, at: MouseEvent): void {
	if (!ctx.reminders) return;
	const menu = new Menu();
	for (const q of quickReminders(task, new Date(), ctx.reminderTime)) {
		menu.addItem((item) =>
			item.setTitle(`Remind: ${q.label}`).setIcon('bell-plus').onClick(() => void ctx.actions.addReminder(task, q.reminder)),
		);
	}
	menu.addItem((item) =>
		item
			.setTitle('Custom reminder…')
			.setIcon('bell')
			.onClick(() => new CustomReminderModal(ctx.app, (spec) => {
				const reminder = parseReminder(spec);
				if (!reminder) {
					new Notice('That is not a reminder: use 2026-04-08 09:00 or due-1d@09:00.');
					return false;
				}
				void ctx.actions.addReminder(task, reminder);
				return true;
			}).open()),
	);
	if (task.reminders.length > 0) {
		menu.addSeparator();
		for (const r of task.reminders) {
			menu.addItem((item) =>
				item
					.setTitle(`Remove reminder ${formatReminder(r)}`)
					.setIcon('bell-off')
					.onClick(() => void ctx.actions.removeReminder(task, r)),
			);
		}
	}
	menu.addSeparator();
	menu.addItem((item) => item.setTitle('Open note').setIcon('file-text').onClick(() => void ctx.actions.open(task)));
	menu.showAtMouseEvent(at);
}

/** Right-click (or long press on touch) on `el` opens the Task's Reminder menu. */
export function attachReminderMenu(el: HTMLElement, task: Task, ctx: ViewContext): void {
	if (!ctx.reminders) return;
	el.addEventListener('contextmenu', (e) => {
		e.preventDefault();
		e.stopPropagation();
		showReminderMenu(task, ctx, e);
	});
}

class CustomReminderModal extends Modal {
	private value = '';

	constructor(
		app: App,
		private readonly submit: (spec: string) => boolean,
	) {
		super(app);
	}

	onOpen(): void {
		this.setTitle('Custom reminder');
		const { contentEl } = this;
		contentEl.createEl('p', {
			cls: 'setting-item-description',
			text: 'A date and time (2026-04-08 09:00), or an offset from the due, scheduled or start date (due-2d@18:00, scheduled-30m).',
		});
		new Setting(contentEl).setName('Reminder').addText((t) => {
			t.setPlaceholder('due-1d@09:00').onChange((v) => (this.value = v));
			t.inputEl.addEventListener('keydown', (e) => {
				if (e.key === 'Enter') this.done();
			});
			window.setTimeout(() => t.inputEl.focus(), 0);
		});
		new Setting(contentEl).addButton((b) => b.setButtonText('Add').setCta().onClick(() => this.done()));
	}

	private done(): void {
		if (this.submit(this.value)) this.close();
	}

	onClose(): void {
		this.contentEl.empty();
	}
}
