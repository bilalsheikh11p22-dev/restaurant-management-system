/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        ink: { 950: '#0f0c0a', 900: '#16110e', 800: '#201915', 700: '#2e241d', 600: '#4a3b30' },
        cream: { 50: '#fdfaf5', 100: '#f8f2e7', 200: '#efe5d2', 300: '#e2d3b6' },
        gold: { 300: '#e6cd8f', 400: '#d8b765', 500: '#c8a24a', 600: '#a98630', 700: '#85681f' },
        wine: { 500: '#9b2c3c', 600: '#7e1f2f', 700: '#621724' }
      },
      fontFamily: {
        serif: ['"Playfair Display"', 'Georgia', 'serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
        nav: ['Cinzel', 'Playfair Display', 'Georgia', 'serif'],
        script: ['"Cormorant Garamond"', 'Georgia', 'serif']
      },
      boxShadow: { soft: '0 10px 40px -12px rgba(22,17,14,.25)' }
    }
  },
  plugins: []
};
