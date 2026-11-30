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
    expect(workflow).toContain('cloudflare/wrangler-action@9681c2997648301493e78cacbfb790a9f19c833f')
    expect(workflow).toContain('pages deploy dist --project-name jobradar --branch master')
  })

  it('does not exclude generated job feeds from normal frontend deployments', () => {
    const workflow = fs.readFileSync(deploymentPath, 'utf-8')

    expect(workflow).not.toContain("'public/data/**'")
    expect(workflow).not.toContain("contains(github.event.head_commit.message, '[skip ci]')")
  })
})
