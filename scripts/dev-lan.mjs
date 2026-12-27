// Starts the web app and the co-op API together and prints the LAN address for phones.
// No dependency: it just spawns the two existing dev scripts.
import { spawn } from 'node:child_process';
import { console } from 'node:console';
import { networkInterfaces } from 'node:os';
import process from 'node:process';
import { setTimeout } from 'node:timers';

const WEB_PORT = 5173;
const API_PORT = 3001;

/**
 * Finds the PC's private IPv4 addresses, which phones on the same Wi-Fi can reach.
 * @returns addresses such as 192.168.1.20
 */
function lanAddresses() {
  return Object.values(networkInterfaces())
    .flat()
    .filter((i) => i && i.family === 'IPv4' && !i.internal)
    .map((i) => i.address);
}

for (const script of ['dev', 'dev:api']) {
  const child = spawn('npm', ['run', script], { stdio: 'inherit', shell: true });
  child.on('exit', (code) => process.exit(code ?? 0));
}

const urls = lanAddresses().map((ip) => `  http://${ip}:${WEB_PORT}`);
setTimeout(() => {
  console.log(`\nPlay on the same Wi-Fi: open one of these on every phone (web ${WEB_PORT}, co-op server ${API_PORT}):`);
  console.log(urls.join('\n') || '  (no network found)');
  console.log('If a phone cannot connect, allow Node.js through the Windows firewall for private networks.\n');
}, 3_000);
