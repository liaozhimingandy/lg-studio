/**
 * The shell chrome, as styled-components.
 *
 * Material 3 small top app bar: one 64px surface row, brand on the leading
 * edge, configuration exposed as small dropdown fields, actions as circular
 * icon buttons. Colours resolve through the semantic tokens in styles.css so
 * light/dark and a future brand change never touch this file.
 */
import styled from 'styled-components'

export const Bar = styled.header`
  display: flex;
  align-items: center;
  gap: 12px;
  flex: 0 0 auto;
  padding: 0 16px;
  min-height: 64px;
  background: var(--surface);
  border-bottom: 1px solid var(--outline-variant);
  position: relative;
  z-index: 3;
`

export const Brand = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  padding-right: 6px;
  height: 100%;
`

export const BrandMark = styled.span`
  width: 36px;
  height: 36px;
  border-radius: var(--shape-md);
  background: var(--primary-container);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--on-primary-container);
  font-size: var(--text-base);
  font-weight: var(--weight-bold);
  letter-spacing: -0.04em;
`

export const BrandName = styled.span`
  font-size: var(--text-xl);
  font-weight: var(--weight-semibold);
  letter-spacing: -0.015em;
  color: var(--on-surface);
  white-space: nowrap;
`

export const Group = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
`

export const Spacer = styled.div`
  flex: 1 1 auto;
`

export const Field = styled.label`
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
`

export const FieldLabel = styled.span`
  color: var(--on-surface-variant);
  font-size: var(--text-xs);
  font-weight: var(--weight-medium);
  letter-spacing: 0.02em;
  white-space: nowrap;
`

/* An exposed dropdown reads as a filled field: a tonal container, no heavy
   outline, and a focus ring rather than a 1px border colour change. */
export const Select = styled.select`
  min-width: 112px;
  max-width: 200px;
  height: 40px;
  padding: 0 30px 0 12px;
  border: 1px solid transparent;
  border-radius: var(--shape-sm);
  background: var(--surface-container-highest);
  color: var(--on-surface);
  font-size: var(--text-base);
  text-overflow: ellipsis;
  cursor: pointer;
  transition: background var(--duration) var(--easing), border-color var(--duration) var(--easing),
    box-shadow var(--duration) var(--easing);

  &:hover:not(:disabled) {
    background: var(--surface-container-high);
  }

  &:focus-visible {
    outline: 3px solid var(--primary);
    outline-offset: 2px;
    border-color: var(--primary);
    box-shadow: 0 0 0 5px rgb(var(--primary-rgb) / 0.24);
  }
`

export const Status = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 28px;
  padding: 0 12px 0 10px;
  border-radius: 999px;
  background: var(--surface-container);
  color: var(--on-surface-variant);
  font-size: var(--text-xs);
  white-space: nowrap;
  cursor: default;

  & > i {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--outline);
    display: block;
  }

  &.is-online > i {
    background: var(--success);
  }
  &.is-offline > i {
    background: var(--error);
  }
  &.is-checking > i {
    background: var(--warning);
  }
`

export const ReloadPill = styled.span`
  padding: 3px 10px;
  border-radius: 999px;
  background: var(--secondary-container);
  color: var(--on-secondary-container);
  font-size: var(--text-xs);
  animation: fade-in 160ms var(--easing);
`
