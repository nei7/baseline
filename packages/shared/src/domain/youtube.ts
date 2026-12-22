/** Links to films on YouTube, the one site a person can point to. The app only links there: nothing of it is shown inside. */

const HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtube-nocookie.com', 'www.youtube-nocookie.com'])

/** "90", "90s" or "1h2m3s" in seconds; null when it is none of these. */
function secondsOf(time: string | null): number | null {
  const [, hours, minutes, seconds] = /^(?:(\d{1,2})h)?(?:(\d{1,3})m)?(?:(\d{1,6})s?)?$/.exec(time ?? '') ?? []
  return Number(hours ?? 0) * 3600 + Number(minutes ?? 0) * 60 + Number(seconds ?? 0) || null
}

/**
 * The address of a film in the one form it is kept in, or null when this is no link to a film.
 * Takes what people paste: from the address bar, from the "share" button, of a Short. Of the rest
 * of the link only the moment it starts at stays: the other parts say who shared it.
 */
export function youtubeLink(text: string): string | null {
  const typed = text.trim()
  let url: URL
  try {
    url = new URL(/^https?:\/\//i.test(typed) ? typed : `https://${typed}`)
  } catch {
    return null
  }
  const [first, second] = url.pathname.split('/').filter(Boolean)
  const id = url.hostname === 'youtu.be' ? first : !HOSTS.has(url.hostname) ? undefined : first === 'watch' ? url.searchParams.get('v') : ['shorts', 'embed', 'live', 'v'].includes(first ?? '') ? second : undefined
  if (!id || !/^[\w-]{11}$/.test(id)) return null
  const start = secondsOf(url.searchParams.get('t') ?? url.searchParams.get('start'))
  return `https://www.youtube.com/watch?v=${id}${start === null ? '' : `&t=${start}s`}`
}
