'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { Button } from '@/components/button'
import { Dialog } from '@/components/dialog'
import { useToast } from '@/components/toast'
import { forgetCopies, hasCopies, isUnsavedElsewhere } from '@/features/posts/device-copy'
import { beforeLogOut, loggedOut } from '@/lib/log-out-event'
import { useAction } from '@/lib/use-action'
import { logOut } from './actions'

type How = { everywhere: boolean }
type Asked = { how: How; isOpen: boolean; isKept: boolean }

/** Logs out and takes the words of this person off the device. When something would be lost, it asks first. */
export function useLogOut(me: string) {
  const say = useToast()
  const router = useRouter()
  const [asked, setAsked] = useState<Asked | null>(null)
  const forget = () => {
    forgetCopies(me)
    window.dispatchEvent(new Event(loggedOut))
  }
  const leave = () => {
    forget()
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- loads the page from scratch, so nothing private stays in the memory of a shared computer
    location.assign('/login')
  }
  const { run, pending } = useAction(logOut, leave, ({ problem, message }) => {
    say({ message })
    if (problem !== 'login') return
    forget()
    // Shows the login page and keeps the message.
    router.refresh()
  })
  const [isAsking, setIsAsking] = useState(false)
  async function askOrRun(how: How) {
    if (isAsking) return
    // First, because an open guide keeps its last letters on the device when it hears this.
    const isOpenHere = !window.dispatchEvent(new Event(beforeLogOut, { cancelable: true }))
    setIsAsking(true)
    const isOpen = (await isUnsavedElsewhere()) || isOpenHere
    setIsAsking(false)
    const isKept = hasCopies(me)
    if (isOpen || isKept) setAsked({ how, isOpen, isKept })
    else run(how)
  }
  const dialog = (
    <Dialog
      open={asked !== null}
      onClose={() => setAsked(null)}
      title={asked?.isKept ? 'Log out and delete your words?' : 'Log out without saving?'}
      actions={
        <>
          <Button variant="secondary" onClick={() => setAsked(null)}>
            Stay logged in
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              setAsked(null)
              if (asked) run(asked.how)
            }}
          >
            {asked?.isKept ? 'Log out and delete' : 'Log out'}
          </Button>
        </>
      }
    >
      {asked?.isOpen && (
        <p>What you changed since the last time you saved is lost, also in other tabs.</p>
      )}
      {asked?.isKept && (
        <p>
          Some words in your guides or articles are on this device only. Other people can use it
          too, so we delete them when you log out. Open the guide or article first if you want to
          save them.
        </p>
      )}
    </Dialog>
  )
  return { run: askOrRun, pending: pending || isAsking, dialog }
}

export function LogOutButton({ me, everywhere = false }: { me: string; everywhere?: boolean }) {
  const { run, pending, dialog } = useLogOut(me)
  return (
    <>
      <Button variant="secondary" loading={pending} onClick={() => run({ everywhere })}>
        {everywhere ? 'Log out everywhere' : 'Log out'}
      </Button>
      {dialog}
    </>
  )
}
