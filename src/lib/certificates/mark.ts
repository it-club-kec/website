import { readPath } from './path'

const wing = readPath('M31.39 0L53.98 22.6H22.58L0 0.02L31.39 0Z')
const corner = readPath('M71.56 0V22.6H59.01L48.96 12.56V0H71.56Z')
const stem = readPath('M46.45 30.13L53.98 22.6L71.56 40.18V62.77L46.48 87.86L46.45 30.13Z')
export const mark = [...wing, ...corner, ...stem]
