import { execSync } from 'node:child_process';

// react-scripts depends on websocket-driver through the development server.
// Every published version is in the advisory range, and replacing react-scripts is a separate upgrade.
const KNOWN = new Set(['websocket-driver']);

let raw = '';
try {
  raw = execSync('npm audit --omit=dev --json', { encoding: 'utf8' });
} catch (error) {
  raw = error.stdout?.toString() || '';
}
const report = JSON.parse(raw);
const fresh = Object.entries(report.vulnerabilities || {})
  .filter(([name, meta]) => meta.severity === 'critical' && !KNOWN.has(name))
  .map(([name]) => name);

if (fresh.length) {
  console.error(`Critical advisories that are not on the known list: ${fresh.join(', ')}`);
  process.exit(1);
}
console.log('No new critical production advisories.');
