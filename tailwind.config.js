const { fontFamily } = require('tailwindcss/defaultTheme');
const colors = require('tailwindcss/colors');

/** @type {import('tailwindcss').Config} */

module.exports = {
  content: ['./src/**/*.{js,ts,jsx,tsx}', './.plasmic/**/*.{js,ts,jsx,tsx}'],
  safelist: [
    'rtl',
    'ltr',
    'scroll-smooth',
    'antialiased',
    'pwa:select-none',
    'dont-fa-number-font',
  ],
  theme: {
    extend: {
      screens: {
        pwa: { raw: '(display-mode: standalone)' },
      },
      colors: {
        primary: '#3861fb',
        gray: '#F8FAFB',
        // slate is the app's neutral: no blue tint, 100 is the page grey (#F2F2F2), 50 a step lighter
        slate: { ...colors.neutral, 50: '#F7F7F7', 100: '#F2F2F2' },
        secondary: '#00acac',
        brand: '#3F3F79',
      },
      boxShadow: {
        card: '0px 7px 25px #98a1a925',
      },
      zIndex: {
        infinity: '999',
      },
      backgroundSize: {
        85: '85rem',
      },
      keyframes: {
        // messenger: the chat's first frame (ChatsScreen's opening shell) shows only if the chat is slow to come
        'chat-shell-in': {
          'from': { 'opacity': '0' },
          'to': { 'opacity': '1' },
        },
        // messenger (src/modules/hami/app)
        'global-audio-player-bar-in': {
          'from': { 'opacity': '0', 'transform': 'translateY(-8px)' },
          'to': { 'opacity': '1', 'transform': 'translateY(0)' },
        },
        // messenger (src/modules/hami/app)
        'global-audio-player-bar-ring': {
          '0%': { 'transform': 'scale(0.96)', 'opacity': '0.85' },
          '70%, 100%': { 'transform': 'scale(1.08)', 'opacity': '0' },
        },
        // messenger (src/modules/hami/app)
        'global-audio-player-bar-eq': {
          '0%, 100%': { 'transform': 'scaleY(0.45)', 'opacity': '0.55' },
          '50%': { 'transform': 'scaleY(1)', 'opacity': '1' },
        },
        // messenger (src/modules/hami/app)
        'message-highlight-bg': {
          '0%': { 'opacity': '1' },
          '60%': { 'opacity': '0.5' },
          '100%': { 'opacity': '0' },
        },
        // messenger (src/modules/hami/app)
        'message-report-prompt-in': {
          'from': { 'opacity': '0', 'transform': 'scale(0.85)' },
          'to': { 'opacity': '1', 'transform': 'scale(1)' },
        },
        // messenger (src/modules/hami/app)
        'message-like-burst': {
          '0%': { 'opacity': '0', 'transform': 'translate(-50%, -50%) scale(0.35)' },
          '18%': { 'opacity': '1', 'transform': 'translate(-50%, -50%) scale(1.12)' },
          '38%': { 'opacity': '1', 'transform': 'translate(-50%, -50%) scale(1)' },
          '100%': { 'opacity': '0', 'transform': 'translate(-50%, -72%) scale(1.2)' },
        },
        // messenger (src/modules/hami/app)
        'story-viewer-segment-progress': {
          'from': { 'transform': 'scaleX(0)' },
          'to': { 'transform': 'scaleX(1)' },
        },
        // messenger (src/modules/hami/app)
        'story-slide-out-next-rtl': {
          'from': { 'transform': 'translateX(0) scale(1)', 'opacity': '1' },
          'to': { 'transform': 'translateX(34%) scale(0.96)', 'opacity': '0.4' },
        },
        // messenger (src/modules/hami/app)
        'story-slide-in-next-rtl': {
          'from': { 'transform': 'translateX(-100%) scale(1)', 'opacity': '0.92' },
          'to': { 'transform': 'translateX(0) scale(1)', 'opacity': '1' },
        },
        // messenger (src/modules/hami/app)
        'story-slide-out-prev-rtl': {
          'from': { 'transform': 'translateX(0) scale(1)', 'opacity': '1' },
          'to': { 'transform': 'translateX(-34%) scale(0.96)', 'opacity': '0.4' },
        },
        // messenger (src/modules/hami/app)
        'story-slide-in-prev-rtl': {
          'from': { 'transform': 'translateX(100%) scale(1)', 'opacity': '0.92' },
          'to': { 'transform': 'translateX(0) scale(1)', 'opacity': '1' },
        },
        // messenger (src/modules/hami/app)
        'story-slide-crossfade': {
          'from': { 'opacity': '0' },
          'to': { 'opacity': '1' },
        },
        // messenger (src/modules/hami/app)
        'header-user-dropdown-in': {
          'from': { 'opacity': '0', 'transform': 'translateY(-3px) scale(0.98)' },
          'to': { 'opacity': '1', 'transform': 'translateY(0) scale(1)' },
        },
        // messenger (src/modules/hami/app)
        'two-fa-code-shake': {
          '0%, 100%': { 'transform': 'translateX(0)' },
          '20%': { 'transform': 'translateX(-4px)' },
          '40%': { 'transform': 'translateX(4px)' },
          '60%': { 'transform': 'translateX(-2px)' },
          '80%': { 'transform': 'translateX(2px)' },
        },
        // messenger (src/modules/hami/app)
        'vnr-lock-bob': {
          '50%': { 'transform': 'translateY(-6px)' },
        },
        // messenger (src/modules/hami/app)
        'vnr-slide': {
          '50%': { 'transform': 'translateX(6px)' },
        },
        // messenger (src/modules/hami/app)
        'vnr-blink': {
          '50%': { 'opacity': '0.25' },
        },
        'p24-bell-ring': {
          '0%, 60%, 100%': { transform: 'rotate(0)' },
          '8%': { transform: 'rotate(16deg)' },
          '16%': { transform: 'rotate(-14deg)' },
          '24%': { transform: 'rotate(10deg)' },
          '32%': { transform: 'rotate(-8deg)' },
          '40%': { transform: 'rotate(4deg)' },
          '48%': { transform: 'rotate(-2deg)' },
        },
        'p24-bell-nudge': {
          '0%, 12%, 100%': { transform: 'rotate(0)' },
          '3%': { transform: 'rotate(12deg)' },
          '6%': { transform: 'rotate(-10deg)' },
          '9%': { transform: 'rotate(6deg)' },
        },
        'p24-bell-muted': {
          '0%, 100%': { transform: 'rotate(0)' },
          '30%': { transform: 'rotate(-6deg)' },
          '60%': { transform: 'rotate(3deg)' },
        },
        'p24-bell-light-up': {
          '0%': { backgroundColor: '#f1f5f9', color: '#94a3b8', transform: 'scale(1)' },
          '60%': { backgroundColor: '#3861fb', color: '#fff', transform: 'scale(1.15)' },
          '100%': { backgroundColor: '#3861fb', color: '#fff', transform: 'scale(1)' },
        },
        'p24-confetti': {
          '0%': { transform: 'translate(0, 0) scale(0) rotate(0)', opacity: '1' },
          '100%': { transform: 'translate(var(--p24-x), var(--p24-y)) scale(1) rotate(180deg)', opacity: '0' },
        },
        // Online-visit invoice: the doctor's chat bubbles arrive from the left, out of a blur.
        'chat-bubble-in': {
          from: { opacity: '0', filter: 'blur(6px)', transform: 'translateX(-14px) scale(0.92)' },
          to: { opacity: '1', filter: 'blur(0)', transform: 'translateX(0) scale(1)' },
        },
        'typing-dot': {
          '0%, 60%, 100%': { opacity: '0.35', transform: 'translateY(0)' },
          '30%': { opacity: '1', transform: 'translateY(-3px)' },
        },
        progress: {
          '0%': { right: '-100%' },
          '100%': { right: '100%' },
        },
        'insight-glass-sweep': {
          '0%': { transform: 'translateX(-130%) skewX(-16deg)' },
          '100%': { transform: 'translateX(240%) skewX(-16deg)' },
        },
        'doctor-fade-up': {
          from: { opacity: '0', transform: 'translateY(10px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        'doctor-sheet-in': {
          from: { opacity: '0', transform: 'scale(0.97) translateY(8px)' },
          to: { opacity: '1', transform: 'scale(1) translateY(0)' },
        },
        'doctor-origin-in': {
          from: { opacity: '0', transform: 'scale(0.92)' },
          to: { opacity: '1', transform: 'scale(1)' },
        },
        'doctor-origin-out': {
          from: { opacity: '1', transform: 'scale(1)' },
          to: { opacity: '0', transform: 'scale(0.96)' },
        },
        'doctor-backdrop-in': {
          from: { opacity: '0' },
          to: { opacity: '1' },
        },
        'doctor-scale-in': {
          from: { opacity: '0', transform: 'scale(0.95)' },
          to: { opacity: '1', transform: 'scale(1)' },
        },
        'doctor-content-in': {
          from: { opacity: '0', transform: 'translateY(8px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        'doctor-content-fade': {
          from: { opacity: '0' },
          to: { opacity: '1' },
        },
        'doctor-content-slide': {
          from: { opacity: '0', transform: 'translateX(10px)' },
          to: { opacity: '1', transform: 'translateX(0)' },
        },
        'doctor-pop': {
          '0%': { opacity: '0', transform: 'scale(0.9)' },
          '70%': { opacity: '1', transform: 'scale(1.03)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
        'doctor-sheet-out': {
          from: { opacity: '1', transform: 'scale(1) translateY(0)' },
          to: { opacity: '0', transform: 'scale(0.97) translateY(8px)' },
        },
        'doctor-backdrop-out': {
          from: { opacity: '1' },
          to: { opacity: '0' },
        },
        'doctor-wallet-swap': {
          from: { opacity: '0', filter: 'blur(8px)', transform: 'translateY(5px) scale(0.96)' },
          to: { opacity: '1', filter: 'blur(0px)', transform: 'translateY(0) scale(1)' },
        },
        // booking opening queue (src/modules/booking/components/openingQueue)
        'opening-queue-in': {
          from: { opacity: '0', transform: 'translateY(10px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        // booking opening queue: a countdown digit that just changed
        'opening-queue-digit': {
          from: { opacity: '0', transform: 'translateY(-45%)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        // booking opening queue: the row of people standing while entry is still open
        'opening-queue-idle': {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-4px)' },
        },
        // booking opening queue: a figure steps into the row from the far end
        'opening-queue-arrive': {
          from: { opacity: '0', transform: 'translateX(18px) scale(0.6)' },
          to: { opacity: '1', transform: 'translateX(0) scale(1)' },
        },
        // booking opening queue: one loop is three steps of 1.6s; in each the row rests, goes one place towards the
        // desk (--queue-step) and rests again. The row's picture repeats every three figures (queueMarch.tsx)
        'opening-queue-march': {
          '0%, 10%': { transform: 'translateX(0)' },
          '25%, 43.33%': { transform: 'translateX(var(--queue-step))' },
          '58.33%, 76.67%': { transform: 'translateX(calc(var(--queue-step) * 2))' },
          '91.67%, 100%': { transform: 'translateX(calc(var(--queue-step) * 3))' },
        },
        // booking opening queue: the figure in front goes into the desk, on the loop's first, second and third step
        'opening-queue-leave-1': {
          '0%, 10%': { opacity: '1', transform: 'scale(1)' },
          '25%, 100%': { opacity: '0', transform: 'scale(0.4)' },
        },
        'opening-queue-leave-2': {
          '0%, 43.33%': { opacity: '1', transform: 'scale(1)' },
          '58.33%, 100%': { opacity: '0', transform: 'scale(0.4)' },
        },
        'opening-queue-leave-3': {
          '0%, 76.67%': { opacity: '1', transform: 'scale(1)' },
          '91.67%, 100%': { opacity: '0', transform: 'scale(0.4)' },
        },
        // booking opening queue: the desk answers each figure that reaches it (same 1.6s as one step of the row)
        'opening-queue-serve': {
          '0%, 62%, 100%': { transform: 'scale(1)' },
          '80%': { transform: 'scale(1.09)' },
        },
        // booking opening queue: the result mark
        'opening-queue-pop': {
          '0%': { opacity: '0', transform: 'scale(0.5)' },
          '60%': { opacity: '1', transform: 'scale(1.1)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
        'opening-queue-draw': {
          from: { 'stroke-dashoffset': '1' },
          to: { 'stroke-dashoffset': '0' },
        },
        'opening-queue-burst': {
          '0%': { opacity: '0.55', transform: 'scale(0.8)' },
          '100%': { opacity: '0', transform: 'scale(2)' },
        },
        // booking opening queue: the entry button while entry is open
        'opening-queue-nudge': {
          '0%, 100%': { 'box-shadow': '0 0 0 0 rgba(56, 97, 251, 0.45)' },
          '65%': { 'box-shadow': '0 0 0 12px rgba(56, 97, 251, 0)' },
        },
      },
      animation: {
        'chat-shell-in': 'chat-shell-in 120ms ease-out 100ms both',
        'chat-bubble-in': 'chat-bubble-in 450ms cubic-bezier(0.2, 0.8, 0.2, 1) both',
        'typing-dot': 'typing-dot 1s ease-in-out infinite',
        'progress': 'progress 2s linear infinite',
        'bounce-slow': 'bounce 3s infinite',
        'insight-glass-sweep': 'insight-glass-sweep 0.85s ease-out forwards',
        'doctor-fade-up': 'doctor-fade-up 0.42s ease-out forwards',
        'doctor-sheet-in': 'doctor-sheet-in 0.24s ease-out forwards',
        'p24-bell-ring': 'p24-bell-ring 1.6s ease-in-out 0.8s 2',
        'p24-bell-nudge': 'p24-bell-nudge 5s ease-in-out 1s infinite',
        'p24-bell-muted': 'p24-bell-muted 0.8s ease-in-out 0.2s 1',
        'p24-bell-light-up': 'p24-bell-light-up 0.6s cubic-bezier(0.3,1.6,0.5,1) 0.3s both',
        'p24-confetti': 'p24-confetti 0.9s ease-out 0.8s both',
        'doctor-origin-in': 'doctor-origin-in 0.28s cubic-bezier(0.32,0.72,0,1) forwards',
        'doctor-origin-out': 'doctor-origin-out 0.2s ease-in forwards',
        'doctor-backdrop-in': 'doctor-backdrop-in 0.2s ease-out forwards',
        'doctor-scale-in': 'doctor-scale-in 0.28s ease-out forwards',
        'doctor-content-in': 'doctor-content-in 0.28s cubic-bezier(0.32,0.72,0,1) forwards',
        'doctor-content-fade': 'doctor-content-fade 0.22s ease-out forwards',
        'doctor-content-slide': 'doctor-content-slide 0.28s cubic-bezier(0.32,0.72,0,1) forwards',
        'doctor-pop': 'doctor-pop 0.32s cubic-bezier(0.32,0.72,0,1) forwards',
        'doctor-sheet-out': 'doctor-sheet-out 0.2s ease-in forwards',
        'doctor-backdrop-out': 'doctor-backdrop-out 0.18s ease-in forwards',
        'doctor-wallet-swap': 'doctor-wallet-swap 0.34s cubic-bezier(0.32,0.72,0,1) forwards',
        'opening-queue-in': 'opening-queue-in 0.38s cubic-bezier(0.2, 0.8, 0.2, 1) both',
        'opening-queue-digit': 'opening-queue-digit 0.28s cubic-bezier(0.2, 0.8, 0.2, 1) both',
        // steps in, then stands: the two delays are set per figure (queueMarch.tsx)
        'opening-queue-stand':
          'opening-queue-arrive 0.45s cubic-bezier(0.2, 0.8, 0.2, 1) both, opening-queue-idle 1.8s ease-in-out infinite',
        'opening-queue-march': 'opening-queue-march 4.8s cubic-bezier(0.45, 0, 0.2, 1) infinite',
        'opening-queue-leave-1': 'opening-queue-leave-1 4.8s cubic-bezier(0.45, 0, 0.2, 1) infinite',
        'opening-queue-leave-2': 'opening-queue-leave-2 4.8s cubic-bezier(0.45, 0, 0.2, 1) infinite',
        'opening-queue-leave-3': 'opening-queue-leave-3 4.8s cubic-bezier(0.45, 0, 0.2, 1) infinite',
        'opening-queue-serve': 'opening-queue-serve 1.6s ease-out infinite',
        'opening-queue-pop': 'opening-queue-pop 0.5s cubic-bezier(0.3, 1.6, 0.5, 1) both',
        'opening-queue-draw': 'opening-queue-draw 0.4s ease-out 0.32s both',
        'opening-queue-burst': 'opening-queue-burst 0.9s ease-out 0.2s both',
        'opening-queue-nudge': 'opening-queue-nudge 1.6s ease-out infinite',
      },
      maxHeight: theme => ({
        0: '0',
        ...theme('spacing'),
        full: '100%',
        screen: '100vh',
      }),
      minHeight: theme => ({
        0: '0',
        ...theme('spacing'),
        full: '100%',
        screen: '100vh',
      }),
      minWidth: theme => ({
        0: '0',
        ...theme('spacing'),
        full: '100%',
        screen: '100vw',
      }),
      maxWidth: (theme, { breakpoints }) => ({
        0: '0',
        ...theme('spacing'),
        ...breakpoints(theme('screens')),
        full: '100%',
        screen: '100vw',
      }),
    },
  },
  plugins: [
    require('tailwindcss-rtl'),
    // `desk:` — the new search card's desktop layout (doctorCardV2, owner 2026-11-23): a real desktop at least 1024px wide
    // (hover, fine pointer; DESK_COLS_QUERY in experiment.ts) and only inside a card marked `data-dcard-cols`. Narrower
    // windows keep the phone card's stacked boxes (the profile column would be too narrow beside a 340px column). In CSS, so the server HTML
    // is already the desktop card: no wait for JavaScript, no switch after the first paint. `:is` (not `:where`) so it
    // outweighs the `md:` classes that come after it in the stylesheet.
    require('tailwindcss/plugin')(({ addVariant }) =>
      addVariant('desk', '@media (min-width: 1024px) and (hover: hover) and (pointer: fine) { &:is([data-dcard-cols], [data-dcard-cols] *) }'),
    ),
  ],
};
