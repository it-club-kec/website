import type { Route } from 'next'
import type { DesignKey } from '@/lib/certificates/designs'
import type { Group } from './group'

const root = '/dashboard/certificates'
const withQuery = (path: string, values: Record<string, string | number | null | undefined>) => {
  const query = new URLSearchParams(
    Object.entries(values).flatMap(([name, value]) => (value ? [[name, String(value)]] : [])),
  ).toString()
  return `${path}${query && `?${query}`}` as Route
}

export type Part = 'design' | 'details' | 'people' | 'check'
export const groupPart = (id: number, part: Part) => `${root}/${id}/${part}` as Route
export const newGroup = (event?: number | null) => withQuery(`${root}/new`, { event })
export const newDetails = (design: DesignKey, event?: number | null) =>
  withQuery(`${root}/new/details`, { design, event })
export const listOf = (values: { kind?: string; year?: number } = {}) => withQuery(root, values)

export type Show = 'all' | 'arrived' | 'waiting' | 'problems'
export const oneGroup = (id: number, show: Show = 'all') =>
  withQuery(`${root}/${id}`, { show: show === 'all' ? null : show })
export const byHand = (id: number) => `${root}/${id}/by-hand` as Route
export const oneCertificate = (group: number, id: number) => `${root}/${group}/${id}` as Route
export const signaturesPage = `${root}/signatures` as Route

/** A group that is not made yet opens where the work goes on. */
export const groupPage = ({ id, state }: Pick<Group, 'id' | 'state'>) =>
  state === 'draft' ? groupPart(id, 'people') : oneGroup(id)

/** Only after the password. The browser has to load these itself. */
export const allFiles = (group: number) => `/api/certificates/${group}`
export const oneFile = (group: number, id: number, as: 'pdf' | 'draft') =>
  `/api/certificates/${group}?one=${id}&as=${as}`

export const pictureAddress = (
  values: { design: DesignKey } | { group: number; person?: number },
) => withQuery(`${root}/picture`, values)
