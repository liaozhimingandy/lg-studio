/** M3 state-layer opacities, shared by CSS and MUI overrides. */
export const stateOpacity = {
  hover: 0.08,
  focus: 0.12,
  pressed: 0.12,
  disabled: 0.38,
} as const

/** One focus ring for every control. */
export const focusRing = {
  width: 3,
  offset: 2,
} as const
