// Pure: the yearplan view's remembered state (mode, date shown, folded rail and sections).
import { isTaskViewId, type TaskViewId } from '../task-views/task-views';
import { isBoardGroup, type BoardGroup } from '../task-views/board-model';
import { isRoadmapGroup, isRoadmapScale, type RoadmapGroup, type RoadmapScale } from '../task-views/roadmap-model';
import { isTableSortKey, type SortDir, type TableSortKey } from '../task-views/table-model';
import { VIEW_MODES, type ViewMode } from './calendar';

export interface ViewState {
	mode: ViewMode;
	/** The task view shown instead of the period mode, or null. */
	taskView: TaskViewId | null;
	/** The custom period instance shown instead of the period mode, or null. */
	customPeriod: { name: string; index: number } | null;
	/** The Saved filter (by name) shown instead of the period mode, or null. */
	savedFilter: string | null;
	/** Month the mini calendar shows ('YYYY-MM-DD', first of the month); '' follows the date shown. */
	miniMonth: string;
	/** 'YYYY-MM-DD' shown last; '' means today. */
	date: string;
	railCollapsed: boolean;
	/** Folded rail sections, by key; true = folded. */
	folded: Record<string, boolean>;
	/** Table view: sorted column (null = file order), direction, and whether done Tasks show. */
	tableSort: TableSortKey | null;
	tableDir: SortDir;
	tableShowDone: boolean;
	/** Board view: what the columns are. */
	boardBy: BoardGroup;
	/** Roadmap view: zoom (Day, Week, Month) and how bars are grouped. */
	roadmapScale: RoadmapScale;
	roadmapBy: RoadmapGroup;
}

export function defaultViewState(): ViewState {
	return { mode: 'month', taskView: null, customPeriod: null, savedFilter: null, miniMonth: '', date: '', railCollapsed: false, folded: {}, tableSort: null, tableDir: 'asc', tableShowDone: false, boardBy: 'status', roadmapScale: 'Week', roadmapBy: 'note' };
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
		taskView: isTaskViewId(s.taskView) ? s.taskView : null,
		customPeriod: s.customPeriod && typeof s.customPeriod.name === 'string' && Number.isInteger(s.customPeriod.index) ? { name: s.customPeriod.name, index: s.customPeriod.index } : null,
		savedFilter: typeof s.savedFilter === 'string' && s.savedFilter !== '' ? s.savedFilter : null,
		miniMonth: typeof s.miniMonth === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s.miniMonth) ? s.miniMonth : '',
		date: typeof s.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s.date) ? s.date : d.date,
		railCollapsed: typeof s.railCollapsed === 'boolean' ? s.railCollapsed : d.railCollapsed,
		folded,
		tableSort: isTableSortKey(s.tableSort) ? s.tableSort : null,
		tableDir: s.tableDir === 'desc' ? 'desc' : 'asc',
		tableShowDone: typeof s.tableShowDone === 'boolean' ? s.tableShowDone : d.tableShowDone,
		boardBy: isBoardGroup(s.boardBy) ? s.boardBy : d.boardBy,
		roadmapScale: isRoadmapScale(s.roadmapScale) ? s.roadmapScale : d.roadmapScale,
		roadmapBy: isRoadmapGroup(s.roadmapBy) ? s.roadmapBy : d.roadmapBy,
	};
}
