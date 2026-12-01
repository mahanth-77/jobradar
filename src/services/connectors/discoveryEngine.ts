import { DiscoveryEngine } from './discoveryEngineCore'

export { DiscoveryEngine }
export type { CompanyScanResult, DiscoverySyncReport } from './discoveryEngineCore'

export const discoveryEngine = new DiscoveryEngine()
