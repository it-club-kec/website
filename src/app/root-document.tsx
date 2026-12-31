import { Chakra_Petch, DM_Sans, JetBrains_Mono } from 'next/font/google'
import localFont from 'next/font/local'
import type { ReactNode } from 'react'
import { YakLife } from '@/components/art/yak-life'
import { ThemeKeeper } from '@/components/theme/theme-keeper'
import { themeScript } from '@/components/theme/theme-script'
import '@/styles/global.css'

const chakraPetch = Chakra_Petch({
  subsets: ['latin'],
  weight: ['600', '700'],
  variable: '--font-chakra-petch',
})
const dmSans = DM_Sans({ subsets: ['latin'], variable: '--font-dm-sans' })
const jetBrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: '400',
  variable: '--font-jetbrains-mono',
  preload: false,
})

/** Anek Devanagari by Ek Type (SIL Open Font License), cut down to ०-९. The browser loads it only where one shows. */
const nepaliNumbers = localFont({
  src: '../styles/nepali-numbers.woff2',
  variable: '--font-nepali-numbers',
  weight: '600',
  declarations: [
    { prop: 'unicode-range', value: 'U+0966-096F' },
    { prop: 'size-adjust', value: '125%' },
  ],
  adjustFontFallback: false,
  preload: false,
})

export function RootDocument({
  children,
  nonce,
  script = '',
}: {
  children: ReactNode
  nonce?: string
  /** More to run before the first paint. */
  script?: string
}) {
  return (
    <html
      lang="en"
      className={`${chakraPetch.variable} ${dmSans.variable} ${jetBrainsMono.variable} ${nepaliNumbers.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script
          nonce={nonce}
          suppressHydrationWarning
          dangerouslySetInnerHTML={{ __html: `${themeScript};${script}` }}
        />
      </head>
      <body>
        <ThemeKeeper />
        {children}
        <YakLife />
      </body>
    </html>
  )
}
