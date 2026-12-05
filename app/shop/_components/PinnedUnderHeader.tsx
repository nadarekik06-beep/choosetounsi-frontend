'use client'

/**
 * A sticky bar that can't drift away from the site header. iOS Safari moves a second sticky
 * element a few px out of step with the header during momentum scroll, so while the bar is
 * stuck, an identical copy living inside <header> is shown and the original is hidden.
 * The child must be one element with position: sticky right under the header.
 */

import { cloneElement, useEffect, useLayoutEffect, useRef, useState, type HTMLAttributes, type ReactElement } from 'react'
import { createPortal } from 'react-dom'

const BELOW = '1000000px'   // root margin: anything under the screen still counts as "intersecting"

export default function PinnedUnderHeader({ children, className, scroller }: {
  children: ReactElement<HTMLAttributes<HTMLElement>>
  /** classes the bar's styles depend on, set on the copy's wrapper */
  className: string
  /** the bar's horizontally scrolling element */
  scroller: string
}) {
  const mark = useRef<HTMLDivElement>(null)
  const copy = useRef<HTMLDivElement>(null)
  const [header, setHeader] = useState<HTMLElement | null>(null)
  const [box, setBox] = useState({ top: 0, left: 0, width: 0 })
  const [pinned, setPinned] = useState(false)

  useEffect(() => {
    const start = mark.current
    const bar = start?.nextElementSibling as HTMLElement | null
    const parent = bar?.parentElement
    const head = document.querySelector<HTMLElement>('body header')
    if (!start || !bar || !parent || !head) return
    setHeader(head)

    let reached = false   // the bar has arrived under the header
    let inside = true     // its container has not scrolled past yet (the bar leaves with it)
    let observers: IntersectionObserver[] = []
    const observe = (el: Element, line: number, report: (visible: boolean) => void) => {
      const io = new IntersectionObserver(entries => {
        report(entries[entries.length - 1].isIntersecting)
        setPinned(reached && inside)
      }, { rootMargin: `-${line}px 0px ${BELOW} 0px` })
      io.observe(el)
      return io
    }
    const watch = () => {
      observers.forEach(io => io.disconnect())
      const top = Math.round(head.getBoundingClientRect().height) - 1   // same offset as the bar's CSS
      const rect = bar.getBoundingClientRect()
      setBox({ top, left: rect.left - head.getBoundingClientRect().left, width: rect.width })
      const release = top + bar.offsetHeight
        + parseFloat(getComputedStyle(bar).marginBottom) + parseFloat(getComputedStyle(parent).paddingBottom)
      observers = [
        observe(start, top + 1, visible => { reached = !visible }),
        observe(parent, Math.round(release), visible => { inside = visible }),
      ]
    }
    const sizes = new ResizeObserver(watch)
    sizes.observe(head)
    sizes.observe(bar)
    return () => { sizes.disconnect(); observers.forEach(io => io.disconnect()) }
  }, [])

  // Sideways scroll: the visible bar leads, the hidden one follows
  useLayoutEffect(() => {
    const original = mark.current?.nextElementSibling?.querySelector<HTMLElement>(scroller)
    const twin = copy.current?.querySelector<HTMLElement>(scroller)
    if (!original || !twin) return
    const [from, to] = pinned ? [twin, original] : [original, twin]
    if (pinned) twin.scrollLeft = original.scrollLeft
    const follow = () => { to.scrollLeft = from.scrollLeft }
    from.addEventListener('scroll', follow, { passive: true })
    return () => from.removeEventListener('scroll', follow)
  }, [pinned, header, scroller])

  return (
    <>
      <div ref={mark} aria-hidden="true" style={{ height: 1, marginBottom: -1 }} />
      {cloneElement(children, { 'aria-hidden': pinned || undefined, style: pinned ? { visibility: 'hidden' } : undefined })}
      {header && createPortal(
        <div ref={copy} className={`pin-copy ${className}`} aria-hidden={!pinned || undefined}
          style={{ ...box, visibility: pinned ? 'visible' : 'hidden' }}>
          {children}
        </div>,
        header,
      )}
    </>
  )
}
