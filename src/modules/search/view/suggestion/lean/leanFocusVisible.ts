/* `useTrigger('useFocusVisibleWithin', { isTextInput: false })` of @plasmicapp/react-web — react-aria's
 * `useFocusRing({ within: true })` — for the home island, ported from react-aria 3.49 (useFocusVisible, useFocusWithin,
 * useFocusRing), whose chunk (lib-react-aria, ~100 KB) the island no longer loads. Same global modality rules (keyboard /
 * pointer / virtual; a programmatic focus() keeps the modality), same focus-within tracking (portal events ignored, a
 * removed field counts as blurred when focus lands elsewhere).
 * Left out: Firefox's iframe window/document focus quirk, `openLink.isOpening`, the synthetic blur of a field disabled
 * while focused — none can happen in the search box. The class it drives (`PlasmicSearchTextInput.root___focusVisibleWithin`)
 * has the same rules as `.root:focus-within`. §۳.۲۸ */
import { FocusEvent as ReactFocusEvent, useCallback, useEffect, useRef, useState } from 'react';

type Modality = 'keyboard' | 'pointer' | 'virtual';
type Handler = (modality: Modality, e: Event | null) => void;

let currentModality: Modality | null = null;
let hasEventBeforeFocus = false;
let hasBlurredWindowRecently = false;
const changeHandlers = new Set<Handler>();
let installed = false;

const FOCUS_VISIBLE_INPUT_KEYS: Record<string, boolean> = { Tab: true, Escape: true };
const NON_TEXT_INPUT_TYPES = new Set(['checkbox', 'radio', 'range', 'color', 'file', 'image', 'button', 'submit', 'reset']);

const isMac = () =>
  typeof navigator !== 'undefined' &&
  /^Mac/i.test((navigator as any).userAgentData?.platform || navigator.platform || '');
const isAndroid = () => typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);

const trigger = (modality: Modality, e: Event | null) => changeHandlers.forEach(handler => handler(modality, e));

const isValidKey = (e: KeyboardEvent) =>
  !(e.metaKey || (!isMac() && e.altKey) || e.ctrlKey || e.key === 'Control' || e.key === 'Shift' || e.key === 'Meta');

const isVirtualClick = (event: MouseEvent | PointerEvent) => {
  const pointerType = (event as PointerEvent).pointerType;
  if (pointerType === '' && event.isTrusted) return true;
  if (isAndroid() && pointerType) return event.type === 'click' && event.buttons === 1;
  return event.detail === 0 && !pointerType;
};

const onKeyboard = (e: KeyboardEvent) => {
  hasEventBeforeFocus = true;
  if (isValidKey(e)) {
    currentModality = 'keyboard';
    trigger('keyboard', e);
  }
};
const onPointer = (e: PointerEvent | MouseEvent) => {
  currentModality = 'pointer';
  if (e.type === 'mousedown' || e.type === 'pointerdown') {
    hasEventBeforeFocus = true;
    trigger('pointer', e);
  }
};
const onClick = (e: MouseEvent) => {
  if (isVirtualClick(e)) {
    hasEventBeforeFocus = true;
    currentModality = 'virtual';
  }
};
const onWindowFocus = (e: FocusEvent) => {
  if (e.target === window || e.target === document || !e.isTrusted) return;
  if (!hasEventBeforeFocus && !hasBlurredWindowRecently) {
    currentModality = 'virtual';
    trigger('virtual', e);
  }
  hasEventBeforeFocus = false;
  hasBlurredWindowRecently = false;
};
const onWindowBlur = () => {
  hasEventBeforeFocus = false;
  hasBlurredWindowRecently = true;
};

const install = () => {
  if (installed || typeof window === 'undefined' || typeof document === 'undefined') return;
  installed = true;
  // Programmatic focus() must not change the modality (react-aria does the same).
  const focus = window.HTMLElement.prototype.focus;
  window.HTMLElement.prototype.focus = function (this: HTMLElement, ...args: any[]) {
    hasEventBeforeFocus = true;
    return focus.apply(this, args as any);
  };
  document.addEventListener('keydown', onKeyboard, true);
  document.addEventListener('keyup', onKeyboard, true);
  document.addEventListener('click', onClick, true);
  window.addEventListener('focus', onWindowFocus, true);
  window.addEventListener('blur', onWindowBlur, false);
  if (typeof PointerEvent !== 'undefined') {
    document.addEventListener('pointerdown', onPointer, true);
    document.addEventListener('pointermove', onPointer, true);
    document.addEventListener('pointerup', onPointer, true);
  } else if (process.env.NODE_ENV === 'test') {
    document.addEventListener('mousedown', onPointer, true);
    document.addEventListener('mousemove', onPointer, true);
    document.addEventListener('mouseup', onPointer, true);
  }
};
// as react-aria: set up as soon as the module runs in a browser
install();

const isFocusVisible = () => currentModality !== 'pointer';

const isKeyboardFocusEvent = (isTextInput: boolean, modality: Modality, e: Event | null) => {
  const active = typeof document !== 'undefined' ? document.activeElement : null;
  const textInput =
    isTextInput ||
    (active instanceof HTMLInputElement && !NON_TEXT_INPUT_TYPES.has(active.type)) ||
    active instanceof HTMLTextAreaElement ||
    (active instanceof HTMLElement && active.isContentEditable);
  return !(textInput && modality === 'keyboard' && e instanceof KeyboardEvent && !FOCUS_VISIBLE_INPUT_KEYS[e.key]);
};

const contains = (node: Node | null, other: EventTarget | null) => !!node && !!other && node.contains(other as Node);

export const useLeanFocusVisibleWithin = (): [boolean, Record<string, unknown>] => {
  install();
  const state = useRef({ isFocused: false, isFocusVisible: isFocusVisible(), isFocusWithin: false });
  const [isFocused, setFocused] = useState(false);
  const [isFocusVisibleState, setFocusVisible] = useState(() => state.current.isFocused && state.current.isFocusVisible);
  const update = useCallback(() => setFocusVisible(state.current.isFocused && state.current.isFocusVisible), []);
  const onFocusChange = useCallback(
    (focused: boolean) => {
      state.current.isFocused = focused;
      state.current.isFocusVisible = isFocusVisible();
      setFocused(focused);
      update();
    },
    [update],
  );

  // useFocusVisibleListener(…, { enabled: isFocused, isTextInput: false })
  useEffect(() => {
    if (!isFocused) return;
    const handler: Handler = (modality, e) => {
      if (!isKeyboardFocusEvent(false, modality, e)) return;
      state.current.isFocusVisible = isFocusVisible();
      update();
    };
    changeHandlers.add(handler);
    return () => void changeHandlers.delete(handler);
  }, [isFocused, update]);

  // useFocusWithin
  const removeGlobal = useRef<(() => void) | null>(null);
  useEffect(() => () => removeGlobal.current?.(), []);
  const onBlur = useCallback(
    (e: { currentTarget: EventTarget | null; target: EventTarget | null; relatedTarget: EventTarget | null }) => {
      if (!contains(e.currentTarget as Node, e.target)) return;
      if (state.current.isFocusWithin && !contains(e.currentTarget as Node, e.relatedTarget)) {
        state.current.isFocusWithin = false;
        removeGlobal.current?.();
        removeGlobal.current = null;
        onFocusChange(false);
      }
    },
    [onFocusChange],
  );
  const onFocus = useCallback(
    (e: ReactFocusEvent) => {
      if (!contains(e.currentTarget, e.target)) return;
      const target = e.target;
      const ownerDocument = (target as Node).ownerDocument ?? document;
      if (!state.current.isFocusWithin && ownerDocument.activeElement === target) {
        onFocusChange(true);
        state.current.isFocusWithin = true;
        const currentTarget = e.currentTarget;
        // a field removed while focused sends no blur: the next focus outside counts as one
        const onDocumentFocus = (event: FocusEvent) => {
          if (state.current.isFocusWithin && !contains(currentTarget, event.target)) {
            onBlur({ currentTarget, target: currentTarget, relatedTarget: event.target });
          }
        };
        ownerDocument.addEventListener('focus', onDocumentFocus, true);
        removeGlobal.current?.();
        removeGlobal.current = () => ownerDocument.removeEventListener('focus', onDocumentFocus, true);
      }
    },
    [onFocusChange, onBlur],
  );
  return [isFocusVisibleState, { onFocus, onBlur }];
};
