/**
 * The home-screen widget contract of the notifications service (src/widgets.ts): the Android app draws the same block
 * tree (push/spec/HomeWidget + SpecRenderer). This page draws it in HTML so the preview is the widget itself.
 */
export type Themed = string | { light?: string; dark?: string };

export type WidgetBlock = {
  type: 'column' | 'row' | 'text' | 'chip' | 'spacer' | 'timer' | 'progress' | 'image' | 'icon';
  children?: WidgetBlock[];
  text?: string;
  size?: number;
  bold?: boolean;
  color?: Themed;
  background?: Themed;
  padding?: [number, number, number, number];
  maxLines?: number;
  url?: string;
  until?: number | string;
  when?: string;
  unless?: string;
  /** New design (frame «bare»): an icon of the app's family, growing rows, rounded surfaces, chip dots, **bold**. */
  name?: string;
  grow?: boolean;
  shape?: 'r14' | 'r16' | 'pill';
  gravity?: 'start' | 'center' | 'end' | 'middle';
  dot?: Themed;
  boldColor?: Themed;
  description?: string;
  /** An icon drawn from the server's own path (24 grid), so a new icon needs no new site or app. */
  path?: string;
  /** icon: the server's own SVG (notifications widgetAssets ICONS via forClient) */
  svg?: { d: string; viewBox?: [number, number]; stroke?: number; fill?: boolean };
  /** image: a picture by URL (the logo), cropped by this fraction on each side, optionally round */
  src?: string;
  crop?: number;
  round?: boolean;
  /** spacer: an explicit box (skeleton bars, tile gaps) */
  width?: number;
  height?: number;
  indeterminate?: boolean;
  /** text: centred in a fixed width (a tile's label) */
  align?: 'start' | 'center' | 'end';
  /** Left out when the widget is narrower / shorter than this (dp), or wider / taller (the compact variant): HomeWidget.fit. */
  hideBelowWidth?: number;
  hideBelowHeight?: number;
  hideAboveWidth?: number;
  hideAboveHeight?: number;
  /** row of tiles: each «itemWidth» wide, as many as fit (at most «maxColumns»), in up to «wrap» rows of «itemHeight» + «rowGap» */
  itemWidth?: number;
  itemHeight?: number;
  wrap?: number;
  rowGap?: number;
  maxColumns?: number;
};

export type WidgetSize = 'small' | 'medium' | 'large' | 'wide' | 'square';

export type WidgetSpec = {
  v: 1;
  title?: string;
  url?: string;
  background?: string;
  /** «bare»: the tree draws everything (header, padding); no frame header of the page's own */
  frame?: 'bare';
  /** ui=2: the frame's own look from the server (background, corner radius, padding) */
  frame_style?: { background?: Themed; radius?: number; padding?: number[] };
  views: Partial<Record<WidgetSize, WidgetBlock>>;
};

/** One setting of a widget kind, as the server describes it (so a new setting needs no new page). */
export type WidgetSetting =
  | { id: string; type: 'select'; title: string; hint?: string; options: { id: string; title: string; description?: string }[]; value: string }
  | { id: string; type: 'switch'; title: string; hint?: string; value: boolean }
  | { id: string; type: 'segment'; title: string; options: { id: string; title: string }[]; value: string }
  | { id: string; type: 'order'; title: string; options: { id: string; title: string; icon?: string }[]; value: string[]; max: number };

/** A widget kind the user can pick, rendered for them now (`preview`), with its settings. */
export type WidgetKindItem = {
  id: string;
  title: string;
  description?: string;
  /** One line on the widget's page: what it shows and when it refreshes. */
  about?: string;
  preview: WidgetSpec;
  settings: WidgetSetting[];
  /** Its place on the page, from the server (the page keeps no list of its own). */
  section: { id: string; title: string };
  order: number;
  /** The sizes this kind is meant for (the server's list); absent = every size. */
  sizes?: WidgetSize[];
};
