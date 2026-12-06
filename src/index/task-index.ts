// Thin Obsidian adapter: keeps a TaskStore in step with the vault.
import type { App, CachedMetadata, Plugin, TAbstractFile } from 'obsidian';
import { TFile } from 'obsidian';
import { parseTasksInFile } from '../tasks/parse';
import { TaskStore } from './task-store';

export type TaskIndexListener = (changedPaths: string[]) => void;

function hasTasks(cache: CachedMetadata | null): boolean {
	return cache?.listItems?.some((item) => item.task !== undefined) ?? false;
}

/** Cheap content fingerprint, so `modify` and `changed` for the same edit parse once. */
function hash(text: string): number {
	let h = 5381;
	for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
	return h;
}

export class TaskIndex {
	readonly store = new TaskStore();
	private readonly listeners = new Set<TaskIndexListener>();
	private readonly hashes = new Map<string, number>();

	constructor(
		private readonly app: App,
		private readonly plugin: Plugin,
	) {}

	/** Registers the vault listeners and scans once the workspace layout is ready. */
	start(): void {
		const { vault, metadataCache, workspace } = this.app;
		this.plugin.registerEvent(vault.on('modify', (f) => void this.refresh(f)));
		this.plugin.registerEvent(vault.on('delete', (f) => this.remove(f)));
		this.plugin.registerEvent(
			vault.on('rename', (f, oldPath) => {
				if (!this.isMarkdown(f)) return;
				const h = this.hashes.get(oldPath);
				this.hashes.delete(oldPath);
				if (h !== undefined) this.hashes.set(f.path, h);
				this.store.renameFile(oldPath, f.path);
				this.emit([oldPath, f.path]);
			}),
		);
		this.plugin.registerEvent(
			metadataCache.on('changed', (file, data, cache) => this.apply(file, hasTasks(cache) ? data : null)),
		);
		workspace.onLayoutReady(() => void this.scan());
	}

	/** Calls `listener` with the paths that changed; returns a function that stops it. */
	onChange(listener: TaskIndexListener): () => void {
		this.listeners.add(listener);
		return () => this.listeners.delete(listener);
	}

	/** Reads every Markdown file the metadata cache says has tasks. */
	async scan(): Promise<void> {
		const { vault, metadataCache } = this.app;
		const changed: string[] = [];
		for (const file of vault.getMarkdownFiles()) {
			if (!hasTasks(metadataCache.getFileCache(file))) continue;
			const text = await vault.cachedRead(file);
			if (this.applyQuiet(file.path, text)) changed.push(file.path);
		}
		if (changed.length) this.emit(changed);
	}

	private isMarkdown(f: TAbstractFile): f is TFile {
		return f instanceof TFile && f.extension === 'md';
	}

	private async refresh(f: TAbstractFile): Promise<void> {
		if (!this.isMarkdown(f)) return;
		this.apply(f, await this.app.vault.cachedRead(f));
	}

	private remove(f: TAbstractFile): void {
		if (!this.isMarkdown(f)) return;
		this.hashes.delete(f.path);
		if (this.store.hasFile(f.path)) {
			this.store.removeFile(f.path);
			this.emit([f.path]);
		}
	}

	/** `text` null means the file has no tasks (any more). */
	private apply(f: TAbstractFile, text: string | null): void {
		if (!this.isMarkdown(f)) return;
		if (this.applyQuiet(f.path, text)) this.emit([f.path]);
	}

	private applyQuiet(path: string, text: string | null): boolean {
		if (text === null) {
			this.hashes.delete(path);
			if (!this.store.hasFile(path)) return false;
			this.store.removeFile(path);
			return true;
		}
		const h = hash(text);
		if (this.hashes.get(path) === h) return false;
		this.hashes.set(path, h);
		this.store.setFile(path, parseTasksInFile(text, path));
		return true;
	}

	private emit(paths: string[]): void {
		for (const l of this.listeners) l(paths);
	}
}
