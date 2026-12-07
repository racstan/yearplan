// "Blocked by…": a fuzzy picker over the other open Tasks.
import { FuzzySuggestModal, type App } from 'obsidian';
import { isOpen, type Task } from '../tasks/task';

export class BlockerPicker extends FuzzySuggestModal<Task> {
	private readonly choices: Task[];

	constructor(
		app: App,
		private readonly blocked: Task,
		all: readonly Task[],
		private readonly onPick: (blocker: Task) => void,
	) {
		super(app);
		this.choices = all.filter((t) => isOpen(t) && !(t.path === blocked.path && t.lineNumber === blocked.lineNumber));
		this.setPlaceholder('Pick the task that blocks this one');
	}

	getItems(): Task[] {
		return this.choices;
	}

	getItemText(task: Task): string {
		return `${task.description}  ·  ${task.path.replace(/\.md$/, '')}`;
	}

	onChooseItem(task: Task): void {
		this.onPick(task);
	}
}
