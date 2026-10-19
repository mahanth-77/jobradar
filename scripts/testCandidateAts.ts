import { validateCandidateSource } from '../src/services/registry/sourceRegistry';

async function testMissing() {
  const candidates = [
    { name: 'Atlassian', platform: 'lever' as const, token: 'atlassian' },
    { name: 'Postman', platform: 'greenhouse' as const, token: 'postman' },
    { name: 'BrowserStack', platform: 'greenhouse' as const, token: 'browserstack' },
    { name: 'Hasura', platform: 'greenhouse' as const, token: 'hasura' },
    { name: 'slice', platform: 'greenhouse' as const, token: 'slice' },
    { name: 'Ather Energy', platform: 'greenhouse' as const, token: 'atherenergy' },
    { name: 'Krutrim', platform: 'greenhouse' as const, token: 'krutrim' },
  ];

  for (const c of candidates) {
    const res = await validateCandidateSource(c.platform, c.token);
    console.log(`${c.name} (${c.platform}/${c.token}): valid=${res.isValid}, jobs=${res.jobCount}, err=${res.error || 'none'}`);
  }
}

testMissing();
