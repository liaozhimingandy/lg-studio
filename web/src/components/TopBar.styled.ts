/**
 * The shell chrome, as styled-components.
 *
 * The colour values stay in CSS variables (styles.css) so the light/dark toggle
 * keeps working untouched; this file owns layout, spacing and control sizing,
 * matching the Kafbat-UI look this app now follows: a single 56px bar, 4px
 * radii, neutral dark primary actions, sentence-case 12px labels.
 */
import styled from 'styled-components'

export const Bar = styled.header`
  display: flex;
  align-items: center;
  gap: 12px;
  flex: 0 0 auto;
  padding: 0 14px;
  min-height: 56px;
  border-bottom: 1px solid var(--border);
  background: var(--bg);
  position: relative;
  z-index: 3;
`

export const Brand = styled.div`
  display: flex;
  align-items: center;
  gap: 9px;
  padding-right: 10px;
  margin-right: 2px;
  border-right: 1px solid var(--border);
  height: 100%;
`

export const BrandMark = styled.span`
  width: 22px;
  height: 22px;
  border-radius: 4px;
  background: var(--btn-bg);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--btn-fg);
  font-size: var(--text-sm);
  font-weight: var(--weight-bold);
  letter-spacing: -0.04em;
`

export const BrandName = styled.span`
  font-size: var(--text-lg);
  font-weight: var(--weight-semibold);
  letter-spacing: -0.01em;
  color: var(--text);
  white-space: nowrap;
`

export const Group = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
`

export const Spacer = styled.div`
  flex: 1 1 auto;
`

export const Field = styled.label`
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
`

export const FieldLabel = styled.span`
  color: var(--text-dim);
  font-size: var(--text-sm);
  white-space: nowrap;
`

export const Select = styled.select`
  min-width: 96px;
  max-width: 190px;
  height: 32px;
  padding: 0 26px 0 10px;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: var(--bg);
  color: var(--text);
  font-size: var(--text-base);
  text-overflow: ellipsis;
  cursor: pointer;

  &:hover:not(:disabled) {
    border-color: var(--text-faint);
  }
`

export const Status = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 2px 8px 2px 6px;
  border: 1px solid var(--border);
  border-radius: 4px;
  background: var(--bg-inset);
  color: var(--text-dim);
  font-size: var(--text-sm);
  white-space: nowrap;
  cursor: default;

  & > i {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--text-faint);
    display: block;
  }

  &.is-online > i {
    background: var(--accent);
  }
  &.is-offline > i {
    background: var(--red);
  }
  &.is-checking > i {
    background: var(--amber);
  }
`

export const ReloadPill = styled.span`
  padding: 2px 8px;
  border-radius: 4px;
  border: 1px solid var(--border);
  color: var(--text-dim);
  font-size: var(--text-xs);
  animation: fade-in 160ms ease-out;
`
