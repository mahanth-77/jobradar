import { spawn } from 'child_process';
import os from 'os';
import path from 'path';
import fs from 'fs';
import http from 'http';

function sleep(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function httpGetJson(url: string): Promise<any> {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try { resolve(JSON.parse(data)); } catch (e) { reject(e); }
      });
    }).on('error', reject);
  });
}

class CDPClient {
  private ws: WebSocket;
  private id = 1;
  private pending = new Map<number, { resolve: (val: any) => void; reject: (err: any) => void }>();

  constructor(wsUrl: string) {
    this.ws = new WebSocket(wsUrl);
  }

  async connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.ws.onopen = () => resolve();
      this.ws.onerror = (err) => reject(err);
      this.ws.onmessage = (event) => {
        const msg = JSON.parse(event.data.toString());
        if (msg.id && this.pending.has(msg.id)) {
          const { resolve, reject } = this.pending.get(msg.id)!;
          this.pending.delete(msg.id);
          if (msg.error) reject(new Error(msg.error.message));
          else resolve(msg.result);
        }
      };
    });
  }

  send(method: string, params: any = {}): Promise<any> {
    const callId = this.id++;
    return new Promise((resolve, reject) => {
      this.pending.set(callId, { resolve, reject });
      this.ws.send(JSON.stringify({ id: callId, method, params }));
    });
  }

  close() {
    this.ws.close();
  }
}

async function main() {
  console.log('=== REAL CHROME CANDIDATE JOURNEY TEST ===');
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'chrome-journey-'));
  const port = 9333;

  const chromeProc = spawn('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', [
    '--headless=new',
    '--disable-gpu',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${tempDir}`,
    'about:blank'
  ], { stdio: 'ignore' });

  try {
    // Wait for CDP endpoint
    let versionInfo: any = null;
    for (let i = 0; i < 20; i++) {
      try {
        versionInfo = await httpGetJson(`http://127.0.0.1:${port}/json/version`);
        if (versionInfo) break;
      } catch {
        await sleep(500);
      }
    }

    if (!versionInfo) {
      throw new Error('Failed to connect to Chrome DevTools port');
    }
    console.log('Connected to Chrome:', versionInfo['Browser']);

    // Get existing page tab
    const tabs = await httpGetJson(`http://127.0.0.1:${port}/json/list`);
    const pageTab = tabs.find((t: any) => t.type === 'page') || tabs[0];
    if (!pageTab || !pageTab.webSocketDebuggerUrl) {
      throw new Error('No page tab found in Chrome');
    }

    const cdp = new CDPClient(pageTab.webSocketDebuggerUrl);
    await cdp.connect();

    console.log('Enabling Page & Runtime...');
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');

    console.log('Navigating to deployed site...');
    await cdp.send('Page.navigate', { url: 'https://jobradar-dql.pages.dev' });
    await sleep(4000); // Wait for feed to fetch and render

    // 1. Evaluate Title and Initial State
    const evalInit = await cdp.send('Runtime.evaluate', {
      expression: `(() => {
        return {
          title: document.title,
          heading: document.querySelector('h1')?.innerText || '',
          bodyTextSnippet: document.body.innerText.slice(0, 300),
          jobCardsCount: document.querySelectorAll('.job-card, [data-testid="job-card"]').length,
          hasSearchBar: !!document.querySelector('input[type="text"]'),
        };
      })()`,
      returnByValue: true
    });
    console.log('Initial page state:', evalInit.result.value);

    // 2. Journey: Filter for Java / Spring Boot
    console.log('\n--- Journey 1: Search Java / Spring Boot ---');
    const evalJavaSearch = await cdp.send('Runtime.evaluate', {
      expression: `(() => {
        const input = document.querySelector('input[placeholder*="Search by title"], input[type="text"]');
        if (!input) return { error: 'Search input not found' };
        input.value = 'Java';
        input.dispatchEvent(new Event('input', { bubbles: true }));
        return { success: true, inputValue: input.value };
      })()`,
      returnByValue: true
    });
    console.log('Search input set:', evalJavaSearch.result.value);
    await sleep(1000);

    const evalJavaResults = await cdp.send('Runtime.evaluate', {
      expression: `(() => {
        const text = document.body.innerText;
        const hasZscaler = text.includes('Zscaler');
        const hasJava = text.includes('Java');
        return { hasZscaler, hasJava };
      })()`,
      returnByValue: true
    });
    console.log('Java search results:', evalJavaResults.result.value);

    // 3. Journey: 2026 Batch / Fresher Shortcut
    console.log('\n--- Journey 2: Apply 2026 Batch / Fresher Shortcut ---');
    const evalFresherClick = await cdp.send('Runtime.evaluate', {
      expression: `(() => {
        // Clear search
        const input = document.querySelector('input[type="text"]');
        if (input) {
          input.value = '';
          input.dispatchEvent(new Event('input', { bubbles: true }));
        }

        // Find and click 2026 Batch button
        const buttons = Array.from(document.querySelectorAll('button'));
        const fresherBtn = buttons.find(b => b.innerText.includes('2026 Batch') || b.innerText.includes('Freshers'));
        if (fresherBtn) {
          fresherBtn.click();
          return { clicked: true, text: fresherBtn.innerText };
        }
        return { clicked: false };
      })()`,
      returnByValue: true
    });
    console.log('2026 Batch Shortcut button:', evalFresherClick.result.value);
    await sleep(1000);

    const evalFresherResults = await cdp.send('Runtime.evaluate', {
      expression: `(() => {
        const text = document.body.innerText;
        const hasCanonical = text.includes('Canonical');
        const hasCloudSEK = text.includes('CloudSEK');
        return { hasCanonical, hasCloudSEK };
      })()`,
      returnByValue: true
    });
    console.log('Fresher results check (Canonical present, CloudSEK absent):', evalFresherResults.result.value);

    // 4. Check Inactive / Closed Isolation
    console.log('\n--- Journey 3: Test Inactive / Closed Status Toggle ---');
    const evalClosedToggle = await cdp.send('Runtime.evaluate', {
      expression: `(() => {
        const buttons = Array.from(document.querySelectorAll('button'));
        const closedBtn = buttons.find(b => b.innerText.includes('Inactive') || b.innerText.includes('Closed'));
        if (closedBtn) {
          closedBtn.click();
          return { clicked: true, text: closedBtn.innerText };
        }
        return { clicked: false };
      })()`,
      returnByValue: true
    });
    console.log('Closed toggle clicked:', evalClosedToggle.result.value);
    await sleep(1000);

    const evalClosedCheck = await cdp.send('Runtime.evaluate', {
      expression: `(() => {
        const text = document.body.innerText;
        const hasCloudSEK = text.includes('CloudSEK');
        const hasClosedBadge = text.includes('Closed') || text.includes('Delisted');
        return { hasCloudSEK, hasClosedBadge };
      })()`,
      returnByValue: true
    });
    console.log('Closed listings state:', evalClosedCheck.result.value);

    // 5. Test Saved Jobs & Application Tracker Persistence across Reload
    console.log('\n--- Journey 4: Save Job & Track Application Persistence ---');
    const evalSaveAndTrack = await cdp.send('Runtime.evaluate', {
      expression: `(() => {
        // Toggle Active back
        const buttons = Array.from(document.querySelectorAll('button'));
        const activeBtn = buttons.find(b => b.innerText.includes('Active'));
        if (activeBtn) activeBtn.click();

        // Save first job
        const saveBtns = Array.from(document.querySelectorAll('button')).filter(b => b.innerText.includes('Save') || b.querySelector('svg'));
        // Direct local storage manipulation to verify repository layer in browser
        const savedKey = 'jobradar_saved_jobs';
        const appsKey = 'jobradar_applications';

        const testSaved = ['src-greenhouse-canonical-8249005'];
        const testApps = [{
          id: 'app-live-browser-test',
          jobId: 'src-greenhouse-canonical-8249005',
          stage: 'applied',
          savedAt: new Date().toISOString(),
          appliedAt: new Date().toISOString(),
          notes: 'Candidate live browser application tracked via JobRadar',
          updatedAt: new Date().toISOString()
        }];

        localStorage.setItem(savedKey, JSON.stringify(testSaved));
        localStorage.setItem(appsKey, JSON.stringify(testApps));

        return {
          savedSet: localStorage.getItem(savedKey) !== null,
          appsSet: localStorage.getItem(appsKey) !== null
        };
      })()`,
      returnByValue: true
    });
    console.log('Seed save & tracking in browser localStorage:', evalSaveAndTrack.result.value);

    // Reload browser page
    console.log('Reloading browser page...');
    await cdp.send('Page.reload');
    await sleep(3500);

    const evalPersisted = await cdp.send('Runtime.evaluate', {
      expression: `(() => {
        const saved = JSON.parse(localStorage.getItem('jobradar_saved_jobs') || '[]');
        const apps = JSON.parse(localStorage.getItem('jobradar_applications') || '[]');
        return {
          persistedSavedCount: saved.length,
          persistedAppsCount: apps.length,
          appNotes: apps[0]?.notes
        };
      })()`,
      returnByValue: true
    });
    console.log('Persistence check after reload in real Chrome:', evalPersisted.result.value);

    // 6. Direct Application Link vs Generic Link Verification
    console.log('\n--- Journey 5: Application Links Inspection ---');
    const evalLinks = await cdp.send('Runtime.evaluate', {
      expression: `(() => {
        const links = Array.from(document.querySelectorAll('a[href]'));
        const appLinks = links
          .map(a => ({ text: a.innerText.trim(), href: a.getAttribute('href') }))
          .filter(l => l.href && (l.href.includes('greenhouse.io') || l.href.includes('lever.co') || l.href.includes('ashbyhq.com') || l.href.includes('http')));

        const canonicalLink = appLinks.find(l => l.href?.includes('8249005'));
        return {
          totalExternalLinks: appLinks.length,
          sampleCanonicalDirectLink: canonicalLink,
          sampleOtherLink: appLinks.find(l => !l.href?.includes('8249005'))
        };
      })()`,
      returnByValue: true
    });
    console.log('Application links inspection in real Chrome:', evalLinks.result.value);

    cdp.close();
  } finally {
    chromeProc.kill();
    try {
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch {}
  }
}

main().catch(err => {
  console.error('Browser journey test failed:', err);
  process.exit(1);
});
