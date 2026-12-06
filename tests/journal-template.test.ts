import moment from 'moment';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { defaultTemplate, renderTemplate, type TemplateContext } from '../src/journal/template';

beforeAll(() => void moment.locale('en-gb'));
afterAll(() => void moment.locale('en'));

const ctx = (): TemplateContext => ({
	period: 'day',
	date: moment('2026-12-06', 'YYYY-MM-DD'), // a Sunday
	title: '2026-12-06',
	now: moment('2026-12-06 14:35', 'YYYY-MM-DD HH:mm'),
	links: { up: '2026-W49', prev: '2026-12-05', next: '2026-12-07', year: '2026' },
});
const r = (t: string) => renderTemplate(t, ctx());

describe('renderTemplate', () => {
	it('renders date, title and time', () => {
		expect(r('{{date}}')).toBe('2026-12-06');
		expect(r('{{date:dddd, D MMMM}}')).toBe('Sunday, 6 December');
		expect(r('{{ title }}')).toBe('2026-12-06');
		expect(r('{{time}}')).toBe('14:35');
		expect(r('{{time:h:mm A}}')).toBe('2:35 PM');
	});
	it('renders yesterday and tomorrow', () => {
		expect(r('{{yesterday}} {{tomorrow}}')).toBe('2026-12-05 2026-12-07');
		expect(r('{{tomorrow:DD/MM}}')).toBe('07/12');
	});
	it('renders weekday tokens for the week of the note', () => {
		expect(r('{{monday}}')).toBe('2026-11-30');
		expect(r('{{wednesday:MM-DD}}')).toBe('12-02');
		expect(r('{{sunday}}')).toBe('2026-12-06');
	});
	it('renders links as wikilinks', () => {
		expect(r('{{prev}} {{up}} {{next}} {{year}}')).toBe('[[2026-12-05]] [[2026-W49]] [[2026-12-07]] [[2026]]');
	});
	it('renders a missing link as empty and leaves unknown tokens', () => {
		const c = ctx();
		c.links = {};
		expect(renderTemplate('a{{up}}b {{nope}}', c)).toBe('ab {{nope}}');
	});
	it('has built-in defaults per period', () => {
		expect(defaultTemplate('day')).toContain('```yearplan-carryover');
		expect(defaultTemplate('day')).toContain('← {{prev}} · ↑ {{up}} · {{next}} →');
		expect(defaultTemplate('year')).toContain('## Goals');
		expect(defaultTemplate('week')).not.toContain('yearplan-carryover');
	});
});
