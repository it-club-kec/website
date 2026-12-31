/** These change for each person. */
export const blanks = { name: '{person_name}', number: '{certificate_id}' }

export const fillWords = (words: string, person: { name: string; number: string }) =>
  words.replaceAll(blanks.name, () => person.name).replaceAll(blanks.number, () => person.number)

export const usualSubject = (title: string) => {
  const subject = `Your certificate for ${title}`
  return subject.length <= 120 ? subject : 'Your certificate is ready'
}
export const usualMessage =
  'Your certificate is attached. Show it to the people who cheered for you, and keep the file, because we delete our copy after one year.'
