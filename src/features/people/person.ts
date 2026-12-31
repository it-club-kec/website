import type { YakStyle } from '@/components/art/yak-style'

/** Stands behind the mascot. */
export type RealPhoto = { src: string }

export type Member = {
  /** Of the place in a team, so it differs for each card. */
  id: number
  name: string
  title: string
  group: string
  quote: string | null
  yak: YakStyle
  photo: RealPhoto | null
  links: { github: string | null; linkedin: string | null; email: string | null }
}

/** What to read of a person for `yakOf`. */
export const yakColumns = 'hair, hair_color, clothes, clothes_color, face, lashes, glasses, extra'

export const yakOf = (row: {
  hair: string
  hair_color: string
  clothes: string
  clothes_color: string
  face: string
  lashes: boolean
  glasses: string
  extra: string
}) =>
  ({
    hair: row.hair,
    hairColor: row.hair_color,
    clothes: row.clothes,
    clothesColor: row.clothes_color,
    face: row.face,
    lashes: row.lashes,
    glasses: row.glasses,
    extra: row.extra,
  }) as YakStyle

/** `slug` is '26-27' in the address, `name` is '८३/८४' on the page. */
export type ClubYear = { slug: string; name: string }
export type YearTeam = ClubYear & { members: Member[] }

/** Groups come in the order of their first member. */
export function byGroup<M extends Member>(members: M[]) {
  const groups = new Map<string, M[]>()
  for (const member of members) {
    groups.set(member.group, [...(groups.get(member.group) ?? []), member])
  }
  return [...groups].map(([group, people]) => ({ group, members: people }))
}
