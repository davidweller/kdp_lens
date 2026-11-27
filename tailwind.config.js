/** @type {import('tailwindcss').Config} */
export default {
  content: ['./src/**/*.{html,tsx,ts}'],
  theme: {
    extend: {
      // Values live in src/assets/styles/tokens.css, shared with the page panels.
      colors: {
        kdp: {
          accent: 'var(--kdp-accent)',
          'accent-hover': 'var(--kdp-accent-hover)',
          'accent-soft': 'var(--kdp-accent-soft)',
          border: 'var(--kdp-border)',
          'border-strong': 'var(--kdp-border-strong)',
          muted: 'var(--kdp-text-muted)',
        },
      },
      borderRadius: {
        card: 'var(--kdp-radius-card)',
        row: 'var(--kdp-radius-row)',
      },
    },
  },
  plugins: [],
};
