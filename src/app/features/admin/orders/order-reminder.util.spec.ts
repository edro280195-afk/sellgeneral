import { describe, expect, it } from 'vitest';
import {
  buildReminderRequest,
  draftFromReminder,
  emptyDraft,
  reminderState,
  reminderSummary,
} from './order-reminder.util';

describe('order-reminder.util', () => {
  const now = new Date('2026-12-29T12:00:00');

  it('rechaza borradores sin hora o en el pasado', () => {
    const empty = emptyDraft(now);
    expect(buildReminderRequest(empty, now).error).toBeTruthy();

    const past = { date: '2026-12-29', time: '11:00', leadMinutes: 15, note: '' };
    expect(buildReminderRequest(past, now).error).toContain('ya pasó');
  });

  it('construye la solicitud y detecta si sonará de inmediato', () => {
    const soon = { date: '2026-12-29', time: '12:10', leadMinutes: 30, note: 'Pasa por la tarde' };
    const result = buildReminderRequest(soon, now);
    expect(result.error).toBeUndefined();
    expect(result.soundsNow).toBe(true);
    expect(result.request?.leadMinutes).toBe(30);
    expect(result.request?.note).toBe('Pasa por la tarde');
  });

  it('clasifica el estado pending, due y sent correctamente', () => {
    const pending = {
      id: 1,
      orderId: 10,
      targetAt: '2026-12-29T15:00:00',
      leadMinutes: 30,
      remindAt: '2026-12-29T14:30:00',
      note: null,
      sentAt: null,
      createdAt: '2026-12-29T10:00:00',
    };
    expect(reminderState(pending, now)).toBe('pending');
    expect(reminderState({ ...pending, remindAt: '2026-12-29T11:55:00' }, now)).toBe('due');
    expect(reminderState({ ...pending, sentAt: '2026-12-29T11:56:00' }, now)).toBe('sent');
    expect(reminderSummary(pending, now)).toContain('Hoy');
    expect(draftFromReminder(pending).leadMinutes).toBe(30);
  });
});
