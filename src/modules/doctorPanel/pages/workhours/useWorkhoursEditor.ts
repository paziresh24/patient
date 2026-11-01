import { useCallback, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import type { PanelCenter } from '../../apis/vacation';
import {
  BookingConflict,
  SaveWorkhoursPayload,
  WorkhourItem,
  compareWorkhours,
  deleteBookOutOfWorkhour,
  saveWorkhours,
  useWorkhoursQuery,
} from '../../apis/workhours';
import { WorkhourDateException, splitWorkhoursList } from './dateExceptions';
import {
  DurationMismatchSlot,
  EditableSlot,
  buildDefaultSlot,
  collectDurationMismatchSlots,
  getLongWorkHoursMessage,
  getSuggestedDurationForSlots,
  getWorkhourFieldValidationErrors,
  hasLongWorkDay,
  normalizeEditableSlots,
  patchWorkhourSlot,
  roundToMultipleOf5,
  timeToMinutes,
} from './helpers';
import { toFaNumber } from './jalali';

const normalizeWorkhour = (item: WorkhourItem): EditableSlot => {
  const raw = Number(item.day ?? item.day_of_week ?? 0);
  const day = raw === 0 ? 7 : Math.max(1, Math.min(7, raw));
  const from = (item.from ?? item.from_time ?? item.start ?? '').toString().slice(0, 5);
  const to = (item.to ?? item.to_time ?? item.end ?? '').toString().slice(0, 5);
  return { day, from, to };
};

type Edits = { centerId: string; slots: EditableSlot[]; duration: number };

export type WorkhoursDialog =
  | { type: 'mismatch'; invalidSlots: DurationMismatchSlot[]; effectiveDuration: number }
  | { type: 'long'; message: string; onConfirm: () => void }
  | { type: 'conflict'; conflict: BookingConflict; missingWorkhours: WorkhourItem[] };

const EMPTY_SLOTS: EditableSlot[] = [];
const EMPTY_EXCEPTIONS: WorkhourDateException[] = [];

/** Weekly hours of one center: server data + local edits, and the save flow with nelson's confirmations. */
export const useWorkhoursEditor = (center: PanelCenter | null) => {
  const centerId = center ? String(center.id) : '';
  const query = useWorkhoursQuery(center?.id);
  const [edits, setEdits] = useState<Edits | null>(null);
  const [saving, setSaving] = useState(false);
  const [dialog, setDialog] = useState<WorkhoursDialog | null>(null);
  const savedCallback = useRef<(() => void) | null>(null);

  const server = useMemo(() => {
    if (!query.data) return { weekly: [] as WorkhourItem[], exceptions: EMPTY_EXCEPTIONS, slots: EMPTY_SLOTS, duration: 10 };
    const { weekly, dateExceptions } = splitWorkhoursList(query.data.workhours ?? []);
    const duration = roundToMultipleOf5(typeof query.data.duration === 'number' ? query.data.duration : 10);
    return { weekly, exceptions: dateExceptions, slots: normalizeEditableSlots(weekly.map(normalizeWorkhour), duration), duration };
  }, [query.data]);

  const active = edits && edits.centerId === centerId ? edits : null;
  const slots = active?.slots ?? server.slots;
  const duration = active?.duration ?? server.duration;
  const dirty = !!active;

  const update = useCallback(
    (fn: (base: { slots: EditableSlot[]; duration: number }) => { slots: EditableSlot[]; duration: number }) => {
      setEdits(prev => {
        const base = prev && prev.centerId === centerId ? prev : { centerId, slots: server.slots, duration: server.duration };
        return { centerId, ...fn(base) };
      });
    },
    [centerId, server],
  );

  const setDuration = (mins: number) => update(base => ({ ...base, duration: mins }));

  const updateSlot = (index: number, patch: Partial<EditableSlot>) =>
    update(base => {
      if (index < 0 || index >= base.slots.length) return base;
      const next = [...base.slots];
      next[index] = patchWorkhourSlot(next[index], patch, base.duration);
      return { ...base, slots: normalizeEditableSlots(next, base.duration) };
    });

  const addSlot = (day: number) =>
    update(base => ({
      ...base,
      slots: normalizeEditableSlots([...base.slots, buildDefaultSlot(day, base.duration, base.slots.filter(s => s.day === day))], base.duration),
    }));

  const removeSlot = (index: number) => update(base => ({ ...base, slots: base.slots.filter((_, i) => i !== index) }));

  const setDayActive = (day: number, on: boolean) =>
    update(base => {
      if (on) {
        if (base.slots.some(s => s.day === day)) return base;
        return { ...base, slots: normalizeEditableSlots([...base.slots, buildDefaultSlot(day, base.duration)], base.duration) };
      }
      return { ...base, slots: base.slots.filter(s => s.day !== day) };
    });

  const copyDay = (sourceDay: number, targets: Set<number>) => {
    update(base => {
      const source = base.slots.filter(s => s.day === sourceDay);
      if (source.length === 0) return base;
      const kept = base.slots.filter(s => s.day === sourceDay || !targets.has(s.day));
      const copied: EditableSlot[] = [];
      targets.forEach(d => source.forEach(s => copied.push({ day: d, from: s.from, to: s.to })));
      return { ...base, slots: normalizeEditableSlots([...kept, ...copied], base.duration) };
    });
    toast.success('ساعت کاری با موفقیت کپی شد.');
  };

  const reload = useCallback(async () => {
    const result = await query.refetch();
    return result.isSuccess;
  }, [query]);

  const doSave = async (durationToUse: number, list: EditableSlot[]) => {
    if (!center) return;
    const payload: SaveWorkhoursPayload = {
      center_id: centerId,
      cost: 0,
      duration: durationToUse,
      workHours: list.map(s => ({ day: s.day, from: s.from, to: s.to })),
    };
    try {
      setSaving(true);
      const res = await saveWorkhours(payload);
      const isSuccess = res?.status === 'SUCCESS' || res?.data?.status === 'SUCCESS' || !res?.status;
      toast.success((res?.message && String(res.message).trim()) || (isSuccess ? 'ساعت کاری با موفقیت ذخیره شد.' : 'ساعت کاری ذخیره شد.'));
      await query.refetch();
      setEdits(null);
      const done = savedCallback.current;
      savedCallback.current = null;
      done?.();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'ذخیره ساعت کاری با خطا مواجه شد.');
    } finally {
      setSaving(false);
    }
  };

  const missingWorkhours = (list: EditableSlot[]): WorkhourItem[] => {
    const byDay = new Map<number, EditableSlot[]>();
    list.forEach(s => byDay.set(s.day, [...(byDay.get(s.day) ?? []), s]));
    return server.weekly.filter(old => {
      const day = Number(old.day ?? old.day_of_week ?? 0);
      const daySlots = byDay.get(day);
      if (!daySlots || daySlots.length === 0) return true;
      const oldFrom = timeToMinutes((old.from ?? old.from_time ?? '00:00').toString().slice(0, 5));
      const oldTo = timeToMinutes((old.to ?? old.to_time ?? '00:00').toString().slice(0, 5));
      return !daySlots.some(s => timeToMinutes(s.from) <= oldFrom && timeToMinutes(s.to) >= oldTo);
    });
  };

  const performSave = async (durationToUse: number, list: EditableSlot[]) => {
    if (!center) return;
    try {
      setSaving(true);
      const conflict = await compareWorkhours(
        centerId,
        server.weekly,
        list.map(s => ({ day: s.day, from: s.from, to: s.to })),
      );
      if (conflict) {
        setDialog({ type: 'conflict', conflict, missingWorkhours: missingWorkhours(list) });
        return;
      }
    } catch (err) {
      console.error('Compare workhours error:', err);
    } finally {
      setSaving(false);
    }
    await doSave(durationToUse, list);
  };

  const confirmLongHours = (onConfirm: () => void) =>
    setDialog({
      type: 'long',
      message: getLongWorkHoursMessage(center?.id, (center?.type_id ?? (center as any)?.typeId) as number | undefined),
      onConfirm: () => {
        setDialog(null);
        onConfirm();
      },
    });

  /** Validates, asks the same confirmations as nelson, then saves; `onSaved` runs after a successful save. */
  const save = (onSaved?: () => void) => {
    if (saving) return;
    savedCallback.current = onSaved ?? null;
    const errors = getWorkhourFieldValidationErrors(slots, toFaNumber);
    if (errors.length) {
      toast.error(errors[0]);
      return;
    }
    const invalidSlots = collectDurationMismatchSlots(slots, duration);
    if (invalidSlots.length > 0) {
      setDialog({ type: 'mismatch', invalidSlots, effectiveDuration: duration });
      return;
    }
    if (hasLongWorkDay(slots)) {
      confirmLongHours(() => performSave(duration, slots));
      return;
    }
    performSave(duration, slots);
  };

  const applyMismatchSuggestion = () => {
    if (dialog?.type !== 'mismatch') return;
    const { invalidSlots, effectiveDuration } = dialog;
    const fixed = slots.map((s, i) => {
      const fix = invalidSlots.find(x => x.index === i);
      return fix ? { ...s, to: fix.suggestedTo } : s;
    });
    const next = normalizeEditableSlots(fixed, effectiveDuration);
    setDialog(null);
    update(base => ({ ...base, slots: next }));
    if (hasLongWorkDay(next)) confirmLongHours(() => performSave(effectiveDuration, next));
    else performSave(effectiveDuration, next);
  };

  const editDurationFromMismatch = () => {
    const suggested = getSuggestedDurationForSlots(slots, duration);
    if (suggested != null) {
      setDuration(suggested);
      toast.success('مدت ویزیت با موفقیت تنظیم شد.');
    }
    setDialog(null);
  };

  const saveAfterConflict = () => {
    setDialog(null);
    return doSave(duration, slots);
  };

  const deleteConflictingBookings = async () => {
    if (dialog?.type !== 'conflict') return;
    try {
      setSaving(true);
      await deleteBookOutOfWorkhour(centerId, dialog.conflict, dialog.missingWorkhours);
      setDialog(null);
      await doSave(duration, slots);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'خطا در حذف نوبت‌ها.');
      setSaving(false);
    }
  };

  return {
    isLoading: query.isLoading,
    isError: query.isError,
    slots,
    duration,
    dirty,
    saving,
    dateExceptions: server.exceptions,
    dialog,
    closeDialog: () => setDialog(null),
    reload,
    setDuration,
    updateSlot,
    addSlot,
    removeSlot,
    setDayActive,
    copyDay,
    save,
    applyMismatchSuggestion,
    editDurationFromMismatch,
    saveAfterConflict,
    deleteConflictingBookings,
  };
};
