// The Plan with AI window: the user writes a request, the Backend answers with a Change set, and the Approval list
// shows each change (before and after) with a checkbox. Only the approved changes are written, when the user presses
// Apply; closing the window writes nothing.
import { Modal, Notice, Setting, setIcon, type App } from 'obsidian';
import type { AiPlanner, Proposal } from './ai-service';
import { BACKEND_INFO, errorText, type BackendId } from './backend-core';
import { previewChange, type Change } from './change-set';

export class PlanWithAiModal extends Modal {
	private request = '';
	private backend: BackendId;
	private abort: AbortController | null = null;
	private error = '';

	constructor(
		app: App,
		private readonly planner: AiPlanner,
		initial = '',
	) {
		super(app);
		this.request = initial;
		this.backend = planner.preferred() ?? 'claudian';
	}

	onOpen(): void {
		this.modalEl.addClass('yearplan-ai');
		this.setTitle('Plan with AI');
		this.showRequest();
	}

	onClose(): void {
		this.abort?.abort();
		this.contentEl.empty();
	}

	private showRequest(): void {
		const { contentEl } = this;
		contentEl.empty();
		contentEl.createEl('p', { cls: 'yearplan-muted', text: 'Ask for a plan: new tasks, new dates, estimates, a tidy-up. The AI sees your open tasks and proposes changes; you approve each one before anything is written.' });
		const box = contentEl.createEl('textarea', { cls: 'yearplan-ai-request', attr: { rows: '5', placeholder: 'For example: spread my overdue tasks over next week and estimate the ones without an estimate.' } });
		box.value = this.request;
		box.addEventListener('input', () => (this.request = box.value));
		box.addEventListener('keydown', (e) => {
			if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
				e.preventDefault();
				void this.send();
			}
		});
		if (this.error) contentEl.createDiv({ cls: 'yearplan-ai-error mod-warning', text: this.error });
		const available = this.planner.available();
		const row = new Setting(contentEl);
		if (available.length > 1) {
			row.setName('AI plugin').addDropdown((d) => {
				for (const b of available) d.addOption(b, BACKEND_INFO[b].name);
				d.setValue(this.backend).onChange((v) => (this.backend = v as BackendId));
			});
		} else {
			row.setName(`Answered by ${BACKEND_INFO[this.backend].name}`);
		}
		row.addButton((b) => b.setButtonText('Cancel').onClick(() => this.close()));
		row.addButton((b) => b.setButtonText('Plan').setCta().onClick(() => void this.send()));
		window.setTimeout(() => box.focus(), 0);
	}

	private async send(): Promise<void> {
		if (!this.request.trim() || this.abort) return;
		this.error = '';
		const abort = new AbortController();
		this.abort = abort;
		const { contentEl } = this;
		contentEl.empty();
		const wait = contentEl.createDiv({ cls: 'yearplan-ai-wait' });
		setIcon(wait.createSpan({ cls: 'yearplan-ai-wait-icon' }), 'loader');
		wait.createSpan({ text: `Waiting for ${BACKEND_INFO[this.backend].name}… This can take a minute.` });
		new Setting(contentEl).addButton((b) => b.setButtonText('Cancel').onClick(() => abort.abort()));
		try {
			const proposal = await this.planner.propose(this.request, this.backend, abort.signal);
			if (abort.signal.aborted) throw new Error('Cancelled.');
			this.abort = null;
			this.showProposal(proposal);
		} catch (e) {
			this.abort = null;
			this.error = errorText(e);
			this.showRequest();
		}
	}

	private showProposal(p: Proposal): void {
		const { contentEl } = this;
		contentEl.empty();
		const today = this.planner.today();
		if (p.set.summary) contentEl.createEl('p', { cls: 'yearplan-ai-summary', text: p.set.summary });
		if (p.set.errors.length) {
			const d = contentEl.createEl('details', { cls: 'yearplan-ai-skipped' });
			d.createEl('summary', { text: p.set.errors.length === 1 ? '1 part of the answer was left out' : `${p.set.errors.length} parts of the answer were left out` });
			for (const e of p.set.errors) d.createDiv({ cls: 'yearplan-muted', text: e });
		}
		if (!p.set.changes.length) {
			contentEl.createEl('p', { text: 'The AI proposes no changes.' });
			new Setting(contentEl)
				.addButton((b) => b.setButtonText('Ask again').onClick(() => this.showRequest()))
				.addButton((b) => b.setButtonText('Close').setCta().onClick(() => this.close()));
			return;
		}
		const approved = new Set<Change>(p.set.changes);
		let applyBtn: HTMLButtonElement | null = null;
		const count = () => applyBtn?.setText(approved.size === 1 ? 'Apply 1 change' : `Apply ${approved.size} changes`);
		const list = contentEl.createDiv({ cls: 'yearplan-ai-changes' });
		const boxes: HTMLInputElement[] = [];
		for (const change of p.set.changes) {
			const prev = previewChange(change, p.refs, today);
			const row = list.createEl('label', { cls: 'yearplan-ai-change' });
			const box = row.createEl('input', { type: 'checkbox' });
			box.checked = true;
			boxes.push(box);
			box.addEventListener('change', () => {
				if (box.checked) approved.add(change);
				else approved.delete(change);
				row.toggleClass('is-rejected', !box.checked);
				count();
			});
			const body = row.createDiv({ cls: 'yearplan-ai-change-body' });
			const head = body.createDiv({ cls: 'yearplan-ai-change-head' });
			head.createSpan({ cls: 'yearplan-ai-change-kind', text: prev.title });
			head.createSpan({ cls: 'yearplan-muted', text: prev.where });
			for (const line of prev.before) body.createDiv({ cls: 'yearplan-ai-line is-before', text: line });
			for (const line of prev.after) body.createDiv({ cls: 'yearplan-ai-line is-after', text: line });
		}
		const all = new Setting(contentEl);
		all.addButton((b) =>
			b.setButtonText('Reject all').onClick(() => {
				new Notice('Nothing was changed.');
				this.close();
			}),
		);
		all.addButton((b) =>
			b.setButtonText('Select all').onClick(() => {
				for (const box of boxes) if (!box.checked) box.click();
			}),
		);
		all.addButton((b) => {
			applyBtn = b.buttonEl;
			b.setCta().onClick(async () => {
				if (!approved.size) return;
				b.setDisabled(true);
				const chosen = p.set.changes.filter((c) => approved.has(c));
				const { applied, failed } = await this.planner.apply(chosen, p.refs);
				new Notice(failed ? `${applied} changes written; ${failed} could not be (the task changed or its note is turned off).` : applied === 1 ? '1 change written.' : `${applied} changes written.`);
				this.close();
			});
		});
		count();
	}
}
