import { render, screen } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import CheckPage from './page'

const siteSettings = vi.hoisted(() => vi.fn())
vi.mock('@/features/site/queries', () => ({ siteSettings }))
vi.mock('@/features/certificates/public-actions', () => ({ checkCertificate: vi.fn() }))

const field = () => screen.queryByLabelText('Certificate number')
beforeEach(() => siteSettings.mockReset())

it('asks for the number', async () => {
  siteSettings.mockResolvedValue({ certificatesOn: true })
  render(await CheckPage())
  expect(field()).toBeTruthy()
})

it('says that checking is off before somebody types', async () => {
  siteSettings.mockResolvedValue({ certificatesOn: false })
  render(await CheckPage())
  expect(field()).toBeNull()
  expect(screen.getByText(/Checking certificates/)).toBeTruthy()
})
