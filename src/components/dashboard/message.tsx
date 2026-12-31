import { StateMessage } from '../layout/state-message'

/** In place of a whole page, in the middle of the space next to the sidebar. */
export function DashboardMessage(props: Parameters<typeof StateMessage>[0]) {
  return (
    <div className="m-auto max-w-100">
      <StateMessage heading="h1" {...props} />
    </div>
  )
}
