/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          'Inter',
          '-apple-system',
          'BlinkMacSystemFont',
          '"Segoe UI"',
          'Roboto',
          'sans-serif',
        ],
      },
      colors: {
        paper: '#F8F8F6',
        surface: '#FFFFFF',
        subtle: '#F1F1EE',
        hairline: '#E6E6E1',
        ink: '#171717',
        muted: '#666663',
        accent: {
          DEFAULT: '#2F6B4F',
          hover: '#24553E',
          soft: '#ECF3EF',
          border: '#C7DDD1',
        },
        danger: {
          DEFAULT: '#C83E3B',
          soft: '#FDF2F2',
          border: '#F3CACA',
        },
        warning: {
          DEFAULT: '#B76E14',
          soft: '#FEF7EC',
          border: '#F4DCB8',
        },
      },
      borderRadius: {
        row: '8px',
        sheet: '12px',
      },
      transitionTimingFunction: {
        'ui-out': 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
    },
  },
  plugins: [],
}
