// Thin adapter: runs Templater's commands on a new note when Templater is installed. Templater (AGPL) is never bundled or imported.
import type { App, TFile } from 'obsidian';

interface TemplaterPlugin {
	templater?: { overwrite_file_commands?: (file: TFile) => Promise<void> };
}

type PluginsHost = { plugins?: { plugins?: Record<string, TemplaterPlugin | undefined> } };

export function templaterAvailable(app: App): boolean {
	return !!(app as unknown as PluginsHost).plugins?.plugins?.['templater-obsidian'];
}

/** Runs `<% … %>` commands in `file` if Templater is installed and the content has any. */
export async function runTemplater(app: App, file: TFile, content: string): Promise<void> {
	if (!content.includes('<%')) return;
	const t = (app as unknown as PluginsHost).plugins?.plugins?.['templater-obsidian']?.templater;
	await t?.overwrite_file_commands?.(file);
}
