// Opens the check-in page of an event without internet. It only looks after that one page, and it
// always asks the internet first. The page itself fills and empties the store.
const patience = 5000

addEventListener('install', () => skipWaiting())
addEventListener('activate', (event) => event.waitUntil(clients.claim()))
addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return
  event.respondWith(answer(request))
})

async function answer(request) {
  const kept = await caches.match(request.url, { ignoreVary: true })
  if (!kept) return fetch(request)
  // Files under this path never change, their name does.
  if (new URL(request.url).pathname.startsWith('/_next/static/')) return kept
  const fresh = fetch(request)
  fresh.catch(() => {})
  const late = new Promise((resolve) => setTimeout(resolve, patience, kept))
  return Promise.race([fresh, late]).catch(() => kept)
}
