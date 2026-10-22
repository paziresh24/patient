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
      },
      animation: {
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
  plugins: [require('tailwindcss-rtl')],
};
