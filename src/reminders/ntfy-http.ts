// Thin Obsidian adapter: the ntfy transport over requestUrl (no CORS issue, works on mobile).
import { requestUrl } from 'obsidian';
import { NtfyClient, type HttpSend } from './ntfy';
import type { ReminderSettings } from './reminder-settings';

export const requestSend: HttpSend = async (req) => {
	const res = await requestUrl({ url: req.url, method: req.method, headers: req.headers, body: req.body, throw: false });
	return { status: res.status, text: res.text };
};

export function ntfyClientFor(s: ReminderSettings, target?: { server: string; topic: string }): NtfyClient {
	return new NtfyClient({ server: target?.server ?? s.ntfy.server, topic: target?.topic ?? s.ntfy.topic, token: s.ntfy.token }, requestSend);
}
