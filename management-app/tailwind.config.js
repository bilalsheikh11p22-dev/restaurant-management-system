/** @type {import('tailwindcss').Config} */
// Same palette + fonts as the customer website (ink / cream / gold).
// `slate` is re-mapped to the warm "ink" scale and `brand` to gold, so every panel picks the theme up automatically.
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        slate: {
          50: '#fdfaf5', 100: '#f4ede0', 200: '#e6dccb', 300: '#cfc3b4', 400: '#a8998a', 500: '#7a6a5a',
          600: '#4a3b30', 700: '#2e241d', 750: '#271e18', 800: '#201915', 850: '#1b1511', 900: '#16110e', 950: '#0f0c0a'
        },
        brand: { 50: '#fbf6e9', 100: '#f4e9c7', 400: '#d8b765', 500: '#c8a24a', 600: '#c8a24a', 700: '#d8b765' },
        ink: { 950: '#0f0c0a', 900: '#16110e', 800: '#201915', 700: '#2e241d', 600: '#4a3b30' },
        cream: { 50: '#fdfaf5', 100: '#f8f2e7', 200: '#efe5d2', 300: '#e2d3b6' },
        gold: { 300: '#e6cd8f', 400: '#d8b765', 500: '#c8a24a', 600: '#a98630', 700: '#85681f' }
      },
      fontFamily: {
        serif: ['"Playfair Display"', 'Georgia', 'serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
        nav: ['Cinzel', '"Playfair Display"', 'Georgia', 'serif'],
        script: ['"Cormorant Garamond"', 'Georgia', 'serif']
      },
      boxShadow: { soft: '0 10px 40px -12px rgba(0,0,0,.55)' }
    }
  },
  plugins: []
}
