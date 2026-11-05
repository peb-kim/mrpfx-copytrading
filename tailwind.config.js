/** @type {import('tailwindcss').Config} */
export default {
    content: [
      "./index.html",
      "./src/**/*.{js,ts,jsx,tsx}",
    ],
    theme: {
      extend: {
        colors: {
          brand: {
            blue: '#2092E9',
            darkBlue: '#35556E',
            darkBg: '#0A0A0F',
            cardBg: '#131822',
          }
        }
      },
    },
    plugins: [],
  }