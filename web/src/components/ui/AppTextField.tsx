import TextField, { type TextFieldProps } from '@mui/material/TextField'

export type AppTextFieldProps = TextFieldProps

/**
 * The project's default field: outlined, compact, token-driven focus and
 * error states. Labels are always floated so an empty field still reads as a
 * labelled control instead of a placeholder hidden behind the outline notch.
 * All MUI TextField props (multiline, slotProps, select, …) remain available.
 */
export function AppTextField({ variant = 'outlined', size = 'small', slotProps, ...rest }: AppTextFieldProps) {
  const inputLabel = typeof slotProps?.inputLabel === 'object' ? slotProps.inputLabel : undefined
  return (
    <TextField
      variant={variant}
      size={size}
      {...rest}
      slotProps={{
        ...slotProps,
        inputLabel: { shrink: true, ...inputLabel },
      }}
    />
  )
}
