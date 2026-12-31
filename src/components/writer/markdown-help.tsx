import { Dialog } from '../dialog'

const signs: [what: string, sign: string][] = [
  ['Heading or step', '## Make a folder'],
  ['Bold, italic, code', '**bold**, *italic*, `code`'],
  ['Link', '[words](https://example.com)'],
  ['List', '- one point on each line'],
  ['Numbered list', '1. first\n2. second'],
  ['Code', '```html\n<h1>Hello</h1>\n```'],
  ['Code with a file name', '```text title="My page"\nHello\n```'],
  ['Quote', '> What they said\n>\n> — Name, about them'],
  ['Note', '> [!NOTE]\n> **Title**\n>\n> What people should know'],
  ['Other notes', '> [!TIP]   > [!WARNING]   > [!CAUTION]'],
  ['Question', '> [!QUESTION]\n> **The question**\n>\n> The answer'],
  ['Picture from Media', '![Words below it](media:12)'],
  ['New line in the same part', 'End the line with \\'],
]

export function MarkdownHelp({
  open,
  onClose,
  hasFront,
}: {
  open: boolean
  onClose: () => void
  hasFront: boolean
}) {
  return (
    <Dialog open={open} onClose={onClose} title="How to write Markdown here">
      <div className="grid grid-cols-1 gap-4">
        {hasFront && (
          <p>
            Between the two lines of --- at the top stand the title, the summary, the theme, the
            level and the link.
          </p>
        )}
        <p>Leave an empty line between two parts.</p>
        <dl className="grid grid-cols-1 gap-3">
          {signs.map(([what, sign]) => (
            <div key={what} className="grid grid-cols-1 gap-1">
              <dt className="type-label-md">{what}</dt>
              <dd className="bg-subtle px-3 py-2 type-code wrap-anywhere whitespace-pre-wrap">
                {sign}
              </dd>
            </div>
          ))}
        </dl>
        <p>A picture gets its number when you add it in “Write”.</p>
      </div>
    </Dialog>
  )
}
