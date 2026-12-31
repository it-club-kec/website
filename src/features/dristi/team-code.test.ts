import { expect, test } from 'vitest'
import { codeLetters, isPlainCode, plainCode, showCode } from './team-code'

test('a code is the same however it is typed', () => {
  for (const typed of [
    'K7QM-2XH0-94T1',
    ' k7qm 2xho 94tl ',
    'k7qm2xhO94tI',
    'K7QM\u20112XH0\u201394T1',
    'K7QM_2XH0_94T1\n',
  ]) {
    expect(plainCode(typed)).toBe('K7QM2XH094T1')
    expect(isPlainCode(plainCode(typed))).toBe(true)
  }
})

test('a code reads as three groups of four', () => {
  expect(showCode('K7QM2XH094T1')).toBe('K7QM-2XH0-94T1')
})

test('other lengths and letters are no code', () => {
  for (const typed of [
    '',
    'K7QM-2XH0',
    'K7QM-2XH0-94T1-9',
    'K7QM-2XH0-94TU',
    'K7QM-2XH0-94T\u0967',
  ])
    expect(isPlainCode(plainCode(typed))).toBe(false)
})

test('twelve letters out of 32 are 60 bits', () => {
  expect(new Set(codeLetters).size).toBe(32)
})
