/** @type {import('tailwindcss').Config} */
// Sci-fi palette bound to CSS variables in index.css.
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: 'var(--color-bg)',
        panel: 'var(--color-panel)',
        panel2: 'var(--color-panel-2)',
        border: 'var(--color-border)',
        text: 'var(--color-text)',
        muted: 'var(--color-muted)',
        accent: 'var(--color-accent)',
        accent2: 'var(--color-accent-2)',
        good: 'var(--color-good)',
        bad: 'var(--color-bad)',
        quanta: 'var(--color-quanta)',
        energy: 'var(--color-energy)',
        matter: 'var(--color-matter)',
      },
      fontFamily: {
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
        display: ['Orbitron', 'ui-sans-serif', 'system-ui'],
      },
      boxShadow: {
        glow: '0 0 24px var(--color-glow)',
      },
      keyframes: {
        pulseGlow: {
          '0%, 100%': { boxShadow: '0 0 0 0 var(--color-glow)' },
          '50%': { boxShadow: '0 0 24px 4px var(--color-glow)' },
        },
      },
      animation: {
        pulseGlow: 'pulseGlow 2s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};
