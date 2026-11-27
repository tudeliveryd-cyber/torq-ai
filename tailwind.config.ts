import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    container: { center: true, padding: { DEFAULT: "1.25rem", lg: "2rem" }, screens: { "2xl": "1240px" } },
    extend: {
      colors: {
        graphite: { DEFAULT: "#17191D", 800: "#25282E", 700: "#33373F", 600: "#4A4F59", 500: "#6B717C" },
        mist: { DEFAULT: "#F2F3F5", 200: "#E4E6EA", 300: "#CDD0D6" },
        // Cores oficiais da marca: roxo #8A12D6, roxo escuro #24093F, amarelo #FFC21A
        brand: { DEFAULT: "#8A12D6", dark: "#6A0DA5", deep: "#24093F", soft: "#F4E8FD" },
        accent: { DEFAULT: "#FFC21A" },
      },
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        display: ["var(--font-display)", "var(--font-sans)", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "monospace"],
      },
      borderRadius: { xl: "0.875rem" },
      boxShadow: {
        card: "0 1px 2px rgba(23,25,29,.04), 0 4px 16px rgba(23,25,29,.06)",
      },
    },
  },
  plugins: [],
};
export default config;
