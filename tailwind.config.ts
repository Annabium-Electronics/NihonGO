import type { Config } from 'tailwindcss';
const c = (n: string) => `hsl(var(--${n}))`;
export default {
  darkMode: ['class'],
  content: ['./src/**/*.{ts,tsx}'],
  theme: { extend: { colors: {
    background: c('background'), foreground: c('foreground'), card: c('card'), muted: { DEFAULT: c('muted'), foreground: c('muted-foreground') },
    border: c('border'), primary: { DEFAULT: c('primary'), foreground: c('primary-foreground') }, accent: c('accent'),
    destructive: c('destructive'), ring: c('ring') } } },
} satisfies Config;
