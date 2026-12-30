import { Platform } from 'react-native';
import { css } from 'react-strict-dom';

export interface NativeFontFamilyStack {
  fontFamilySans: string;
  fontFamilyDisplay: string;
  fontFamilyMono: string;
}

export const nativeFontFamilies = {
  "ios": {
    "fontFamilySans": "Bitdrop Sans",
    "fontFamilyDisplay": "Bitdrop Sans",
    "fontFamilyMono": "Menlo"
  },
  "android": {
    "fontFamilySans": "Bitdrop Sans",
    "fontFamilyDisplay": "Bitdrop Sans",
    "fontFamilyMono": "monospace"
  },
  "default": {
    "fontFamilySans": "Bitdrop Sans",
    "fontFamilyDisplay": "Bitdrop Sans",
    "fontFamilyMono": "monospace"
  }
} as Record<
  'ios' | 'android' | 'default',
  NativeFontFamilyStack
>;

const nativeFontFamily =
  Platform.select<NativeFontFamilyStack>(nativeFontFamilies) ?? nativeFontFamilies.default;

export const tokens = css.defineVars({
  colorBackground: '#211a49',
  colorBackgroundDeep: '#18123a',
  colorBackgroundSubtle: '#3a2e69',
  colorSurfacePrimary: '#46377b',
  colorSurfaceSecondary: '#524188',
  colorSurfaceTertiary: '#5d4b96',
  colorSurfaceHover: '#584690',
  colorSurfaceAccent: '#f4eafc',
  colorTabIndicator: '#f6edfd',
  colorBorderPrimary: '#4c3e82',
  colorBorderStrong: '#7a68b3',
  colorTextPrimary: '#f8f3ff',
  colorTextSecondary: '#d8ccf0',
  colorTextMuted: '#bcaede',
  colorTextFaint: '#ab9cd3',
  colorAccent: '#f3e7fd',
  colorAccentHover: '#ffffff',
  colorAccentActive: '#dccaf2',
  colorOnAccent: '#2a1f57',
  colorControlKnob: '#f6edfd',
  colorSuccess: '#8fe3c0',
  colorSuccessSubtle: 'rgba(143, 227, 192, 0.14)',
  colorWarning: '#f5cf8e',
  colorWarningSubtle: 'rgba(245, 207, 142, 0.14)',
  colorDanger: '#ff9db0',
  colorDangerSubtle: 'rgba(255, 157, 176, 0.14)',
  colorInfo: '#cdb2f0',
  colorInfoSubtle: 'rgba(205, 178, 240, 0.16)',
  colorAccentSubtle: 'rgba(243, 231, 253, 0.12)',
  colorScrim: '#0d0826',
  colorShadow: 'rgba(12, 6, 38, 0.45)',
  colorHighlight: 'rgba(243, 231, 253, 0.28)',
  colorOverlaySelected: 'rgba(205, 178, 240, 0.20)',
  colorOverlayHover: 'rgba(205, 178, 240, 0.10)',
  colorFocusRing: '#d9c2fb',
  colorMarkTint: '#9b78c9',
  space0: '0px',
  space05: '2px',
  space1: '4px',
  space15: '6px',
  space2: '8px',
  space25: '10px',
  space3: '12px',
  space35: '14px',
  space4: '16px',
  space45: '18px',
  space5: '20px',
  space6: '24px',
  space7: '28px',
  space8: '32px',
  space9: '36px',
  space10: '40px',
  space11: '44px',
  space12: '48px',
  space14: '56px',
  radiusXs: '8px',
  radiusSm: '10px',
  radiusMd: '14px',
  radiusLg: '16px',
  radiusXl: '18px',
  radius2xl: '24px',
  radiusControl: '24px',
  radiusFull: '999px',
  fontSizeXs: '11px',
  fontSizeSm: '12px',
  fontSizeMd: '13px',
  fontSizeBase: '14px',
  fontSizeLg: '15px',
  fontSizeXl: '18px',
  fontSize2xl: '20px',
  fontWeightRegular: "400",
  fontWeightMedium: "500",
  fontWeightSemibold: "600",
  fontWeightBold: "700",
  lineHeightTight: "1.2",
  lineHeightSnug: "1.35",
  lineHeightNormal: "1.4",
  lineHeightRelaxed: "1.5",
});

export const fontTokens = css.defineVars({
  fontFamilySans: nativeFontFamily.fontFamilySans,
  fontFamilyDisplay: nativeFontFamily.fontFamilyDisplay,
  fontFamilyMono: nativeFontFamily.fontFamilyMono,
});

export type Tokens = typeof tokens;
export type FontTokens = typeof fontTokens;
