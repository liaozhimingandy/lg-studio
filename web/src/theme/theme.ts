import { alpha, createTheme, type Theme } from '@mui/material/styles'
import {
  colorSchemes,
  elevation,
  focusRing,
  fontSans,
  fontSize,
  fontWeight,
  lineHeight,
  motion,
  shape,
  spacing,
  stateOpacity,
  type ThemeMode,
} from './tokens'

/**
 * MUI ships Material 2 visuals. This theme is the M3 skin: colour roles,
 * tonal surfaces, filled/tonal/outlined/text emphasis, state layers and shape
 * all come from the TypeScript tokens rather than MUI defaults.
 */
export function createAppTheme(mode: ThemeMode): Theme {
  const c = colorSchemes[mode]
  const hover = (color: string) => alpha(color, stateOpacity.hover)
  const focus = (color: string) => alpha(color, stateOpacity.focus)
  const ring = `0 0 0 ${focusRing.width}px ${focus(c.primary)}`
  const buttonHeight = 40

  return createTheme({
    palette: {
      mode,
      primary: { main: c.primary, contrastText: c.onPrimary, light: c.primaryHover, dark: c.primaryHover },
      secondary: { main: c.secondaryContainer, contrastText: c.onSecondaryContainer },
      error: { main: c.error, contrastText: c.onError, light: c.errorContainer },
      success: { main: c.success, contrastText: c.accentContrast },
      warning: { main: c.warning, contrastText: c.accentContrast },
      info: { main: c.info, contrastText: c.onPrimary },
      background: { default: c.surface, paper: c.surfaceContainerLow },
      text: {
        primary: c.onSurface,
        secondary: c.onSurfaceVariant,
        disabled: c.outline,
      },
      divider: c.outlineVariant,
      action: {
        hover: hover(c.onSurface),
        hoverOpacity: stateOpacity.hover,
        selected: focus(c.primary),
        selectedOpacity: stateOpacity.focus,
        disabled: alpha(c.onSurface, stateOpacity.disabled),
        disabledOpacity: stateOpacity.disabled,
        focus: focus(c.onSurface),
      },
    },
    shape: { borderRadius: shape.md },
    spacing: spacing.unit,
    typography: {
      fontFamily: fontSans,
      fontSize: fontSize.base,
      htmlFontSize: 16,
      fontWeightRegular: fontWeight.regular,
      fontWeightMedium: fontWeight.medium,
      fontWeightBold: fontWeight.semibold,
      h1: { fontSize: fontSize['3xl'], lineHeight: lineHeight.tight, fontWeight: fontWeight.semibold },
      h2: { fontSize: fontSize['2xl'], lineHeight: lineHeight.snug, fontWeight: fontWeight.semibold },
      h3: { fontSize: fontSize.xl, lineHeight: lineHeight.snug, fontWeight: fontWeight.semibold },
      h4: { fontSize: fontSize.lg, lineHeight: lineHeight.snug, fontWeight: fontWeight.semibold },
      body1: { fontSize: fontSize.base, lineHeight: lineHeight.normal },
      body2: { fontSize: fontSize.sm, lineHeight: lineHeight.normal },
      button: { fontSize: fontSize.base, fontWeight: fontWeight.semibold, letterSpacing: 0 },
      caption: { fontSize: fontSize['2xs'], lineHeight: lineHeight.snug },
    },
    transitions: {
      easing: {
        easeInOut: motion.easing,
        easeOut: motion.easing,
        easeIn: motion.easing,
        sharp: motion.easing,
      },
      duration: {
        shortest: motion.durationFast,
        shorter: motion.durationFast,
        short: motion.duration,
        standard: motion.duration,
        complex: motion.durationSlow,
        enteringScreen: motion.duration,
        leavingScreen: motion.durationFast,
      },
    },
    components: {
      MuiButton: {
        defaultProps: { disableElevation: true },
        styleOverrides: {
          root: {
            minHeight: buttonHeight,
            paddingInline: spacing.xl,
            borderRadius: shape.full,
            textTransform: 'none',
            fontWeight: fontWeight.semibold,
            boxShadow: 'none',
            transition: `background-color ${motion.duration}ms ${motion.easing}, border-color ${motion.duration}ms ${motion.easing}, box-shadow ${motion.duration}ms ${motion.easing}`,
            '&:focus-visible': { outline: `${focusRing.width}px solid ${c.primary}`, outlineOffset: focusRing.offset },
            '&.Mui-disabled': { opacity: stateOpacity.disabled },
          },
          sizeSmall: { minHeight: 32, paddingInline: spacing.md, fontSize: fontSize.xs },
          sizeLarge: { minHeight: 48, paddingInline: spacing['2xl'], fontSize: fontSize.lg },
          containedPrimary: {
            backgroundColor: c.primary,
            color: c.onPrimary,
            '&:hover': { backgroundColor: c.primaryHover, boxShadow: 'none' },
          },
          containedSecondary: {
            backgroundColor: c.secondaryContainer,
            color: c.onSecondaryContainer,
            '&:hover': { backgroundColor: alpha(c.onSecondaryContainer, 0.12), boxShadow: 'none' },
          },
          containedError: {
            backgroundColor: c.errorContainer,
            color: c.onErrorContainer,
            '&:hover': { backgroundColor: alpha(c.error, 0.18), boxShadow: 'none' },
          },
          outlined: {
            borderColor: c.outline,
            color: c.primary,
            '&:hover': { borderColor: c.primary, backgroundColor: hover(c.primary), boxShadow: 'none' },
          },
          outlinedError: {
            borderColor: c.error,
            color: c.error,
            '&:hover': { borderColor: c.error, backgroundColor: hover(c.error) },
          },
          text: {
            color: c.primary,
            paddingInline: spacing.md,
            '&:hover': { backgroundColor: hover(c.primary), boxShadow: 'none' },
          },
          textError: { color: c.error, '&:hover': { backgroundColor: hover(c.error) } },
        },
      },
      MuiIconButton: {
        styleOverrides: {
          root: {
            width: 40,
            height: 40,
            borderRadius: shape.full,
            color: c.onSurfaceVariant,
            transition: `background-color ${motion.duration}ms ${motion.easing}, color ${motion.duration}ms ${motion.easing}`,
            '&:hover': { backgroundColor: hover(c.onSurface), color: c.onSurface },
            '&:focus-visible': { outline: `${focusRing.width}px solid ${c.primary}`, outlineOffset: 1, boxShadow: ring },
            '&.Mui-disabled': { opacity: stateOpacity.disabled },
          },
          sizeSmall: { width: 32, height: 32 },
        },
      },
      MuiTextField: {
        defaultProps: { variant: 'outlined', size: 'small' },
      },
      MuiOutlinedInput: {
        styleOverrides: {
          root: {
            borderRadius: shape.sm,
            backgroundColor: c.surfaceContainerLowest,
            fontSize: fontSize.sm,
            color: c.onSurface,
            transition: `box-shadow ${motion.duration}ms ${motion.easing}, background-color ${motion.duration}ms ${motion.easing}`,
            '& .MuiOutlinedInput-notchedOutline': { borderColor: c.outlineVariant, borderWidth: 1 },
            '&:hover .MuiOutlinedInput-notchedOutline': { borderColor: c.outline },
            '&.Mui-focused': { boxShadow: ring },
            '&.Mui-focused .MuiOutlinedInput-notchedOutline': { borderColor: c.primary, borderWidth: 2 },
            '&.Mui-error .MuiOutlinedInput-notchedOutline': { borderColor: c.error, borderWidth: 1 },
            '&.Mui-error.Mui-focused': { boxShadow: `0 0 0 ${focusRing.width}px ${focus(c.error)}` },
            '&.Mui-disabled': { backgroundColor: alpha(c.onSurface, 0.04), opacity: 1 },
          },
          input: {
            padding: `${spacing.sm}px ${spacing.md}px`,
            '&::placeholder': { color: alpha(c.onSurfaceVariant, 0.85), opacity: 1 },
            '&.Mui-disabled': { WebkitTextFillColor: c.outline },
          },
        },
      },
      MuiInputLabel: {
        styleOverrides: {
          root: {
            color: c.onSurfaceVariant,
            fontSize: fontSize.sm,
            '&.Mui-focused': { color: c.primary },
            '&.Mui-error': { color: c.error },
            // MUI's default shrink transform scales 13px down to 9.75px, below
            // the 11px token floor. Keep the floating label at 12px instead.
            '&.MuiInputLabel-shrink': {
              fontSize: fontSize.xs,
              transform: 'translate(14px, -9px) scale(1)',
            },
          },
        },
      },
      MuiFormHelperText: {
        styleOverrides: {
          root: { marginTop: spacing.xxs, fontSize: fontSize['2xs'], color: c.onSurfaceVariant },
        },
      },
      MuiDialog: {
        defaultProps: { maxWidth: 'sm' },
        styleOverrides: {
          paper: {
            backgroundImage: 'none',
            backgroundColor: c.surfaceContainerHigh,
            color: c.onSurface,
            borderRadius: shape.xl,
            border: `1px solid ${c.outlineVariant}`,
            boxShadow: elevation[mode],
            margin: spacing.lg,
            maxHeight: `calc(100dvh - ${spacing['2xl']}px)`,
          },
        },
      },
      MuiDialogTitle: {
        styleOverrides: {
          root: {
            padding: `${spacing.xl}px ${spacing.xl}px ${spacing.sm}px`,
            fontSize: fontSize['2xl'],
            fontWeight: fontWeight.semibold,
            lineHeight: lineHeight.snug,
          },
        },
      },
      MuiDialogContent: {
        styleOverrides: {
          root: { padding: `${spacing.sm}px ${spacing.xl}px ${spacing.lg}px` },
        },
      },
      MuiDialogActions: {
        styleOverrides: {
          root: { padding: `${spacing.sm}px ${spacing.xl}px ${spacing.xl}px`, gap: spacing.sm },
        },
      },
      MuiBackdrop: {
        styleOverrides: {
          root: { backgroundColor: alpha(c.scrim, 0.55) },
        },
      },
      MuiTabs: {
        styleOverrides: {
          root: { minHeight: 48 },
          indicator: { height: 3, backgroundColor: c.primary, borderRadius: `${shape.xs}px ${shape.xs}px 0 0` },
        },
      },
      MuiTab: {
        styleOverrides: {
          root: {
            minHeight: 48,
            paddingInline: spacing.md,
            textTransform: 'none',
            fontSize: fontSize.sm,
            fontWeight: fontWeight.medium,
            color: c.onSurfaceVariant,
            '&:hover': { backgroundColor: hover(c.onSurface) },
            '&.Mui-selected': { color: c.primary, fontWeight: fontWeight.semibold },
            '&:focus-visible': { outline: `${focusRing.width}px solid ${c.primary}`, outlineOffset: -3 },
          },
        },
      },
      MuiCheckbox: {
        defaultProps: { size: 'small' },
        styleOverrides: {
          root: {
            color: c.outline,
            padding: spacing.xs,
            borderRadius: shape.xs,
            '&.Mui-checked': { color: c.primary },
            '&.Mui-disabled': { opacity: stateOpacity.disabled },
            '&:focus-visible': { outline: `${focusRing.width}px solid ${c.primary}`, outlineOffset: 0 },
          },
        },
      },
      MuiChip: {
        styleOverrides: {
          root: {
            borderRadius: shape.full,
            fontSize: fontSize.xs,
            height: 26,
            backgroundColor: c.secondaryContainer,
            color: c.onSecondaryContainer,
          },
        },
      },
      MuiTooltip: {
        styleOverrides: {
          tooltip: {
            backgroundColor: c.inverseSurface,
            color: c.inverseOnSurface,
            fontSize: fontSize.xs,
            borderRadius: shape.sm,
            padding: `${spacing.xs}px ${spacing.sm}px`,
          },
        },
      },
      MuiCircularProgress: {
        defaultProps: { size: 16, thickness: 4 },
      },
    },
  })
}
