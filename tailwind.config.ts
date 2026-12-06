import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // Dark Pouch palette: charcoal / forest surfaces with restrained sage accents.
        oat: "#162019",
        ink: "#EEF1EB",
        ink2: "#A3ADA3",
        sage: "#81977A",
        sage2: "#A8BE9F",
        rust: "#D58A72",
        line: "#354038",
        cardDark: "#1B241D",
        onDark: "#F0F3ED",
        onDark2: "#A4AEA5",
        mint: "#A6C39A",
        surface: "#1A221C",
        surfaceRaised: "#202A23",
        surfaceInset: "#151D17",
        surfaceHover: "#2B362E",
      },
      fontFamily: {
        display: ["var(--font-inter)", "Arial", "sans-serif"],
        body: ["var(--font-inter)", "Arial", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
