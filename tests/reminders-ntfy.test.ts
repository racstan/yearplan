import { describe, expect, it } from 'vitest';
import { NtfyClient, NtfyError, type HttpRequest } from '../src/reminders/ntfy';
import { contentHash, planSync, type QueueState } from '../src/reminders/ntfy-queue';
import type { ReminderMoment } from '../src/reminders/schedule';

const NOW = new Date(2026, 9, 12, 10, 0);
const plus = (ms: number) => new Date(NOW.getTime() + ms);
const HOUR = 3_600_000;

function client(token = '', status = 200, server = 'https://ntfy.example.com/') {
	const calls: HttpRequest[] = [];
	const c = new NtfyClient({ server, topic: 'my-topic', token }, async (req) => {
		calls.push(req);
		return { status, text: 'body' };
	});
	return { c, calls };
}

describe('NtfyClient.publish', () => {
	it('posts JSON to the server root with a delay and no auth header without a token', async () => {
		const { c, calls } = client();
		const at = plus(HOUR);
		await c.publish({ sequenceId: 'abc-1', title: 'T', message: 'M', priority: 4, tags: ['bell'], click: 'obsidian://x', at }, NOW);
		expect(calls).toHaveLength(1);
		expect(calls[0].method).toBe('POST');
		expect(calls[0].url).toBe('https://ntfy.example.com');
		expect(calls[0].headers).toEqual({ 'Content-Type': 'application/json' });
		expect(JSON.parse(calls[0].body ?? '')).toEqual({
			topic: 'my-topic',
			title: 'T',
			message: 'M',
			priority: 4,
			tags: ['bell'],
			click: 'obsidian://x',
			sequence_id: 'abc-1',
			delay: String(Math.floor(at.getTime() / 1000)),
		});
	});
	it('sends the bearer token when set', async () => {
		const { c, calls } = client('tk_secret');
		await c.publish({ sequenceId: 'a', title: 'T', message: 'M' }, NOW);
		expect(calls[0].headers.Authorization).toBe('Bearer tk_secret');
	});
	it('sends no delay when the moment is under 10 seconds away or in the past', async () => {
		const { c, calls } = client();
		await c.publish({ sequenceId: 'a', title: 'T', message: 'M', at: plus(9_000) }, NOW);
		await c.publish({ sequenceId: 'a', title: 'T', message: 'M', at: plus(-60_000) }, NOW);
		await c.publish({ sequenceId: 'a', title: 'T', message: 'M', at: plus(10_000) }, NOW);
		expect(JSON.parse(calls[0].body ?? '')).not.toHaveProperty('delay');
		expect(JSON.parse(calls[1].body ?? '')).not.toHaveProperty('delay');
		expect(JSON.parse(calls[2].body ?? '')).toHaveProperty('delay');
	});
	it('throws an NtfyError with the status and never the token', async () => {
		const { c } = client('tk_secret', 403);
		const err = await c.publish({ sequenceId: 'a', title: 'T', message: 'M' }, NOW).catch((e: unknown) => e);
		expect(err).toBeInstanceOf(NtfyError);
		expect((err as NtfyError).status).toBe(403);
		expect((err as NtfyError).message).not.toContain('tk_secret');
	});
	it('validates topic and sequence ID', async () => {
		const bad = new NtfyClient({ server: 'https://ntfy.sh', topic: 'has space', token: '' }, async () => ({ status: 200, text: '' }));
		await expect(bad.publish({ sequenceId: 'a', title: 'T', message: 'M' }, NOW)).rejects.toBeInstanceOf(NtfyError);
		await expect(bad.cancel('a')).rejects.toBeInstanceOf(NtfyError);
		const empty = new NtfyClient({ server: 'https://ntfy.sh', topic: '', token: '' }, async () => ({ status: 200, text: '' }));
		await expect(empty.cancel('a')).rejects.toBeInstanceOf(NtfyError);
		const long = new NtfyClient({ server: 'https://ntfy.sh', topic: 'a'.repeat(65), token: '' }, async () => ({ status: 200, text: '' }));
		await expect(long.cancel('a')).rejects.toBeInstanceOf(NtfyError);
		const { c } = client();
		await expect(c.cancel('bad/id')).rejects.toBeInstanceOf(NtfyError);
	});
});

describe('NtfyClient.cancel', () => {
	it('deletes <server>/<topic>/<sequenceId> with the token', async () => {
		const { c, calls } = client('tk_secret');
		await c.cancel('abc-1');
		expect(calls[0]).toEqual({
			url: 'https://ntfy.example.com/my-topic/abc-1',
			method: 'DELETE',
			headers: { Authorization: 'Bearer tk_secret' },
		});
	});
	it('throws on a non-2xx status', async () => {
		const { c } = client('', 500);
		await expect(c.cancel('a')).rejects.toMatchObject({ status: 500 });
	});
	it('counts a message the server no longer has (404) as cancelled', async () => {
		const { c } = client('', 404);
		await expect(c.cancel('a')).resolves.toBeUndefined();
	});
});

function moment(key: string, at: Date, body = 'Due today', over: Partial<ReminderMoment> = {}): ReminderMoment {
	return { key, kind: 'relative', at, task: null, title: 'Task', body, priority: 3, ...over };
}

describe('planSync', () => {
	it('publishes new moments within the horizon and records them', () => {
		const m = moment('a', plus(HOUR));
		const r = planSync({}, [m], NOW, 72);
		expect(r.publish).toEqual([m]);
		expect(r.cancel).toEqual([]);
		expect(r.next).toEqual({ a: { at: m.at.getTime(), hash: contentHash(m) } });
	});
	it('does nothing for an unchanged moment', () => {
		const m = moment('a', plus(HOUR));
		const r = planSync({ a: { at: m.at.getTime(), hash: contentHash(m) } }, [m], NOW, 72);
		expect(r.publish).toEqual([]);
		expect(r.cancel).toEqual([]);
		expect(Object.keys(r.next)).toEqual(['a']);
	});
	it('republishes when the time or content changed', () => {
		const old = moment('a', plus(HOUR));
		const state: QueueState = { a: { at: old.at.getTime(), hash: contentHash(old) } };
		expect(planSync(state, [moment('a', plus(2 * HOUR))], NOW, 72).publish).toHaveLength(1);
		expect(planSync(state, [moment('a', plus(HOUR), 'Due Mon 12 Oct')], NOW, 72).publish).toHaveLength(1);
		expect(planSync(state, [moment('a', plus(HOUR), 'Due today', { priority: 4 })], NOW, 72).publish).toHaveLength(1);
		expect(planSync(state, [moment('a', plus(HOUR), 'Due today', { title: 'Other' })], NOW, 72).publish).toHaveLength(1);
	});
	it('cancels a queued moment that is gone and still in the future', () => {
		const state: QueueState = { gone: { at: plus(HOUR).getTime(), hash: 'x' } };
		const r = planSync(state, [], NOW, 72);
		expect(r.cancel).toEqual(['gone']);
		expect(r.next).toEqual({});
	});
	it('drops a gone moment whose time has passed without cancelling', () => {
		const state: QueueState = { old: { at: plus(-HOUR).getTime(), hash: 'x' } };
		const r = planSync(state, [], NOW, 72);
		expect(r.cancel).toEqual([]);
		expect(r.next).toEqual({});
	});
	it('ignores wanted moments in the past or beyond the horizon', () => {
		const wanted = [moment('past', plus(-HOUR)), moment('now', NOW), moment('edge', plus(72 * HOUR)), moment('far', plus(72 * HOUR + 1000))];
		const r = planSync({}, wanted, NOW, 72);
		expect(r.publish.map((m) => m.key)).toEqual(['edge']);
	});
	it('cancels a queued moment that fell out of the horizon but is still in the future', () => {
		const state: QueueState = { far: { at: plus(100 * HOUR).getTime(), hash: 'x' } };
		const r = planSync(state, [moment('far', plus(100 * HOUR))], NOW, 72);
		expect(r.cancel).toEqual(['far']);
		expect(r.publish).toEqual([]);
	});
});
