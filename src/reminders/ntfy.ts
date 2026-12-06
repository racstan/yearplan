// ntfy client with an injected transport (Obsidian's requestUrl in the plugin). Never puts the token in errors.

export type HttpRequest = { url: string; method: 'POST' | 'DELETE'; headers: Record<string, string>; body?: string };
export type HttpSend = (req: HttpRequest) => Promise<{ status: number; text: string }>;

export class NtfyError extends Error {
	constructor(
		message: string,
		readonly status: number,
	) {
		super(message);
		this.name = 'NtfyError';
	}
}

export interface NtfyMessage {
	sequenceId: string;
	title: string;
	message: string;
	priority?: 1 | 2 | 3 | 4 | 5;
	tags?: string[];
	click?: string;
	at?: Date;
}

const ID = /^[-_A-Za-z0-9]{1,64}$/;

export class NtfyClient {
	constructor(
		private readonly config: { server: string; topic: string; token: string },
		private readonly send: HttpSend,
	) {}

	private base(): string {
		return this.config.server.trim().replace(/\/+$/, '');
	}

	private headers(): Record<string, string> {
		const h: Record<string, string> = {};
		if (this.config.token) h.Authorization = `Bearer ${this.config.token}`;
		return h;
	}

	private check(topic: string, sequenceId: string): void {
		if (!ID.test(topic)) throw new NtfyError('Invalid ntfy topic: use 1-64 letters, digits, - or _', 0);
		if (!ID.test(sequenceId)) throw new NtfyError('Invalid ntfy sequence ID', 0);
	}

	private async run(req: HttpRequest, okStatuses: number[] = []): Promise<void> {
		const res = await this.send(req);
		if (okStatuses.includes(res.status)) return;
		if (res.status < 200 || res.status >= 300) throw new NtfyError(`ntfy request failed with status ${res.status}`, res.status);
	}

	async publish(msg: NtfyMessage, now: Date): Promise<void> {
		this.check(this.config.topic, msg.sequenceId);
		const body: Record<string, unknown> = {
			topic: this.config.topic,
			title: msg.title,
			message: msg.message,
			priority: msg.priority ?? 3,
			sequence_id: msg.sequenceId,
		};
		if (msg.tags && msg.tags.length > 0) body.tags = msg.tags;
		if (msg.click) body.click = msg.click;
		if (msg.at && msg.at.getTime() - now.getTime() >= 10_000) body.delay = String(Math.floor(msg.at.getTime() / 1000));
		await this.run({
			url: this.base(),
			method: 'POST',
			headers: { ...this.headers(), 'Content-Type': 'application/json' },
			body: JSON.stringify(body),
		});
	}

	/** Cancels a scheduled message; one the server no longer has (404) counts as cancelled. */
	async cancel(sequenceId: string): Promise<void> {
		this.check(this.config.topic, sequenceId);
		await this.run({ url: `${this.base()}/${this.config.topic}/${sequenceId}`, method: 'DELETE', headers: this.headers() }, [404]);
	}
}
