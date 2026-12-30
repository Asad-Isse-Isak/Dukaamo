/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./app/**/*.{js,jsx,ts,tsx}', './components/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        emerald: {
          primary: '#064E3B',
          accent: '#10B981',
          mint: '#F0FDF4',
        },
        navy: '#0F172A',
      },
    },
  },
  plugins: [],
};
