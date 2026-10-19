import * as fs from 'fs'

const inventoryPath = 'src/data/canonicalCompanyInventory.json'
const inventory = JSON.parse(fs.readFileSync(inventoryPath, 'utf8'))

const updates = [
  { id: 'comp-servicenow', ats: 'smartrecruiters', board: 'servicenow' },
  { id: 'comp-western-digital', ats: 'smartrecruiters', board: 'westerndigital' },
  { id: 'comp-freshworks', ats: 'smartrecruiters', board: 'freshworks' },
  { id: 'comp-swiggy', ats: 'smartrecruiters', board: 'swiggy' },
  { id: 'comp-ixigo', ats: 'smartrecruiters', board: 'ixigo' },
  { id: 'comp-toyota-connected', ats: 'greenhouse', board: 'toyotaconnected' },
  { id: 'comp-lendingkart', ats: 'smartrecruiters', board: 'lendingkart' },
  { id: 'comp-endava', ats: 'smartrecruiters', board: 'endava' }
]

let updatedCount = 0
for (const u of updates) {
  const item = inventory.find((c: any) => c.id === u.id)
  if (item) {
    item.integrationStatus = 'LIVE_API'
    item.scanningStatus = 'Automated scanning enabled'
    item.atsProvider = u.ats
    item.boardIdentifier = u.board
    updatedCount++
    console.log(`Updated ${item.canonicalName} (${item.id}) -> LIVE_API & Automated scanning enabled (${u.ats}: ${u.board})`)
  } else {
    console.error(`Company not found: ${u.id}`)
  }
}

fs.writeFileSync(inventoryPath, JSON.stringify(inventory, null, 2), 'utf8')
console.log(`Successfully updated ${updatedCount} canonical inventory records.`)

const liveApiCount = inventory.filter((c: any) => c.integrationStatus === 'LIVE_API').length
const careersLinkCount = inventory.filter((c: any) => c.integrationStatus === 'CAREERS_LINK_ONLY').length
console.log(`Inventory summary: ${inventory.length} total companies | ${liveApiCount} LIVE_API | ${careersLinkCount} CAREERS_LINK_ONLY`)
