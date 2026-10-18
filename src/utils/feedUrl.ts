/**
 * Resolves feed asset URLs dynamically based on Vite's configured base path.
 * Ensures data feeds load correctly on localhost, root domains, and subdirectory deployments (e.g. GitHub Pages).
 */
export function getFeedUrl(filename: string): string {
  const base = (typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL)
    ? import.meta.env.BASE_URL
    : '/'
  const cleanBase = base.endsWith('/') ? base : `${base}/`
  return `${cleanBase}data/${filename}`
}
