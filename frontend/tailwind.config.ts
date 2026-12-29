import type { Config } from "tailwindcss";

/* SAB (Saudi Awwal Bank) brand palette: red / white / black.
   Legacy token names are remapped to SAB colours so every component
   renders in the official identity: navy -> charcoal/black,
   teal -> SAB red, gold -> soft red tint, sand -> light grey. */
const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        sab: { DEFAULT: "#db0011", dark: "#b3000e", light: "#fff1f2" },
        navy: { 950: "#0a0a0a", 900: "#141414", 800: "#262626", 700: "#404040" },
        teal: { brand: "#db0011", dark: "#b3000e", light: "#fff1f2" },
        gold: { DEFAULT: "#f3c2c6", light: "#fdecec" },
        sand: "#f7f7f7",
      },
      fontFamily: {
        sans: ["Arial", "Helvetica", "system-ui", "-apple-system", "Segoe UI", "Roboto", "Noto Sans Arabic", "Tahoma", "sans-serif"],
      },
      boxShadow: {
        card: "0 1px 3px rgba(0,0,0,.08), 0 8px 24px rgba(0,0,0,.06)",
        lift: "0 12px 32px rgba(0,0,0,.16)",
      },
      animation: {
        "fade-up": "fadeUp .35s ease both",
        "pulse-dot": "pulseDot 1.2s ease-in-out infinite",
      },
      keyframes: {
        fadeUp: { from: { opacity: "0", transform: "translateY(6px)" }, to: { opacity: "1", transform: "translateY(0)" } },
        pulseDot: { "0%,80%,100%": { opacity: ".25", transform: "translateY(0)" }, "40%": { opacity: "1", transform: "translateY(-2px)" } },
      },
    },
  },
  plugins: [],
};
export default config;
