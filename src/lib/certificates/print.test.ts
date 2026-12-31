import { inflateSync } from 'node:zlib'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { type Design, designKeys, designs, page } from './designs'
import { type Certificate, drawCertificate, sampleId } from './draw'
import { shape, unprintable, voices } from './fonts'
import { writePdf } from './pdf'
import { printCertificate } from './print'
import { flatSignatures } from './strip'

const certificate: Certificate = {
  id: 'WS27-7K4M-Q9',
  person: 'Asha Example',
  event: 'Python from zero',
  date: '2027-02-14',
  length: '3 hours',
  sentence: 'for finishing a workshop.',
  design: 'workshop',
  signers: [
    { name: 'Sample Signer', title: 'President, KEC IT Club' },
    { name: 'Sample Trainer', title: 'Workshop trainer' },
  ],
}
const madeAt = new Date('2027-02-15T00:00:00Z')

async function signature() {
  const { default: sharp } = await import('sharp')
  return sharp(
    Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="264" height="84"><path d="M10 60C60 0 90 80 240 30" fill="none" stroke="black" stroke-width="4"/></svg>',
    ),
  )
    .png()
    .toBuffer()
}

describe('letters', () => {
  it('joins Nepali letters the way they are written', async () => {
    const { title } = await voices()
    expect(shape('क्षेत्री', title).glyphs.length).toBeLessThan([...'क्षेत्री'].length)
    expect(shape('कि', title).glyphs.map(({ id }) => id)).not.toEqual(
      ['क', 'ि'].flatMap((one) => shape(one, title).glyphs.map(({ id }) => id)),
    )
  })

  it.each(['श्रीकृष्ण ज्ञवाली', 'रुद्र Shrestha', 'र्‍याङ्गबो', 'Zoë O’Neil-Rai', 'Łukasz'])(
    'has a picture for every letter of %s',
    async (name) => {
      const all = await voices()
      expect(unprintable(name, all)).toEqual([])
      expect(shape(name, all.title).glyphs.every(({ id }) => id > 0)).toBe(true)
    },
  )

  it('names the letters it cannot print', async () => {
    expect(unprintable('Asha 🎉 王', await voices())).toEqual(['🎉', '王'])
  })
})

describe('the page', () => {
  const long = 'Maximiliana Bartholomewson Featherstonehaugh Wolfeschlegelsteinhausen Example Two'
  const people = ['Asha', long.slice(0, 80), 'W'.repeat(80), 'श्रीकृष्ण क्षेत्री '.repeat(4).trim()]
  const cases = designKeys.flatMap((design) => people.map((person) => ({ design, person })))

  it.each(cases)('keeps $person inside $design', async ({ design, person }) => {
    const { lines } = await drawCertificate({
      ...certificate,
      design,
      person,
      event: 'A long name of an event about small robots that walk '.repeat(3).slice(0, 160),
      sentence: 'for finishing a workshop on many things. '.repeat(10).slice(0, 400),
      from: '2027-02-12',
      signers: ['A', 'B', 'C'].map((one) => ({ name: `${one} ${long}`, title: long })),
    })
    const { text, signatures, written = [] }: Design = designs[design]
    for (const [at, one] of lines.entries()) {
      const low = one.y + one.size * 0.2
      const high = one.y - one.size * 0.65
      const touching = lines
        .slice(at + 1)
        .filter(
          (other) =>
            other.x < one.x + one.width &&
            one.x < other.x + other.width &&
            other.y - other.size * 0.65 < low &&
            high < other.y + other.size * 0.2,
        )
      expect(touching.map(({ words }) => `${one.words} on ${words}`)).toEqual([])
    }
    const beside = lines.filter(({ x, y, width }) =>
      written.some(
        ({ at: [left, top, room, tall] }) =>
          x > left - 0.1 && x + width < left + room + 0.1 && y > top && y < top + tall,
      ),
    )
    const column = lines.filter((line) => line.y < signatures.y && !beside.includes(line))
    expect(column.length).toBeGreaterThan(3)
    for (const { x, y, width, size } of column) {
      expect(size).toBeGreaterThan(5)
      expect(x).toBeGreaterThanOrEqual(text.x - 0.1)
      expect(x + width).toBeLessThanOrEqual(text.x + Math.max(text.width, signatures.width) + 0.1)
      expect(y).toBeLessThan(signatures.y - 44)
    }
    for (const { x, y, width } of lines) {
      expect(x + width).toBeLessThan(page.width)
      expect(y).toBeLessThan(page.height)
    }
  })

  it('writes a normal name on one line in its full size', async () => {
    const { lines } = await drawCertificate(certificate)
    expect(lines.find(({ words }) => words === 'Asha Example')?.size).toBe(42)
  })

  it('makes the letters of a long name smaller and loses none', async () => {
    const { lines } = await drawCertificate({ ...certificate, person: long.slice(0, 80) })
    const at = lines.findIndex(({ words }) => words === 'Presented to')
    const name = lines.slice(at + 1).filter(({ size }) => size === lines[at + 1]?.size)
    expect(name.map(({ words }) => words).join(' ')).toBe(long.slice(0, 80).trim())
    expect(name[0]?.size).toBeGreaterThan(18)
  })
})

describe('the file', () => {
  const streams = (pdf: Buffer) =>
    [...pdf.toString('latin1').matchAll(/<<([^\n]*) \/Length (\d+)>>\nstream\n/g)].map((found) => {
      const from = found.index + found[0].length
      const body = pdf.subarray(from, from + Number(found[2]))
      const head = found[1] ?? ''
      return { head, body: head.includes('FlateDecode') ? inflateSync(body) : body }
    })

  it('has one flat picture for all signatures, with nothing see-through to lift off', async () => {
    const drawing = await drawCertificate(certificate)
    const picture = await flatSignatures(drawing, certificate.id, [
      await signature(),
      await signature(),
    ])
    const pdf = writePdf({ drawing, picture, madeAt })
    const pictures = streams(pdf).filter(({ head }) => head.includes('/Image'))
    expect(pictures).toHaveLength(1)
    expect(pictures[0]?.head).toContain('/DeviceRGB')
    expect(pdf.toString('latin1')).not.toMatch(/SMask|\/Mask/)
    expect(pdf.length).toBeLessThan(250_000)
  })

  it('puts the number of this certificate into the picture of the signatures', async () => {
    const drawing = await drawCertificate(certificate)
    const signed = [await signature(), await signature()]
    const [one, two] = await Promise.all(
      ['WS27-7K4M-Q9', 'WS27-AAAA-22'].map((id) => flatSignatures(drawing, id, signed)),
    )
    expect(one?.dots.equals(two?.dots ?? Buffer.alloc(0))).toBe(false)
  })

  it('turns a signature light on dark paper', async () => {
    const drawing = await drawCertificate({ ...certificate, design: 'terminal' })
    const picture = await flatSignatures(drawing, certificate.id, [
      await signature(),
      await signature(),
    ])
    const dots = picture?.dots ?? Buffer.alloc(0)
    const light = dots.filter((dot) => dot > 200).length / dots.length
    expect(light).toBeGreaterThan(0.005)
    expect(light).toBeLessThan(0.2)
  })

  it('refuses to print a signature line that has no signature', async () => {
    const drawing = await drawCertificate(certificate)
    await expect(flatSignatures(drawing, certificate.id, [await signature()])).rejects.toThrow()
  })

  /** What a search and "copy" find: the codes of the unseen letters, put back into words. */
  function wordsIn(pdf: Buffer) {
    const [content, map] = streams(pdf).map(({ body }) => body.toString('latin1'))
    const signs = new Map(
      [...(map ?? '').matchAll(/^<(....)> <(\w+)>$/gm)].map(([, code, sign = '']) => [
        code,
        Buffer.from(sign, 'hex').swap16().toString('utf16le'),
      ]),
    )
    return [...(content ?? '').matchAll(/Tm <(\w+)> Tj/g)].map(([, codes = '']) =>
      (codes.match(/..../g) ?? []).map((code) => signs.get(code)).join(''),
    )
  }

  it('can be searched, copied and read aloud, also in Nepali', async () => {
    const person = 'श्रीकृष्ण ज्ञवाली'
    const drawing = await drawCertificate({ ...certificate, person })
    const pdf = writePdf({ drawing, madeAt })
    expect(wordsIn(pdf)).toEqual(drawing.lines.map(({ words }) => words))
    expect(wordsIn(pdf)).toContain(person)
    const said = Buffer.from(person, 'utf16le').swap16().toString('hex').toUpperCase()
    expect(streams(pdf)[0]?.body.toString()).toContain(`/ActualText <FEFF${said}>`)
    const title = Buffer.from(drawing.title, 'utf16le').swap16().toString('hex').toUpperCase()
    expect(pdf.toString('latin1')).toContain(`/Title <FEFF${title}>`)
    expect(pdf.toString('latin1')).toContain('/Lang (en)')
  })

  it('leads from its number to the check of this certificate', async () => {
    const pdf = writePdf({ drawing: await drawCertificate(certificate), madeAt })
    expect(pdf.toString('latin1')).toContain(`/certificates#${certificate.id})`)
  })

  it('marks a test and gives it a number that no certificate can have', async () => {
    const id = sampleId('WS27')
    const { over, places, shapes } = await drawCertificate({ ...certificate, id, sample: true })
    const real = await drawCertificate(certificate)
    expect(id).toBe('WS27-0000-00')
    expect(over).toHaveLength(1)
    expect(shapes.length).toBe(real.shapes.length + places.length)
    expect(real.over).toEqual([])
  })
})

describe('the address of the site', () => {
  const load = async (address: string, mode: string) => {
    vi.resetModules()
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', address)
    vi.stubEnv('NODE_ENV', mode)
    return { ...(await import('./print')), ...(await import('./draw')) }
  }
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.resetModules()
  })
  const foot = async ({ drawCertificate: draw }: Awaited<ReturnType<typeof load>>) =>
    (await draw(certificate)).lines.at(-1)?.words

  it('stands on the paper when everybody can open it', async () => {
    const site = await load('https://club.example.com', 'production')
    expect(await foot(site)).toBe('Check it at club.example.com/certificates')
    const signed = [await signature(), await signature()]
    expect((await site.printCertificate(certificate, signed)).length).toBeGreaterThan(10_000)
  })

  it.each([
    'http://localhost:3000',
    'https://localhost:3000',
    'http://127.0.0.1:3000',
    'https://192.168.1.20',
    'https://[::1]:3000',
    'https://macbook.local',
    'https://club.test',
    'http://club.example.com',
  ])('%s is never printed, and no real certificate is made with it', async (address) => {
    const site = await load(address, 'production')
    expect(await foot(site)).toBe('Check it on the website of the club')
    const signed = [await signature(), await signature()]
    await expect(site.printCertificate(certificate, signed)).rejects.toThrow('site_address')
    expect((await site.printSample(certificate)).length).toBeGreaterThan(5_000)
  })

  it('refuses a name with a letter that would leave a hole', async () => {
    const signed = [await signature(), await signature()]
    await expect(
      printCertificate({ ...certificate, person: '王 Example' }, signed),
    ).rejects.toThrow('unprintable')
  })

  it('makes no real certificate without signatures', async () => {
    await expect(printCertificate(certificate, [])).rejects.toThrow('not_a_real_certificate')
  })
})
