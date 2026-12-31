/** The parts of "Yak maker" in Figma. The values are also the names in portrait.svg and in the database. */
export const hairs = [
  { value: 'messy', label: 'Messy' },
  { value: 'side-part', label: 'Side part' },
  { value: 'quiff', label: 'Quiff' },
  { value: 'curly', label: 'Curly' },
  { value: 'spiky', label: 'Spiky' },
  { value: 'long', label: 'Long' },
  { value: 'bob', label: 'Bob' },
  { value: 'waves', label: 'Waves' },
  { value: 'braids', label: 'Braids' },
  { value: 'bun', label: 'Bun' },
] as const

export const hairColors = [
  { value: 'dark', label: 'Dark' },
  { value: 'orange', label: 'Orange' },
  { value: 'white', label: 'White' },
] as const

export const clothesKinds = [
  { value: 'hoodie', label: 'Hoodie' },
  { value: 't-shirt', label: 'T-shirt' },
  { value: 'jacket', label: 'Jacket' },
  { value: 'shirt', label: 'Shirt' },
  { value: 'sweater', label: 'Sweater' },
] as const

export const clothesColors = [
  { value: 'white', label: 'White' },
  { value: 'black', label: 'Black' },
  { value: 'orange', label: 'Orange' },
] as const

export const faces = [
  { value: 'smile', label: 'Smile' },
  { value: 'grin', label: 'Grin' },
  { value: 'wink', label: 'Wink' },
  { value: 'cheeky', label: 'Cheeky' },
  { value: 'surprised', label: 'Surprised' },
] as const

export const glassesKinds = [
  { value: 'none', label: 'None' },
  { value: 'round', label: 'Round' },
  { value: 'square', label: 'Square' },
  { value: 'dark', label: 'Dark' },
] as const

export const extras = [
  { value: 'none', label: 'None' },
  { value: 'headphones', label: 'Headphones' },
  { value: 'beanie', label: 'Beanie' },
  { value: 'cap', label: 'Cap' },
  { value: 'dhaka-topi', label: 'Dhaka topi' },
  { value: 'flower', label: 'Flower' },
] as const

type ValueOf<T extends readonly { value: string }[]> = T[number]['value']

/** What a member picked for their yak. Never a guess from the name. */
export type YakStyle = {
  hair: ValueOf<typeof hairs>
  hairColor: ValueOf<typeof hairColors>
  clothes: ValueOf<typeof clothesKinds>
  clothesColor: ValueOf<typeof clothesColors>
  face: ValueOf<typeof faces>
  lashes: boolean
  glasses: ValueOf<typeof glassesKinds>
  extra: ValueOf<typeof extras>
}

export const plainYak: YakStyle = {
  hair: 'messy',
  hairColor: 'dark',
  clothes: 'hoodie',
  clothesColor: 'white',
  face: 'smile',
  lashes: false,
  glasses: 'none',
  extra: 'none',
}
