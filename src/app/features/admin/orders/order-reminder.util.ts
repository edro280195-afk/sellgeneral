import type { OrderReminderDto, SaveOrderReminderRequest } from '../../../core/models';

export const REMINDER_LEAD_OPTIONS: ReadonlyArray<{ value: number; label: string }> = [
  { value: 0, label: 'A la hora exacta' },
  { value: 15, label: '15 min antes' },
  { value: 30, label: '30 min antes' },
  { value: 60, label: '1 hora antes' }
];

export const DEFAULT_REMINDER_LEAD = 30;
export const MAX_REMINDER_NOTE = 500;
const PAST_TOLERANCE_MS = 2 * 60_000;

export interface ReminderDraft {
  date: string;
  time: string;
  leadMinutes: number;
  note: string;
}

export type ReminderState = 'pending' | 'due' | 'sent';

const pad = (n: number): string => String(n).padStart(2, '0');

export function toDateInputValue(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function toTimeInputValue(date: Date): string {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function emptyDraft(now: Date): ReminderDraft {
  return { date: toDateInputValue(now), time: '', leadMinutes: DEFAULT_REMINDER_LEAD, note: '' };
}

export function draftFromReminder(reminder: OrderReminderDto): ReminderDraft {
  const target = new Date(reminder.targetAt);
  return {
    date: toDateInputValue(target),
    time: toTimeInputValue(target),
    leadMinutes: reminder.leadMinutes,
    note: reminder.note ?? ''
  };
}

export function draftTarget(draft: ReminderDraft): Date | null {
  if (!draft.date || !draft.time) return null;
  const target = new Date(`${draft.date}T${draft.time}`);
  return Number.isNaN(target.getTime()) ? null : target;
}

export function draftRemindAt(draft: ReminderDraft): Date | null {
  const target = draftTarget(draft);
  return target ? new Date(target.getTime() - draft.leadMinutes * 60_000) : null;
}

export interface BuiltReminderRequest {
  request?: SaveOrderReminderRequest;
  error?: string;
  soundsNow?: boolean;
}

export function buildReminderRequest(draft: ReminderDraft, now: Date): BuiltReminderRequest {
  if (!draft.date) return { error: 'Elige el día que pidió la clienta.' };
  if (!draft.time) return { error: 'Pon la hora que pidió la clienta.' };

  const target = draftTarget(draft);
  if (!target) return { error: 'La fecha u hora no es válida.' };

  if (target.getTime() < now.getTime() - PAST_TOLERANCE_MS) {
    return { error: 'Esa hora ya pasó. Elige una hora futura.' };
  }

  const note = draft.note.trim();
  if (note.length > MAX_REMINDER_NOTE) {
    return { error: `La nota no puede pasar de ${MAX_REMINDER_NOTE} caracteres.` };
  }

  const remindAt = new Date(target.getTime() - draft.leadMinutes * 60_000);
  return {
    request: {
      targetAt: target.toISOString(),
      leadMinutes: draft.leadMinutes,
      ...(note ? { note } : {})
    },
    soundsNow: remindAt.getTime() <= now.getTime()
  };
}

export function reminderState(reminder: OrderReminderDto, now: Date): ReminderState {
  if (reminder.sentAt) return 'sent';
  return new Date(reminder.remindAt).getTime() <= now.getTime() ? 'due' : 'pending';
}

export function formatClock(date: Date): string {
  const hour12 = date.getHours() % 12 === 0 ? 12 : date.getHours() % 12;
  return `${hour12}:${pad(date.getMinutes())} ${date.getHours() < 12 ? 'am' : 'pm'}`;
}

export function formatDayLabel(date: Date, now: Date): string {
  const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOf(date) - startOf(now)) / 86_400_000);
  if (days === 0) return 'hoy';
  if (days === 1) return 'mañana';
  if (days === -1) return 'ayer';
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}`;
}

export function reminderSummary(reminder: OrderReminderDto, now: Date): string {
  const target = new Date(reminder.targetAt);
  const day = formatDayLabel(target, now);
  const head = `${day.charAt(0).toUpperCase()}${day.slice(1)} ${formatClock(target)}`;
  if (reminder.leadMinutes === 0) return head;
  return `${head} · aviso ${formatClock(new Date(reminder.remindAt))}`;
}

export function draftPreview(draft: ReminderDraft, now: Date): string {
  const remindAt = draftRemindAt(draft);
  if (!remindAt) return '';
  if (remindAt.getTime() <= now.getTime()) return 'Sonará de inmediato al guardar.';
  return `Sonará ${formatDayLabel(remindAt, now)} a las ${formatClock(remindAt)}.`;
}
