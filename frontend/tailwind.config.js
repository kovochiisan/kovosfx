/** @type {import('tailwindcss').Config} */

export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        panel: '#111214',
        surface: '#191a1e',
        elevated: '#22242a',
        accent: '#b7f36b',
        muted: '#858994',
      },
    },
  },
  plugins: [],
}


