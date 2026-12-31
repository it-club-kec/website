import { z } from 'zod'

/** People paste the address from the browser or from "Clone". Gives owner/name. */
export const repositoryLink = z
  .string('Paste the link.')
  .trim()
  .max(300, 'This is too long.')
  .transform((text) => {
    const path = text
      .replace(/^(https?:\/\/)?(www\.)?github\.com\//i, '')
      .replace(/^git@github\.com:/i, '')
      .replace(/[?#].*$/, '')
    const [owner = '', name = ''] = path.split('/')
    return `${owner}/${name.replace(/\.git$/, '')}`
  })
  .pipe(
    z
      .string()
      .max(140, 'This is too long.')
      .regex(
        /^[A-Za-z0-9-]+\/(?!\.{1,2}$)[A-Za-z0-9._-]+$/,
        'Use the link of the repository, like https://github.com/team/project.',
      ),
  )
