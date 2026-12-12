import { parse, type DefaultTreeAdapterTypes as Dom } from 'parse5'
import { safeUrl } from '../careerRecon/transport'

export interface IndexDefinition {
  rootId: string
  rowClass: string
  titleClass: string
  locationClass: string
  experienceClass: string
  applicationClass: string
  applicationHost: string
  applicationPath: RegExp
  finalCareerHost: string
}

export interface IndexJob {
  id: string
  title: string
  location: string
  experience: string
  url: string
}

export function elements(root: Dom.Node) {
  const pending = [root]
  const result: Dom.Element[] = []
  while (pending.length) {
    const node = pending.pop()!
    if ('attrs' in node) result.push(node)
    if ('childNodes' in node) for (let i = node.childNodes.length - 1; i >= 0; i--) pending.push(node.childNodes[i])
  }
  return result
}

export const attr = (node: Dom.Element, name: string) => node.attrs.find(attribute => attribute.name === name)?.value
const hasClass = (node: Dom.Element, value: string) => attr(node, 'class')?.split(/\s+/).includes(value)

export function nodeText(root?: Dom.Element, preserveWhitespace = false) {
  if (!root) return ''
  const nodes: Dom.Node[] = [root]
  const parts: string[] = []
  while (nodes.length) {
    const node = nodes.pop()!
    if ('value' in node) parts.push(node.value)
    if ('childNodes' in node) for (let i = node.childNodes.length - 1; i >= 0; i--) nodes.push(node.childNodes[i])
  }
  return preserveWhitespace ? parts.join('') : parts.join(' ').replace(/\s+/g, ' ').trim()
}

export function parseHtmlIndex(body: string, career: URL, definition: IndexDefinition) {
  const roots = elements(parse(body, { scriptingEnabled: false })).filter(node => attr(node, 'id') === definition.rootId)
  if (roots.length !== 1 || career.hostname !== definition.finalCareerHost) return { jobs: [], rows: 0 }
  const rows = elements(roots[0]).filter(node => hasClass(node, definition.rowClass))
  const records = new Map<string, IndexJob>()
  const conflicts = new Set<string>()
  for (const row of rows) {
    const fields = elements(row)
    const title = nodeText(fields.find(node => hasClass(node, definition.titleClass)))
    const location = nodeText(fields.find(node => hasClass(node, definition.locationClass)))
    const experience = nodeText(fields.find(node => hasClass(node, definition.experienceClass)))
    const application = fields.find(node => hasClass(node, definition.applicationClass))
    if (!title || title.length > 300 || !/[\p{L}]/u.test(title) || !application) continue
    const anchors = elements(application).filter(node => node.tagName === 'a' && !!attr(node, 'href'))
    if (anchors.length !== 1) continue
    try {
      const url = safeUrl(attr(anchors[0], 'href')!, career)
      const id = definition.applicationPath.exec(url.pathname)?.[1]
      if (url.hostname !== definition.applicationHost || !id || conflicts.has(id)) continue
      url.search = ''
      url.pathname = url.pathname.replace(/\/$/, '')
      const prior = records.get(id)
      if (prior && (prior.title !== title || prior.location !== location || prior.experience !== experience)) {
        records.delete(id)
        conflicts.add(id)
      } else if (!prior) {
        records.set(id, { id, title, location: location.slice(0, 120), experience: experience.slice(0, 100), url: url.href })
      }
    } catch { /* A malformed link cannot become a posting. */ }
  }
  return { jobs: [...records.values()], rows: rows.length }
}
