import { expect, test } from 'vitest'
import { spreadsheet } from './spreadsheet'

const only = (value: string) => spreadsheet([[value]]).slice(1, -2)

test.each([
  ['=HYPERLINK("https://evil.example")', `"'=HYPERLINK(""https://evil.example"")"`],
  ['+977', `"'+977"`],
  ['-1+1', `"'-1+1"`],
  ['@SUM(A1)', `"'@SUM(A1)"`],
  ['  =1+1', `"'=1+1"`],
  ['\t=1+1', `"'=1+1"`],
  ['＝1+1', `"'＝1+1"`],
  ['Asha;=1+1', '"Asha =1+1"'],
  ['Asha\r\n=1+1', '"Asha =1+1"'],
  ['Asha "Ace" Rai, first year', '"Asha ""Ace"" Rai, first year"'],
  ['आशा राई', '"आशा राई"'],
])('%j cannot run and stays readable', (typed, saved) => {
  expect(only(typed)).toBe(saved)
})

test('it starts with the sign that keeps Nepali letters whole in Excel', () => {
  expect(new TextEncoder().encode(spreadsheet([['नाम']])).slice(0, 3)).toEqual(
    new Uint8Array([0xef, 0xbb, 0xbf]),
  )
  expect(
    spreadsheet([
      ['Name', 'No.'],
      ['Asha', 1],
    ]),
  ).toBe('\uFEFF"Name","No."\r\n"Asha","1"\r\n')
})
