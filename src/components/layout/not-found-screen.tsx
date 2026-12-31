import { Yak } from '../art/yak'
import { ButtonLink } from '../button'
import { ErrorScreen } from './error-screen'
import { pages } from './nav'

export function NotFoundScreen() {
  return (
    <ErrorScreen kind="not-found" art={<Yak pose="flashlight" />}>
      <ButtonLink href={pages.home.href} iconAfter="arrow-forward">
        Go home
      </ButtonLink>
      <ButtonLink href={pages.search.href} variant="secondary">
        Search
      </ButtonLink>
    </ErrorScreen>
  )
}
