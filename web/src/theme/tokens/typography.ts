/**
 * Typography roles. The font stacks are the ones the app already loads; MUI
 * must map onto them, never import a second Roboto.
 */
export const fontSans =
  "'Roboto Variable', 'Roboto', 'Source Han Sans SC', 'Noto Sans SC Variable', 'Noto Sans SC', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"

export const fontMono =
  "'Roboto Mono Variable', 'Roboto Mono', ui-monospace, SFMono-Regular, 'SF Mono', Menlo, Consolas, monospace"

/** Kept dense on purpose: this is a debugging tool, not a marketing site. */
export const fontSize = {
  '2xs': 11,
  xs: 12,
  sm: 13,
  base: 14,
  lg: 16,
  xl: 18,
  '2xl': 22,
  '3xl': 28,
} as const

export const lineHeight = {
  tight: 1.3,
  snug: 1.45,
  normal: 1.6,
  relaxed: 1.75,
} as const

export const fontWeight = {
  regular: 400,
  medium: 500,
  semibold: 600,
  bold: 700,
} as const

export type FontSizeToken = keyof typeof fontSize
export type LineHeightToken = keyof typeof lineHeight
export type FontWeightToken = keyof typeof fontWeight
