import { IconLink } from '@/components/button'
import { CopyButton } from '@/components/copy-button'
import type { IconName } from '@/components/icon-names'

const networks: { name: string; icon: IconName; share: `https://${string}` }[] = [
  {
    name: 'Facebook',
    icon: 'brand-facebook',
    share: 'https://www.facebook.com/sharer/sharer.php?u=',
  },
  {
    name: 'LinkedIn',
    icon: 'brand-linkedin',
    share: 'https://www.linkedin.com/sharing/share-offsite/?url=',
  },
]

/** Plain links: nothing of these networks loads before someone presses one. */
export function ShareRow({ address }: { address: string }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <p className="type-label-lg">Share</p>
      {networks.map(({ name, icon, share }) => (
        <IconLink
          key={name}
          icon={icon}
          label={`Share on ${name} (opens in a new tab)`}
          href={`${share}${encodeURIComponent(address)}` as `https://${string}`}
          target="_blank"
          rel="noopener noreferrer"
        />
      ))}
      <CopyButton
        text={address}
        label="Copy the link"
        icon="link"
        variant="secondary"
        size="lg"
        wordsAfter
      />
    </div>
  )
}
