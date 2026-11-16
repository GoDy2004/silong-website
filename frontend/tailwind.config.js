/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        forest: {
          50:  '#f0fdf4',
          100: '#dcfce7',
          200: '#bbf7d0',
          300: '#86efac',
          400: '#4ade80',
          500: '#22c55e',
          600: '#16a34a',
          700: '#15803d',
          800: '#166534',
          900: '#14532d',
          950: '#052e16',
        },
        earth: {
          50:  '#fdf8f1',
          100: '#faecd8',
          200: '#f4d6ad',
          300: '#ecba78',
          400: '#e29641',
          500: '#d97c22',
          600: '#c56318',
          700: '#a44c16',
          800: '#853d19',
          900: '#6d3318',
        },
        moss: {
          600: '#4a7c59',
          700: '#3d6b4a',
          800: '#2d5236',
        }
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['Merriweather', 'Georgia', 'serif'],
      },
    },
  },
  plugins: [],
}
