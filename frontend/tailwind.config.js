/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      fontFamily: { sans: ["Inter", "ui-sans-serif", "system-ui", "sans-serif"] },
      colors: {
        ink: "#0B0F0E", muted: "#6B7270", faint: "#9AA19F",
        surf: "#F6F7F6", line: "#E7E9E8", canvas: "#EEF0EF",
        brand: { 50: "#ECFDF8", 100: "#D1FAEF", 500: "#14A37F", 600: "#0F8A6B", 700: "#0D6E56", 900: "#0B3D31" },
        danger: { 50: "#FDECEC", 500: "#E5484D", 700: "#BE123C" },
        warn: { 50: "#FFF1E6", 500: "#EA6A0C" },
        amberx: { 50: "#FEF6E4", 500: "#D97706" },
        info: { 50: "#EAF1FE", 500: "#2563EB" },
        violetx: { 50: "#F1ECFE", 500: "#6D28D9" },
      },
      letterSpacing: { eyebrow: "0.06em", tightest: "-0.03em" },
      borderRadius: { "4xl": "28px" },
    },
  },
  plugins: [],
};
