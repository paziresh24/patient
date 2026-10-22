# Messenger → Tailwind (same look and feel as the rest of the site)

The messenger was ported with its own CSS (880 KB, 87 files) and Mantine. The target is what the rest of
patient does: **Tailwind utility classes only**, the site's atoms, the site's tokens. This file is the
contract for everyone working on it. Keep it up to date.

## Rules
1. **Logic stays, presentation changes.** Hooks, handlers, effects, websockets, uploads, recording,
   virtualisation: do not touch behaviour. Change only markup/classes/styles (and the Mantine pieces below).
2. **No `.css` imports in a converted component** and delete its `.css` file once nothing references it.
   (`grep -rn "<name>.css"` first.) Cross-file selectors are the trap: a rule like `.chat-page .chats-list {}`
   styles a component in another file. Search for every class you remove (`grep -rn "chats-list"` across `app/`,
   including other CSS files and `querySelector` strings) and carry the effect over.
3. **Tailwind from the site's config** (`tailwind.config.js`): `primary` = #3861fb, neutral greys are `slate-*`
   (page grey `slate-100` #F2F2F2, `slate-50` #F7F7F7), `shadow-card`, `rounded-*`. Use `@/common/utils/classNames`
   (`clsx` + `tailwind-merge`) for conditional classes. No hard-coded hex when a token exists.
4. **RTL**: the site uses `tailwindcss-rtl` and logical utilities. Prefer `ms-* me-* ps-* pe-* start-* end-*
   text-start text-end` and `rtl:`/`ltr:` variants over left/right. The root has `dir="rtl"`.
5. **Mantine is on its way out.** Replace `Button, ActionIcon, Menu, Modal, TextInput, Textarea, Switch, Loader,
   Tooltip, Popover` with the site's atoms (`@/common/components/atom/{button,modal,switch,textField,loading,menu,...}`)
   or plain elements + Tailwind. Notifications → `react-hot-toast` (`toast`), which the site already mounts.
   Modals opened through `@mantine/modals` → the site's `modal` / `sheetDialog` atoms. Do this per component you
   convert; the providers in `HamiApp.jsx` are removed last, by the owner of that file.
6. **Dynamic values** stay inline (`style={{ '--x': ... }}`) and are read in Tailwind as `[var(--x)]`.
7. **Animations/keyframes**: use existing Tailwind animations or add keyframes to `tailwind.config.js`
   (shared file: append, never reorder).
8. **Mobile first**: 99% of traffic is phones. Safe-area insets: keep `env(safe-area-inset-*)` via arbitrary values.
   The chat list pads its end by `--hami-bottom-inset` (set by the page, the floating bottom nav).
9. **Do not change class names that JS looks up** (`querySelector('.x')`, `closest`, tests) unless you update the
   lookup in the same change. List of such selectors lives in `grep -rn "querySelector" app/`.
10. Everything native stays behind the GrowthBook flag `hami:native-front`; nothing here may affect the old iframe path.

## Shared CSS (owned by the lead, do not edit)
`index.css`, `App.css`, `MantineModals.css`, `styles/*.css`, `HamiApp.jsx`, `App.jsx`, `cssRegistry.js`, `HamiStyles.jsx`.
If your component depends on a rule in one of them, move that rule into your component's Tailwind classes and
tell the lead in your report (so the shared rule can be deleted).

## Definition of done for a component
- No `import "./X.css"`; its CSS file deleted; no dead class names left.
- Looks the same or closer to the site (same radii, greys, type scale as sibling site screens); same behaviour.
- `npx eslint <file>` has no new complaints other than the ignored dir (it is ignored; run `node --check` style
  sanity by importing nothing broken), and the dev server compiles it (the lead runs it).
