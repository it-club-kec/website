import type { Route } from 'next'
import { themeName, type PostSummary } from './post'

export type Section = 'guides' | 'blog'
export type PostList = { topic: string; page: number; pages: number; posts: PostSummary[] }

const levels = ['beginner', 'intermediate', 'advanced']

/** A topic is a theme or a level that at least one post has. 'all' is always there. */
export function topicsOf(posts: PostSummary[]) {
  const themes = posts.map(({ theme }) => theme).sort()
  const used = levels.filter((level) => posts.some((post) => post.level === level))
  return [...new Set(['all', ...themes, ...used])]
}

/** Every page of every topic. The first `onTop` posts are shown large above "all", so they are not in it again. */
export function postLists(
  posts: PostSummary[],
  { size, onTop = 0 }: { size: number; onTop?: number },
): PostList[] {
  return topicsOf(posts).flatMap((topic) => {
    const found =
      topic === 'all'
        ? posts.slice(onTop)
        : posts.filter(({ theme, level }) => theme === topic || level === topic)
    const pages = Math.max(1, Math.ceil(found.length / size))
    return Array.from({ length: pages }, (_, index) => ({
      topic,
      page: index + 1,
      pages,
      posts: found.slice(index * size, (index + 1) * size),
    }))
  })
}

export function listAddress(section: Section, topic: string, page = 1) {
  if (topic === 'all' && page === 1) return `/${section}` as Route
  return `/${section}/topic/${topic}${page > 1 ? `/${page}` : ''}` as Route
}

/** `path` is what stands behind /topic/ in the address. */
export function findList(lists: PostList[], section: Section, path: string[]) {
  const address = `/${section}/topic/${path.join('/')}`
  return lists.find(({ topic, page }) => listAddress(section, topic, page) === address)
}

/** Next needs at least one page to build, also when there are no posts yet. */
export function listParams(lists: PostList[], section: Section) {
  const params = lists
    .map(({ topic, page }) => listAddress(section, topic, page).split('/').slice(3))
    .filter((list) => list.length > 0)
  return (params.length ? params : [['none']]).map((list) => ({ list }))
}

export const listTitle = (title: string, { topic, page }: PostList) =>
  title + (topic === 'all' ? '' : `: ${themeName(topic)}`) + (page > 1 ? `, page ${page}` : '')

export function readNext(posts: PostSummary[], current: PostSummary) {
  const others = posts.filter(({ slug }) => slug !== current.slug)
  const related = others.filter(({ theme }) => theme === current.theme)
  return [...new Set([...related, ...others])].slice(0, 3)
}
