// node --test scripts/test-sizes.mjs      (npm run test:sizes)
// Display order of size values (lib/sizes.ts).
import test from 'node:test'
import assert from 'node:assert/strict'
import { sortSizes, compareSizes, isSizeAttribute, sortSizeOptions, sortAttributeOptions, sortBySize } from '../lib/sizes.ts'

test('letter sizes', () => {
  assert.deepEqual(sortSizes(['S', 'M', 'XS', 'L']), ['XS', 'S', 'M', 'L'])
  assert.deepEqual(
    sortSizes(['5XL', 'XXXL', 'L', 'XXS', '4XL', 'XXL', 'S', 'XL', 'XS', 'M']),
    ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL', '4XL', '5XL'],
  )
})

test('aliases, case and spaces', () => {
  assert.deepEqual(sortSizes(['XL', '2XL', 'M', 'xs']), ['xs', 'M', 'XL', '2XL'])
  assert.deepEqual(sortSizes(['3XL', 'XXL', ' Xl ']), [' Xl ', 'XXL', '3XL'])
  assert.equal(compareSizes('2XL', 'x x l'), 0)
  assert.equal(compareSizes('3XL', 'XXXL'), 0)
})

test('numbers, halves and ages', () => {
  assert.deepEqual(sortSizes(['42', '38', '40.5']), ['38', '40.5', '42'])
  assert.deepEqual(sortSizes(['39', '38,5', '38']), ['38', '38,5', '39'])
  assert.deepEqual(
    sortSizes(['10 ans', '2 ans', '12-18 mois', '4 ans', '6 mois']),
    ['6 mois', '12-18 mois', '2 ans', '4 ans', '10 ans'],
  )
})

test('"Taille unique" goes last', () => {
  assert.deepEqual(sortSizes(['Taille unique']), ['Taille unique'])
  assert.deepEqual(sortSizes(['One Size', 'Sur mesure', '40', 'M']), ['M', '40', 'Sur mesure', 'One Size'])
  for (const v of ['TU', 'unique', 'مقاس واحد']) assert.deepEqual(sortSizes([v, '5XL']), ['5XL', v])
})

test('unknown values: after known sizes, original order, none dropped', () => {
  assert.deepEqual(sortSizes(['Zeta', 'L', 'Alpha', '44', 'S', 'Grand']), ['S', 'L', '44', 'Zeta', 'Alpha', 'Grand'])
})

test('the given array is never modified', () => {
  const input = ['L', 'S']
  sortSizes(input)
  assert.deepEqual(input, ['L', 'S'])
})

test('only the size attribute is sorted', () => {
  for (const a of [{ slug: 'size' }, { slug: 'shoe-size' }, { name: 'Taille' }, { name: 'Pointure' }, { name: 'المقاس' }]) assert.ok(isSizeAttribute(a))
  for (const a of [{ slug: 'color', name: 'Couleur' }, { slug: 'screen-size', name: "Taille d'écran" }, { slug: 'ram' }]) assert.ok(!isSizeAttribute(a))
  const ram = [{ value: '8GB' }, { value: '4GB' }]
  assert.equal(sortSizeOptions({ slug: 'ram' }, ram), ram)
  const [size, color] = sortAttributeOptions([
    { slug: 'size', options: [{ value: 'L' }, { value: 'S' }] },
    { slug: 'color', options: [{ value: 'Red' }, { value: 'Blue' }] },
  ])
  assert.deepEqual(size.options.map(o => o.value), ['S', 'L'])
  assert.deepEqual(color.options.map(o => o.value), ['Red', 'Blue'])
})

test('rows: colors keep their order, sizes sorted inside each color, same row objects', () => {
  const row = (id, color, size) => ({ id, color, size })
  const optionsOf = r => [
    { attribute: { slug: 'color' }, value: r.color },
    ...(r.size ? [{ attribute: { slug: 'size' }, value: r.size }] : []),
  ]
  const rows = [row(1, 'Red', 'M'), row(2, 'Blue', 'L'), row(3, 'Red', 'XS'), row(4, 'Blue', 'S'), row(5, 'Red', 'S')]
  const sorted = sortBySize(rows, optionsOf)
  assert.deepEqual(sorted.map(r => r.id), [3, 5, 1, 4, 2])
  assert.equal(sorted[0], rows[2])
  assert.deepEqual(rows.map(r => r.id), [1, 2, 3, 4, 5])
  assert.deepEqual(sortBySize([row(2, 'Red'), row(1, 'Blue')], optionsOf).map(r => r.id), [2, 1])
  assert.deepEqual(sortBySize([row(1, 'Red'), row(2, 'Red', 'L'), row(3, 'Red', 'S')], optionsOf).map(r => r.id), [3, 2, 1])
})
