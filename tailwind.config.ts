import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        "outline-variant": "#c4c6cf",
        "on-surface": "#191c20",
        "primary-fixed": "#d8e2ff",
        "surface-container-lowest": "#ffffff",
        "on-primary": "#ffffff",
        "surface-variant": "#e0e2ec",
        "secondary-fixed": "#dde2f8",
        "error": "#ba1a1a",
        "on-primary-fixed": "#001a42",
        "tertiary-fixed": "#d8e3fb",
        "surface": "#f0f4f8",
        "background": "#f0f4f8",
        "primary": "#005ac2",
        "outline": "#74777f",
        "on-background": "#191c20",
        "on-surface-variant": "#44474f",
      },
      spacing: {
        "md": "24px",
        "xs": "4px",
        "xl": "80px",
        "lg": "48px",
        "sm": "12px",
        "gutter": "24px",
        "margin": "32px",
        "base": "8px"
      },
      fontFamily: {
        "body-lg": ["Almarai", "sans-serif"],
        "label-md": ["Manrope", "sans-serif"],
        "headline-md": ["Almarai", "sans-serif"],
        "caption": ["Manrope", "sans-serif"],
        "display-lg": ["Almarai", "sans-serif"]
      },
      fontSize: {
        "body-lg": ["18px", { lineHeight: "1.6", fontWeight: "400" }],
        "label-md": ["14px", { lineHeight: "1", letterSpacing: "0.05em", fontWeight: "600" }],
        "headline-md": ["32px", { lineHeight: "1.3", fontWeight: "700" }],
        "caption": ["12px", { lineHeight: "1.4", fontWeight: "500" }],
        "display-lg": ["48px", { lineHeight: "1.2", fontWeight: "800" }]
      }
    }
  },
  plugins: [],
};
export default config;
