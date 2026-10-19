import fs from 'fs';

const content = fs.readFileSync('src/services/registry/sourceRegistry.ts', 'utf8');
const lines = content.split('\n');

const idLineMap = new Map<string, number[]>();

lines.forEach((line, idx) => {
  const match = line.match(/id:\s*'([^']+)'/);
  if (match) {
    const id = match[1];
    if (!idLineMap.has(id)) {
      idLineMap.set(id, []);
    }
    idLineMap.get(id)!.push(idx + 1);
  }
});

for (const [id, lineNums] of idLineMap.entries()) {
  if (lineNums.length > 1) {
    console.log(`Duplicate ID "${id}" at lines: ${lineNums.join(', ')}`);
  }
}
