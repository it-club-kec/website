import { Box } from '@/components/dashboard/box'
import { Row, Rows } from '@/components/dashboard/row'
import { rightNames } from '@/features/staff/activity'
import { clientName } from '@/lib/ai/clients'
import type { Right } from '@/lib/auth/rights'
import { must } from '@/lib/db/must'
import { sessionDb } from '@/lib/db/session'
import { rightNow } from '@/lib/made-at'
import { formatAgo } from '@/lib/time'
import { DisconnectButton } from './disconnect-button'

/** `all` shows the tools of everybody. The database gives them to admins only. */
export async function AiToolsBox({ all = false }: { all?: boolean }) {
  const db = await sessionDb()
  const [tools, now] = await Promise.all([
    db.rpc('ai_connections', { p_all: all }).then(must),
    rightNow(),
  ])
  return (
    <Box title="Connected AI tools">
      {tools.length === 0 ? (
        <p className="type-body-md text-muted">
          {all
            ? 'Nobody has connected one.'
            : 'You have none. To connect one, add the address of this website with /api/mcp at the end in your AI tool, such as Claude, ChatGPT, Codex or Antigravity.'}
        </p>
      ) : (
        <Rows>
          {tools.map(({ id, name, client, rights, last_used_at }) => {
            const tool = clientName(client)
            const words = all ? `${tool} of ${name || 'No name'}` : tool
            const title = words.charAt(0).toUpperCase() + words.slice(1)
            return (
              <Row
                key={id}
                icon="smart-toy"
                title={title}
                text={`May use: ${rights.map((right) => rightNames[right as Right]).join(', ') || 'nothing yet'}. Last used: ${formatAgo(last_used_at, now)}`}
              >
                <DisconnectButton id={id} name={title} />
              </Row>
            )
          })}
        </Rows>
      )}
    </Box>
  )
}
