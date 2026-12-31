import { loadEnvFile } from 'node:process'
import { onlyHere } from './sql'

loadEnvFile('.env.local')

onlyHere(process.env.SUPABASE_URL)
