import { useCallback, useMemo, useState } from 'react';
import { CALENDAR_STATUS_KEYS } from './status';
import type { CalendarStatusKey } from './status';

export type CalendarStatusPalette = { bg: string; border: string; fg: string };
export type CalendarStatusCustomColors = Partial<Record<CalendarStatusKey, string>>;

const STORAGE_KEY = 'patients-calendar-status-colors';

export const DEFAULT_STATUS_BORDERS: Record<CalendarStatusKey, string> = {
  waiting: '#f59e0b',
  arrived: '#3861fb',
  completed: '#10b981',
  noshow: '#ef4444',
};

const clampByte = (value: number) => Math.max(0, Math.min(255, Math.round(value)));

export function normalizeHex(value: string, fallback: string): string {
  const trimmed = value.trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(trimmed)) return trimmed;
  if (/^#[0-9a-f]{3}$/.test(trimmed)) {
    const [r, g, b] = [trimmed[1], trimmed[2], trimmed[3]];
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  return fallback;
}

const hexToRgb = (hex: string) => {
  const value = parseInt(normalizeHex(hex, '#94a3b8').slice(1), 16);
  return { r: (value >> 16) & 255, g: (value >> 8) & 255, b: value & 255 };
};

const rgbToHex = (r: number, g: number, b: number) =>
  `#${[r, g, b].map(channel => clampByte(channel).toString(16).padStart(2, '0')).join('')}`;

const mixWithWhite = (hex: string, ratio: number) => {
  const { r, g, b } = hexToRgb(hex);
  return rgbToHex(r + (255 - r) * ratio, g + (255 - g) * ratio, b + (255 - b) * ratio);
};

const darken = (hex: string, amount: number) => {
  const { r, g, b } = hexToRgb(hex);
  const factor = 1 - amount;
  return rgbToHex(r * factor, g * factor, b * factor);
};

export const deriveStatusPalette = (border: string): CalendarStatusPalette => {
  const accent = normalizeHex(border, DEFAULT_STATUS_BORDERS.completed);
  return { border: accent, bg: mixWithWhite(accent, 0.9), fg: darken(accent, 0.38) };
};

export const buildStatusPaletteMap = (custom: CalendarStatusCustomColors = {}): Record<CalendarStatusKey, CalendarStatusPalette> =>
  CALENDAR_STATUS_KEYS.reduce((acc, key) => {
    acc[key] = deriveStatusPalette(custom[key] ?? DEFAULT_STATUS_BORDERS[key]);
    return acc;
  }, {} as Record<CalendarStatusKey, CalendarStatusPalette>);

export function readCalendarStatusCustomColors(): CalendarStatusCustomColors {
  if (typeof window === 'undefined') return {};
  try {
    const parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? 'null') as CalendarStatusCustomColors | null;
    if (!parsed || typeof parsed !== 'object') return {};
    const next: CalendarStatusCustomColors = {};
    for (const key of CALENDAR_STATUS_KEYS) {
      const value = parsed[key];
      if (typeof value === 'string' && value.trim()) next[key] = normalizeHex(value, DEFAULT_STATUS_BORDERS[key]);
    }
    return next;
  } catch {
    return {};
  }
}

function writeCalendarStatusCustomColors(colors: CalendarStatusCustomColors): void {
  try {
    if (!CALENDAR_STATUS_KEYS.some(key => Boolean(colors[key]))) window.localStorage.removeItem(STORAGE_KEY);
    else window.localStorage.setItem(STORAGE_KEY, JSON.stringify(colors));
  } catch {
    // storage blocked
  }
}

/** Per-status calendar colours chosen by the doctor (persisted on this device, same key as nelson). */
export function useCalendarStatusColors() {
  const [custom, setCustom] = useState<CalendarStatusCustomColors>(() => readCalendarStatusCustomColors());
  const palettes = useMemo(() => buildStatusPaletteMap(custom), [custom]);
  const setStatusBorderColor = useCallback((key: CalendarStatusKey, border: string) => {
    setCustom(prev => {
      const next = { ...prev, [key]: border };
      writeCalendarStatusCustomColors(next);
      return next;
    });
  }, []);
  const resetStatusColors = useCallback(() => {
    setCustom({});
    writeCalendarStatusCustomColors({});
  }, []);
  const hasCustomColors = CALENDAR_STATUS_KEYS.some(key => Boolean(custom[key]));
  return { palettes, setStatusBorderColor, resetStatusColors, hasCustomColors };
}
