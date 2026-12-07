// Thin Obsidian layer: the calendar links (kept on this device, not in synced settings, because the addresses are
// secret) and reading them with requestUrl, which works on mobile. Events are cached in memory for a few minutes; they
// are fetched when the Events view opens or on Refresh, never on a timer. Errors are kept per link, never thrown.
import { requestUrl, type App } from 'obsidian';
import { eventRange, MAX_LINKS, nextColour, normalizeLinkUrl, parseStoredLinks, type CalendarLink } from './events-model';
import { parseIcs, type CalendarEvent } from './ics';

const LINKS_KEY = 'yearplan-calendar-links';
/** How long read events are reused. */
export const CACHE_MS = 5 * 60_000;

interface Cached {
	at: number;
	rangeKey: string;
	events: CalendarEvent[];
}

export class EventsHub {
	private cache = new Map<string, Cached>();
	private errors = new Map<string, string>();
	private loading: Promise<void> | null = null;

	constructor(private readonly app: App) {}

	/**
	 * Device-only storage: Obsidian's per-vault local storage (1.8.7 and later), else the browser's, keyed by vault.
	 * Never the plugin's data.json, which syncs.
	 */
	private get store(): { load(): unknown; save(v: unknown): void } {
		const app = this.app as unknown as { loadLocalStorage?: (k: string) => unknown; saveLocalStorage?: (k: string, v: unknown) => void; vault: { getName(): string } };
		if (app.loadLocalStorage && app.saveLocalStorage) {
			return { load: () => app.loadLocalStorage?.(LINKS_KEY), save: (v) => app.saveLocalStorage?.(LINKS_KEY, v) };
		}
		const key = `${app.vault.getName()}:${LINKS_KEY}`;
		return {
			load: () => {
				try {
					return JSON.parse(window.localStorage.getItem(key) ?? 'null') as unknown;
				} catch {
					return null;
				}
			},
			save: (v) => (v === null ? window.localStorage.removeItem(key) : window.localStorage.setItem(key, JSON.stringify(v))),
		};
	}

	get links(): CalendarLink[] {
		return parseStoredLinks(this.store.load());
	}

	private save(links: CalendarLink[]): void {
		this.store.save(links.length > 0 ? links : null);
		this.forget();
	}

	/** Adds a link after normalising its address. Throws a readable message when it cannot be added. */
	add(name: string, rawUrl: string): CalendarLink {
		const links = this.links;
		if (links.length >= MAX_LINKS) throw new Error(`Up to ${MAX_LINKS} calendar links can be added.`);
		const url = normalizeLinkUrl(rawUrl);
		if (links.some((l) => l.url === url)) throw new Error('This calendar link is already added.');
		const id = `cal-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
		const link: CalendarLink = { id, name: name.trim() || 'Calendar', url, colour: nextColour(links) };
		this.save([...links, link]);
		return link;
	}

	remove(id: string): void {
		this.save(this.links.filter((l) => l.id !== id));
	}

	/** Drops everything read so far (the next view open fetches again). */
	forget(): void {
		this.cache.clear();
		this.errors.clear();
	}

	/** Events from the cache only, from every link, and the error of each link that failed. No network. */
	snapshot(): { events: CalendarEvent[]; errors: Map<string, string>; loading: boolean } {
		const ids = new Set(this.links.map((l) => l.id));
		const events: CalendarEvent[] = [];
		for (const [id, c] of this.cache) if (ids.has(id)) events.push(...c.events);
		return { events, errors: new Map(this.errors), loading: this.loading !== null };
	}

	private stale(link: CalendarLink, key: string, now: number): boolean {
		const c = this.cache.get(link.id);
		return !c || c.rangeKey !== key || now - c.at >= CACHE_MS;
	}

	/** Reads every link whose cache is stale (all of them when `force`). Never throws; does nothing without links. */
	load(today: string, days: number, force = false): Promise<void> {
		if (this.loading) return this.loading;
		const key = `${today}:${days}`;
		const now = Date.now();
		const links = this.links.filter((l) => force || this.stale(l, key, now));
		if (links.length === 0) return Promise.resolve();
		const { from, to } = eventRange(today, days);
		this.loading = Promise.all(
			links.map(async (link) => {
				try {
					const events = await this.fetchLink(link, from, to);
					this.cache.set(link.id, { at: Date.now(), rangeKey: key, events });
					this.errors.delete(link.id);
				} catch (e) {
					this.cache.delete(link.id);
					this.errors.set(link.id, e instanceof Error ? e.message : 'The calendar could not be read.');
				}
			}),
		).then(() => {
			this.loading = null;
		});
		return this.loading;
	}

	/** Reads one address (not saved) and returns its event count for the range; throws a readable message. */
	async test(rawUrl: string, today: string, days: number): Promise<number> {
		const url = normalizeLinkUrl(rawUrl);
		const { from, to } = eventRange(today, days);
		return (await this.fetchLink({ id: 'test', name: 'Test', url }, from, to)).length;
	}

	private async fetchLink(link: CalendarLink, from: Date, to: Date): Promise<CalendarEvent[]> {
		let res;
		try {
			res = await requestUrl({ url: link.url, method: 'GET', throw: false });
		} catch {
			throw new Error('The calendar could not be reached. Check your connection.');
		}
		if (res.status === 401 || res.status === 403 || res.status === 404) {
			throw new Error(`The calendar link was refused (${res.status}). It may have been reset; copy it again from your calendar.`);
		}
		if (res.status >= 400) throw new Error(`The calendar link could not be read (${res.status}).`);
		try {
			return parseIcs(res.text, link.id, from, to);
		} catch (e) {
			throw new Error(e instanceof Error && /\(\.ics\)/.test(e.message) ? e.message : 'The calendar file could not be understood.');
		}
	}
}
