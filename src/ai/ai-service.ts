// Thin Obsidian adapter for Plan with AI: which Backends can be used, sending the prompt, and writing an approved
// Change set into the notes.
import { TFile, TFolder, normalizePath } from 'obsidian';
import { isFeatureOn } from '../features';
import { m as moment } from '../journal/moment';
import type YearplanPlugin from '../main';
import { availableBackends, pickBackend } from './ai-settings';
import type { BackendId } from './backend-core';
import { isBackendInstalled, sendToBackend } from './backends';
import { applyNoteEdits, changeEdits, createDay, parseChangeSet, type Change, type ChangeSet, type NoteEdit, type TaskRefs } from './change-set';
import { buildPrompt } from './prompt';

export interface Proposal {
	set: ChangeSet;
	refs: TaskRefs;
	reply: string;
}

export class AiPlanner {
	constructor(private readonly plugin: YearplanPlugin) {}

	/** Backends switched on and installed; empty while Plan with AI is off. */
	available(): BackendId[] {
		const { settings, app } = this.plugin;
		if (!isFeatureOn(settings.features, 'ai')) return [];
		return availableBackends(settings.features, (b) => isBackendInstalled(app, b));
	}

	/** Whether Plan with AI shows anywhere: on, and at least one Backend ready. */
	isAvailable(): boolean {
		return this.available().length > 0;
	}

	/** The Backend to preselect. */
	preferred(): BackendId | null {
		return pickBackend(this.plugin.settings.ai.backend, this.available());
	}

	today(): string {
		return moment().format('YYYY-MM-DD');
	}

	/** Sends the request with the open Tasks and reads the reply into a Change set. Nothing is written. */
	async propose(request: string, backend: BackendId, signal?: AbortSignal): Promise<Proposal> {
		const { settings, index, app } = this.plugin;
		const { prompt, refs } = buildPrompt(request, index.store.all(), this.today(), settings.ai.maxTasks);
		const reply = await sendToBackend(app, backend, prompt, backend === 'copilot' ? '' : settings.ai.model, signal);
		return { set: parseChangeSet(reply, refs), refs, reply };
	}

	/** Writes the approved changes. Returns how many were written and how many could not be (their line changed, or no note). */
	async apply(changes: readonly Change[], refs: TaskRefs): Promise<{ applied: number; failed: number }> {
		const today = this.today();
		const byPath = new Map<string, NoteEdit[]>();
		let failed = 0;
		for (const change of changes) {
			const target = await this.target(change, today);
			const edits = changeEdits(change, refs, today, target);
			if (!edits.length) {
				failed++;
				continue;
			}
			for (const e of edits) byPath.set(e.path, [...(byPath.get(e.path) ?? []), e]);
		}
		for (const [path, edits] of byPath) {
			const file = await this.ensureFile(path);
			if (!file) {
				failed += edits.length;
				continue;
			}
			await this.plugin.app.vault.process(file, (data) => {
				const out = applyNoteEdits(data, edits);
				failed += out.failed;
				return out.data;
			});
		}
		return { applied: Math.max(0, changes.length - failed), failed };
	}

	/** The note a create or journal entry goes to; null for other kinds (they name their own note). */
	private async target(change: Change, today: string): Promise<string | null> {
		if (change.kind === 'create') {
			if (change.note) return change.note;
			const file = await this.plugin.journal.ensureNote('day', moment(createDay(change.fields, today), 'YYYY-MM-DD'));
			return file?.path ?? null;
		}
		if (change.kind === 'journal') {
			const file = await this.plugin.journal.ensureNote(change.period, moment(change.date, 'YYYY-MM-DD'));
			return file?.path ?? null;
		}
		return null;
	}

	/** The note at `path`, created (with its folders) when missing. */
	private async ensureFile(path: string): Promise<TFile | null> {
		const { vault } = this.plugin.app;
		const p = normalizePath(path);
		const existing = vault.getAbstractFileByPath(p);
		if (existing instanceof TFile) return existing;
		if (existing) return null;
		const parts = p.split('/').slice(0, -1);
		for (let i = 1; i <= parts.length; i++) {
			const folder = parts.slice(0, i).join('/');
			const f = vault.getAbstractFileByPath(folder);
			if (!f) await vault.createFolder(folder);
			else if (!(f instanceof TFolder)) return null;
		}
		return vault.create(p, '');
	}
}
