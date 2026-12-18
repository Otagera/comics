import { test } from 'node:test'
import assert from 'node:assert/strict'
import { isMalformedPath, rejectMalformedPaths } from '../src/server/badPath.ts'

const base = 'http://comics.test'

test('a path with broken percent-encoding gets 400, and the app never sees it', async () => {
  let reached = 0
  const fetch = rejectMalformedPaths(() => {
    reached++
    return new Response('ok')
  })
  for (const path of ['/%E0%A4%A', '/%', '/covers/%ZZ.jpg', '/series/%C0%AF']) {
    const res = await fetch(new Request(base + path))
    assert.equal(res.status, 400, path)
    assert.match(await res.text(), /malformed percent-encoding/)
  }
  assert.equal(reached, 0)
})

test('good paths, escaped or not, go through untouched', async () => {
  const seen: string[] = []
  const fetch = rejectMalformedPaths((req) => {
    seen.push(new URL(req.url).pathname)
    return new Response('ok')
  })
  const paths = ['/', '/series/Saga', '/series/Saga%20Vol%201', '/a%25b', '/%E0%A4%A4', '/search?q=%E0%A4%A']
  for (const path of paths) assert.equal((await fetch(new Request(base + path))).status, 200, path)
  assert.equal(seen.length, paths.length)
})

test('isMalformedPath agrees with what h3 would throw on', () => {
  // h3 runs decodeURI on the path, after doubling %25 so it stays escaped.
  const h3Throws = (path: string) => {
    try {
      decodeURI(path.replace(/%25/g, '%2525'))
      return false
    } catch {
      return true
    }
  }
  for (const path of ['/%E0%A4%A', '/%E0%A4%A4', '/%25E0', '/%', '/ok', '/%FF']) {
    assert.equal(isMalformedPath(base + path), h3Throws(new URL(base + path).pathname), path)
  }
})
