/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./app/templates/**/*.html", "./app/static/js/**/*.js"],

  /*
   * Dark mode via class strategy — we toggle 'dark' on <html>
   * so users can override OS preference via a settings toggle.
   */
  darkMode: "class",

  theme: {
    extend: {
      /* ── Brand color palette ──────────────────────────────────────────────
       *
       * Every semantic color maps to a CSS variable so swapping the brand
       * color in the future is a one-line change in base.css.
       *
       * Naming: biz-{semantic}-{shade}
       * Shades: 50 (lightest) → 950 (darkest)
       */
      colors: {
        /* ── Landing page identity ───────────────────────────────────────────
         *
         * The marketing site needs its own bolder voice — distinct from the
         * dashboard's quiet financial-terminal dark mode. Inspired by the
         * physical artifacts of Nigerian commerce: naira notes, market
         * signboards, inspection stamps. Warm parchment ground, ink-black
         * text, naira-gold and indigo as the two loud accents.
         */
        "mkt-ink": "#0B0E14" /* near-black, headline text */,
        "mkt-paper": "#F5F0E6" /* warm parchment background */,
        "mkt-paper-2": "#ECE4D3" /* slightly deeper parchment, section bands */,
        "mkt-gold": "#FFB627" /* naira gold — primary accent */,
        "mkt-gold-deep": "#C8860A" /* gold text-on-gold / hover */,
        "mkt-indigo": "#5B47E0" /* brand indigo — secondary accent */,
        "mkt-indigo-deep": "#3D2EA8",
        "mkt-green": "#1E8E5A" /* cowry green — profit signal */,
        "mkt-red": "#D94F3D" /* terracotta — risk/loss signal */,

        /* Primary brand — deep indigo. Used for primary actions, active nav. */
        "biz-brand": {
          50: "#eef2ff",
          100: "#e0e7ff",
          200: "#c7d2fe",
          300: "#a5b4fc",
          400: "#818cf8",
          500: "#6366f1" /* ← primary brand */,
          600: "#4f46e5",
          700: "#4338ca",
          800: "#3730a3",
          900: "#312e81",
          950: "#1e1b4b",
        },

        /* Profit green — positive P&L, gains, growth indicators */
        "biz-profit": {
          50: "#f0fdf4",
          100: "#dcfce7",
          200: "#bbf7d0",
          300: "#86efac",
          400: "#4ade80",
          500: "#22c55e" /* ← primary profit */,
          600: "#16a34a",
          700: "#15803d",
          800: "#166534",
          900: "#14532d",
        },

        /* Loss red — negative P&L, deficits, warnings */
        "biz-loss": {
          50: "#fef2f2",
          100: "#fee2e2",
          200: "#fecaca",
          300: "#fca5a5",
          400: "#f87171",
          500: "#ef4444" /* ← primary loss */,
          600: "#dc2626",
          700: "#b91c1c",
          800: "#991b1b",
          900: "#7f1d1d",
        },

        /* Warning amber — caution states, near-bankruptcy, low stock */
        "biz-warn": {
          50: "#fffbeb",
          100: "#fef3c7",
          200: "#fde68a",
          300: "#fcd34d",
          400: "#fbbf24",
          500: "#f59e0b" /* ← primary warning */,
          600: "#d97706",
          700: "#b45309",
          800: "#92400e",
          900: "#78350f",
        },

        /* Info blue — neutral informational, market data, competitor intel */
        "biz-info": {
          50: "#eff6ff",
          100: "#dbeafe",
          200: "#bfdbfe",
          300: "#93c5fd",
          400: "#60a5fa",
          500: "#3b82f6" /* ← primary info */,
          600: "#2563eb",
          700: "#1d4ed8",
          800: "#1e40af",
          900: "#1e3a8a",
        },

        /* Surface — dark dashboard backgrounds */
        "biz-surface": {
          0: "#0a0a0f" /* deepest background — body in dark mode */,
          50: "#0f0f1a" /* sidebar background */,
          100: "#13131f" /* main content background */,
          200: "#1a1a2e" /* card backgrounds */,
          300: "#1e1e35" /* elevated card / hover state */,
          400: "#252540" /* borders */,
          500: "#2e2e50" /* input backgrounds */,
          600: "#3a3a60" /* dividers */,
        },

        /* Text hierarchy for dark mode */
        "biz-text": {
          primary: "#f0f0f5" /* main body text */,
          secondary: "#9898b0" /* muted labels, captions */,
          tertiary: "#5a5a70" /* placeholder, disabled */,
          inverse: "#0a0a0f" /* text on light backgrounds */,
        },
      },

      /* ── Typography ───────────────────────────────────────────────────────
       *
       * Inter for UI copy — it's the standard for financial dashboards.
       * JetBrains Mono for numbers, currency values, and code.
       * Numbers in a data table should be monospaced so decimal points align.
       */
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
        mono: ["JetBrains Mono", "Fira Code", "monospace"],
        display: ["Inter", "system-ui", "sans-serif"],
        /* Marketing display face — bold, condensed, signboard energy.
           Distinct from the dashboard's neutral Inter — this is the one
           place the brand gets to shout. */
        signboard: ["'Archivo Black'", "Inter", "sans-serif"],
        market: ["'Space Grotesk'", "Inter", "sans-serif"],
      },

      fontSize: {
        /* Financial data uses very small text to maximize density */
        "2xs": ["0.625rem", { lineHeight: "0.875rem" }] /* 10px */,
        xs: ["0.75rem", { lineHeight: "1rem" }] /* 12px */,
        sm: ["0.875rem", { lineHeight: "1.25rem" }] /* 14px */,
        base: ["1rem", { lineHeight: "1.5rem" }] /* 16px */,
        lg: ["1.125rem", { lineHeight: "1.75rem" }] /* 18px */,
        xl: ["1.25rem", { lineHeight: "1.75rem" }] /* 20px */,
        "2xl": ["1.5rem", { lineHeight: "2rem" }] /* 24px */,
        "3xl": ["1.875rem", { lineHeight: "2.25rem" }] /* 30px */,
        "4xl": ["2.25rem", { lineHeight: "2.5rem" }] /* 36px */,
      },

      /* ── Spacing ──────────────────────────────────────────────────────────
       *
       * Base 4px grid. Dashboard layouts use 4, 6, 8 (16px, 24px, 32px)
       * most frequently. Sidebar uses 5 (20px) internal padding.
       */
      spacing: {
        13: "3.25rem",
        15: "3.75rem",
        18: "4.5rem",
        sidebar: "260px" /* sidebar width */,
        topbar: "56px" /* top navigation bar height */,
      },

      /* ── Border radius ────────────────────────────────────────────────────
       *
       * Cards: rounded-xl (12px)
       * Buttons: rounded-lg (8px)
       * Inputs: rounded-md (6px)
       * Badges: rounded-full
       */
      borderRadius: {
        sm: "4px",
        md: "6px",
        lg: "8px",
        xl: "12px",
        "2xl": "16px",
        "3xl": "24px",
      },

      /* ── Box shadows ──────────────────────────────────────────────────────
       *
       * Minimal shadow usage — dark UI uses borders over shadows.
       * card: subtle glow for elevated surface
       * kpi: stronger glow for KPI metric cards
       */
      boxShadow: {
        card: "0 1px 3px 0 rgb(0 0 0 / 0.4), 0 1px 2px -1px rgb(0 0 0 / 0.4)",
        "card-lg":
          "0 4px 6px -1px rgb(0 0 0 / 0.4), 0 2px 4px -2px rgb(0 0 0 / 0.4)",
        kpi: "0 0 0 1px rgb(99 102 241 / 0.2), 0 4px 6px -1px rgb(0 0 0 / 0.5)",
        "glow-profit": "0 0 12px 0 rgb(34 197 94 / 0.25)",
        "glow-loss": "0 0 12px 0 rgb(239 68 68 / 0.25)",
        "glow-brand": "0 0 16px 0 rgb(99 102 241 / 0.3)",
        "inner-sm": "inset 0 1px 2px 0 rgb(0 0 0 / 0.3)",
      },

      /* ── Animation ────────────────────────────────────────────────────────
       *
       * Subtle animations only. Financial dashboards should feel stable,
       * not playful. Transitions are short (150ms) and purposeful.
       */
      transitionDuration: {
        DEFAULT: "150ms",
        75: "75ms",
        100: "100ms",
        150: "150ms",
        200: "200ms",
        300: "300ms",
      },

      animation: {
        "fade-in": "fadeIn 200ms ease-out",
        "slide-up": "slideUp 200ms ease-out",
        "pulse-soft": "pulseSoft 2s ease-in-out infinite",
        "spin-slow": "spin 2s linear infinite",
      },

      keyframes: {
        fadeIn: {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" },
        },
        slideUp: {
          "0%": { opacity: "0", transform: "translateY(8px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        pulseSoft: {
          "0%, 100%": { opacity: "1" },
          "50%": { opacity: "0.6" },
        },
      },

      /* ── Grid templates ───────────────────────────────────────────────────
       *
       * Named grid layouts for dashboard arrangements.
       * kpi-4: four equal KPI cards in a row
       * dashboard: sidebar + main content
       */
      gridTemplateColumns: {
        "kpi-4": "repeat(4, 1fr)",
        "kpi-3": "repeat(3, 1fr)",
        "kpi-2": "repeat(2, 1fr)",
        dashboard: "260px 1fr",
        "sidebar-content": "260px minmax(0, 1fr)",
      },
    },
  },

  plugins: [
    /* Forms plugin for consistent input styling */
    require("@tailwindcss/forms"),
  ],
};
