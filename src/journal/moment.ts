// Thin adapter: Obsidian's own moment, typed as the callable moment the pure journal modules take.
import { moment } from 'obsidian';
import type { MomentFn } from './period';

export const m = moment as unknown as MomentFn;
