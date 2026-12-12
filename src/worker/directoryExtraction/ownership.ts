import { parse } from 'parse5'
import { EMPLOYER_SOURCE_REGISTRY } from '../../services/registry/sourceRegistry'
import type { BoardEvidence, VerificationTarget } from '../atsVerification/verify'
import { boardFromUrl, type Board } from '../atsVerification/adapters'
import type { Page } from '../careerRecon/transport'
import { elements, nodeText } from './htmlIndex'

interface BoardBinding {
  careerOrigin: string
  page: string
  endpoint: string
}

const approvedBoards = new Map<string, BoardBinding>([
  // The employer's "View open roles" link identifies this exact board.
  ['comp-fi', { careerOrigin: 'https://fi.money', page: 'https://jobs.lever.co/epifi',
    endpoint: 'https://api.lever.co/v0/postings/epifi' }],
])

export function reviewedBoard(target: VerificationTarget, career: URL): URL | undefined {
  const reviewed = approvedBoards.get(target.id)
  if (reviewed && new URL(target.url).origin === reviewed.careerOrigin && career.origin === reviewed.careerOrigin) {
    return new URL(reviewed.page)
  }
}

export function boardKey(board: Board) {
  return board.provider.name + ':' + board.token.toLowerCase()
}

const registeredBoards = new Set(EMPLOYER_SOURCE_REGISTRY.map(source =>
  source.platform + ':' + source.boardToken.toLowerCase()))

export function firstParty(target: VerificationTarget, url: URL) {
  return [target.careersVerified === false ? undefined : target.url, target.officialWebsite].some(value => {
    if (!value) return false
    try { return new URL(value).origin === url.origin } catch { return false }
  })
}

function boardHome(url: URL, board: Board) {
  return !url.search && !url.hash && !url.hostname.startsWith('api.') &&
    url.pathname.replace(/\/$/, '') === '/' + board.token &&
    boardFromUrl(url)?.endpoint.href === board.endpoint.href
}

function employerName(value: string) {
  return value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase()
}

function confirmsEmployer(page: Page, names: string[]) {
  if (page.status !== 200 || page.contentType !== 'text/html' || page.truncated) return false
  const expected = new Set(names.map(employerName).filter(Boolean))
  const nodes = elements(parse(page.body, { scriptingEnabled: false }))
  const headings = nodes.filter(node => node.tagName === 'h1')
  const titles = nodes.filter(node => node.tagName === 'title')
  const brandedTitles = titles.map(node => nodeText(node)).map(title =>
    /^(?:careers|jobs|open positions) at (.+)$/i.exec(title)?.[1] ??
    /^(.+?) (?:[|–-]) (?:careers|jobs|current openings|lever)$/i.exec(title)?.[1] ?? title)
  const brands = [...headings.map(node => nodeText(node)), ...brandedTitles]
    .map(employerName).filter(name => name && !/^(?:careers|jobs|open positions|current openings|job openings)$/.test(name))
  return brands.length > 0 && brands.every(name => expected.has(name))
}

export async function ownsBoard(target: VerificationTarget, career: URL, board: Board, evidence: BoardEvidence,
  read: (url: URL) => Promise<Page>) {
  if (registeredBoards.has(boardKey(board))) return false
  if (reviewedBoard(target, career) && approvedBoards.get(target.id)?.endpoint === board.endpoint.href) return true
  // A canonical URL or its validated redirect can point directly at the board home.
  const names = [target.name, ...(target.aliases ?? [])]
  if (evidence.redirectSources.some(url => !firstParty(target, url))) return false
  if (boardHome(career, board)) {
    return (firstParty(target, career) || evidence.redirectSources.length > 0) && confirmsEmployer(evidence.finalPage, names)
  }
  if (!firstParty(target, career)) return false
  const homes = evidence.links.filter(link => boardHome(link, board))
  if (!homes.length) return false
  try { return confirmsEmployer(await read(homes[0]), names) } catch { return false }
}

const structuredSites = new Map([
  ['comp-tietoevry', { startOrigin: 'https://www.tietoevry.com', careerOrigin: 'https://careers.tieto.com',
    indexPath: '/jobs', names: ['Tieto', 'Tietoevry'], application: 'vacancy_workflow' as const }],
])

export function structuredEntry(target: VerificationTarget) {
  const reviewed = structuredSites.get(target.id)
  if (reviewed && new URL(target.url).origin === reviewed.startOrigin) {
    return new URL(reviewed.indexPath, reviewed.careerOrigin)
  }
}

export function structuredOwnership(target: VerificationTarget, career: URL) {
  const start = new URL(target.url)
  const reviewed = structuredSites.get(target.id)
  if (reviewed && start.origin === reviewed.startOrigin && career.origin === reviewed.careerOrigin) {
    return { names: [target.name, ...reviewed.names], tiedApplication: reviewed.application === 'vacancy_workflow',
      index: new URL(reviewed.indexPath, career) }
  }
  return { names: firstParty(target, career) ? [target.name, ...(target.aliases ?? [])] : [], tiedApplication: false, index: undefined }
}
