/**
 * Answer 400 to a request whose path has broken percent-encoding, such as
 * /%E0%A4%A, instead of letting it crash.
 *
 * h3 decodes the path with decodeURI while it builds the request's event,
 * before any middleware or route runs and outside its own try/catch. A bad
 * escape there throws URIError as an uncaughtException: the client gets no
 * answer at all and Chatterbox gets an "error". Scanners send such paths
 * all the time; it is their mistake, so it is a 400 and nothing is logged.
 *
 * The check mirrors h3's decodePathname (it keeps %25 as is), so whatever
 * passes here cannot throw there.
 */

type Fetch = (req: Request) => Response | Promise<Response>

export function isMalformedPath(url: string): boolean {
  // Cheap pre-check: almost every path has no escapes at all.
  if (!url.includes('%')) return false
  let pathname: string
  try {
    pathname = new URL(url).pathname
  } catch {
    return true
  }
  if (!pathname.includes('%')) return false
  try {
    decodeURI(pathname.replace(/%25/g, '%2525'))
    return false
  } catch {
    return true
  }
}

export function rejectMalformedPaths(fetch: Fetch): Fetch {
  return (req) =>
    isMalformedPath(req.url)
      ? new Response('Bad request: malformed percent-encoding in the path.\n', {
          status: 400,
          headers: { 'content-type': 'text/plain; charset=utf-8' },
        })
      : fetch(req)
}
