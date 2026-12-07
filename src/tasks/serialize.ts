// Adapted from obsidian-tasks (https://github.com/obsidian-tasks-group/obsidian-tasks), MIT License.
// Copyright (c) 2021 Clare Macrae, Ilyas Landikov and Martin Schenck
import { formatEstimate, formatReminder } from './fields';
import { recurrenceToText } from './recurrence-rule';
import type { Priority, Task } from './task';

export type TaskFormat = 'emoji' | 'dataview';

const PRIORITY_EMOJI: Record<Priority, string> = {
	highest: '🔺',
	high: '⏫',
	medium: '🔼',
	none: '',
	low: '🔽',
	lowest: '⏬',
};

/** Writes a Task as one Markdown line in the Tasks emoji format or its Dataview variant. */
export function serializeTask(task: Task, format: TaskFormat = 'emoji'): string {
	const emoji = format === 'emoji';
	const field = (symbol: string, key: string, value: string | null | undefined): string => {
		if (!value) return '';
		return emoji ? ` ${symbol} ${value}` : ` [${key}:: ${value}]`;
	};
	let out = `${task.indentation}${task.listMarker} [${task.status.symbol}] ${task.description}`;
	if (task.priority !== 'none') out += emoji ? ` ${PRIORITY_EMOJI[task.priority]}` : ` [priority:: ${task.priority}]`;
	out += field('🔁', 'repeat', task.recurrence && recurrenceToText(task.recurrence));
	out += field('➕', 'created', task.createdDate);
	out += field('🛫', 'start', task.startDate);
	out += field('⏳', 'scheduled', task.scheduledDate);
	out += field('📅', 'due', task.dueDate);
	out += field('❌', 'cancelled', task.cancelledDate);
	out += field('✅', 'completion', task.doneDate);
	out += field('⛔', 'dependsOn', task.dependsOn.length ? task.dependsOn.join(',') : null);
	out += field('🆔', 'id', task.id);
	if (task.estimateMinutes !== null) out += ` [estimate:: ${formatEstimate(task.estimateMinutes)}]`;
	if (task.spentMinutes !== null) out += ` [spent:: ${formatEstimate(task.spentMinutes)}]`;
	if (task.clockStart) out += ` [clock:: ${task.clockStart}]`;
	for (const r of task.reminders) out += ` [remind:: ${formatReminder(r)}]`;
	if (task.pinned) out += ' [pinned:: true]';
	if (task.goal) out += ` [goal:: ${task.goal}]`;
	if (task.blockLink) out += ` ${task.blockLink}`;
	return out.trimEnd();
}
