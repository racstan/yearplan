// The Reminders tab of the settings page: the master switch first, then (while it is on) each part's switch directly
// followed by its own options. Every change saves and asks the service to sync with ntfy soon.
import { Notice, Platform, Setting } from 'obsidian';
import { isFeatureOn, type FeatureId } from '../features';
import type YearplanPlugin from '../main';
import { featureSwitch } from '../settings-ui';
import { parseReminder } from '../tasks/fields';
import { ntfyClientFor } from './ntfy-http';
import { formatSteps, parseSteps, randomTopic } from './reminder-text';

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function displayReminderSettings(containerEl: HTMLElement, plugin: YearplanPlugin, redraw: () => void): void {
	const s = plugin.settings.reminders;
	const features = plugin.settings.features;
	const on = (id: FeatureId): boolean => isFeatureOn(features, id);
	const part = (id: FeatureId, desc: string): void => void featureSwitch(containerEl, plugin, id, desc, redraw);
	const save = async (): Promise<void> => {
		await plugin.saveSettings();
		plugin.reminders?.resync();
	};
	const toggle = (parent: HTMLElement, name: string, desc: string, get: () => boolean, set: (v: boolean) => void): Setting =>
		new Setting(parent)
			.setName(name)
			.setDesc(desc)
			.addToggle((t) =>
				t.setValue(get()).onChange(async (v) => {
					set(v);
					await save();
				}),
			);
	const text = (
		parent: HTMLElement,
		name: string,
		desc: string,
		get: () => string,
		set: (v: string) => boolean,
		placeholder = '',
	): Setting =>
		new Setting(parent)
			.setName(name)
			.setDesc(desc)
			.addText((t) =>
				t
					.setPlaceholder(placeholder)
					.setValue(get())
					.onChange(async (v) => {
						if (set(v.trim())) await save();
					}),
			);
	const time = (parent: HTMLElement, name: string, desc: string, get: () => string, set: (v: string) => void): Setting =>
		text(parent, name, desc, get, (v) => {
			if (!TIME.test(v)) return false;
			set(v);
			return true;
		}, '09:00');
	const number = (
		parent: HTMLElement,
		name: string,
		desc: string,
		get: () => number,
		set: (v: number) => void,
		min: number,
		max: number,
	): Setting =>
		text(parent, name, desc, () => String(get()), (v) => {
			const n = Number(v);
			if (v === '' || !Number.isFinite(n) || n < min || n > max) return false;
			set(n);
			return true;
		});

	part('reminders', 'Remind you about tasks.');
	if (!on('reminders')) return;
	time(containerEl, 'Default reminder time', 'For dates without a time, and for lead time.', () => s.defaultTime, (v) => (s.defaultTime = v));
	let rules = s.defaultRules.join(', ');
	new Setting(containerEl)
		.setName('Default rules')
		.setDesc('Added to tasks with a due date and no reminder. Separate with commas.')
		.addText((t) =>
			t
				.setPlaceholder('due-1d@09:00, due@09:00')
				.setValue(rules)
				.onChange((v) => (rules = v)),
		)
		.addButton((b) =>
			b.setButtonText('Apply').onClick(async () => {
				const specs = rules.split(',').map((r) => r.trim()).filter((r) => r !== '');
				const bad = specs.find((r) => parseReminder(r) === null);
				if (bad) {
					new Notice(`"${bad}" is not a reminder: use due-1d@09:00 or 2026-04-08 09:00.`);
					return;
				}
				s.defaultRules = specs;
				await save();
				new Notice('Default rules saved.');
			}),
		);

	part('reminders.notice', 'Show reminders as a notice in Obsidian.');
	if (Platform.isDesktopApp) part('reminders.desktop', 'Show reminders as a system notification.');

	part('reminders.ntfy', 'Send reminders to your phone with ntfy.');
	if (on('reminders.ntfy')) displayNtfy();
	function displayNtfy(): void {
		text(containerEl, 'Server', 'Your own server, or the public one.', () => s.ntfy.server, (v) => {
			if (!/^https?:\/\/\S+$/.test(v)) return false;
			s.ntfy.server = v;
			return true;
		}, 'https://ntfy.sh');
		new Setting(containerEl)
			.setName('Topic')
			.setDesc('On a public server anyone who knows it can read your reminders.')
			.addText((t) => {
				t.setPlaceholder('Topic name')
					.setValue(s.ntfy.topic)
					.onChange(async (v) => {
						s.ntfy.topic = v.trim();
						await save();
					});
				return t;
			})
			.addButton((b) =>
				b.setButtonText('Random topic').onClick(async () => {
					s.ntfy.topic = randomTopic(crypto.getRandomValues(new Uint8Array(16)));
					await save();
					new Notice('Topic set. Subscribe to it in the ntfy app.');
					// Redraw the field with the new topic.
					const text = b.buttonEl.parentElement?.querySelector('input');
					if (text) text.value = s.ntfy.topic;
				}),
			);
		new Setting(containerEl)
			.setName('Access token')
			.setDesc('Only for a protected topic.')
			.addText((t) => {
				t.inputEl.type = 'password';
				t.setPlaceholder('Access token')
					.setValue(s.ntfy.token)
					.onChange(async (v) => {
						s.ntfy.token = v.trim();
						await save();
					});
			});
		number(containerEl, 'Queue horizon (hours)', 'How far ahead reminders are queued; ntfy.sh allows 72.', () => s.ntfy.horizonHours, (v) => (s.ntfy.horizonHours = Math.floor(v)), 1, 8760);
		new Setting(containerEl)
			.setName('Default priority')
			.setDesc('From 1 (lowest) to 5 (highest).')
			.addDropdown((d) => {
				for (const p of [1, 2, 3, 4, 5]) d.addOption(String(p), String(p));
				d.setValue(String(s.ntfy.priority)).onChange((v) => {
					s.ntfy.priority = Number(v) as 1 | 2 | 3 | 4 | 5;
					void save();
				});
			});
		new Setting(containerEl)
			.setName('Send test')
			.setDesc('Send a test message now.')
			.addButton((b) =>
				b.setButtonText('Send test').onClick(async () => {
					try {
						await ntfyClientFor(s).publish(
							{ sequenceId: `yearplan-test-${Date.now().toString(36)}`, title: 'Yearplan', message: 'Test reminder', tags: ['bell'] },
							new Date(),
						);
						new Notice('Sent');
					} catch (e) {
						let msg = e instanceof Error ? e.message : 'request failed';
						if (s.ntfy.token) msg = msg.split(s.ntfy.token).join('***');
						new Notice(`ntfy: ${msg}`);
					}
				}),
			);
	}

	part('reminders.leadTime', 'Remind you to start early enough to finish.');
	if (on('reminders.leadTime')) {
		number(containerEl, 'Focus hours per day', 'Hours a day you can give to tasks.', () => s.leadTime.focusHoursPerDay, (v) => (s.leadTime.focusHoursPerDay = v), 0.25, 24);
		number(containerEl, 'Buffer days', 'Extra days before the due date.', () => s.leadTime.bufferDays, (v) => (s.leadTime.bufferDays = Math.floor(v)), 0, 365);
	}

	part('reminders.escalation', 'Repeat reminders for overdue tasks.');
	if (on('reminders.escalation')) {
		text(containerEl, 'Steps', 'Time between repeats; the last step repeats. Use m, h or d.', () => formatSteps(s.escalation.steps), (v) => {
			const steps = parseSteps(v);
			if (!steps) return false;
			s.escalation.steps = steps;
			return true;
		}, '1d, 1d, 12h, 12h, 6h');
		number(containerEl, 'Maximum per day', 'Most repeats for one task in a day.', () => s.escalation.maxPerDay, (v) => (s.escalation.maxPerDay = Math.floor(v)), 1, 48);
		number(containerEl, 'Stop after (days)', 'Stop this many days after the task became overdue.', () => s.escalation.maxDays, (v) => (s.escalation.maxDays = Math.floor(v)), 1, 365);
	}

	part('reminders.digest', 'A summary of what is due in the coming weeks.');
	if (on('reminders.digest')) {
		new Setting(containerEl).setName('Frequency').addDropdown((d) =>
			d
				.addOption('daily', 'Daily')
				.addOption('weekly', 'Weekly')
				.setValue(s.digest.frequency)
				.onChange((v) => {
					s.digest.frequency = v === 'weekly' ? 'weekly' : 'daily';
					void save();
				}),
		);
		time(containerEl, 'Time', 'When the digest arrives.', () => s.digest.time, (v) => (s.digest.time = v));
		new Setting(containerEl)
			.setName('Weekday')
			.setDesc('For a weekly digest.')
			.addDropdown((d) => {
				for (const [i, name] of WEEKDAYS.entries()) d.addOption(String(i), name);
				d.setValue(String(s.digest.weekday)).onChange((v) => {
					s.digest.weekday = Number(v);
					void save();
				});
			});
		number(containerEl, 'Weeks ahead', 'From 1 to 4.', () => s.digest.weeksAhead, (v) => (s.digest.weeksAhead = Math.floor(v)), 1, 4);
	}

	toggle(containerEl, 'Quiet hours', 'Move reminders inside quiet hours to the end of them. Fixed reminders stay.', () => s.quietHours.enabled, (v) => {
		s.quietHours.enabled = v;
		redraw();
	});
	if (s.quietHours.enabled) {
		time(containerEl, 'Start', 'May run past midnight.', () => s.quietHours.start, (v) => (s.quietHours.start = v));
		time(containerEl, 'End', 'When quiet hours end.', () => s.quietHours.end, (v) => (s.quietHours.end = v));
	}

	number(containerEl, 'Catch-up window (hours)', 'On start, deliver reminders missed within this time.', () => s.catchUpHours, (v) => (s.catchUpHours = v), 0, 720);
}
