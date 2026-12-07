// Thin Obsidian adapter: the status bar timer "⏱ <task> 0:42" for the Task that is clocked in. The item and its
// 30-second interval exist only while time tracking is on and a Task is clocked in (desktop status bar only).
import { Notice, Platform } from 'obsidian';
import { runningMinutes, runningTasks, formatRunning } from '../tasks/time-tracking';
import { isEnabled } from '../settings';
import type YearplanPlugin from '../main';
import { TaskActions } from './task-actions';

const TICK_MS = 30_000;

export class TimeStatus {
	private el: HTMLElement | null = null;
	private timer: number | null = null;
	private readonly actions: TaskActions;

	constructor(private readonly plugin: YearplanPlugin) {
		this.actions = new TaskActions(plugin.app, plugin.journal);
	}

	/** Brings the status bar item and the interval in line with the switch and the Tasks now clocked in. */
	sync(): void {
		const running = isEnabled(this.plugin.settings, 'timeTracking') && Platform.isDesktopApp ? runningTasks(this.plugin.index.store.all())[0] : undefined;
		if (!running) {
			this.stop();
			return;
		}
		if (!this.el) {
			this.el = this.plugin.addStatusBarItem();
			this.el.addClass('yearplan-status-clock', 'mod-clickable');
			this.el.addEventListener('click', () => {
				const current = runningTasks(this.plugin.index.store.all())[0];
				if (current) void this.actions.open(current, false);
			});
		}
		this.el.setText(`⏱ ${running.description} ${formatRunning(runningMinutes(running, new Date()))}`);
		this.el.setAttr('aria-label', 'Clocked in: click to open the task');
		if (this.timer === null) {
			this.timer = window.setInterval(() => this.sync(), TICK_MS);
			this.plugin.registerInterval(this.timer);
		}
	}

	private stop(): void {
		this.el?.remove();
		this.el = null;
		if (this.timer !== null) {
			window.clearInterval(this.timer);
			this.timer = null;
		}
	}

	/** Clocks out every running Task (the "Clock out" command). */
	async clockOut(): Promise<void> {
		const running = runningTasks(this.plugin.index.store.all());
		if (running.length === 0) {
			new Notice('No task is clocked in.');
			return;
		}
		for (const t of running) await this.actions.clock(t, false);
		new Notice('Clocked out.');
	}
}
