// Quick capture: a small modal that adds a Task to a day's Daily note, with Scheduled, Due, Goal and Effort estimate,
// and a live preview of the Markdown line. Enter adds and keeps the box open for the next Task; Esc closes.
import { Modal, Notice, Setting, type App } from 'obsidian';
import { captureLine, type CaptureInput } from './line-edit';
import type { TaskActions } from './task-actions';

export class QuickCaptureModal extends Modal {
	private input: CaptureInput;

	constructor(
		app: App,
		private readonly actions: TaskActions,
		private day: string,
		text = '',
		private readonly goals: string[] = [],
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
			preview.setText(captureLine({ ...this.input, scheduled: this.day }) ?? '- [ ] …');
		};
		text.addEventListener('input', () => {
			this.input.text = text.value;
			update();
		});

		const fields = contentEl.createDiv({ cls: 'yearplan-capture-fields' });
		new Setting(fields).setName('Scheduled').addText((t) => {
			t.inputEl.type = 'date';
			t.setValue(this.day).onChange((v) => {
				if (v) this.day = v;
				update();
			});
		});
		new Setting(fields).setName('Due').addText((t) => {
			t.inputEl.type = 'date';
			t.onChange((v) => {
				this.input.due = v || null;
				update();
			});
		});
		new Setting(fields).setName('Goal').addText((t) => {
			const listId = 'yearplan-capture-goals';
			const list = fields.createEl('datalist', { attr: { id: listId } });
			for (const g of this.goals) list.createEl('option', { attr: { value: g } });
			t.inputEl.setAttr('list', listId);
			t.setPlaceholder('Goal or milestone').onChange((v) => {
				this.input.goal = v || null;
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
		update();
		window.setTimeout(() => {
			text.focus();
			text.setSelectionRange(text.value.length, text.value.length);
		}, 0);
	}

	private async submit(text: HTMLInputElement): Promise<void> {
		if (!this.input.text.trim()) return;
		const ok = await this.actions.capture(this.input, this.day);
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
