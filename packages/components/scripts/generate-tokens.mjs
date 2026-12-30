import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createPalette, PALETTES } from './palettes.mjs'

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = join(__dirname, '..')

const sourcePath = join(root, 'src', 'theme', 'tokens.json')
const tokens = JSON.parse(readFileSync(sourcePath, 'utf8'))
const {
  colors,
  space,
  radius,
  modalWidth,
  fontSize,
  fontWeight,
  lineHeight,
  fontFamily,
  fontFamilyNative
} = tokens

function toCssValue(value) {
  return typeof value === 'number' ? `${value}px` : value
}

function toJsValue(value) {
  return typeof value === 'number' ? String(value) : JSON.stringify(value)
}

function kebab(key) {
  return key.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`).replace(/(\d+)(?=[a-z])/g, '-$1')
}

const darkColorEntries = Object.entries(colors.dark)
const lightColorEntries = Object.entries(colors.light)
const spaceEntries = Object.entries(space)
const radiusEntries = Object.entries(radius)
const modalWidthEntries = Object.entries(modalWidth)
const fontSizeEntries = Object.entries(fontSize)
const fontWeightEntries = Object.entries(fontWeight)
const lineHeightEntries = Object.entries(lineHeight)
const fontFamilyEntries = Object.entries(fontFamily)

const scaleEntriesAsCss = [...spaceEntries, ...radiusEntries, ...fontSizeEntries]
const scaleEntriesAsString = [...fontWeightEntries, ...lineHeightEntries]

const tokensCssTs = `import { css } from 'react-strict-dom';

export const tokens = css.defineVars({
${darkColorEntries.map(([key, value]) => `  ${key}: '${toCssValue(value)}',`).join('\n')}
${scaleEntriesAsCss.map(([key, value]) => `  ${key}: '${toCssValue(value)}',`).join('\n')}
${scaleEntriesAsString.map(([key, value]) => `  ${key}: ${JSON.stringify(value)},`).join('\n')}
});

export const fontTokens = css.defineVars({
${fontFamilyEntries.map(([key, value]) => `  ${key}: ${JSON.stringify(value)},`).join('\n')}
});

export type Tokens = typeof tokens;
export type FontTokens = typeof fontTokens;
`

const tokensCssNativeTs = `import { Platform } from 'react-native';
import { css } from 'react-strict-dom';

export interface NativeFontFamilyStack {
  fontFamilySans: string;
  fontFamilyDisplay: string;
  fontFamilyMono: string;
}

export const nativeFontFamilies = ${JSON.stringify(fontFamilyNative, null, 2)} as Record<
  'ios' | 'android' | 'default',
  NativeFontFamilyStack
>;

const nativeFontFamily =
  Platform.select<NativeFontFamilyStack>(nativeFontFamilies) ?? nativeFontFamilies.default;

export const tokens = css.defineVars({
${darkColorEntries.map(([key, value]) => `  ${key}: '${toCssValue(value)}',`).join('\n')}
${scaleEntriesAsCss.map(([key, value]) => `  ${key}: '${toCssValue(value)}',`).join('\n')}
${fontWeightEntries.map(([key, value]) => `  ${key}: ${JSON.stringify(value)},`).join('\n')}
${lineHeightEntries.map(([key, value]) => `  ${key}: ${JSON.stringify(value)},`).join('\n')}
});

export const fontTokens = css.defineVars({
  fontFamilySans: nativeFontFamily.fontFamilySans,
  fontFamilyDisplay: nativeFontFamily.fontFamilyDisplay,
  fontFamilyMono: nativeFontFamily.fontFamilyMono,
});

export type Tokens = typeof tokens;
export type FontTokens = typeof fontTokens;
`

const tokensRawTs = `export const rawTokens = {
  colors: {
    dark: {
${darkColorEntries.map(([key, value]) => `      ${key}: ${JSON.stringify(value)},`).join('\n')}
    },
    light: {
${lightColorEntries.map(([key, value]) => `      ${key}: ${JSON.stringify(value)},`).join('\n')}
    },
  },
  space: {
${spaceEntries.map(([key, value]) => `    ${key}: ${toJsValue(value)},`).join('\n')}
  },
  radius: {
${radiusEntries.map(([key, value]) => `    ${key}: ${toJsValue(value)},`).join('\n')}
  },
  modalWidth: {
${modalWidthEntries.map(([key, value]) => `    ${key}: ${toJsValue(value)},`).join('\n')}
  },
  fontSize: {
${fontSizeEntries.map(([key, value]) => `    ${key}: ${toJsValue(value)},`).join('\n')}
  },
  fontWeight: {
${fontWeightEntries.map(([key, value]) => `    ${key}: ${JSON.stringify(value)},`).join('\n')}
  },
  lineHeight: {
${lineHeightEntries.map(([key, value]) => `    ${key}: ${JSON.stringify(value)},`).join('\n')}
  },
  fontFamily: {
${fontFamilyEntries.map(([key, value]) => `    ${key}: ${JSON.stringify(value)},`).join('\n')}
  },
} as const;

export type RawTokens = typeof rawTokens;
`

const darkThemeTs = `import type { Theme } from '../types';

export const darkTheme: Theme = {
  colors: {
${darkColorEntries.map(([key, value]) => `    ${key}: '${value}',`).join('\n')}
  },
};
`

const lightThemeTs = `import type { Theme } from '../types';

export const lightTheme: Theme = {
  colors: {
${lightColorEntries.map(([key, value]) => `    ${key}: '${value}',`).join('\n')}
  },
};
`

const darkThemeCssTs = `import { css } from 'react-strict-dom';
import { tokens } from '../tokens.css';

export const darkThemeStyle = css.createTheme(tokens, {
${darkColorEntries.map(([key, value]) => `  ${key}: '${toCssValue(value)}',`).join('\n')}
});
`

const lightThemeCssTs = `import { css } from 'react-strict-dom';
import { tokens } from '../tokens.css';

export const lightThemeStyle = css.createTheme(tokens, {
${lightColorEntries.map(([key, value]) => `  ${key}: '${toCssValue(value)}',`).join('\n')}
});
`

const tailwindThemeCss = `:root,
[data-theme='dark'] {
${darkColorEntries.map(([key, value]) => `  --as-${kebab(key)}: ${value};`).join('\n')}
${spaceEntries.map(([key, value]) => `  --as-${kebab(key)}: ${typeof value === 'number' ? `${value}px` : value};`).join('\n')}
${radiusEntries.map(([key, value]) => `  --as-${kebab(key)}: ${typeof value === 'number' ? `${value}px` : value};`).join('\n')}
${fontSizeEntries.map(([key, value]) => `  --as-${kebab(key)}: ${typeof value === 'number' ? `${value}px` : value};`).join('\n')}
${fontWeightEntries.map(([key, value]) => `  --as-${kebab(key)}: ${value};`).join('\n')}
${lineHeightEntries.map(([key, value]) => `  --as-${kebab(key)}: ${value};`).join('\n')}
${fontFamilyEntries.map(([key, value]) => `  --as-${kebab(key)}: ${value};`).join('\n')}
}

[data-theme='light'] {
${lightColorEntries.map(([key, value]) => `  --as-${kebab(key)}: ${value};`).join('\n')}
}
`

const palettes = Object.entries(PALETTES).map(([name, palette]) => ({
  name,
  dark: Object.entries(createPalette(colors.dark, palette)),
  light: Object.entries(createPalette(colors.light, palette))
}))

const formatTheme = (entries) =>
  `{ colors: {\n${entries.map(([key, value]) => `    ${key}: '${value}',`).join('\n')}\n  } }`

const palettesTs = `import type { Theme } from '../types';

export const paletteThemes = {
${palettes
  .map(
    ({ name, dark, light }) =>
      `  ${name}: { dark: ${formatTheme(dark)}, light: ${formatTheme(light)} },`
  )
  .join('\n')}
} satisfies Record<string, { dark: Theme; light: Theme }>;
`

const formatStyle = (name, entries) => `const ${name} = css.createTheme(tokens, {
${entries.map(([key, value]) => `  ${key}: '${value}',`).join('\n')}
});
`

const palettesCssTs = `import { css } from 'react-strict-dom';
import { tokens } from '../tokens.css';

${palettes
  .map(
    ({ name, dark, light }) =>
      formatStyle(`${name}Dark`, dark) + '\n' + formatStyle(`${name}Light`, light)
  )
  .join('\n')}
export const paletteStyles = {
${palettes.map(({ name }) => `  ${name}: { dark: ${name}Dark, light: ${name}Light },`).join('\n')}
};
`

const files = [
  ['src/theme/tokens.css.ts', tokensCssTs],
  ['src/theme/tokens.css.native.ts', tokensCssNativeTs],
  ['src/theme/tokens.raw.ts', tokensRawTs],
  ['src/theme/themes/dark.ts', darkThemeTs],
  ['src/theme/themes/light.ts', lightThemeTs],
  ['src/theme/themes/dark.css.ts', darkThemeCssTs],
  ['src/theme/themes/light.css.ts', lightThemeCssTs],
  ['src/theme/themes/palettes.ts', palettesTs],
  ['src/theme/themes/palettes.css.ts', palettesCssTs],
  ['src/theme/tailwind-theme.css', tailwindThemeCss]
]

for (const [relativePath, content] of files) {
  writeFileSync(join(root, relativePath), content, 'utf8')
}
