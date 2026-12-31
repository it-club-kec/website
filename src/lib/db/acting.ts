import 'server-only'
import { AsyncLocalStorage } from 'node:async_hooks'
import type { Staff } from '../auth/staff'
import type { SessionDb } from './session'

/**
 * The person and the database client while a tool of an AI runs. `requireStaff` and `sessionDb` answer with
 * these, so the queries and actions of the dashboard work the same way, with the smaller rights of the AI.
 */
export const acting = new AsyncLocalStorage<{ staff: Staff; db: SessionDb }>()
