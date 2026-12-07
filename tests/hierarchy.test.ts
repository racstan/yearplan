import { describe, expect, it } from 'vitest';
import { addBlocker, blockersOf, childrenOf, newTaskId, progressOf } from '../src/tasks/hierarchy';
import { parseTasksInFile } from '../src/tasks/parse';

const FILE = [
	'- [ ] Parent',
	'  - [x] Child A',
	'    - [ ] Grandchild',
	'  - [ ] Child B',
	'- [ ] Sibling',
	'  - [ ] Other child',
].join('\n');
const tasks = parseTasksInFile(FILE, 'a.md');
const by = (d: string) => tasks.find((t) => t.description === d)!;

describe('childrenOf', () => {
	it('is the direct Tasks below with deeper indentation', () => {
		expect(childrenOf(by('Parent'), tasks).map((t) => t.description)).toEqual(['Child A', 'Child B']);
		expect(childrenOf(by('Child A'), tasks).map((t) => t.description)).toEqual(['Grandchild']);
		expect(childrenOf(by('Sibling'), tasks).map((t) => t.description)).toEqual(['Other child']);
	});
	it('ignores other files', () => {
		const other = parseTasksInFile('- [ ] Parent\n  - [ ] Elsewhere', 'b.md');
		expect(childrenOf(by('Parent'), [...tasks, ...other]).length).toBe(2);
	});
	it('is empty for a leaf', () => {
		expect(childrenOf(by('Child B'), tasks)).toEqual([]);
	});
});

describe('progressOf', () => {
	it('counts all descendants', () => {
		expect(progressOf(by('Parent'), tasks)).toEqual({ done: 1, total: 3 });
		expect(progressOf(by('Child B'), tasks)).toEqual({ done: 0, total: 0 });
	});
});

describe('blockersOf', () => {
	const all = parseTasksInFile('- [ ] Design 🆔 d1\n- [x] Spec 🆔 s1\n- [ ] Build ⛔ d1,s1', 'b.md');
	it('lists open Tasks whose id is in dependsOn', () => {
		const build = all.find((t) => t.description === 'Build')!;
		expect(blockersOf(build, all).map((t) => t.description)).toEqual(['Design']);
		expect(blockersOf(all[0], all)).toEqual([]);
	});
});

describe('addBlocker', () => {
	const [design, build] = parseTasksInFile('- [ ] Design\n- [ ] Build', 'c.md');
	it('gives the blocker an id and adds it to dependsOn', () => {
		const r = addBlocker(build, design, [design, build], () => 0)!;
		expect(r.blocker.id).toBe('aaaaaa');
		expect(r.blocked.dependsOn).toEqual(['aaaaaa']);
	});
	it('reuses an existing id and never adds it twice', () => {
		const withId = { ...design, id: 'zz' };
		const once = addBlocker(build, withId, [withId, build])!;
		expect(once.blocked.dependsOn).toEqual(['zz']);
		expect(addBlocker(once.blocked, withId, [withId, build])!.blocked.dependsOn).toEqual(['zz']);
	});
	it('refuses a Task blocking itself', () => {
		expect(addBlocker(build, build, [build])).toBeNull();
	});
	it('picks an unused id', () => {
		const used = { ...design, id: 'aaaaaa' };
		let n = 0;
		expect(newTaskId([used], () => (n++ < 6 ? 0 : 0.5))).not.toBe('aaaaaa');
	});
});
