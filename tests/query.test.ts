import moment from 'moment';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { countTasks, parseQuery, runQuery } from '../src/query/query';
import { normalizeSavedFilters, tableQueryText } from '../src/query/saved-filters';
import { parseTasksInFile } from '../src/tasks/parse';
import { serializeTask } from '../src/tasks/serialize';

beforeAll(() => moment.locale('en-gb'));
afterAll(() => moment.locale('en'));

const md = [
	'- [ ] Alpha 📅 2026-03-02 ⏫ #work',
	'- [ ] Beta ⏳ 2026-03-03 #home',
	'- [x] Gamma 📅 2026-03-02 ✅ 2026-03-02',
	'- [ ] Delta 🔁 every week 📅 2026-03-10 🔽',
	'- [ ] Epsilon',
].join('\n');
const tasks = parseTasksInFile(md, 'notes/n.md');
const run = (q: string, today = '2026-03-02') => runQuery(parseQuery(q), tasks, today, moment).flatMap((g) => g.tasks.map((t) => t.description.split(' ')[0]));

describe('parseQuery', () => {
	it('reads every instruction, any case, and skips comments and blanks', () => {
		const q = parseQuery('# note\n\nNOT DONE\nDue Before 2026-03-05\nsort by due reverse\ngroup by tag\nlimit 3');
		expect(q.errors).toEqual([]);
		expect(q.filters).toHaveLength(2);
		expect(q.sort).toEqual([{ key: 'due', reverse: true }]);
		expect(q.groupBy).toBe('tag');
		expect(q.limit).toBe(3);
	});
	it('collects unknown lines and bad dates in errors but keeps the rest', () => {
		const q = parseQuery('not done\nwibble\ndue before someday');
		expect(q.filters).toHaveLength(1);
		expect(q.errors).toHaveLength(2);
		expect(q.errors[0]).toContain('Line 2');
	});
	it('rejects an unknown priority name', () => {
		expect(parseQuery('priority is purple').errors).toHaveLength(1);
	});
});

describe('runQuery filters', () => {
	it('done / not done', () => {
		expect(run('done')).toEqual(['Gamma']);
		expect(run('not done')).toHaveLength(4);
	});
	it('date before, after and on', () => {
		expect(run('due before 2026-03-10')).toEqual(['Alpha', 'Gamma']);
		expect(run('due after 2026-03-02')).toEqual(['Delta']);
		expect(run('due on today')).toEqual(['Alpha', 'Gamma']);
		expect(run('scheduled on tomorrow')).toEqual(['Beta']);
		expect(run('happens before tomorrow')).toEqual(['Alpha', 'Gamma']);
	});
	it('date ranges follow the locale week', () => {
		expect(run('due this week')).toEqual(['Alpha', 'Gamma']);
		expect(run('due next week')).toEqual(['Delta']);
		expect(run('due this month')).toEqual(['Alpha', 'Gamma', 'Delta']);
		expect(run('due today')).toEqual(['Alpha', 'Gamma']);
	});
	it('has / no date', () => {
		expect(run('no due date')).toEqual(['Beta', 'Epsilon']);
		expect(run('has scheduled date')).toEqual(['Beta']);
		expect(run('no start date')).toHaveLength(5);
	});
	it('priority is, above and below', () => {
		expect(run('priority is high')).toEqual(['Alpha']);
		expect(run('priority is above none')).toEqual(['Alpha']);
		expect(run('priority is below none')).toEqual(['Delta']);
		expect(run('priority is none')).toEqual(['Beta', 'Gamma', 'Epsilon']);
	});
	it('tag, path, description and recurring', () => {
		expect(run('tag includes #work')).toEqual(['Alpha']);
		expect(run('tag does not include #work')).toHaveLength(4);
		expect(run('path includes NOTES/')).toHaveLength(5);
		expect(run('path does not include notes')).toEqual([]);
		expect(run('description includes ELTA')).toEqual(['Delta']);
		expect(run('is recurring')).toEqual(['Delta']);
	});
	it('all filters must hold', () => {
		expect(run('not done\ndue before 2026-03-10')).toEqual(['Alpha']);
	});
});

describe('runQuery sort, limit and group', () => {
	it('sorts with empty values last, and reverses', () => {
		expect(run('sort by due')).toEqual(['Alpha', 'Gamma', 'Delta', 'Beta', 'Epsilon']);
		expect(run('sort by due reverse')).toEqual(['Delta', 'Alpha', 'Gamma', 'Beta', 'Epsilon']);
		expect(run('sort by priority')[0]).toBe('Alpha');
		expect(run('sort by description reverse')[0]).toBe('Gamma');
	});
	it('applies a second sort as tie-breaker', () => {
		expect(run('sort by due\nsort by description reverse').slice(0, 2)).toEqual(['Gamma', 'Alpha']);
	});
	it('limits before grouping', () => {
		expect(run('sort by description\nlimit 2')).toEqual(['Alpha', 'Beta']);
	});
	it('groups by due with an empty group last', () => {
		const groups = runQuery(parseQuery('not done\ngroup by due'), tasks, '2026-03-02', moment);
		expect(groups.map((g) => g.label)).toEqual(['2026-03-02', '2026-03-10', 'No due date']);
		expect(groups[0].date).toBe('2026-03-02');
		expect(countTasks(groups)).toBe(4);
	});
	it('groups by tag, listing a Task under each tag, and by priority and status', () => {
		const byTag = runQuery(parseQuery('group by tag'), tasks, '2026-03-02', moment);
		expect(byTag.map((g) => g.label)).toEqual(['#home', '#work', 'No tag']);
		expect(runQuery(parseQuery('group by priority'), tasks, '2026-03-02', moment)[0].label).toBe('High');
		expect(runQuery(parseQuery('group by status'), tasks, '2026-03-02', moment).map((g) => g.label)).toEqual(['To do', 'Done']);
	});
	it('returns no groups when nothing matches, and one unlabelled group otherwise', () => {
		expect(runQuery(parseQuery('description includes zzz'), tasks, '2026-03-02', moment)).toEqual([]);
		expect(runQuery(parseQuery(''), tasks, '2026-03-02', moment)).toHaveLength(1);
	});
});

describe('saved filters', () => {
	it('normalizes: drops no-name and duplicate names, keeps query text', () => {
		const out = normalizeSavedFilters([{ name: ' A ', query: 'done' }, { name: 'a', query: 'x' }, { name: '', query: '' }, null, { name: 'B' }]);
		expect(out).toEqual([{ name: 'A', query: 'done' }, { name: 'B', query: '' }]);
		expect(normalizeSavedFilters('nope')).toEqual([]);
	});
	it('turns the Table filter and sort into a query that parses', () => {
		const text = tableQueryText('buy milk', 'due', 'desc', false);
		expect(text).toBe('not done\ndescription includes buy\ndescription includes milk\nsort by due reverse');
		expect(parseQuery(text).errors).toEqual([]);
	});
});

describe('pinned field', () => {
	it('parses and writes [pinned:: true] and ignores other values', () => {
		const [t] = parseTasksInFile('- [ ] Do it 📅 2026-03-02 [pinned:: true]', 'a.md');
		expect(t.pinned).toBe(true);
		expect(t.description).toBe('Do it');
		expect(serializeTask(t)).toBe('- [ ] Do it 📅 2026-03-02 [pinned:: true]');
		expect(serializeTask({ ...t, pinned: false })).toBe('- [ ] Do it 📅 2026-03-02');
		const [u] = parseTasksInFile('- [ ] Do it (pinned:: true) #x', 'a.md');
		expect(u.pinned).toBe(true);
		expect(u.tags).toEqual(['#x']);
		const [v] = parseTasksInFile('- [ ] Do it [pinned:: false]', 'a.md');
		expect(v.pinned).toBe(false);
		expect(v.description).toContain('pinned');
	});
});
