import { Header } from '@/components/layout/header'
import { SkipLink } from '@/components/layout/site-frame'

export default function AccountLayout({ children }: LayoutProps<'/'>) {
  return (
    <div className="flex min-h-dvh flex-col">
      <SkipLink />
      <Header />
      <main id="content" tabIndex={-1} className="grid grow outline-none">
        {children}
      </main>
    </div>
  )
}
