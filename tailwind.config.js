/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ['class'],
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Core brand system (see DESIGN.md)
        ink: {
          DEFAULT: '#2B2B2B', // headings, nav, primary text
          soft: '#3A3B45',
        },
        navy: {
          DEFAULT: '#2F3045', // dark blocks / sections
          deep: '#25263A',
          soft: '#3C3D55',
        },
        coral: {
          DEFAULT: '#F46C3E', // primary accent / borders / bold-large text
          dark: '#C6440F', // interactive fills and AA text-links
          deeper: '#9C3208', // hover and pressed
          soft: '#FFE7DC', // tint bg
          softer: '#FFF3ED', // faint tint bg
        },
        sky: {
          DEFAULT: '#5AC8DB', // highlights, decorative
          deep: '#17758A', // sky-as-text / icon on light (AA)
          ink: '#0F5566', // stronger sky text
          soft: '#CDEEF4', // tint / borders
          softer: '#E4F5F6', // pale aqua bg (alias of aqua)
        },
        aqua: {
          DEFAULT: '#E4F5F6', // soft section backgrounds
          deep: '#D3EEF1',
          faint: '#F2FAFB',
        },
        muted: {
          DEFAULT: '#5B6472', // secondary text
          soft: '#7C8593',
          line: '#E3EBEC', // hairline borders
        },
        success: {
          DEFAULT: '#11734E',
          soft: '#E4F5EC',
        },
        danger: {
          DEFAULT: '#D84A40',
          soft: '#FBEBE9',
        },
        warn: {
          DEFAULT: '#C6440F',
          soft: '#FFF0E7',
        },
      },
      fontFamily: {
        display: ['"Fredoka Variable"', '"Fredoka"', 'system-ui', 'sans-serif'],
        sans: [
          '"Plus Jakarta Sans Variable"',
          '"Plus Jakarta Sans"',
          'system-ui',
          '-apple-system',
          'Segoe UI',
          'Roboto',
          'sans-serif',
        ],
      },
      borderRadius: {
        xl: '0.9rem',
        '2xl': '1.15rem',
        '3xl': '1.6rem',
        '4xl': '2rem',
        blob: '2.4rem',
      },
      boxShadow: {
        // Navy/ink-tinted, never pure black
        xs: '0 1px 2px rgba(47,48,69,0.06)',
        soft: '0 2px 10px rgba(47,48,69,0.07)',
        card: '0 10px 26px rgba(47,48,69,0.09), 0 2px 6px rgba(47,48,69,0.05)',
        lift: '0 18px 44px rgba(47,48,69,0.14), 0 4px 12px rgba(47,48,69,0.06)',
        coral: '0 12px 26px rgba(244,108,62,0.28)',
        sky: '0 12px 26px rgba(90,200,219,0.30)',
        inset: 'inset 0 1px 0 rgba(255,255,255,0.7)',
      },
      keyframes: {
        pop: {
          '0%': { transform: 'scale(0.82)', opacity: '0' },
          '55%': { transform: 'scale(1.06)', opacity: '1' },
          '100%': { transform: 'scale(1)' },
        },
        rise: {
          from: { opacity: '0', transform: 'translateY(12px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        float: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-10px)' },
        },
        shimmer: {
          '100%': { transform: 'translateX(100%)' },
        },
        sparkle: {
          '0%, 100%': { transform: 'scale(0.7)', opacity: '0.35' },
          '50%': { transform: 'scale(1)', opacity: '1' },
        },
      },
      animation: {
        pop: 'pop 420ms cubic-bezier(0.34,1.56,0.64,1) both',
        rise: 'rise 420ms cubic-bezier(0.16,1,0.3,1) both',
        float: 'float 6s ease-in-out infinite',
        sparkle: 'sparkle 1.6s ease-in-out infinite',
      },
      transitionTimingFunction: {
        spring: 'cubic-bezier(0.34,1.56,0.64,1)',
        soft: 'cubic-bezier(0.16,1,0.3,1)',
      },
      maxWidth: {
        content: '72rem',
      },
    },
  },
  plugins: [],
}
