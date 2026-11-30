import * as fs from 'node:fs'
import * as path from 'node:path'
import { describe, expect, it } from 'vitest'

describe('daily publication workflow', () => {
  const workflowPath = path.resolve(process.cwd(), '.github', 'workflows', 'daily-job-scan.yml')
  const deploymentPath = path.resolve(process.cwd(), '.github', 'workflows', 'deploy-frontend.yml')

  it('runs the daily scan at 07:30 IST and deploys the refreshed static feed', () => {
    const workflow = fs.readFileSync(workflowPath, 'utf-8')

    expect(workflow).toContain("cron: '0 2 * * *'")
    expect(workflow).toContain('workflow_dispatch:')
    expect(workflow).toContain('npm run scan')
    expect(workflow).toContain('npm run build')
    expect(workflow).toContain('cloudflare/wrangler-action@da0e0dfe58b7a431659754fdf3f186c529afbe65')
    expect(workflow).toContain('pages deploy dist --project-name jobradar --branch master')
  })

  it('does not exclude generated job feeds from normal frontend deployments', () => {
    const workflow = fs.readFileSync(deploymentPath, 'utf-8')

    expect(workflow).not.toContain("'public/data/**'")
    expect(workflow).not.toContain("contains(github.event.head_commit.message, '[skip ci]')")
  })

  it('limits automatic frontend deployments to application and build inputs', () => {
    const workflow = fs.readFileSync(deploymentPath, 'utf-8')

    expect(workflow).toContain("      - 'src/**'")
    expect(workflow).toContain("      - '!src/**/*.test.*'")
    expect(workflow).toContain("      - '!src/**/*.spec.*'")
    expect(workflow).toContain("      - '!src/data/canonicalCompanyInventory.json'")
    expect(workflow).toContain("      - 'public/favicon.svg'")
    expect(workflow).toContain("      - 'public/icons.svg'")
    expect(workflow).toContain("      - 'package-lock.json'")
    expect(workflow).toContain('  workflow_dispatch:')
  })
})
