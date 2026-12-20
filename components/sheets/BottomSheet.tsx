'use client'

/**
 * Accessible bottom sheet: role="dialog" aria-modal, focus trap, Esc, backdrop tap, swipe down on the
 * header, browser Back closes it (one history entry while open), body scroll lock, focus returns to the
 * button that opened it. The backdrop carries data-ct-modal so the bottom nav and chat button hide.
 */

import { useEffect, useId, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useTranslations } from 'next-intl'
import { X } from 'lucide-react'
import './bottom-sheet.css'

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'

// React StrictMode (dev) runs effect → cleanup → effect straight away: the "back" for the first cleanup is
// deferred one tick and cancelled if the effect comes back, so the sheet does not close itself.
let pendingBack: number | null = null

/**
 * Run `fn` once the sheet has finished closing. Closing pops the sheet's history entry; a router.push /
 * router.replace made before that settles would be undone by the pop. Call right after onClose().
 */
export function afterSheetClosed(fn: () => void) {
  let done = false
  const run = () => { if (done) return; done = true; window.removeEventListener('popstate', run); window.clearTimeout(timer); fn() }
  const timer = window.setTimeout(run, 400)   // no history entry to pop (e.g. already popped by Back)
  window.addEventListener('popstate', run)
}

export default function BottomSheet({ open, onClose, title, children, footer }: {
  open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode
}) {
  const t = useTranslations('common')
  const titleId = useId()
  const panelRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef(onClose)
  useEffect(() => { closeRef.current = onClose })

  // Focus, scroll lock, Esc, Tab trap, Back button
  useEffect(() => {
    if (!open) return
    const opener = document.activeElement as HTMLElement | null
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    panelRef.current?.focus()

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); closeRef.current(); return }
      if (e.key !== 'Tab' || !panelRef.current) return
      const items = [...panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(el => el.offsetParent !== null)
      if (items.length === 0) { e.preventDefault(); return }
      const first = items[0], last = items[items.length - 1], a = document.activeElement
      if (e.shiftKey && (a === first || a === panelRef.current)) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && a === last) { e.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', onKey, true)

    let popped = false
    if (pendingBack !== null) { window.clearTimeout(pendingBack); pendingBack = null }
    else window.history.pushState({ ...(window.history.state ?? {}), ctSheet: 1 }, '')
    const onPop = () => { popped = true; closeRef.current() }
    window.addEventListener('popstate', onPop)

    return () => {
      document.removeEventListener('keydown', onKey, true)
      window.removeEventListener('popstate', onPop)
      document.body.style.overflow = prevOverflow
      if (!popped && window.history.state?.ctSheet) pendingBack = window.setTimeout(() => { pendingBack = null; window.history.back() }, 0)
      opener?.focus?.()
    }
  }, [open])

  // Swipe down on the header to close
  const drag = useRef<{ y: number; t: number; dy: number } | null>(null)
  const onDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('button')) return
    drag.current = { y: e.clientY, t: Date.now(), dy: 0 }
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    panelRef.current?.classList.add('bs-drag')
  }
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current; if (!d || !panelRef.current) return
    d.dy = Math.max(0, e.clientY - d.y)
    panelRef.current.style.transform = `translateY(${d.dy}px)`
  }
  const onUp = () => {
    const d = drag.current; drag.current = null
    const el = panelRef.current; if (!d || !el) return
    el.classList.remove('bs-drag')
    const fast = d.dy > 40 && Date.now() - d.t < 250
    if (d.dy > 110 || fast) { closeRef.current(); return }
    el.classList.add('bs-settle'); el.style.transform = ''
    window.setTimeout(() => el.classList.remove('bs-settle'), 220)
  }

  if (!open || typeof document === 'undefined') return null
  return createPortal(
    <>
      <div className="bs-bd" data-ct-modal="" onClick={onClose} />
      <div ref={panelRef} className="bs-panel" role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}>
        <div className="bs-head" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
          <span className="bs-grip" aria-hidden="true" />
          <div className="bs-titlebar">
            <h2 id={titleId} className="bs-title">{title}</h2>
            <button type="button" className="bs-close" onClick={onClose} aria-label={t('close')}><X size={22} aria-hidden="true" /></button>
          </div>
        </div>
        <div className="bs-body">{children}</div>
        {footer && <div className="bs-foot">{footer}</div>}
      </div>
    </>,
    document.body,
  )
}
