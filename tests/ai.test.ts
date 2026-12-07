import { describe, expect, it } from 'vitest';
import { availableBackends, normalizeAiSettings, pickBackend } from '../src/ai/ai-settings';
import { claudianErrorFromReply, claudianModels, contentFromMessage, modelValue, parseProfileValue } from '../src/ai/backend-core';
import { applyNoteEdits, changeEdits, createLine, extractChangeJson, notePath, parseChangeSet, previewChange, taskRefs, type NoteEdit } from '../src/ai/change-set';
import { buildPrompt, tasksForPrompt } from '../src/ai/prompt';
import { defaultFeatures } from '../src/features';
import { parseTasksInFile } from '../src/tasks/parse';

const NOTE = ['# Plan', '- [ ] Write report 📅 2026-12-10', 'Some text', '- [ ] Call Ana ⏳ 2026-12-08', '- [x] Old thing ✅ 2026-12-01', '- [ ] Water plants 🔁 every week ⏳ 2026-12-07'].join('\n');
const tasks = parseTasksInFile(NOTE, 'Plan.md');
const { prompt, refs } = buildPrompt('Plan my week', tasks, '2026-12-07', 50);
const json = (changes: unknown[], summary = 'ok') => `Here is my plan.\n\`\`\`json\n${JSON.stringify({ summary, changes })}\n\`\`\``;

describe('prompt', () => {
	it('lists open tasks by nearest date with refs, today and the request', () => {
		expect(prompt).toContain('Today is Monday 2026-12-07.');
		expect(prompt).toContain('Plan my week');
		expect(prompt).toContain('[t1] - [ ] Water plants');
		expect(prompt).toContain('[t2] - [ ] Call Ana');
		expect(prompt).toContain('[t3] - [ ] Write report');
		expect(prompt).not.toContain('Old thing');
		expect(prompt).toContain('(in Plan.md)');
		expect(prompt).toContain('```json');
	});
	it('caps the task list and says how many are left out', () => {
		const { tasks: shown, left } = tasksForPrompt(tasks, 2);
		expect(shown).toHaveLength(2);
		expect(left).toBe(1);
		expect(buildPrompt('x', tasks, '2026-12-07', 1).prompt).toContain('2 more not shown');
	});
});

describe('reading the reply', () => {
	it('finds the JSON in a fenced block or bare text', () => {
		expect(extractChangeJson(json([]))?.changes).toEqual([]);
		expect(extractChangeJson('Sure: {"summary":"s","changes":[]} done')?.summary).toBe('s');
		expect(extractChangeJson('No plan, sorry {not json}')).toBeNull();
	});
	it('reads every kind of change', () => {
		const set = parseChangeSet(
			json([
				{ kind: 'create', text: 'Book flights', scheduled: '2026-12-09', estimate: '1h30m', priority: 'High' },
				{ kind: 'update', ref: 't2', scheduled: '2026-12-11', estimate: 45 },
				{ kind: 'complete', ref: 't1' },
				{ kind: 'delete', ref: 't3' },
				{ kind: 'journal', period: 'week', date: '2026-12-07', text: 'Focus: report.' },
			]),
			refs,
		);
		expect(set.errors).toEqual([]);
		expect(set.summary).toBe('ok');
		expect(set.changes.map((c) => c.kind)).toEqual(['create', 'update', 'complete', 'delete', 'journal']);
		expect(set.changes[0]).toMatchObject({ fields: { text: 'Book flights', scheduled: '2026-12-09', estimate: 90, priority: 'high' }, note: null });
		expect(set.changes[1]).toMatchObject({ ref: 't2', fields: { scheduled: '2026-12-11', estimate: 45 } });
	});
	it('leaves out bad changes and says why', () => {
		const set = parseChangeSet(
			json([
				{ kind: 'update', ref: 't9', due: '2026-12-10' },
				{ kind: 'update', ref: 't2', due: '2026-13-40' },
				{ kind: 'update', ref: 't2', priority: 'urgent' },
				{ kind: 'update', ref: 't2' },
				{ kind: 'create', text: '  ' },
				{ kind: 'move', ref: 't2', note: '../outside' },
				{ kind: 'move', ref: 't2', note: 'Plan' },
				{ kind: 'journal', date: 'monday', text: 'x' },
				{ kind: 'rename', ref: 't2' },
				{ kind: 'complete', ref: 't2' },
				{ kind: 'delete', ref: 't2' },
			]),
			refs,
		);
		expect(set.changes).toEqual([{ kind: 'complete', ref: 't2' }]);
		expect(set.errors).toHaveLength(10);
		expect(set.errors[0]).toBe('Change 1: no task "t9".');
		expect(set.errors[10 - 1]).toContain('already changed');
	});
	it('says so when there is no change list', () => {
		const set = parseChangeSet('I cannot help with that.', refs);
		expect(set.changes).toEqual([]);
		expect(set.errors).toEqual(['The reply has no list of changes.']);
	});
	it('makes safe note paths', () => {
		expect(notePath('Projects/Q1')).toBe('Projects/Q1.md');
		expect(notePath('/Inbox.md')).toBe('Inbox.md');
		expect(notePath('.obsidian/x.md')).toBeNull();
		expect(notePath('a/../b')).toBeNull();
		expect(notePath('C:/x.md')).toBeNull();
	});
});

describe('applying approved changes', () => {
	const today = '2026-12-07';
	const set = parseChangeSet(
		json([
			{ kind: 'update', ref: 't3', due: '2026-12-12', estimate: '2h' },
			{ kind: 'complete', ref: 't1' },
			{ kind: 'delete', ref: 't2' },
			{ kind: 'move', ref: 't3x', note: 'Other.md' },
		]),
		refs,
	);
	it('rewrites, completes (with the next occurrence) and deletes lines in one note', () => {
		const edits = set.changes.flatMap((c) => changeEdits(c, refs, today, null));
		const { data, failed } = applyNoteEdits(NOTE, edits);
		expect(failed).toBe(0);
		expect(data.split('\n')).toEqual([
			'# Plan',
			'- [ ] Write report 📅 2026-12-12 [estimate:: 2h]',
			'Some text',
			'- [x] Old thing ✅ 2026-12-01',
			'- [ ] Water plants 🔁 every week ⏳ 2026-12-14',
			'- [x] Water plants 🔁 every week ⏳ 2026-12-07 ✅ 2026-12-07',
		]);
	});
	it('skips a change whose line was edited meanwhile', () => {
		const edits = changeEdits({ kind: 'delete', ref: 't2' }, refs, today, null);
		const { data, failed } = applyNoteEdits(NOTE.replace('Call Ana', 'Call Ana today'), edits);
		expect(failed).toBe(1);
		expect(data).toContain('Call Ana today');
	});
	it('moves a task: out of its note and onto the end of the other', () => {
		const edits = changeEdits({ kind: 'move', ref: 't2', note: 'Other.md' }, refs, today, null);
		expect(applyNoteEdits(NOTE, edits.filter((e) => e.path === 'Plan.md')).data).not.toContain('Call Ana');
		expect(applyNoteEdits('# Other\n', edits.filter((e) => e.path === 'Other.md')).data).toBe('# Other\n- [ ] Call Ana ⏳ 2026-12-08\n');
	});
	it('appends new tasks and journal entries to their target note', () => {
		const create = changeEdits({ kind: 'create', fields: { text: 'Book flights #trip', due: '2026-12-20', estimate: 30, priority: 'high' }, note: null }, refs, today, 'Daily/2026-12-20.md');
		const journal = changeEdits({ kind: 'journal', period: 'day', date: today, text: 'Line one\nLine two' }, refs, today, 'Daily/2026-12-07.md');
		expect(create[0]).toEqual({ path: 'Daily/2026-12-20.md', kind: 'append', lines: ['- [ ] Book flights #trip ⏫ 📅 2026-12-20 [estimate:: 30m]'] } satisfies NoteEdit);
		expect(applyNoteEdits('', journal).data).toBe('Line one\nLine two\n');
		expect(changeEdits({ kind: 'create', fields: { text: 'x' }, note: null }, refs, today, null)).toEqual([]);
	});
	it('keeps fields the AI typed into a new task', () => {
		expect(createLine({ text: 'Pay rent 📅 2026-12-31' })).toBe('- [ ] Pay rent 📅 2026-12-31');
	});
	it('previews before and after', () => {
		const p = previewChange({ kind: 'update', ref: 't2', fields: { scheduled: null, due: '2026-12-09' } }, refs, today);
		expect(p).toEqual({ title: 'Change task', before: ['- [ ] Call Ana ⏳ 2026-12-08'], after: ['- [ ] Call Ana 📅 2026-12-09'], where: 'Plan.md' });
		expect(previewChange({ kind: 'create', fields: { text: 'A', scheduled: '2026-12-09' }, note: null }, refs, today).where).toBe('Daily note for 2026-12-09');
		expect(previewChange({ kind: 'journal', period: 'week', date: today, text: 'x' }, refs, today).where).toBe('Weekly note for 2026-12-07');
	});
	it('gives refs in order', () => {
		expect([...taskRefs(tasks.slice(0, 2)).keys()]).toEqual(['t1', 't2']);
	});
});

describe('backends', () => {
	it('picks an available Backend', () => {
		const f = defaultFeatures();
		expect(availableBackends(f, (b) => b === 'copilot')).toEqual(['copilot']);
		expect(availableBackends({ ...f, 'ai.copilot': false }, (b) => b === 'copilot')).toEqual([]);
		expect(availableBackends({ ...f, ai: false }, () => true)).toEqual([]);
		expect(pickBackend('claudian', ['copilot'])).toBe('copilot');
		expect(pickBackend('copilot', ['claudian', 'copilot'])).toBe('copilot');
		expect(pickBackend('copilot', [])).toBeNull();
	});
	it('normalizes saved settings', () => {
		expect(normalizeAiSettings({ backend: 'copilot', model: 'm', maxTasks: 5000 })).toEqual({ backend: 'copilot', model: 'm', maxTasks: 1000 });
		expect(normalizeAiSettings({ backend: 'gpt' }).backend).toBe('claudian');
		expect(normalizeAiSettings(null).maxTasks).toBe(200);
	});
	it('reads reply text, Claudian errors and models', () => {
		expect(contentFromMessage({ content: [{ text: 'a' }, 'b'] })).toBe('ab');
		expect(contentFromMessage({ message: 'm' })).toBe('m');
		expect(claudianErrorFromReply('ok\n❌ **Error:** no key')).toBe('no key');
		expect(claudianErrorFromReply('An error happened earlier, fixed.')).toBeNull();
		expect(parseProfileValue(modelValue('claude', 'opus'))).toEqual({ providerId: 'claude', model: 'opus' });
		expect(parseProfileValue('')).toBeNull();
		const models = claudianModels({ providerConfigs: { claude: { visibleModels: ['opus'], modelAliases: { opus: 'Opus' } }, opencode: { visibleModels: ['x'] }, off: { enabled: false, visibleModels: ['y'] } } });
		expect(models.map((m) => m.label)).toEqual(['Claude / Opus', 'OpenCode / x']);
		expect(models[1].model).toBe('opencode:x');
		expect(claudianModels({ lastSelectedChatModel: { providerId: 'claude', model: 'sonnet' } })[0].label).toBe('Claude / sonnet');
	});
});
