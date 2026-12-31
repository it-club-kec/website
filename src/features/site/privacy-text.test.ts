import { expect, test } from 'vitest'
import { blocksSchema } from '@/lib/blocks'
import { privacyText } from './privacy-text'

test('the standard privacy text can be opened and saved in the dashboard', () => {
  expect(blocksSchema.parse(privacyText)).toEqual(privacyText)
})
