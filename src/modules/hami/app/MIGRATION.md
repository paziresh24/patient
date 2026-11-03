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
   or plain elements + Tailwind. Notifications → `utils/notifications` (a quiet Telegram-style snackbar on top of the site's react-hot-toast).
   Modals opened through `@mantine/modals` → the site's `modal` / `sheetDialog` atoms. Do this per component you
   convert; the providers in `HamiApp.jsx` are removed last, by the owner of that file.
6. **Dynamic values** stay inline (`style={{ '--x': ... }}`) and are read in Tailwind as `[var(--x)]`.
7. **Animations/keyframes**: use existing Tailwind animations or add keyframes to `tailwind.config.js`
   (shared file: append, never reorder).
8. **Mobile first**: 99% of traffic is phones. Safe-area insets: keep `env(safe-area-inset-*)` via arbitrary values.
   The chat list pads its end by `--hami-bottom-inset` (set by the page, the floating bottom nav).
9. **Do not change class names that JS looks up** (`querySelector('.x')`, `closest`, tests) unless you update the
   lookup in the same change. List of such selectors lives in `grep -rn "querySelector" app/`.
10. The native messenger is for the new Android app only (`HamiLayout` + `isNewAppShell`); nothing here may affect the old iframe path.
11. **Screens are Next pages** (`src/pages/_/chats`, `chats/[id]`, `chats/settings/[...screen]`, `stories/*`, `chat-profile/*`, `chat-health-record`, `calls/room`), all with `getHamiLayout` so the shared shell (`HamiApp` → `App`: auth, user, presence, calls) stays mounted between them. There is no react-router: import `useNavigate`, `useLocation`, `useParams`, `useSearchParams`, `useMatch`, `Link`, `Navigate` from `app/router.js` (on top of Next's router, same API). A new screen = a component in `modules/hami/screens/` + a page via `hamiScreenPage()`.

## Shared CSS (owned by the lead, do not edit)
`index.css`, `App.css`, `MantineModals.css`, `styles/*.css`, `HamiApp.jsx`, `App.jsx`, `cssRegistry.js`, `HamiStyles.jsx`.
If your component depends on a rule in one of them, move that rule into your component's Tailwind classes and
tell the lead in your report (so the shared rule can be deleted).

## Definition of done for a component
- No `import "./X.css"`; its CSS file deleted; no dead class names left.
- Looks the same or closer to the site (same radii, greys, type scale as sibling site screens); same behaviour.
- `npx eslint <file>` has no new complaints other than the ignored dir (it is ignored; run `node --check` style
  sanity by importing nothing broken), and the dev server compiles it (the lead runs it).

---

# Wave 2 — one look with the site (icons + elements)

Reference screens of the site (look at them in `src/modules/doctorHome/components/doctorProfileSettings*`, `src/pages/_/profile.tsx`,
`src/modules/dashboard`, `src/common/components/layouts/appBar.tsx`, `bottomNavigation/navIcons.tsx`):
- Page background `bg-slate-100`; content in **flat white cards** (`bg-white rounded-2xl`, 8–12px side margin, hairline `border-slate-200` or `shadow-card`), list rows separated by `divide-slate-100` lines.
  **No glass islands, no backdrop-blur, no translucent gradients, no coloured glows** (messenger had these).
- Headings: big bold page title at the top (`text-xl font-bold text-slate-900`), section titles small `text-primary font-medium`.
  Detail screens use the site's **AppBar metrics**: `h-14 bg-white`, back target `h-12 w-12 rounded-full active:bg-black/[0.06]`, 16px medium title,
  `px-5`, no divider; settings-style bars use a 20px medium title. Use `@/common/components/layouts/appBar` itself where the screen is a plain page.
- Settings rows: coloured rounded-square icon chip (see profile page), title 15px/#222 + muted description, chevron at the end.
- Buttons/inputs/switches/modals/sheets: the site atoms (`@/common/components/atom/*`). Radii: cards `rounded-2xl`, buttons/inputs `rounded-xl`, chips `rounded-full`.
- Text: site greys (`text-slate-900/700/500/400`), primary `#3861fb`; numbers/time stay as they are.
- Avatars: keep the messenger's `UserAvatar` (story ring/online dot are product features) but its sizes/rings follow the site.

## Icons
- Site icons live in `@/common/components/icons/<name>` (default export; many also named): add, alert, back, bell, calender, chat, check, chevron, close, comment, copy, edit,
  error, eye, eyeSlash, heart, home, info, like, location, logout, password, persons, phone, plus, presence, receipt, refresh, reply, search, share, star, success,
  threeDots, trash, userCircle, users, verify, warning, wifi… and `layouts/bottomNavigation/navIcons.tsx`. Grammar: 24×24 grid, `currentColor`, 1.5 stroke with round caps (line) or solid.
  Size/colour through `className` (`h-5 w-5 text-slate-500`), never fixed pixel attributes in the component.
- **Replace every inline `<svg>` that has a site equivalent** with the site icon. For a glyph the site lacks, create ONE icon file in
  `src/modules/hami/app/icons/<Name>Icon.jsx` (shared folder: before creating, `ls` it and reuse an existing file; name by meaning, e.g. `MicIcon`, `PaperclipIcon`)
  in the same grammar (24 grid, `fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"`, accept `{...rest}`).
  Two workers must not create the same icon: reserve it by creating the file first (`set -o noclobber`), and if it exists already just import it.
- Decorative/brand art (logo, empty-state illustrations, story-ring, waveform bars drawn from data, QR, chart paths) stays as SVG.
