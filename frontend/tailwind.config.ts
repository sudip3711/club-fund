import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: { extend: { colors: { utsav: { burgundy: "#942f47", cream: "#faf8f4" } } } },
  plugins: [],
};

export default config;
