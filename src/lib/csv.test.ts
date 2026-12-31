import { expect, test } from 'vitest'
import { toCsv } from './csv'

const line = (...cells: (string | number)[]) => toCsv([cells]).replace('\uFEFF', '').trimEnd()

test('nothing that people typed runs as a formula', () => {
  for (const text of ['=1+1', '+977 1', '-5', '@SUM(A1)', ' =1', '\t=1']) {
    expect(line(text)).toBe(`'${text}`)
  }
  expect(line('="a"')).toBe(`"'=""a"""`)
  expect(line(-5, 'a=b', 'test@example.test')).toBe('-5,a=b,test@example.test')
})

test('commas, quotes and new lines stay inside their cell', () => {
  expect(line('a, b', 'say "hi"', 'one\ntwo')).toBe('"a, b","say ""hi""","one\ntwo"')
  expect(toCsv([['a'], ['b']])).toBe('\uFEFFa\r\nb\r\n')
})
