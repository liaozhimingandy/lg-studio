import { colorSchemes, rgbTriplet, type ColorTokens, type ThemeMode } from './color'
import { elevation } from './elevation'
import { layout } from './layout'
import { motion } from './motion'
import { shape } from './shape'
import { spacing } from './spacing'
import { focusRing, stateOpacity } from './states'
import { fontMono, fontSans, fontSize, fontWeight, lineHeight } from './typography'

export * from './color'
export * from './elevation'
export * from './motion'
export * from './shape'
export * from './spacing'
export * from './states'
export * from './typography'

const kebab = (name: string) => name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)

const colorRoleNames = (colors: ColorTokens) => Object.keys(colors) as Array<keyof ColorTokens>

/** Roles that also need an `r g b` triplet for alpha composition. */
const rgbRoles: Array<[string, keyof ColorTokens]> = [
  ['primary', 'primary'],
  ['secondary', 'secondary'],
  ['accent', 'success'],
  ['indigo', 'info'],
  ['amber', 'warning'],
  ['red', 'error'],
  ['violet', 'tertiary'],
  ['ink', 'onSurface'],
  ['slate', 'outline'],
  ['scrim', 'scrim'],
]

function colorVars(colors: ColorTokens): string[] {
  const lines = colorRoleNames(colors).map((role) => `  --${kebab(role)}: ${colors[role]};`)
  for (const [name, role] of rgbRoles) lines.push(`  --${name}-rgb: ${rgbTriplet(colors[role])};`)
  return lines
}

/** Shared non-colour tokens; emitted once, independent of the scheme. */
function sharedVars(): string[] {
  return [
    `  --font-sans: ${fontSans};`,
    `  --font-mono: ${fontMono};`,
    ...Object.entries(fontSize).map(([name, value]) => `  --text-${name}: ${value}px;`),
    ...Object.entries(lineHeight).map(([name, value]) => `  --leading-${name}: ${value};`),
    ...Object.entries(fontWeight).map(([name, value]) => `  --weight-${name}: ${value};`),
    ...Object.entries(shape).map(([name, value]) => `  --shape-${name}: ${value}px;`),
    '  --radius: var(--shape-md);',
    '  --radius-sm: var(--shape-sm);',
    ...Object.entries(spacing).map(([name, value]) => `  --space-${name}: ${value}px;`),
    `  --easing: ${motion.easing};`,
    `  --duration: ${motion.duration}ms;`,
    `  --duration-fast: ${motion.durationFast}ms;`,
    `  --duration-slow: ${motion.durationSlow}ms;`,
    `  --state-hover: ${stateOpacity.hover};`,
    `  --state-focus: ${stateOpacity.focus};`,
    `  --state-pressed: ${stateOpacity.pressed};`,
    `  --state-disabled: ${stateOpacity.disabled};`,
    `  --focus-ring-width: ${focusRing.width}px;`,
    `  --focus-ring-offset: ${focusRing.offset}px;`,
    `  --resizer-w: ${layout.resizerWidth}px;`,
  ]
}

function compatVars(mode: ThemeMode): string[] {
  return [
    '  --bg: var(--surface);',
    '  --bg-raised: var(--surface-container-low);',
    '  --bg-inset: var(--surface-container-lowest);',
    '  --bg-hover: var(--surface-container-high);',
    '  --border: var(--outline-variant);',
    '  --border-strong: var(--outline);',
    '  --text: var(--on-surface);',
    '  --text-dim: var(--on-surface-variant);',
    '  --text-faint: var(--outline);',
    '  --btn-bg: var(--primary);',
    '  --btn-bg-hover: var(--primary-hover);',
    '  --btn-fg: var(--on-primary);',
    '  --accent: var(--success);',
    `  --accent-dim: rgb(var(--accent-rgb) / ${mode === 'light' ? 0.1 : 0.14});`,
    '  --indigo: var(--info);',
    '  --amber: var(--warning);',
    '  --red: var(--error);',
    '  --violet: var(--tertiary);',
    `  --shadow: ${elevation[mode]};`,
  ]
}

function schemeBlock(selector: string, mode: ThemeMode): string {
  return [
    `${selector} {`,
    `  color-scheme: ${mode};`,
    ...colorVars(colorSchemes[mode]),
    ...(mode === 'dark' ? sharedVars() : []),
    ...compatVars(mode),
    '}',
  ].join('\n')
}

/**
 * The generated CSS variable sheet. Both palettes are always emitted, keyed by
 * the same `data-theme` attribute the first-paint script writes.
 */
export function tokenCss(): string {
  return [
    '/* Generated from web/src/theme/tokens — do not edit by hand. */',
    schemeBlock(":root, [data-theme='dark']", 'dark'),
    schemeBlock("[data-theme='light']", 'light'),
  ].join('\n\n')
}

const STYLE_ID = 'lgstudio-theme-tokens'

/** Inject the token sheet before the first React render. */
export function installTokenCss(doc: Document = document): void {
  if (doc.getElementById(STYLE_ID)) return
  const style = doc.createElement('style')
  style.id = STYLE_ID
  style.textContent = tokenCss()
  doc.head.prepend(style)
}
