// Rebuild keystone.css and keystone.js after a change: npx @astryxdesign/cli@0.7.36 theme build src/theme/keystoneTheme.ts
import { defineTheme } from '@astryxdesign/core/theme';
import { neutralTheme } from '@astryxdesign/theme-neutral/built';

/* Insurance paperwork used to come as multi-part carbon forms: white on top, yellow and pink underneath.
   Ink is the blue of carbon paper. Yellow always means the quote, white the issued policy, pink last year's policy. */
const ink = '#1a2063';

export const keystoneTheme = defineTheme({
  name: 'keystone',
  extends: neutralTheme,
  tokens: {
    '--font-family-body': '"Archivo Variable", system-ui, sans-serif',
    '--font-family-heading': '"Archivo Variable", system-ui, sans-serif',
    '--color-accent': ink,
    '--color-on-accent': '#ffffff',
    '--color-icon-accent': ink,
    '--color-text-primary': ink,
    '--color-text-secondary': '#535a8c',
    '--color-text-accent': '#2b35b8',
    '--color-icon-primary': ink,
    '--color-icon-secondary': '#535a8c',
    '--color-background-body': '#ffffff',
    '--color-background-muted': '#eceefa',
    '--color-border': '#1a206326',
    '--color-border-control': '#8c92c4',
    '--color-border-emphasized': '#8c92c4',
    '--color-neutral': '#1a206314',
    '--radius-element': '3px',
    '--radius-container': '3px',
    '--radius-inner': '2px',
  },
});
