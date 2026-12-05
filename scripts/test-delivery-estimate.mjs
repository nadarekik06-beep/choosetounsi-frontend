// node --test scripts/test-delivery-estimate.mjs      (npm run test:delivery)
// The single delivery-estimate function: Africa/Tunis calendar dates, business days, holidays, cutoff.
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  estimateDelivery,
  estimateFromOrderDate,
  longestPreparation,
  parcelPreparation,
  secondsToBetterEstimate,
  formatDeliveryDate,
  normalizeSettings,
  DEFAULT_DELIVERY_TIME_SETTINGS,
} from '../lib/deliveryEstimate.ts'

// Defaults of the prompt, with Thu 17 Dec 2026 as the only holiday
const S = { ...DEFAULT_DELIVERY_TIME_SETTINGS, holidays: ['2026-12-17'] }

/** Tunis wall-clock "YYYY-MM-DD HH:MM" → instant (Tunis is UTC+1 all year, no DST). */
const at = (tunis) => new Date(`${tunis.replace(' ', 'T')}:00+01:00`)
const range = (e) => `${e.deliveryMin} – ${e.deliveryMax}`
const day = (iso) => new Intl.DateTimeFormat('en', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(`${iso}T12:00:00Z`))
const pretty = (e) => `${day(e.deliveryMin)} – ${day(e.deliveryMax)}`

const TABLE = [
  ['Thu 19 Nov 2026 18:57', '2026-11-19 18:57', 0, 'Mon, Nov 23 – Tue, Nov 24'],
  ['Fri 20 Nov 2026', '2026-11-20 12:00', 0, 'Tue, Nov 24 – Wed, Nov 25'],
  ['Sat 21 Nov 2026', '2026-11-21 12:00', 0, 'Tue, Nov 24 – Wed, Nov 25'],
  ['Sun 22 Nov 2026', '2026-11-22 12:00', 0, 'Tue, Nov 24 – Wed, Nov 25'],
  ['Mon 23 Nov 2026', '2026-11-23 12:00', 0, 'Wed, Nov 25 – Thu, Nov 26'],
  ['Thu 19 Nov 2026, N=3', '2026-11-19 12:00', 3, 'Thu, Nov 26 – Fri, Nov 27'],
  ['Sat 21 Nov 2026, N=2', '2026-11-21 12:00', 2, 'Thu, Nov 26 – Fri, Nov 27'],
  ['Fri 27 Nov 2026, N=5', '2026-11-27 12:00', 5, 'Tue, Dec 8 – Wed, Dec 9'],
  ['Tue 15 Dec 2026 (skips holiday Thu 17)', '2026-12-15 12:00', 0, 'Fri, Dec 18 – Mon, Dec 21'],
  ['Wed 16 Dec 2026', '2026-12-16 12:00', 0, 'Mon, Dec 21 – Tue, Dec 22'],
]

for (const [label, tunis, n, expected] of TABLE) {
  test(`${label} → ${expected}`, () => {
    assert.equal(pretty(estimateDelivery(at(tunis), n, S)), expected)
  })
}

test('Sat 21 Nov: pickup is Monday (ready = order day)', () => {
  const e = estimateDelivery(at('2026-11-21 12:00'), 0, S)
  assert.equal(e.ready, '2026-11-21')
})

test('browser in another timezone gives the same result (Thu 19 Nov 23:30 Tunis, America/New_York)', () => {
  const previous = process.env.TZ
  const baseline = range(estimateDelivery(at('2026-11-19 18:57'), 0, S))
  try {
    process.env.TZ = 'America/New_York'
    const e = estimateDelivery(at('2026-11-19 23:30'), 0, S) // = 17:30 in New York, still Thursday there
    assert.equal(range(e), baseline)
    assert.equal(pretty(e), 'Mon, Nov 23 – Tue, Nov 24')
    process.env.TZ = 'Pacific/Auckland'
    assert.equal(range(estimateDelivery(at('2026-11-19 23:30'), 0, S)), baseline) // already Friday in Auckland
  } finally {
    if (previous === undefined) delete process.env.TZ
    else process.env.TZ = previous
  }
})

test('after the cutoff the order counts for the next day (Thu 23:59:59 on time, Fri 00:00 next day)', () => {
  const onTime = estimateDelivery(new Date(at('2026-11-19 23:59').getTime() + 59_000), 0, S)
  assert.equal(onTime.orderDay, '2026-11-19')
  const late = estimateDelivery(at('2026-11-20 00:00'), 0, S)
  assert.equal(late.orderDay, '2026-11-20')
  const early = { ...S, order_cutoff_time: '16:00' }
  assert.equal(estimateDelivery(at('2026-11-19 16:00'), 0, early).orderDay, '2026-11-19')
  assert.equal(estimateDelivery(at('2026-11-19 16:01'), 0, early).orderDay, '2026-11-20')
})

test('business days range for "Sous X–Y jours ouvrables"', () => {
  const regular = estimateDelivery(at('2026-11-19 12:00'), 0, S)
  assert.deepEqual([regular.businessDaysMin, regular.businessDaysMax], [2, 3])
  const made = estimateDelivery(at('2026-11-19 12:00'), 3, S)
  assert.deepEqual([made.businessDaysMin, made.businessDaysMax], [5, 6])
})

test('countdown only when ordering before the cutoff gives an earlier date', () => {
  const early = { ...S, order_cutoff_time: '16:00' }
  // Thursday 14:00: ordering now → Mon 23 / Tue 24, after 16:00 → Tue 24 / Wed 25
  assert.equal(secondsToBetterEstimate(at('2026-11-19 14:00'), 0, early), 2 * 3600 + 60)
  // Friday and Saturday: the next day's order gives the same dates, so no countdown
  assert.equal(secondsToBetterEstimate(at('2026-11-20 14:00'), 0, early), null)
  assert.equal(secondsToBetterEstimate(at('2026-11-21 10:00'), 0, early), null)
  // Sunday: a Monday order arrives a day later than a Sunday one, so the countdown is shown (until 16:00 here)
  assert.equal(secondsToBetterEstimate(at('2026-11-22 10:00'), 0, early), 6 * 3600 + 60)
  // Monday morning: ordering today beats ordering tomorrow
  assert.notEqual(secondsToBetterEstimate(at('2026-11-23 10:00'), 0, early), null)
  // After the cutoff: nothing to catch
  assert.equal(secondsToBetterEstimate(at('2026-11-19 16:30'), 0, early), null)
  // Tue 15 Dec: ordering today beats ordering Wednesday (Thu 17 is a holiday)
  assert.notEqual(secondsToBetterEstimate(at('2026-12-15 10:00'), 0, early), null)
  // Wed 16 Dec: Wednesday and Thursday orders both end up Mon 21 / Tue 22: nothing to catch
  assert.equal(secondsToBetterEstimate(at('2026-12-16 10:00'), 0, early), null)
  // The holiday itself (Thu 17 Dec): a Thursday order is Mon 21 / Tue 22, a Friday one Tue 22 / Wed 23: shown
  assert.notEqual(secondsToBetterEstimate(at('2026-12-17 10:00'), 0, early), null)
  // Made to order shifts both estimates equally: still a difference on a Thursday
  assert.notEqual(secondsToBetterEstimate(at('2026-11-19 10:00'), 3, early), null)
})

test('formatting uses the Tunis calendar date in fr / en / ar', () => {
  assert.match(formatDeliveryDate('2026-11-23', 'fr'), /lun\.?\s+23\s+nov/i)
  assert.match(formatDeliveryDate('2026-11-23', 'en'), /Mon,?\s+(Nov\s+23|23\s+Nov)/)
  assert.match(formatDeliveryDate('2026-11-23', 'ar'), /23|٢٣/)
})

test('settings from the API are sanitised, bad input falls back to the defaults', () => {
  assert.deepEqual(normalizeSettings(null), DEFAULT_DELIVERY_TIME_SETTINGS)
  assert.deepEqual(normalizeSettings('oops'), DEFAULT_DELIVERY_TIME_SETTINGS)
  const s = normalizeSettings({ pickup_delay_min_business_days: 3, pickup_delay_max_business_days: 1, working_days: [], holidays: ['2026-12-17', 'x'], order_cutoff_time: '99:99' })
  assert.equal(s.pickup_delay_min_business_days, 3)
  assert.equal(s.pickup_delay_max_business_days, 3) // max never below min
  assert.deepEqual(s.working_days, [1, 2, 3, 4, 5])
  assert.deepEqual(s.holidays, ['2026-12-17'])
  assert.equal(s.order_cutoff_time, '23:59')
})

test('a settings set with no working day cannot loop forever', () => {
  const e = estimateDelivery(at('2026-11-19 12:00'), 2, { ...S, working_days: [] })
  assert.equal(e.deliveryMin, '2026-11-19')
})

// ── Orders already placed (confirmation, "My orders", tracking): counted from the order's date ──

const PLACED = [
  ['ordered Fri 4 Dec, prep 0', '2026-12-04T10:00:00.000000Z', 0, 'Tue, Dec 8 – Wed, Dec 9'],
  ['ordered Sat 5 Dec, prep 0', '2026-12-05T10:00:00+00:00', 0, 'Tue, Dec 8 – Wed, Dec 9'],
  ['ordered Sun 6 Dec, prep 0', '2026-12-06T10:00:00Z', 0, 'Tue, Dec 8 – Wed, Dec 9'],
  ['ordered Fri 4 Dec, prep 5', '2026-12-04T10:00:00Z', 5, 'Tue, Dec 15 – Wed, Dec 16'],
  ['ordered Sat 5 Dec, prep 5', '2026-12-05T10:00:00Z', 5, 'Tue, Dec 15 – Wed, Dec 16'],
  ['ordered Sun 6 Dec, prep 5', '2026-12-06T10:00:00Z', 5, 'Tue, Dec 15 – Wed, Dec 16'],
  ['ordered Tue 15 Dec, prep 5 (holiday Thu 17)', '2026-12-15T10:00:00Z', 5, 'Fri, Dec 25 – Mon, Dec 28'],
  ['ordered on the holiday Thu 17 Dec, prep 0', '2026-12-17T10:00:00Z', 0, 'Mon, Dec 21 – Tue, Dec 22'],
]

for (const [label, placedAt, n, expected] of PLACED) {
  test(`${label} → ${expected}`, () => {
    assert.equal(pretty(estimateFromOrderDate(placedAt, n, S)), expected)
  })
}

test('an order date is read on the Tunis calendar (Fri 23:30 UTC is already Saturday)', () => {
  assert.equal(estimateFromOrderDate('2026-12-04T23:30:00Z', 0, S).orderDay, '2026-12-05')
})

test('no estimate without a readable order date', () => {
  assert.equal(estimateFromOrderDate(null, 3, S), null)
  assert.equal(estimateFromOrderDate('not a date', 3, S), null)
})

test('a parcel waits for its longest made-to-order line', () => {
  assert.equal(longestPreparation([{ is_made_to_order: false }, { is_made_to_order: true, preparation_days: 2 }, { is_made_to_order: true, preparation_days: 5 }]), 5)
  assert.equal(longestPreparation([{ is_made_to_order: false, preparation_days: null }]), null)
  assert.equal(longestPreparation(undefined), null)
})

// ── One shop = one parcel: every line of it shows the parcel's longest preparation ──

const normal = (id) => ({ id, is_made_to_order: false, preparation_days: null })
const mto = (id, days) => ({ id, is_made_to_order: true, preparation_days: days })
const SHOP_A = [normal(1), mto(2, 2), mto(3, 5)]
const SHOP_B = [mto(4, 1)]
const SHOP_C = [normal(5), normal(6)]
const PARCELS = [SHOP_A, SHOP_B, SHOP_C]
const daysOf = (id, parcels = PARCELS) => parcelPreparation(parcels, l => l.id === id)

test('every line of a shop parcel takes its longest preparation, normal lines included', () => {
  assert.deepEqual([1, 2, 3].map(id => daysOf(id)), [5, 5, 5])
  const dates = [1, 2, 3].map(id => range(estimateFromOrderDate('2026-12-05T10:00:00Z', daysOf(id), S)))
  assert.deepEqual(dates, Array(3).fill('2026-12-15 – 2026-12-16'))
})

test('another shop keeps its own estimate', () => {
  assert.equal(daysOf(4), 1)
  assert.equal(range(estimateFromOrderDate('2026-12-05T10:00:00Z', daysOf(4), S)), '2026-12-09 – 2026-12-10')
})

test('a parcel without a made-to-order line is left alone', () => {
  assert.equal(daysOf(5), null)
  assert.equal(daysOf(6), null)
  assert.equal(daysOf(99), null)
})

test('a normal line counts as 0 days, whatever it carries', () => {
  assert.equal(parcelPreparation([[{ id: 1, is_made_to_order: false, preparation_days: 9 }, mto(2, 3)]], l => l.id === 1), 3)
})

test('a pack line spread over two parcels waits for the longest', () => {
  const pack = { id: 7, is_made_to_order: false }
  assert.equal(daysOf(7, [[pack, mto(8, 2)], [pack, mto(9, 4)]]), 4)
})
