const ownComputer = String.raw`^http:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::[1-9]\d{0,4})?`
/** A program on a computer listens on a free port, so any port that exists is fine. */
const isThisComputer = (address: string, path: string) =>
  new RegExp(`${ownComputer}${path}$`).test(address) && URL.canParse(address)

const cursorBack = 'cursor://anysphere.cursor-mcp/oauth/callback'

/**
 * The AI tools that may ask for a connection.
 *
 * With `id`: the tool publishes these addresses itself, under its `id`. We copied them, so the server never opens
 * an address that somebody sends. Without `id`: it registers first (`/api/mcp/register`). Anybody can do that under
 * any name, so the answer then goes only to a program on the person's own computer.
 *
 * `back` is the one address for the answer. `path` is for a program that listens on the computer.
 */
const clients = {
  claude: {
    name: 'Claude',
    id: 'https://claude.ai/oauth/mcp-oauth-client-metadata',
    back: 'https://claude.ai/api/mcp/auth_callback',
  },
  'claude-code': {
    name: 'Claude Code',
    id: 'https://claude.ai/oauth/claude-code-client-metadata',
    path: '/callback',
  },
  chatgpt: {
    name: 'ChatGPT',
    id: 'https://chatgpt.com/oauth/client.json',
    back: 'https://chatgpt.com/connector_platform_oauth_redirect',
  },
  codex: {
    name: 'Codex',
    id: 'https://chatgpt.com/oauth/codex/client.json',
    path: '/callback',
  },
  antigravity: {
    name: 'Google Antigravity',
    id: 'https://antigravity.google/oauth/client-metadata.json',
    back: 'https://antigravity.google/oauth-callback',
  },
  // Not https://vscode.dev/redirect: it passes the code on to an address from the link.
  vscode: {
    name: 'VS Code',
    id: 'https://vscode.dev/oauth/client-metadata.json',
    path: '/',
  },
  zed: { name: 'Zed', id: 'https://zed.dev/oauth/client-metadata.json', path: '/callback' },
  opencode: {
    name: 'OpenCode',
    id: 'https://opencode.ai/oauth/opencode/client.json',
    path: '(?:/mcp/oauth)?/callback',
  },
  cursor: { name: 'Cursor', registersAs: 'Cursor' },
  'gemini-cli': { name: 'Gemini CLI', registersAs: 'Gemini CLI MCP Client' },
  cline: { name: 'Cline', registersAs: 'Cline' },
  program: { name: 'an AI tool' },
} as const
type Client = {
  name: string
  id?: string
  back?: string
  path?: string
  registersAs?: string
}
export type ClientKey = keyof typeof clients
const list = Object.entries(clients) as [ClientKey, Client][]

export const clientName = (key: unknown) =>
  typeof key === 'string' && Object.hasOwn(clients, key)
    ? clients[key as ClientKey].name
    : 'an AI tool'

/** Such as `registered:cursor`. */
const idOf = (key: ClientKey, { id }: Client) => id ?? `registered:${key}`
/** Letters, numbers and a few signs, so the address holds no question, login or mark. */
const canReturnTo = ({ id, back, path }: Client, address: string) => {
  if (back) return address === back
  if (id) return isThisComputer(address, path!)
  return address === cursorBack || isThisComputer(address, String.raw`(?:\/[\w.\-]*)*`)
}

export function clientById(id: unknown) {
  const found = list.find(([key, client]) => idOf(key, client) === id)
  if (!found) return null
  const [key, client] = found
  return {
    key,
    name: client.name,
    /** Where the answer goes, in words. */
    place: client.back ? new URL(client.back).hostname : 'a program on this computer',
    /** The others chose their name themselves when they registered. */
    isKnown: Boolean(client.id),
    canReturnTo: (address: string) => canReturnTo(client, address),
  }
}

/** The ID for a tool that registers. A name that we do not know is never shown. */
export function registeredId(name: unknown) {
  const known = list.find(([, { registersAs }]) => registersAs && registersAs === name)
  const [key, client]: [ClientKey, Client] = known ?? ['program', clients.program]
  return idOf(key, client)
}
