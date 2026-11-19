import * as React from 'react';
import { isPsychologist } from './isPsychologist';

/**
 * Wording for psychologists: they hold «جلسه» (sessions), not «ویزیت» (a medical visit).
 * Doctors keep their current copy — every helper here is a no-op unless the profile is a psychologist's.
 */

type AnyExpertises = {
  group_expertises?: Array<{ en_slug?: string | null; name?: string | null } | null> | null;
  expertises?: unknown;
} | null;

const PSYCHOLOGY_SLUG = 'psychology';

const groupsOfExpertiseList = (list: unknown): Array<{ en_slug?: string | null; name?: string | null }> => {
  if (!Array.isArray(list)) return [];
  return list.flatMap(item => {
    const groups = (item as any)?.expertise_groups ?? (item as any)?.groups;
    return Array.isArray(groups) ? groups : [];
  });
};

/**
 * Works with both profile shapes: the profile page (`group_expertises`) and the booking page
 * (`expertises[].expertise_groups`).
 */
export const isPsychologistProfile = (expertises?: AnyExpertises | any): boolean => {
  if (!expertises) return false;
  if (isPsychologist(expertises)) return true;
  const list = Array.isArray(expertises) ? expertises : expertises.expertises;
  return groupsOfExpertiseList(list).some(group => group?.en_slug === PSYCHOLOGY_SLUG);
};

const PSYCHOLOGY_GROUP_NAME = 'روانشناسی';

/**
 * Search result cards: the doctor's expertise groups carry only the Persian name (no `en_slug`).
 * Accepts the `expertises` array or `{ expertises }`. «روانپزشکی» is a different group and is not matched.
 */
export const isPsychologistSearchExpertises = (expertises?: unknown): boolean => {
  const list = Array.isArray(expertises) ? expertises : (expertises as { expertises?: unknown } | null | undefined)?.expertises;
  return groupsOfExpertiseList(list).some(group => group?.en_slug === PSYCHOLOGY_SLUG || group?.name === PSYCHOLOGY_GROUP_NAME);
};

/** The online-visit button of a search card reads «جلسه آنلاین» for a psychologist; every other title is unchanged. */
export const searchActionTitleFor = (title: string, expertises?: unknown): string =>
  title === 'ویزیت آنلاین' && isPsychologistSearchExpertises(expertises) ? 'جلسه آنلاین' : title;

/**
 * Last resort for screens that only carry the expertise's display name (the invoice).
 * «روان‌پزشک» is intentionally not matched.
 */
export const isPsychologistExpertiseName = (name?: string | null): boolean => !!name && /روان‌?شناس/.test(name);

// Order matters: the longer phrases must run before the shorter ones they contain.
const SESSION_REPLACEMENTS: Array<[string, string]> = [
  ['پرداخت و شروع ویزیت', 'پرداخت و شروع جلسه'],
  ['شروع ویزیت آنلاین', 'شروع جلسه آنلاین'],
  ['شروع ویزیت با ', 'شروع جلسه با '],
  ['آنلاین ویزیت شوید', 'جلسه آنلاین'],
  ['ویزیت آنلاین', 'جلسه آنلاین'],
  ['با این پزشک', 'با این درمانگر'],
];

/** The exact label «شروع ویزیت» (invoice button / fallback label) on its own. */
const EXACT_REPLACEMENTS: Record<string, string> = {
  'شروع ویزیت': 'شروع جلسه',
};

export const toSessionWording = (text: string): string => {
  if (!text) return text;
  const exact = EXACT_REPLACEMENTS[text.trim()];
  if (exact) return exact;
  return SESSION_REPLACEMENTS.reduce((acc, [from, to]) => (acc.includes(from) ? acc.split(from).join(to) : acc), text);
};

/** Applies `map` to every string inside a React node tree. */
export const mapTextInNode = (node: React.ReactNode, map: (text: string) => string): React.ReactNode => {
  if (typeof node === 'string') return map(node);
  if (Array.isArray(node)) return React.Children.map(node, child => mapTextInNode(child, map));
  if (React.isValidElement<{ children?: React.ReactNode }>(node) && node.props.children != null) {
    return React.cloneElement(node, undefined, mapTextInNode(node.props.children, map));
  }
  return node;
};

/** Applies `toSessionWording` to every string inside a React node tree. */
export const mapSessionWordingInNode = (node: React.ReactNode): React.ReactNode => mapTextInNode(node, toSessionWording);

/** `text` for a psychologist, unchanged for everyone else. */
export const sessionWordingFor = (isPsy: boolean, text: string): string => (isPsy ? toSessionWording(text) : text);
