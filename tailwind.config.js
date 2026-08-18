/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/renderer/index.html",
    "./src/renderer/src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        'app-bg': 'var(--app-bg)',
        'app-surface': 'var(--app-surface)',
        'app-surface-hover': 'var(--app-surface-hover)',
        'app-card': 'var(--app-card)',
        'app-card-hover': 'var(--app-card-hover)',
        'app-border': 'var(--app-border)',
        'app-border-subtle': 'var(--app-border-subtle)',
        'app-text': 'var(--app-text)',
        'app-text-secondary': 'var(--app-text-secondary)',
        'app-text-muted': 'var(--app-text-muted)',
        'app-input': 'var(--input-bg)',
        'app-modal': 'var(--modal-bg)',
        'app-dropdown': 'var(--dropdown-bg)',
        zinc: {
          950: 'var(--app-bg)',
          900: 'var(--app-surface)',
          850: 'var(--app-card)',
          805: 'var(--app-card-hover)',
          800: 'var(--app-card-hover)',
          750: 'var(--app-border)',
          700: 'var(--app-border)',
          550: 'var(--app-text-muted)',
          500: 'var(--app-text-muted)',
          450: 'var(--app-text-muted)',
          400: 'var(--app-text-secondary)',
          350: 'var(--app-text-secondary)',
          300: 'var(--app-text-secondary)',
          200: 'var(--app-text)',
          150: 'var(--app-text)',
          100: 'var(--app-text)',
          50: 'var(--app-text)',
        },
        netflix: {
          red: 'var(--color-accent)',
          darkRed: 'var(--accent-hover)',
          black: 'var(--app-surface)',
          darkest: 'var(--app-bg)',
          grey: 'var(--app-card)',
          card: 'var(--app-card)',
          text: 'var(--app-text)',
          muted: 'var(--app-text-muted)',
        }
      },
      fontFamily: {
        sans: ['Inter', 'sans-serif'],
      },
      animation: {
        'fade-in': 'fadeIn 0.3s ease-out forwards',
        'scale-up': 'scaleUp 0.2s cubic-bezier(0.25, 0.46, 0.45, 0.94) forwards',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        scaleUp: {
          '0%': { transform: 'scale(1)' },
          '100%': { transform: 'scale(1.05)' },
        }
      }
    },
  },
  plugins: [],
}
