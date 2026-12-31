import { expect, test } from 'vitest'
import { dashboardPath } from './dashboard-path'

test('keeps a page of the dashboard', () => {
  expect(dashboardPath('/dashboard/people')).toBe('/dashboard/people')
  expect(dashboardPath('/dashboard/activity?kind=staff')).toBe('/dashboard/activity?kind=staff')
})

test.each([
  undefined,
  '',
  ['/dashboard/people', '/dashboard'],
  '//evil.example',
  '//evil.example/dashboard',
  '/\\evil.example',
  '\\\\evil.example/dashboard',
  'https:evil.example',
  'https:evil.example/dashboard',
  'https://evil.example/dashboard',
  'http:/\\/evil.example/dashboard',
  '/\t/evil.example/dashboard',
  '\t//evil.example/dashboard',
  '/\n/evil.example/dashboard',
  ' //evil.example/dashboard',
  '%2F%2Fevil.example/dashboard',
  '/%2Fevil.example',
  '/%09/evil.example',
  '/dashboard/..//evil.example',
  '/dashboard/%2e%2e//evil.example',
  '/dashboard\\..\\\\evil.example',
  '/dashboard@evil.example',
  '/dashboards',
  'javascript:alert(1)//dashboard',
  'data:text/html,/dashboard',
  '/login',
  '/api/health',
])('%j goes to the start of the dashboard', (next) => {
  expect(dashboardPath(next)).toBe('/dashboard')
})
