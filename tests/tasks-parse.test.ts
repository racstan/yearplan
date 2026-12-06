import { describe, expect, it } from 'vitest';
import { parseTaskLine, parseTasksInFile } from '../src/tasks/parse';
import { serializeTask } from '../src/tasks/serialize';

const loc = { path: 'a.md', lineNumber: 3 };
const parse = (l: string) => {
	const t = parseTaskLine(l, loc);
	if (!t) throw new Error('not a task: ' + l);
	return t;
};

describe('parseTaskLine', () => {
	it('rejects non-tasks', () => {
		for (const l of ['', 'text', '- item', '- [] x', '[ ] x', '-[ ] x']) expect(parseTaskLine(l, loc)).toBeNull();
	});

	it('reads status, marker, indentation and description', () => {
		const t = parse('  > * [/] Write docs');
		expect(t).toMatchObject({ indentation: '  > ', listMarker: '*', description: 'Write docs', path: 'a.md', lineNumber: 3 });
		expect(t.status).toEqual({ symbol: '/', type: 'IN_PROGRESS' });
		expect(parse('1. [x] a').status.type).toBe('DONE');
		expect(parse('1) [X] a').status.type).toBe('DONE');
		expect(parse('- [-] a').status.type).toBe('CANCELLED');
		expect(parse('- [ ] a').status.type).toBe('TODO');
		expect(parse('- [ ]').description).toBe('');
	});

	it('reads every emoji field', () => {
		const t = parse(
			'- [ ] Do it 🔺 🔁 every week ➕ 2026-01-01 🛫 2026-01-02 ⏳ 2026-01-03 📅 2026-01-04 ❌ 2026-01-05 ✅ 2026-01-06 ⛔ b,c 🆔 a1 ^blk-1',
		);
		expect(t).toMatchObject({
			description: 'Do it',
			priority: 'highest',
			createdDate: '2026-01-01',
			startDate: '2026-01-02',
			scheduledDate: '2026-01-03',
			dueDate: '2026-01-04',
			cancelledDate: '2026-01-05',
			doneDate: '2026-01-06',
			dependsOn: ['b', 'c'],
			id: 'a1',
			blockLink: '^blk-1',
			recurrence: { rule: 'every week', whenDone: false },
		});
	});

	it('reads priorities and alternative emoji', () => {
		expect(parse('- [ ] a ⏫').priority).toBe('high');
		expect(parse('- [ ] a 🔼').priority).toBe('medium');
		expect(parse('- [ ] a 🔽').priority).toBe('low');
		expect(parse('- [ ] a ⏬').priority).toBe('lowest');
		expect(parse('- [ ] a 📆 2026-02-02').dueDate).toBe('2026-02-02');
		expect(parse('- [ ] a 🗓️ 2026-02-02').dueDate).toBe('2026-02-02');
		expect(parse('- [ ] a ⌛ 2026-02-02').scheduledDate).toBe('2026-02-02');
	});

	it('reads the Dataview format with [] and ()', () => {
		const t = parse(
			'- [ ] Do it [priority:: high] [repeat:: every day when done] [created:: 2026-01-01] [start:: 2026-01-02] (scheduled:: 2026-01-03) [due:: 2026-01-04] [cancelled:: 2026-01-05] [completion:: 2026-01-06] [dependsOn:: b,c] [id:: a1]',
		);
		expect(t).toMatchObject({
			description: 'Do it',
			priority: 'high',
			recurrence: { rule: 'every day', whenDone: true },
			createdDate: '2026-01-01',
			startDate: '2026-01-02',
			scheduledDate: '2026-01-03',
			dueDate: '2026-01-04',
			cancelledDate: '2026-01-05',
			doneDate: '2026-01-06',
			dependsOn: ['b', 'c'],
			id: 'a1',
		});
	});

	it('reads fields in any order and keeps tags in the description', () => {
		const t = parse('- [ ] Ship #work 📅 2026-03-01 #urgent ⏫');
		expect(t.description).toBe('Ship #work #urgent');
		expect(t.tags).toEqual(['#work', '#urgent']);
		expect(t.dueDate).toBe('2026-03-01');
		expect(t.priority).toBe('high');
	});

	it('reads yearplan fields', () => {
		const t = parse('- [ ] Plan 📅 2026-04-10 [estimate:: 1h30m] [remind:: due-1d@09:00] [remind:: 2026-04-08 09:00] [goal:: [[Ship v1]]]');
		expect(t.estimateMinutes).toBe(90);
		expect(t.reminders).toEqual([
			{ kind: 'relative', anchor: 'due', offsetMinutes: -1440, atTime: '09:00' },
			{ kind: 'fixed', at: '2026-04-08 09:00' },
		]);
		expect(t.goal).toBe('[[Ship v1]]');
		expect(t.description).toBe('Plan');
		expect(t.dueDate).toBe('2026-04-10');
		expect(parse('- [ ] a [goal:: Ship v1]').goal).toBe('Ship v1');
	});

	it('parses estimate and reminder units', () => {
		expect(parse('- [ ] a [estimate:: 90m]').estimateMinutes).toBe(90);
		expect(parse('- [ ] a [estimate:: 3h]').estimateMinutes).toBe(180);
		expect(parse('- [ ] a [estimate:: 1.5h]').estimateMinutes).toBe(90);
		expect(parse('- [ ] a [remind:: start-2w]').reminders[0]).toEqual({ kind: 'relative', anchor: 'start', offsetMinutes: -20160 });
		expect(parse('- [ ] a [remind:: scheduled-30m]').reminders[0]).toMatchObject({ anchor: 'scheduled', offsetMinutes: -30 });
		expect(parse('- [ ] a [remind:: due+2h]').reminders[0]).toMatchObject({ offsetMinutes: 120 });
	});

	it('leaves malformed fields in the description', () => {
		const t = parse('- [ ] a [estimate:: soon] [remind:: whenever]');
		expect(t.estimateMinutes).toBeNull();
		expect(t.reminders).toEqual([]);
		expect(t.description).toBe('a [estimate:: soon] [remind:: whenever]');
		expect(parse('- [ ] a 📅 2026-13-45').dueDate).toBeNull();
	});

	it('keeps a mid-line field-looking text in the description', () => {
		const t = parse('- [ ] Call 📅 2026-01-01 about the plan');
		expect(t.dueDate).toBeNull();
		expect(t.description).toBe('Call 📅 2026-01-01 about the plan');
	});

	it('does not read a hash in a URL as a tag', () => {
		expect(parse('- [ ] see http://x.com/a#frag').tags).toEqual([]);
	});
});

describe('serializeTask round trip', () => {
	const emoji = [
		'- [ ] Draft Q2 roadmap ⏫ 🔁 every month 🛫 2026-04-01 ⏳ 2026-04-06 📅 2026-04-10 [estimate:: 3h] [remind:: due-1d] [remind:: 2026-04-08 09:00] [goal:: Ship v1]',
		'  - [x] Done thing #tag 📅 2026-01-01 ✅ 2026-01-02 ^abc',
		'1. [-] Dropped ❌ 2026-01-01',
		'> - [/] Quoted 🔼 ➕ 2026-01-01 ⛔ a,b 🆔 c',
		'- [ ] Plain',
		'- [ ] Weird <b>html</b> & "quotes" [[link]] text',
		'- [ ] Every 🔁 every 2 weeks on Monday when done',
		'- [ ] x [remind:: due-2h@09:30] [remind:: scheduled+1w] [goal:: [[Projects/Ship|v1]]]',
	];
	it.each(emoji)('emoji: %s', (l) => {
		expect(serializeTask(parse(l), 'emoji')).toBe(l);
	});

	const dv = [
		'- [ ] Draft [priority:: high] [repeat:: every month] [start:: 2026-04-01] [scheduled:: 2026-04-06] [due:: 2026-04-10] [estimate:: 3h] [remind:: due-1d] [goal:: Ship v1]',
		'- [x] Done [due:: 2026-01-01] [completion:: 2026-01-02] [id:: a1] ^blk',
	];
	it.each(dv)('dataview: %s', (l) => {
		expect(serializeTask(parse(l), 'dataview')).toBe(l);
	});

	it('converts between formats', () => {
		const t = parse('- [ ] a ⏫ 📅 2026-01-01');
		expect(serializeTask(t, 'dataview')).toBe('- [ ] a [priority:: high] [due:: 2026-01-01]');
		expect(serializeTask(parse(serializeTask(t, 'dataview')), 'emoji')).toBe('- [ ] a ⏫ 📅 2026-01-01');
	});

	it('canonicalises estimates', () => {
		expect(serializeTask(parse('- [ ] a [estimate:: 90m]'))).toBe('- [ ] a [estimate:: 1h30m]');
		expect(serializeTask(parse('- [ ] a [estimate:: 45m]'))).toBe('- [ ] a [estimate:: 45m]');
	});
});

describe('parseTasksInFile', () => {
	it('skips frontmatter and code, tracks headings and 0-based line numbers', () => {
		const md = [
			'---',
			'title: x',
			'- [ ] in frontmatter',
			'---',
			'# Top',
			'- [ ] one',
			'```',
			'- [ ] in code',
			'```',
			'## Sub heading ##',
			'- [x] two',
			'~~~md',
			'```',
			'- [ ] still code',
			'~~~',
			'  - [ ] three',
		].join('\r\n');
		const tasks = parseTasksInFile(md, 'n.md');
		expect(tasks.map((t) => [t.description, t.sectionHeading, t.lineNumber])).toEqual([
			['one', 'Top', 5],
			['two', 'Sub heading', 10],
			['three', 'Sub heading', 15],
		]);
	});

	it('handles files without frontmatter terminator and no tasks', () => {
		expect(parseTasksInFile('---\n- [ ] a', 'n.md')).toHaveLength(1);
		expect(parseTasksInFile('hello', 'n.md')).toEqual([]);
	});
});
