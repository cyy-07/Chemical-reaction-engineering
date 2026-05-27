import type { Config } from 'tailwindcss';
import animate from 'tailwindcss-animate';

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Space Grotesk"', 'system-ui', 'sans-serif'],
        sans: ['"IBM Plex Sans"', '"IBM Plex Sans SC"', 'system-ui', 'sans-serif'],
        mono: ['"IBM Plex Mono"', '"JetBrains Mono"', 'monospace'],
      },
      colors: {
        // Species colors — A=cool blue, B=cyan/green, C=warm orange/red
        species: {
          A: 'oklch(0.65 0.18 240)',
          B: 'oklch(0.78 0.16 165)',
          C: 'oklch(0.70 0.20 35)',
        },
        ink: {
          base: 'oklch(0.18 0.02 250)',
          panel: 'oklch(0.22 0.025 250)',
          edge: 'oklch(0.32 0.02 250)',
          dim: 'oklch(0.55 0.02 250)',
          text: 'oklch(0.92 0.01 250)',
          muted: 'oklch(0.72 0.015 250)',
        },
      },
      transitionTimingFunction: {
        science: 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
      keyframes: {
        'pulse-soft': {
          '0%, 100%': { opacity: '0.6' },
          '50%': { opacity: '1' },
        },
      },
      animation: {
        'pulse-soft': 'pulse-soft 2.4s ease-in-out infinite',
      },
    },
  },
  plugins: [animate],
} satisfies Config;
