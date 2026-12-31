import 'server-only'
import { createHmac } from 'node:crypto'
import { env } from './env'
import { sameSecret } from './hash'
import { siteUrl } from './public-env'

type Purpose =
  | 'cancel-seat'
  | 'check-in'
  | 'feedback'
  | 'leave-joining-list'
  | 'leave-contacts'
  | 'news-again'
  | 'certificate'
export type PrivateLink = { id: string; version: number }

/** The same code can be made again days later, so it is never stored. A new version ends the old one. */
export const linkCode = (purpose: Purpose, { id, version }: PrivateLink) =>
  createHmac('sha256', env.LINK_SECRET).update(`${purpose}\n${id}\n${version}`).digest('base64url')

export const isLinkCode = (purpose: Purpose, link: PrivateLink, code: string) =>
  sameSecret(code, linkCode(purpose, link))

export const siteLink = (path: `/${string}`) => new URL(path, siteUrl).href

/** Whether other people can open this address. A certificate is printed once and lasts for years. */
export function isPublic(address: string) {
  const { protocol, hostname } = new URL(address)
  const isLocal = /(^|\.)(localhost|local|test|internal)$|^[\d.]+$|^\[/.test(hostname)
  return protocol === 'https:' && hostname.includes('.') && !isLocal
}

/** The public check with the ID filled in. After "#", so our logs do not show who was checked. */
export const checkLink = (id: string) => `${siteLink('/certificates')}#${id}`

/**
 * Private values come after "#". The browser never sends that part, so a code cannot end up in the
 * logs of a server or in the address another site receives. A script on the page does see it: on the
 * day statistics are added, cut off everything after "#" before they are sent (`beforeSend`).
 */
const privateLink = (path: `/${string}`, values: Record<string, string>) =>
  `${siteLink(path)}#${new URLSearchParams(values)}`

const personLink = (path: `/${string}`, purpose: Purpose, link: PrivateLink) =>
  privateLink(path, {
    id: link.id,
    version: String(link.version),
    code: linkCode(purpose, link),
  })

export const cancelSeatLink = (registration: PrivateLink) =>
  personLink('/cancel-seat', 'cancel-seat', registration)

/** The page with the QR code. It opens with the same values as the page to give the place back. */
export const ticketLink = (registration: PrivateLink) =>
  personLink('/ticket', 'cancel-seat', registration)

/** What the QR code says. 22 letters hold 132 bits, and a short code is easier to scan. */
export const ticketCode = (registration: PrivateLink) =>
  linkCode('check-in', registration).slice(0, 22)

export const feedbackLink = (registration: PrivateLink) =>
  personLink('/feedback', 'feedback', registration)

/**
 * All the database keeps about who answered. It cannot tell whose ticket this is, because only we have
 * the secret. The same person always gets the same one, so nobody answers twice.
 */
export const feedbackTicket = (id: string) =>
  createHmac('sha256', env.LINK_SECRET).update(`feedback-ticket\n${id}`).digest('hex')

/** Opens the finished PDF. The ID alone never does. A new version ends the link in an older email. */
export const certificateLink = (certificate: PrivateLink) =>
  personLink('/certificates/mine', 'certificate', certificate)

export const leaveJoiningListLink = (id: string) =>
  personLink('/join/leave', 'leave-joining-list', { id, version: 1 })

/**
 * The same email always gets the same ID on the list. So the link in every email we ever sent still
 * takes this person off it, also after they left, were removed, and asked again.
 */
export const joiningListId = (email: string) => emailId('joining-list', email)

function emailId(list: string, email: string) {
  const hash = createHmac('sha256', env.LINK_SECRET).update(`${list}\n${email}`).digest('hex')
  // The 8s say "a UUID with a content of our own".
  return hash.replace(/^(.{8})(.{4}).(.{3}).(.{3})(.{12}).*$/, '$1-$2-8$3-8$4-$5')
}

/**
 * The same for the contact list. Of somebody who left, only this value stays, and it keeps an import from
 * bringing them back. A new LINK_SECRET would forget all of them.
 */
export const contactId = (email: string) => emailId('contacts', email.trim().toLowerCase())

export const leaveContactsLink = (id: string) =>
  personLink('/news/leave', 'leave-contacts', { id, version: 1 })

/** The version is the number of the question, so a yes counts for one question only. */
export const newsAgainLink = (id: string, question: number) =>
  personLink('/news/yes', 'news-again', { id, version: question })

/**
 * For the button "Unsubscribe" of mail programs. They cannot send the part after "#", so here the code is in
 * the address. It says nothing about the person, and all it can do is take them off the list.
 */
export const oneClickLeaveLink = (id: string) =>
  siteLink(
    `/api/contacts/leave?${new URLSearchParams({ id, code: linkCode('leave-contacts', { id, version: 1 }) })}`,
  )

const accountPages = {
  signup: '/login/confirm',
  email_change: '/login/confirm',
  recovery: '/reset-password',
  invite: '/reset-password',
} as const
export type AccountLink = keyof typeof accountPages

/** Always a page of our own, whatever address the login service asks for. */
export const accountLink = (type: AccountLink, token: string) =>
  privateLink(accountPages[type], { type, token })
