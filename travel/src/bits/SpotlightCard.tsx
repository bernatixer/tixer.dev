// Adapted from https://reactbits.dev/components/spotlight-card
import { forwardRef, type ComponentPropsWithoutRef } from 'react'
import './SpotlightCard.css'

// Only the hovered task tracks the pointer, even on a board with hundreds of cards.
export const SpotlightCard = forwardRef<HTMLDivElement, ComponentPropsWithoutRef<'div'>>(
  function SpotlightCard({ children, className = '', onPointerMove, ...props }, ref) {
    return (
      <div
        ref={ref}
        className={`spotlight-card ${className}`}
        onPointerMove={event => {
          onPointerMove?.(event)
          if (event.pointerType !== 'mouse' || event.buttons || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
          const root = event.currentTarget
          const rect = root.getBoundingClientRect()
          root.style.setProperty('--spotlight-x', `${event.clientX - rect.left}px`)
          root.style.setProperty('--spotlight-y', `${event.clientY - rect.top}px`)
        }}
        {...props}
      >
        <span className="spotlight-card__light" aria-hidden />
        {children}
        <span className="spotlight-card__edge" aria-hidden />
      </div>
    )
  }
)
