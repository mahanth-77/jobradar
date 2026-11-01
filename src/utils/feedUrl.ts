/**
 * Resolves feed asset URLs dynamically based on Vite's configured base path.
 * Ensures data feeds load correctly on localhost, root domains, and subdirectory deployments (e.g. GitHub Pages).
 */
export function getFeedUrl(filename: string): string {
  const remoteFeedBaseUrl = typeof import.meta !== 'undefined'
    ? import.meta.env?.VITE_REMOTE_FEED_BASE_URL
    : undefined

  // Development keeps using the local public directory. Production Pages
  // deployments load the daily committed catalog from GitHub because Pages
  // has a 25 MiB per-file limit and the catalog can exceed it.
  if (remoteFeedBaseUrl && !import.meta.env?.DEV) {
    return `${remoteFeedBaseUrl.replace(/\/$/, '')}/${filename}`
  }

  const base = (typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL)
    ? import.meta.env.BASE_URL
    : '/'
  const cleanBase = base.endsWith('/') ? base : `${base}/`
  return `${cleanBase}data/${filename}`
}
