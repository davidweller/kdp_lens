/** @type {import('tailwindcss').Config} */
export default {
  content: ['./src/**/*.{html,tsx,ts}'],
  theme: {
    extend: {
      colors: {
        kdp: {
          green: '#22c55e',
          'green-bright': '#4ade80',
          yellow: '#eab308',
          orange: '#f97316',
          red: '#ef4444',
        },
      },
      borderRadius: {
        card: '12px',
        row: '8px',
      },
    },
  },
  plugins: [],
};
