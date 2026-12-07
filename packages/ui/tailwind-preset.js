// Trevo brand: hard-coded `blue-*` / `indigo-*` / `sky-*` classes across the apps are
// remapped to the Trevo emerald scale, so every screen follows the brand without
// touching each component. Use `primary-*` in new code.
const trevo = {
  50: '#ecfdf5', 100: '#d1fae5', 200: '#a7f3d0', 300: '#6ee7b7', 400: '#34d399',
  500: '#10b981', 600: '#059669', 700: '#047857', 800: '#065f46', 900: '#064e3b', 950: '#022c22',
};

/** @type {import('tailwindcss').Config} */
export default {
  theme: {
    extend: {
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
          50: "hsl(var(--primary-50))",
          100: "hsl(var(--primary-100))",
          200: "hsl(var(--primary-200))",
          300: "hsl(var(--primary-300))",
          400: "hsl(var(--primary-400))",
          500: "hsl(var(--primary-500))",
          600: "hsl(var(--primary-600))",
          700: "hsl(var(--primary-700))",
          800: "hsl(var(--primary-800))",
          900: "hsl(var(--primary-900))",
          950: "hsl(var(--primary-950))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
          50: "hsl(var(--accent-50))",
          100: "hsl(var(--accent-100))",
          200: "hsl(var(--accent-200))",
          300: "hsl(var(--accent-300))",
          400: "hsl(var(--accent-400))",
          500: "hsl(var(--accent-500))",
          600: "hsl(var(--accent-600))",
          700: "hsl(var(--accent-700))",
          800: "hsl(var(--accent-800))",
          900: "hsl(var(--accent-900))",
          950: "hsl(var(--accent-950))",
        },
        gray: {
          50: "hsl(var(--gray-50))",
          100: "hsl(var(--gray-100))",
          200: "hsl(var(--gray-200))",
          300: "hsl(var(--gray-300))",
          400: "hsl(var(--gray-400))",
          500: "hsl(var(--gray-500))",
          600: "hsl(var(--gray-600))",
          700: "hsl(var(--gray-700))",
          800: "hsl(var(--gray-800))",
          900: "hsl(var(--gray-900))",
          950: "hsl(var(--gray-950))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        chart: {
          1: "hsl(var(--chart-1))",
          2: "hsl(var(--chart-2))",
          3: "hsl(var(--chart-3))",
          4: "hsl(var(--chart-4))",
          5: "hsl(var(--chart-5))",
        },
        blue: trevo,
        indigo: trevo,
        sky: trevo,
        trevo,
        // True blue for "billed/info" status (blue-*/sky-* are remapped to the brand emerald).
        azure: { 50: '#eff6ff', 100: '#dbeafe', 200: '#bfdbfe', 500: '#3b82f6', 600: '#2563eb', 700: '#1d4ed8' },
        white: "hsl(var(--white))",
        black: "hsl(var(--black))",
      },
      // Inter Variable is the one UI face (self-hosted via @fontsource, see styles/theme.css). `font-display`
      // is kept as an alias so existing markup keeps working; there is no
      // separate display typeface.
      fontFamily: {
        sans: ['Inter Variable', 'Inter', 'Noto Sans Devanagari Variable', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        inter: ['Inter Variable', 'Inter', 'Noto Sans Devanagari Variable', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        display: ['Inter Variable', 'Inter', 'Noto Sans Devanagari Variable', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      // Type scale. Use these five for new UI instead of ad-hoc text-[13px]:
      //   text-display  page hero numbers (hero stat)
      //   text-title    page titles
      //   text-heading  card / section titles
      //   text-body     default copy, table cells, controls
      //   text-caption  hints, labels, table headers, timestamps
      fontSize: {
        display: ['2rem', { lineHeight: '2.5rem', fontWeight: '700', letterSpacing: '-0.025em' }],
        title: ['1.5rem', { lineHeight: '2rem', fontWeight: '600', letterSpacing: '-0.02em' }],
        heading: ['1.0625rem', { lineHeight: '1.5rem', fontWeight: '600', letterSpacing: '-0.01em' }],
        body: ['0.875rem', { lineHeight: '1.375rem', fontWeight: '400' }],
        caption: ['0.75rem', { lineHeight: '1rem', fontWeight: '500' }],
      },
      borderRadius: {
        xl: "calc(var(--radius) + 4px)",
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
      // Elevation scale. Two-layer shadows (a tight contact shadow plus a
      // wider ambient one) so surfaces read as lifted rather than smudged.
      // Deliberately low-alpha: elevation should be felt, not seen.
      boxShadow: {
        xs: "0 1px 1px 0 hsl(var(--black) / 0.04)",
        sm: "0 1px 2px 0 hsl(var(--black) / 0.05)",
        DEFAULT:
          "0 1px 2px 0 hsl(var(--black) / 0.06), 0 1px 3px 0 hsl(var(--black) / 0.08)",
        md: "0 2px 4px -1px hsl(var(--black) / 0.06), 0 4px 8px -2px hsl(var(--black) / 0.08)",
        lg: "0 4px 8px -2px hsl(var(--black) / 0.06), 0 12px 20px -4px hsl(var(--black) / 0.10)",
        xl: "0 8px 16px -4px hsl(var(--black) / 0.08), 0 24px 40px -8px hsl(var(--black) / 0.14)",
      },
      // One shared motion vocabulary: 150ms for control state changes,
      // 200ms for surfaces entering. Easing is a single decelerating curve.
      transitionDuration: {
        DEFAULT: "150ms",
      },
      // `out` is redefined to the same curve so `ease-out` — the easing every
      // component and call site already reaches for — *is* the system easing,
      // rather than a second, slightly different one.
      transitionTimingFunction: {
        DEFAULT: "cubic-bezier(0.2, 0, 0, 1)",
        out: "cubic-bezier(0.2, 0, 0, 1)",
      },
      keyframes: {
        "overlay-in": {
          from: { opacity: "0" },
          to: { opacity: "1" },
        },
        "sheet-up": {
          from: { transform: "translateY(24px)", opacity: "0.6" },
          to: { transform: "translateY(0)", opacity: "1" },
        },
        "dialog-in": {
          from: { opacity: "0", transform: "translateY(4px) scale(0.98)" },
          to: { opacity: "1", transform: "translateY(0) scale(1)" },
        },
      },
      animation: {
        "overlay-in": "overlay-in 150ms cubic-bezier(0.2, 0, 0, 1)",
        "sheet-up": "sheet-up 220ms cubic-bezier(0.2, 0, 0, 1)",
        "dialog-in": "dialog-in 200ms cubic-bezier(0.2, 0, 0, 1)",
      },
      spacing: {
        'order-panel': 'var(--order-panel-width)',
        'badge-min': 'var(--badge-min-width)',
        'dialog-max-w': 'var(--dialog-max-width)',
        'dialog-max-h': 'var(--dialog-max-height)',
      },
    },
  },
  plugins: [],
};
