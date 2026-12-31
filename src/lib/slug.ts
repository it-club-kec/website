/** The shape the database allows. Asked before a query, because anyone can type any address. */
export const isSlug = (text: string) =>
  text.length <= 200 && /^[a-z0-9]+([/-][a-z0-9]+)*$/.test(text)

/** An address made from a title. A title in Nepali letters gives '', and the person writes one. */
export const makeSlug = (title: string) =>
  title
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 60)
    .replace(/^-+|-+$/g, '')
