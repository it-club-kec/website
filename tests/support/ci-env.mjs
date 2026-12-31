import { madeUpEnv } from './made-up-env.mjs'

process.stdout.write(
  Object.entries(madeUpEnv)
    .map(([name, value]) => `${name}=${value}\n`)
    .join(''),
)
