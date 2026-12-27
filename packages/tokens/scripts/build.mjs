import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const tokens = JSON.parse(readFileSync(new URL('tokens.json', root), 'utf8'));

// Segue referências do tipo {color.navy}
function resolve(value, seen = []) {
  const match = typeof value === 'string' && value.match(/^\{(.+)\}$/);
  if (!match) return value;
  const path = match[1];
  if (seen.includes(path)) throw new Error(`Referência circular: ${path}`);
  const target = path.split('.').reduce((node, key) => node?.[key], tokens);
  if (target?.$value === undefined) throw new Error(`Referência inexistente: ${value}`);
  return resolve(target.$value, [...seen, path]);
}

// Tokens de um grupo como [nome, valor]
const group = (name) =>
  Object.entries(tokens[name])
    .filter(([key]) => !key.startsWith('$'))
    .map(([key, token]) => [key, resolve(token.$value)]);

const camel = (s) => s.replace(/-(\w)/g, (_, c) => c.toUpperCase());

const colors = group('semantic'); // as apps só recebem as cores por função
const space = group('space').map(([k, v]) => [k, v.value]);
const radius = group('radius').map(([k, v]) => [k, v.value]);
const fonts = group('font').map(([k, v]) => [k, {
  fontFamily: v.fontFamily,
  fontWeight: v.fontWeight,
  fontSize: v.fontSize.value,
  lineHeight: Math.round(v.fontSize.value * v.lineHeight),
  letterSpacing: v.letterSpacing.value,
}]);

// Contraste WCAG
function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const byName = Object.fromEntries(colors);
const checks = [
  ['text-default', 'background', 4.5],
  ['text-muted', 'background', 4.5],
  ['text-inverse', 'background-inverse', 4.5],
  ['text-active-on-navy', 'background-inverse', 4.5],
  ['on-action-primary', 'action-primary', 4.5],
  ['error', 'background', 4.5],
  ['border-input', 'background', 3],
  ['focus', 'background', 3],
];
for (const [fg, bg, min] of checks) {
  const [hi, lo] = [luminance(byName[fg]), luminance(byName[bg])].sort((a, b) => b - a);
  const ratio = (hi + 0.05) / (lo + 0.05);
  if (ratio < min) {
    throw new Error(`Contraste insuficiente: ${fg} sobre ${bg} (${ratio.toFixed(2)}:1, mínimo ${min}:1)`);
  }
}

// Mobile
const theme = {
  colors: Object.fromEntries(colors.map(([k, v]) => [camel(k), v])),
  space: Object.fromEntries(space),
  radius: Object.fromEntries(radius),
  typography: Object.fromEntries(fonts),
};
const js = `export const theme = ${JSON.stringify(theme, null, 2)};\n`;
const dts = `export declare const theme: {\n${Object.entries(theme)
  .map(([name, values]) => `  readonly ${name}: {\n${Object.entries(values)
    .map(([k, v]) => `    readonly ${JSON.stringify(k)}: ${
      typeof v === 'object'
        ? '{ fontFamily: string; fontWeight: number; fontSize: number; lineHeight: number; letterSpacing: number }'
        : typeof v
    };`)
    .join('\n')}\n  };`)
  .join('\n')}\n};\n`;

// Web: variáveis CSS
const vars = [
  ...colors.map(([k, v]) => `--color-${k}: ${v};`),
  ...space.map(([k, v]) => `--space-${k}: ${v}px;`),
  ...radius.map(([k, v]) => `--radius-${k}: ${v}px;`),
  ...fonts.flatMap(([k, f]) => [
    `--font-${k}-family: ${f.fontFamily}, sans-serif;`,
    `--font-${k}-weight: ${f.fontWeight};`,
    `--font-${k}-size: ${f.fontSize}px;`,
    `--font-${k}-line-height: ${f.lineHeight}px;`,
    `--font-${k}-letter-spacing: ${f.letterSpacing}px;`,
  ]),
];

// Web: tema Tailwind v4
// O prefixo "ds-" no espaçamento evita que sm, md, lg alterem classes como max-w-md
const tailwind = [
  ...colors.map(([k, v]) => `--color-${k}: ${v};`),
  ...space.map(([k, v]) => `--spacing-ds-${k}: ${v}px;`),
  ...radius.map(([k, v]) => `--radius-${k}: ${v}px;`),
  ...fonts.flatMap(([k, f]) => [
    `--text-${k}: ${f.fontSize}px;`,
    `--text-${k}--line-height: ${f.lineHeight}px;`,
    `--text-${k}--font-weight: ${f.fontWeight};`,
    `--text-${k}--letter-spacing: ${f.letterSpacing}px;`,
  ]),
];

const block = (selector, lines) => `${selector} {\n${lines.map((l) => `  ${l}`).join('\n')}\n}\n`;

const dist = new URL('dist/', root);
mkdirSync(dist, { recursive: true });
writeFileSync(new URL('native.js', dist), js);
writeFileSync(new URL('native.d.ts', dist), dts);
writeFileSync(new URL('tokens.css', dist), block(':root', vars));
writeFileSync(new URL('tailwind.css', dist), block('@theme', tailwind));
console.log('Tokens gerados em dist/');
