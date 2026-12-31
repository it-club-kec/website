/**
 * The size of each drawing and its parts, from back to front, with the points they turn around: `a` an arm, `e` both
 * ears, `y` the eyes, `m` the small marks, `r` the rest between them. Short, because many pages load it.
 */
const drawings = {
  happy: 'mood r a70,195 a250,195 e78,116,242,116 r',
  thinking: 'mood r e78,134,242,134 r y160,156 r m',
  proud: 'mood r a66,213 a254,213 e78,134,242,134 r',
  sad: 'mood r e78,134,242,134 r y160,156 r',
  surprised: 'mood r a70,213 a250,213 e78,134,242,134 r y160,156 r',
  announcing: 'mood r a254,204 e78,134,242,134 r y160,156 r',
  love: 'mood r e93,125,256,144 r m',
  music: 'mood r a77,188 a262,228 e103,121,265,151 r m',
  search: 'scene r e170,167,318,167 r y244,186 r',
  climb: 'scene r a187,142 e194,93,296,93 r y245,107 r',
  fix: 'scene r e190,167,338,167 r y264,186 r',
  flashlight: 'scene r e237,197,365,197 r y301,214 r',
  send: 'scene r a100,238 a279,228 e110,167,258,167 r y184,186 r',
  ride: 'scene r a174,143 a317,159 e191,90,315,107 r y250,115 r',
  balloon: 'scene r e203,266,277,266 r',
  empty: 'scene r e170,131,318,131 r y244,150 r',
  play: 'scene r e166,161,314,161 r y240,180 r',
  read: 'scene r e166,161,314,161 r y240,180 r',
  break: 'scene r e94,167,242,167 r y168,186 r',
  locked: 'scene r a84,238 e94,167,242,167 r y168,186 r',
  offline: 'scene r a110,238 e120,167,268,167 r y194,186 r',
  expired: 'scene r a84,238 e94,167,242,167 r y168,186 r',
  slow: 'scene r a84,238 e94,167,242,167 r y168,186 r',
  sleep: 'scene r e160,184,294,184 r',
}

export type YakPose = 'hello' | keyof typeof drawings
export type Part = { id: string; around?: string }

export const yakPoses = ['hello', ...Object.keys(drawings)] as YakPose[]

const ofHello = ['body', 'pupils', 'closed', 'face', 'other-arm', 'marks'].map((id) => ({ id }))

export function yakParts(pose: YakPose): { viewBox: string; isStanding?: boolean; parts: Part[] } {
  if (pose === 'hello')
    return { viewBox: '0 0 400 444', parts: [{ id: 'arm', around: '344 246' }, ...ofHello] }
  const [size, ...all] = drawings[pose].split(' ')
  let [rests, arms] = [0, 0]
  const parts = all.flatMap((part): Part[] => {
    const [x, y, ...right] = part.slice(1).split(',')
    const around = `${x} ${y}`
    if (part[0] === 'r') return [{ id: `rest-${++rests}` }]
    if (part[0] === 'a') return [{ id: `arm-${++arms}`, around }]
    if (part[0] === 'y') return [{ id: 'eyes', around }]
    if (part[0] === 'm') return [{ id: 'marks' }]
    return [
      { id: 'ear-left', around },
      { id: 'ear-right', around: right.join(' ') },
    ]
  })
  const isStanding = size === 'mood'
  return { viewBox: isStanding ? '0 0 320 360' : '0 0 480 400', isStanding, parts }
}
