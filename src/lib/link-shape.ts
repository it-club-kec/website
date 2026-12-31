/**
 * Only our own pages, normal websites and email. This stops `javascript:` and `//other.site`.
 * It stands alone because cards need it in the browser, and Zod is too heavy to come along.
 */
export const linkShape = /^(https:\/\/[^\s\\]+|mailto:[^\s\\]+|\/(?![/\\])[^\s\\]*)$/
