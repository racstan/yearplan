// Pure: the yearplan view's remembered state (mode, date shown, folded rail, sections and goal nodes).
import { VIEW_MODES, type ViewMode } from './calendar';

export interface ViewState {
	mode: ViewMode;
	/** 'YYYY-MM-DD' shown last; '' means today. */
	date: string;
	railCollapsed: boolean;
	/** Folded rail sections and goal-tree nodes, by key; true = folded. */
	folded: Record<string, boolean>;
}

export function defaultViewState(): ViewState {
	return { mode: 'month', date: '', railCollapsed: false, folded: {} };
}

export function normalizeViewState(saved: unknown): ViewState {
	const s = (saved && typeof saved === 'object' ? saved : {}) as Partial<ViewState>;
	const d = defaultViewState();
	const folded: Record<string, boolean> = {};
	if (s.folded && typeof s.folded === 'object') {
		for (const [k, v] of Object.entries(s.folded)) if (typeof v === 'boolean') folded[k] = v;
	}
	return {
		mode: VIEW_MODES.includes(s.mode as ViewMode) ? (s.mode as ViewMode) : d.mode,
		date: typeof s.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s.date) ? s.date : d.date,
		railCollapsed: typeof s.railCollapsed === 'boolean' ? s.railCollapsed : d.railCollapsed,
		folded,
	};
}
