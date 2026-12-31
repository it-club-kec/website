import { expect, test } from 'vitest'
import { insidePhoto, squareOf, wholePhoto } from './new-photo'

const tall = { width: 600, height: 1000 }

test('starts with the largest square in the middle', () => {
  expect(squareOf(tall, wholePhoto)).toEqual({ side: 600, left: 0, top: 200 })
  expect(squareOf(tall, { ...wholePhoto, zoom: 2 })).toEqual({ side: 300, left: 150, top: 350 })
})

test('never leaves the photo, and the next move starts at once', () => {
  const far = insidePhoto(tall, { x: 5, y: -5, zoom: 2 })
  expect(far).toEqual({ x: 0.75, y: 0.15, zoom: 2 })
  expect(squareOf(tall, far)).toEqual({ side: 300, left: 300, top: 0 })
  expect(insidePhoto(tall, { ...far, zoom: 1 })).toEqual({ x: 0.5, y: 0.3, zoom: 1 })
})
