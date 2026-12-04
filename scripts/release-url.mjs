import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { BlockList, isIP } from 'node:net';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const start = '<!-- public-release:start -->';
const end = '<!-- public-release:end -->';
const usage = 'Usage: node scripts/release-url.mjs <public URL>\nRun from the repository root after deployment. Commit the updated README.md and generated public/release-qr-*.svg.';

const privateAddresses = new BlockList();
for (const [prefix, bits] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8],
  ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.168.0.0', 16], ['224.0.0.0', 3],
]) privateAddresses.addSubnet(prefix, bits, 'ipv4');
for (const [prefix, bits] of [
  ['::', 127], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8],
]) privateAddresses.addSubnet(prefix, bits, 'ipv6');

export function httpUrl(input) {
  const url = new URL(input);
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) {
    throw new Error('Use an HTTP or HTTPS URL without embedded credentials.');
  }
  return url;
}

export function publicUrl(input) {
  const url = httpUrl(input);
  const host = url.hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '');
  const family = isIP(host);
  if (family && privateAddresses.check(host, family === 4 ? 'ipv4' : 'ipv6')) {
    throw new Error('Choose a public IP address for your deployed app.');
  }
  if (!family && (!host.includes('.') || /\.(localhost|local|internal|lan|test|invalid)$/.test(host))) {
    throw new Error('Choose the public domain or public IP address of your deployed app.');
  }
  return url.href;
}

export function replaceReleaseBlock(readme, url, asset) {
  const a = readme.indexOf(start);
  const b = readme.indexOf(end);
  if (a === -1 || b < a + start.length || readme.lastIndexOf(start) !== a || readme.lastIndexOf(end) !== b) {
    throw new Error('README.md must have exactly one matching pair of public-release markers.');
  }
  const eol = readme.includes('\r\n') ? '\r\n' : '\n';
  const block = [start, '', `<${url}>`, '', `![Scan to open QalaTwin](${asset})`, '', end].join(eol);
  return readme.slice(0, a) + block + readme.slice(b + end.length);
}

async function qrSvg(url) {
  const { default: QRCode } = await import('qrcode-terminal/vendor/QRCode/index.js');
  const { default: correction } = await import('qrcode-terminal/vendor/QRCode/QRErrorCorrectLevel.js');
  const qr = new QRCode(-1, correction.M);
  qr.addData(url);
  qr.make();
  const count = qr.getModuleCount();
  const cells = [];
  for (let row = 0; row < count; row++) {
    for (let col = 0; col < count; col++) {
      if (qr.isDark(row, col)) cells.push(`M${col + 4} ${row + 4}h1v1h-1z`);
    }
  }
  const size = count + 8; // Four clear modules on each edge for phone cameras.
  return `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="white"/><path d="${cells.join('')}" fill="black"/></svg>\n`;
}

async function writeAtomic(file, content) {
  const temporary = `${file}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporary, content, { flag: 'wx' });
    await rename(temporary, file);
  } finally {
    await rm(temporary, { force: true });
  }
}

export async function writeQrSvg(url, destination) {
  const svg = await qrSvg(url);
  await mkdir(dirname(destination), { recursive: true });
  await writeAtomic(destination, svg);
}

export async function publishRelease(input, root = process.cwd()) {
  const url = publicUrl(input);
  const digest = createHash('sha256').update(url).digest('hex').slice(0, 16);
  const asset = `public/release-qr-${digest}.svg`;
  const readmePath = join(root, 'README.md');
  const original = await readFile(readmePath, 'utf8');
  const updated = replaceReleaseBlock(original, url, asset);
  // The README can only point to an asset that already exists, including on a retry.
  await writeQrSvg(url, join(root, asset));
  if (original !== updated) await writeAtomic(readmePath, updated);
  return asset;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  if (args.length === 1 && args[0] === '--help') {
    console.log(usage);
  } else if (args.length !== 1) {
    console.error(usage);
    process.exitCode = 2;
  } else {
    try {
      const asset = await publishRelease(args[0]);
      console.log(`Updated README.md and ${asset}`);
    } catch (error) {
      console.error(error instanceof Error ? error.message : String(error));
      process.exitCode = 1;
    }
  }
}
