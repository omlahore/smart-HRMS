/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Main brand = #82C341
        brand: {
          DEFAULT: '#82C341',
          50:  '#F0FDF4',  // Fresh light green tint
          100: '#DCFCE7',  // Fresh light green tint
          200: '#BBF7D0',  // Fresh light green tint
          300: '#86EFAC',  // Fresh vibrant green tint
          400: '#4ADE80',  // Fresh vibrant green
          500: '#22C55E',  // Fresh vibrant green
          600: '#82C341', // primary (unchanged)
          700: '#6AA62E',
          800: '#4F7A23',
          900: '#35531A',
        },
        // Additional colors you provided
        accent: {
          DEFAULT: '#FDC934',
          50:  '#FFF4CC',  // Darkened from #FFF8E1 for better contrast
          100: '#FFE899',  // Darkened from #FFF1BF for better contrast
          600: '#FDC934',
          700: '#E0B72E',
        },
        mint: {
          DEFAULT: '#0DCE8E',
          50:  '#D4F5E8',  // Darkened from #E6FBF4 for better contrast
          100: '#B8EED4',  // Darkened from #C7F6E6 for better contrast
          600: '#0DCE8E',
          700: '#0CB27B',
        },
      },
      borderRadius: { xl: '0.75rem', '2xl': '1rem' },
      boxShadow: { soft: '0 8px 30px rgba(0,0,0,0.08)' },
    },
  },
  plugins: [],
};
