// Choosing colors / sizes: which variant a selection means and what can still be
// picked. Shared by the product page and the piece-by-piece picker of quantity
// offers. No prices here: every amount comes from the API.
import type { ProductVariant, SelectableAxis } from '@/lib/shopApi'
import { isSizeAttribute } from '@/lib/sizes'

/** axis slug → chosen option (a color's group key, or an option id) */
export type Selection = Record<string, string>

export interface ColorOption {
  id: number
  group_key: string
  ids: number[]
  value: string
  color_hex?: string | null
  primary_image?: string | null
  swatches?: { id: number; value: string; color_hex?: string | null }[]
}

export type PickerVariant = ProductVariant & {
  color_option_id?: number | null
  color_group_key?: string | null
}

export type PickerAxis = SelectableAxis & {
  options: (ColorOption | (SelectableAxis['options'][0] & {
    primary_image?: string | null
    ids?: number[]
    group_key?: string
    swatches?: { id: number; value: string; color_hex?: string | null }[]
  }))[]
}

export const optionKey = (axis: PickerAxis, option: PickerAxis['options'][number]) =>
  axis.type === 'color' ? (option as ColorOption).group_key ?? String(option.id) : String(option.id)

function matches(v: PickerVariant, axis: PickerAxis | undefined, slug: string, value: string): boolean {
  if (axis?.type === 'color') return v.color_group_key === value
  const entry = v.option_map[slug]
  return !!entry && String(entry.id) === value
}

export function variantFor<V extends PickerVariant>(axes: PickerAxis[], variants: V[], sel: Selection): V | undefined {
  if (!axes.length || axes.some(a => sel[a.slug] === undefined)) return undefined
  return variants.find(v => axes.every(a => matches(v, a, a.slug, sel[a.slug])))
}

/** The selection that means this variant. */
export function selectionOf(axes: PickerAxis[], variant: PickerVariant): Selection {
  const sel: Selection = {}
  for (const axis of axes) {
    const entry = variant.option_map[axis.slug]
    if (!entry) continue
    const color = axis.type === 'color' ? (axis.options as ColorOption[]).find(o => o.id === entry.id || o.ids?.includes(entry.id)) : undefined
    sel[axis.slug] = color?.group_key ?? String(color?.id ?? entry.id)
  }
  return sel
}

/** Only one color or one size: chosen for the buyer. Nothing else ever is. */
export function singleOptions(axes: PickerAxis[]): Selection {
  return Object.fromEntries(axes.filter(a => a.options.length === 1).map(a => [a.slug, optionKey(a, a.options[0])]))
}

/**
 * Can this option still be picked, given the rest of the selection? `taken` is
 * what the other pieces already use of each variant. Made to order: no stock.
 */
export function optionAvailable(
  axes: PickerAxis[], variants: PickerVariant[], sel: Selection, madeToOrder: boolean,
  slug: string, value: string, taken?: Map<number, number>,
): boolean {
  const axis = axes.find(a => a.slug === slug)
  return variants.some(v =>
    (madeToOrder || v.stock - (taken?.get(v.id) ?? 0) > 0)
    && matches(v, axis, slug, value)
    && Object.entries(sel).every(([s, val]) => s === slug || matches(v, axes.find(a => a.slug === s), s, val)))
}

/** Variants used by the complete pieces, except piece `except`. */
export function takenBy(axes: PickerAxis[], variants: PickerVariant[], pieces: Selection[], except: number): Map<number, number> {
  const taken = new Map<number, number>()
  pieces.forEach((p, i) => {
    const v = i === except ? undefined : variantFor(axes, variants, p)
    if (v) taken.set(v.id, (taken.get(v.id) ?? 0) + 1)
  })
  return taken
}

/**
 * Stock counts all the pieces together: a piece asking for more than what is
 * left after the pieces before it loses its size (its color stays).
 */
export function settlePieces(axes: PickerAxis[], variants: PickerVariant[], pieces: Selection[], madeToOrder: boolean): Selection[] {
  if (madeToOrder) return pieces
  const used = new Map<number, number>()
  return pieces.map((piece, i) => {
    const v = variantFor(axes, variants, piece)
    if (!v) return piece
    const n = used.get(v.id) ?? 0
    if (i > 0 && n >= v.stock) {
      const colors = axes.filter(a => a.type === 'color').map(a => a.slug)
      return Object.fromEntries(Object.entries(piece).filter(([slug]) => colors.includes(slug)))
    }
    used.set(v.id, n + 1)
    return piece
  })
}

export const isSizeAxis = (axis: PickerAxis) => isSizeAttribute(axis)
