import { useLayoutEffect, useRef, type ReactNode } from 'react'

export function TodoDialog({ label, busy, onClose, children }: {
  label: string
  busy?: boolean
  onClose: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const dialog = ref.current!
    const input = dialog.querySelector('input')
    if (input) input.autofocus = matchMedia('(hover: hover)').matches
    dialog.showModal()
    // boffin: close before unmount so the browser restores focus to the opener.
    return () => dialog.close()
  }, [])

  return (
    <dialog
      ref={ref}
      className="new-task-overlay"
      aria-label={label}
      onCancel={event => {
        event.preventDefault()
        if (!busy) onClose()
      }}
      onClick={event => {
        if (!busy && event.target === event.currentTarget) onClose()
      }}
    >
      {children}
    </dialog>
  )
}
