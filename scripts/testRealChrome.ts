import { execFile } from 'child_process';
import os from 'os';
import path from 'path';
import fs from 'fs';

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'chrome-test-'));

const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const args = [
  '--headless=new',
  '--disable-gpu',
  `--user-data-dir=${tempDir}`,
  '--dump-dom',
  'https://jobradar-dql.pages.dev'
];

console.log('Launching Chrome with temp profile...');
execFile(chromePath, args, { maxBuffer: 10 * 1024 * 1024, timeout: 30000 }, (err, stdout, stderr) => {
  if (err) {
    console.error('Chrome execution failed:', err);
    console.error('stderr:', stderr);
  } else {
    console.log('Chrome successfully launched!');
    console.log('DOM length received:', stdout.length);
    console.log('DOM preview (first 500 chars):\n', stdout.slice(0, 500));
    console.log('Contains JobRadar title in DOM?', stdout.includes('JobRadar'));
    console.log('Contains root element?', stdout.includes('id="root"'));
  }
  // cleanup
  try {
    fs.rmSync(tempDir, { recursive: true, force: true });
  } catch {}
});
