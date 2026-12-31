import { randomUUID } from 'node:crypto'
import { savePost as save } from '@/features/posts/actions'
import { currentAccount } from '@/lib/auth/staff'

type Input = Omit<Parameters<typeof save>[0], 'writer'> & { writer?: string }

/** The page of an editor always says who writes on it. Here that is who is logged in. */
export const savePost = async (input: Input) =>
  save({ writer: (await currentAccount())?.userId ?? randomUUID(), ...input })
