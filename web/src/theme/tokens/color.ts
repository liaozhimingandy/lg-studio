/**
 * M3 colour roles — the single source for every colour in the app.
 *
 * CSS custom properties are generated from these objects at start-up, and the
 * MUI theme is built from the same objects, so a role can never drift between
 * the two style systems.
 */
export type ThemeMode = 'light' | 'dark'

export interface ColorTokens {
  primary: string
  onPrimary: string
  primaryContainer: string
  onPrimaryContainer: string
  primaryHover: string

  secondary: string
  onSecondary: string
  secondaryContainer: string
  onSecondaryContainer: string

  tertiary: string
  onTertiary: string
  tertiaryContainer: string
  onTertiaryContainer: string

  error: string
  onError: string
  errorContainer: string
  onErrorContainer: string

  success: string
  successContainer: string
  warning: string
  warningContainer: string
  info: string

  surface: string
  surfaceDim: string
  surfaceContainerLowest: string
  surfaceContainerLow: string
  surfaceContainer: string
  surfaceContainerHigh: string
  surfaceContainerHighest: string
  onSurface: string
  onSurfaceVariant: string
  outline: string
  outlineVariant: string
  inverseSurface: string
  inverseOnSurface: string
  scrim: string

  /** Accent is the success hue; contrast is what sits on top of it. */
  accentContrast: string
  accentHover: string
  /** Warm numeric highlight used by timings/counts. */
  num: string
}

export const darkColors: ColorTokens = {
  primary: '#a9c7ff',
  onPrimary: '#00315c',
  primaryContainer: '#234a7a',
  onPrimaryContainer: '#d6e3ff',
  primaryHover: '#c3d9ff',

  secondary: '#bdc7d8',
  onSecondary: '#273141',
  secondaryContainer: '#3d4757',
  onSecondaryContainer: '#d9e3f4',

  tertiary: '#d7bde6',
  onTertiary: '#3c2948',
  tertiaryContainer: '#53405f',
  onTertiaryContainer: '#f2daff',

  error: '#ffb4ab',
  onError: '#690005',
  errorContainer: '#93000a',
  onErrorContainer: '#ffdad6',

  success: '#7adfa7',
  successContainer: '#17352a',
  warning: '#f2c14e',
  warningContainer: '#3a2c08',
  info: '#b3c8ff',

  surface: '#111418',
  surfaceDim: '#0d1014',
  surfaceContainerLowest: '#0b0e11',
  surfaceContainerLow: '#191c20',
  surfaceContainer: '#1d2024',
  surfaceContainerHigh: '#272a2f',
  surfaceContainerHighest: '#32363b',
  onSurface: '#e3e6ea',
  onSurfaceVariant: '#c2c7cf',
  outline: '#8d9199',
  outlineVariant: '#43474e',
  inverseSurface: '#e3e6ea',
  inverseOnSurface: '#2f3033',
  scrim: '#000000',

  accentContrast: '#062418',
  accentHover: '#9beebd',
  num: '#ffb59c',
}

export const lightColors: ColorTokens = {
  primary: '#3a5f8a',
  onPrimary: '#ffffff',
  primaryContainer: '#d7e3ff',
  onPrimaryContainer: '#001b3e',
  primaryHover: '#2f527a',

  secondary: '#4f5f73',
  onSecondary: '#ffffff',
  secondaryContainer: '#d7e3f7',
  onSecondaryContainer: '#101c2b',

  tertiary: '#6b5778',
  onTertiary: '#ffffff',
  tertiaryContainer: '#f2daff',
  onTertiaryContainer: '#251431',

  error: '#ba1a1a',
  onError: '#ffffff',
  errorContainer: '#ffdad6',
  onErrorContainer: '#410002',

  success: '#2c7a50',
  successContainer: '#c6f0d8',
  warning: '#8a5a00',
  warningContainer: '#ffdea6',
  info: '#3d5f90',

  surface: '#f9f9fc',
  surfaceDim: '#d8dae0',
  surfaceContainerLowest: '#ffffff',
  surfaceContainerLow: '#f4f6fa',
  surfaceContainer: '#eef1f6',
  surfaceContainerHigh: '#e8ebf1',
  surfaceContainerHighest: '#e1e5ec',
  onSurface: '#1a1c20',
  onSurfaceVariant: '#43474e',
  outline: '#73777f',
  outlineVariant: '#c3c7cf',
  inverseSurface: '#2f3033',
  inverseOnSurface: '#f0f1f5',
  scrim: '#000000',

  accentContrast: '#ffffff',
  accentHover: '#236b45',
  num: '#a33a1a',
}

export const colorSchemes: Record<ThemeMode, ColorTokens> = {
  dark: darkColors,
  light: lightColors,
}

/** `#rrggbb` -> `r g b`, for `rgb(var(--x-rgb) / a)` composition. */
export function rgbTriplet(hex: string): string {
  const value = hex.replace('#', '')
  if (value.length !== 6) return '0 0 0'
  return [
    Number.parseInt(value.slice(0, 2), 16),
    Number.parseInt(value.slice(2, 4), 16),
    Number.parseInt(value.slice(4, 6), 16),
  ].join(' ')
}
