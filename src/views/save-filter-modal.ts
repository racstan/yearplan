// Asks for a name and saves a query text as a Saved filter (from the Table view's "Save as filter" button).
import { Modal, Notice, Setting, type App } from 'obsidian';
import type { SavedFilter } from '../query/saved-filters';

export class SaveFilterModal extends Modal {
	private name = '';

	constructor(
		app: App,
		private readonly filters: SavedFilter[],
		private readonly query: string,
		private readonly onSave: (filter: SavedFilter) => void,
	) {
		super(app);
	}

	onOpen(): void {
		this.setTitle('Save as filter');
		const { contentEl } = this;
		contentEl.createEl('pre', { cls: 'yearplan-filter-preview', text: this.query || '(every task)' });
		new Setting(contentEl).setName('Name').addText((t) => {
			t.onChange((v) => (this.name = v));
			t.inputEl.addEventListener('keydown', (e) => {
				if (e.key === 'Enter') this.save();
			});
			window.setTimeout(() => t.inputEl.focus(), 0);
		});
		new Setting(contentEl).addButton((b) => b.setButtonText('Save').setCta().onClick(() => this.save()));
	}

	private save(): void {
		const name = this.name.trim();
		if (!name || this.filters.some((f) => f.name.toLowerCase() === name.toLowerCase())) {
			new Notice('Needs a new, non-empty name.');
			return;
		}
		this.onSave({ name, query: this.query });
		this.close();
	}

	onClose(): void {
		this.contentEl.empty();
	}
}
