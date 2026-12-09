import {
  cloneElement,
  isValidElement,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'

export type AppTooltipPlacement = 'top' | 'bottom'

export interface AppTooltipProps {
  /** Tooltip content. An empty title renders the child unchanged. */
  title?: ReactNode
  placement?: AppTooltipPlacement
  children: ReactElement
}

const SHOW_DELAY = 350
const GAP = 8
const MAX_WIDTH = 320

/**
 * A small, dependency-free tooltip for the few places where a native title
 * leaves keyboard and touch users behind. It listens to hover, focus and touch,
 * renders in a portal so canvas / topbar overflow cannot clip it, and exposes
 * the full text through aria-describedby at the same time.
 *
 * It deliberately does not try to cover every title in the app: MUI Tooltip
 * costs about 11 kB gzip because it brings Popper, and that is too much for
 * three high-value labels.
 */
export function AppTooltip({ title, placement = 'bottom', children }: AppTooltipProps) {
  const id = useId()
  const anchorRef = useRef<HTMLElement>(null)
  const tooltipRef = useRef<HTMLDivElement>(null)
  const showTimer = useRef<number | undefined>(undefined)
  const [open, setOpen] = useState(false)
  const [position, setPosition] = useState({ left: 0, top: 0, above: false })

  const clearTimer = useCallback(() => {
    if (showTimer.current !== undefined) window.clearTimeout(showTimer.current)
    showTimer.current = undefined
  }, [])

  const show = useCallback(() => {
    clearTimer()
    showTimer.current = window.setTimeout(() => setOpen(true), SHOW_DELAY)
  }, [clearTimer])

  const hide = useCallback(() => {
    clearTimer()
    setOpen(false)
  }, [clearTimer])

  useEffect(() => clearTimer, [clearTimer])

  useLayoutEffect(() => {
    if (!open) return
    const anchor = anchorRef.current
    if (!anchor) return
    const place = () => {
      const rect = anchor.getBoundingClientRect()
      const height = tooltipRef.current?.offsetHeight ?? 72
      const fitsBelow = rect.bottom + height + GAP <= window.innerHeight
      const fitsAbove = rect.top - height - GAP >= 0
      const above = placement === 'top' ? (fitsAbove || !fitsBelow) : !fitsBelow && fitsAbove
      const left = Math.max(GAP, Math.min(rect.left, window.innerWidth - MAX_WIDTH - GAP))
      setPosition({ left, top: above ? rect.top - GAP : rect.bottom + GAP, above })
    }
    place()
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => {
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
    }
  }, [open, placement])

  if (!title || !isValidElement(children)) return children

  const childProps = children.props as Record<string, unknown>
  const merged = (name: string, handler: () => void) => (event: unknown) => {
    const original = childProps[name]
    if (typeof original === 'function') original(event)
    handler()
  }

  const anchor = cloneElement(children, {
    ref: anchorRef,
    'aria-describedby': id,
    onMouseEnter: merged('onMouseEnter', show),
    onMouseLeave: merged('onMouseLeave', hide),
    onFocus: merged('onFocus', show),
    onBlur: merged('onBlur', hide),
    onTouchStart: merged('onTouchStart', show),
    onTouchEnd: merged('onTouchEnd', hide),
  } as Partial<Record<string, unknown>>)

  return (
    <>
      {anchor}
      {createPortal(
        <>
          <span id={id} className="sr-only">
            {title}
          </span>
          {open && (
            <div
              ref={tooltipRef}
              className="app-tooltip"
              role="tooltip"
              style={{
                left: position.left,
                top: position.top,
                transform: position.above ? 'translateY(-100%)' : undefined,
              }}
            >
              {title}
            </div>
          )}
        </>,
        document.body,
      )}
    </>
  )
}
