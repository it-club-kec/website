import type { Node } from 'prosemirror-model'
import type { EditorView, NodeView } from 'prosemirror-view'
import type { SitePicture } from '@/features/media/picture'
import look from './writer.module.css'

/** The pictures that the page knows. A shown block hears of a new one. */
export class Pictures {
  private known = new Map<number, SitePicture>()
  private shown = new Set<() => void>()
  constructor(pictures: SitePicture[]) {
    this.add(pictures)
  }
  add(pictures: SitePicture[]) {
    for (const one of pictures) this.known.set(one.id, one)
    this.shown.forEach((show) => show())
  }
  get = (id: number) => this.known.get(id)
  watch(show: () => void) {
    this.shown.add(show)
    return () => this.shown.delete(show)
  }
}

const noteKinds = [
  ['info', 'Good to know'],
  ['success', 'Tip'],
  ['warning', 'Be careful'],
  ['danger', 'Do not do this'],
] as const

function make<Tag extends keyof HTMLElementTagNameMap>(tag: Tag, className = '') {
  const element = document.createElement(tag)
  element.className = className
  return element
}

/** A card with something above its fields that is not text, such as a list to choose from. */
function cardView(node: Node, side: HTMLElement, show: (node: Node) => void): NodeView {
  const kind = node.type.name
  const dom = make('div', `${look.card} ${look[kind] ?? ''}`)
  dom.dataset.card = kind
  const contentDOM = make('div', look.fields)
  side.className = look.side ?? ''
  side.contentEditable = 'false'
  dom.append(side, contentDOM)
  const update = (next: Node) => {
    if (next.type !== node.type) return false
    if (next.attrs.tone) dom.dataset.tone = String(next.attrs.tone)
    show(next)
    return true
  }
  update(node)
  return {
    dom,
    contentDOM,
    update,
    stopEvent: (event) => side.contains(event.target as globalThis.Node),
    ignoreMutation: (change) => change.type !== 'selection' && !contentDOM.contains(change.target),
  }
}

export function nodeViews(pictures: Pictures, choosePicture: (at: number) => void) {
  return {
    note(node: Node, view: EditorView, getPos: () => number | undefined) {
      const side = make('div')
      const select = make('select')
      select.ariaLabel = 'Kind of note'
      // It belongs to no form, so the form around it does not send it.
      select.setAttribute('form', 'none')
      for (const [value, label] of noteKinds) select.add(new Option(label, value))
      side.append(select)
      select.addEventListener('change', () => {
        const at = getPos()
        if (at !== undefined)
          view.dispatch(view.state.tr.setNodeAttribute(at, 'tone', select.value))
      })
      return cardView(node, side, ({ attrs }) => (select.value = String(attrs.tone ?? 'info')))
    },
    image(node: Node, _: EditorView, getPos: () => number | undefined): NodeView {
      const side = make('div')
      const image = make('img')
      const words = make('p')
      const button = make('button')
      button.type = 'button'
      side.append(image, words, button)
      button.addEventListener('click', () => {
        const at = getPos()
        if (at !== undefined) choosePicture(at)
      })
      let now = node
      const show = (next: Node = now) => {
        now = next
        const id = next.attrs.media as number | null
        const picture = id ? pictures.get(id) : undefined
        image.hidden = !picture
        if (picture) {
          Object.assign(image, { alt: picture.alt, width: picture.width, height: picture.height })
          const src = picture.small ?? picture.src
          if (image.getAttribute('src') !== src) image.src = src
        }
        const isWaiting = !id && next.textContent
        words.hidden = Boolean(picture) || (!id && !isWaiting)
        words.textContent = id
          ? 'We cannot find this picture. Choose another one, or remove this part.'
          : 'Add this picture yourself. Until then its words are saved as normal text.'
        button.textContent = id ? 'Change' : 'Choose a picture'
      }
      const stop = pictures.watch(() => show())
      return { ...cardView(node, side, show), destroy: () => void stop() }
    },
  }
}
