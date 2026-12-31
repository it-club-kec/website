import 'server-only'
import { crc32 } from 'node:zlib'

type File = { name: string; data: Buffer }

/**
 * A ZIP that is written while its files arrive, so a thousand of them never sit in memory together.
 * It does not press the files smaller: a PDF is pressed already.
 */
export async function* zip(files: AsyncIterable<File>, madeAt = new Date()) {
  const time =
    (madeAt.getUTCHours() << 11) | (madeAt.getUTCMinutes() << 5) | (madeAt.getUTCSeconds() >> 1)
  const day =
    ((madeAt.getUTCFullYear() - 1980) << 9) |
    ((madeAt.getUTCMonth() + 1) << 5) |
    madeAt.getUTCDate()
  const index: Buffer[] = []
  let at = 0
  for await (const { name, data } of files) {
    const title = Buffer.from(name)
    const facts = Buffer.alloc(26)
    facts.writeUInt16LE(20, 0)
    // The name is UTF-8.
    facts.writeUInt16LE(0x0800, 2)
    facts.writeUInt16LE(time, 6)
    facts.writeUInt16LE(day, 8)
    facts.writeUInt32LE(crc32(data), 10)
    facts.writeUInt32LE(data.length, 14)
    facts.writeUInt32LE(data.length, 18)
    facts.writeUInt16LE(title.length, 22)
    const place = Buffer.alloc(14)
    place.writeUInt32LE(at, 10)
    index.push(Buffer.from('PK\x01\x02\x14\x00', 'latin1'), facts, place, title)
    yield Buffer.concat([Buffer.from('PK\x03\x04', 'latin1'), facts, title])
    yield data
    at += 4 + facts.length + title.length + data.length
  }
  const list = Buffer.concat(index)
  const end = Buffer.alloc(22)
  end.write('PK\x05\x06', 'latin1')
  end.writeUInt16LE(index.length / 4, 8)
  end.writeUInt16LE(index.length / 4, 10)
  end.writeUInt32LE(list.length, 12)
  end.writeUInt32LE(at, 16)
  yield Buffer.concat([list, end])
}
