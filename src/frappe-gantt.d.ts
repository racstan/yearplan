// Minimal types for frappe-gantt (MIT, https://github.com/frappe/gantt): only what the Roadmap view uses.
declare module 'frappe-gantt' {
	export interface GanttTask {
		id: string;
		name: string;
		/** 'YYYY-MM-DD'; a task ending at 00:00 is drawn to the end of that day. */
		start: string;
		end: string;
		progress?: number;
		custom_class?: string;
	}

	export interface GanttOptions {
		view_mode?: string;
		view_mode_select?: boolean;
		today_button?: boolean;
		popup?: false;
		readonly_progress?: boolean;
		bar_height?: number;
		padding?: number;
		infinite_padding?: boolean;
		scroll_to?: string;
		lines?: 'none' | 'vertical' | 'horizontal' | 'both';
		on_click?: (task: GanttTask) => void;
		on_date_change?: (task: GanttTask, start: Date, end: Date) => void;
	}

	export default class Gantt {
		constructor(element: HTMLElement | SVGElement | string, tasks: GanttTask[], options?: GanttOptions);
		$container: HTMLElement;
		scroll_current(): void;
		change_view_mode(mode?: string, maintainPos?: boolean): void;
	}
}
