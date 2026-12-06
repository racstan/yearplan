// Adapted from obsidian-daily-notes-interface (https://github.com/liamcain/obsidian-daily-notes-interface), MIT License.
// Copyright (c) 2021 Liam Cain
// Pure: note path from a date and back. No `obsidian` import.
import type { Moment, MomentFn } from './period';

export interface PathConfig {
	folder: string;
	format: string;
}

const slashes = (s: string): string => s.replace(/\\/g, '/');

export function normalizeFolder(folder: string): string {
	return slashes(folder).replace(/^\/+|\/+$/g, '');
}

/** The note's name relative to its folder, without `.md` (may contain `/`). */
export function relativeName(date: Moment, format: string): string {
	return slashes(date.format(format)).replace(/^\/+/, '');
}

export function notePath(date: Moment, config: PathConfig): string {
	const folder = normalizeFolder(config.folder);
	const name = `${relativeName(date, config.format)}.md`;
	return folder ? `${folder}/${name}` : name;
}

/** What to write inside `[[ ]]` to link to the note: its name, with the format's own subfolders (not the base folder). */
export function linkTarget(date: Moment, config: PathConfig): string {
	return relativeName(date, config.format);
}

/** Folders that must exist before the note can be created (outermost first). */
export function foldersOf(path: string): string[] {
	const parts = path.split('/').slice(0, -1);
	const out: string[] = [];
	for (let i = 1; i <= parts.length; i++) out.push(parts.slice(0, i).join('/'));
	return out;
}

/** The date a note's path stands for under `config`, or null (strict parse, like getDateFromFile). */
export function dateFromPath(m: MomentFn, path: string, config: PathConfig): Moment | null {
	const clean = slashes(path);
	if (!clean.toLowerCase().endsWith('.md')) return null;
	let rel = clean.slice(0, -3);
	const folder = normalizeFolder(config.folder);
	if (folder) {
		if (!rel.startsWith(`${folder}/`)) return null;
		rel = rel.slice(folder.length + 1);
	}
	const parsed = m(rel, config.format, true);
	return parsed.isValid() ? parsed : null;
}
