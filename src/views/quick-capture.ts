// Quick capture: a small modal that adds a Task to a day's Daily note, with Scheduled, Due and Effort estimate,
// and a live preview of the Markdown line. Enter adds and keeps the box open for the next Task; Esc closes.
import { Modal, Notice, Setting, type App } from 'obsidian';
import { parseNaturalDates } from '../tasks/natural-dates';
import { captureLine, type CaptureInput } from './line-edit';
import type { TaskActions } from './task-actions';

export class QuickCaptureModal extends Modal {
	private input: CaptureInput;
	/** Dates the user typed into the fields: they win over dates read from the text. */
	private scheduledByHand = false;
	private dueByHand = false;
	private scheduledEl: HTMLInputElement | null = null;
	private dueEl: HTMLInputElement | null = null;

	constructor(
		app: App,
		private readonly actions: TaskActions,
		private day: string,
		text = '',
		private readonly naturalDates = false,
	) {
		super(app);
		this.input = { text, due: null, goal: null, estimate: null };
	}

	onOpen(): void {
		const { contentEl } = this;
		this.modalEl.addClass('yearplan-capture');
		this.setTitle('New task');
		const text = contentEl.createEl('input', { cls: 'yearplan-capture-input', type: 'text', attr: { placeholder: 'What needs doing?' } });
		text.value = this.input.text;
		const preview = contentEl.createDiv({ cls: 'yearplan-capture-preview' });
		const update = () => {
			preview.setText(captureLine(this.effective()) ?? '- [ ] …');
		};
		text.addEventListener('input', () => {
			this.input.text = text.value;
			if (this.naturalDates) this.followText();
			update();
		});

		const fields = contentEl.createDiv({ cls: 'yearplan-capture-fields' });
		new Setting(fields).setName('Scheduled').addText((t) => {
			t.inputEl.type = 'date';
			this.scheduledEl = t.inputEl;
			t.setValue(this.day).onChange((v) => {
				if (v) this.day = v;
				this.scheduledByHand = true;
				update();
			});
		});
		new Setting(fields).setName('Due').addText((t) => {
			t.inputEl.type = 'date';
			this.dueEl = t.inputEl;
			t.onChange((v) => {
				this.input.due = v || null;
				this.dueByHand = true;
				update();
			});
		});
		new Setting(fields).setName('Effort estimate').addText((t) =>
			t.setPlaceholder('For example 1h30m').onChange((v) => {
				this.input.estimate = v || null;
				update();
			}),
		);

		const buttons = new Setting(contentEl);
		buttons.addButton((b) => b.setButtonText('Cancel').onClick(() => this.close()));
		buttons.addButton((b) => b.setButtonText('Add').setCta().onClick(() => void this.submit(text)));
		text.addEventListener('keydown', (e) => {
			if (e.key === 'Enter' && !e.isComposing) {
				e.preventDefault();
				void this.submit(text);
			}
		});
		if (this.naturalDates) this.followText();
		update();
		window.setTimeout(() => {
			text.focus();
			text.setSelectionRange(text.value.length, text.value.length);
		}, 0);
	}

	/** The dates read from the text (when natural-language dates are on), else nothing. */
	private parsed() {
		return this.naturalDates ? parseNaturalDates(this.input.text, new Date()) : null;
	}

	/** The capture as it will be written: the text without date phrases, hand-set dates first, then parsed ones. */
	private effective(): CaptureInput {
		const p = this.parsed();
		return {
			...this.input,
			text: p ? p.text : this.input.text,
			scheduled: this.scheduledByHand || !p?.scheduled ? this.day : p.scheduled,
			due: this.dueByHand || !p?.due ? this.input.due : p.due,
		};
	}

	/** Shows the parsed dates in the Scheduled and Due fields, except those the user set by hand. */
	private followText(): void {
		const p = this.parsed();
		if (!p) return;
		if (!this.scheduledByHand && this.scheduledEl) this.scheduledEl.value = p.scheduled ?? this.day;
		if (!this.dueByHand && this.dueEl) this.dueEl.value = p.due ?? '';
	}

	private async submit(text: HTMLInputElement): Promise<void> {
		if (!this.input.text.trim()) return;
		const eff = this.effective();
		if (!eff.text.trim()) return;
		const ok = await this.actions.capture(eff, this.day);
		if (!ok) return;
		new Notice('Task added.');
		this.input.text = '';
		text.value = '';
		text.dispatchEvent(new Event('input'));
		text.focus();
	}

	onClose(): void {
		this.contentEl.empty();
	}
}
