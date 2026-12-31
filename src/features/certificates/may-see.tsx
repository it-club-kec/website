'use client'

import { createContext, useContext, type ReactNode } from 'react'

const MaySee = createContext(false)

/** Tells the menu of an event whether this person works with certificates. It protects nothing. */
export function CertificatesRight({ has, children }: { has: boolean; children: ReactNode }) {
  return <MaySee value={has}>{children}</MaySee>
}

export function IfCertificates({ children }: { children: ReactNode }) {
  return useContext(MaySee) ? children : null
}
