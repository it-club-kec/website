/** The number of a row in an address, such as `/dashboard/notices/12` or `?before=12`. */
export const rowId = (value: unknown) =>
  typeof value === 'string' && /^[1-9]\d{0,14}$/.test(value) ? Number(value) : undefined
