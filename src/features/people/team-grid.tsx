import { yakTones } from '@/components/art/yak-portrait'
import { TeamCard } from '@/components/cards/member-cards'
import type { Member } from './person'

export const teamRow = 'grid grid-cols-2 gap-4 tablet:grid-cols-4 tablet:gap-6'

/** `row` moves the colors behind the yaks on by one, so two groups under each other differ. */
export function TeamGrid({ members, row = 0 }: { members: Member[]; row?: number }) {
  return (
    <div className={teamRow}>
      {members.map((member, index) => (
        <TeamCard
          key={member.id}
          member={member}
          tone={yakTones[(index + row) % yakTones.length]}
        />
      ))}
    </div>
  )
}
