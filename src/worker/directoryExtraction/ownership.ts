import type { VerificationTarget } from '../atsVerification/verify'
import type { Board } from '../atsVerification/adapters'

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

export function ownsBoard(target: VerificationTarget, career: URL, board: Board): boolean {
  return !!reviewedBoard(target, career) && approvedBoards.get(target.id)?.endpoint === board.endpoint.href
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
  return { names: career.origin === start.origin ? [target.name] : [], tiedApplication: false, index: undefined }
}
