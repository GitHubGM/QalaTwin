import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const { publicUrl, publishRelease, replaceReleaseBlock } = await import(
  new URL('../scripts/release-url.mjs', import.meta.url).href
);
const markers = '<!-- public-release:start -->\r\nPending\r\n<!-- public-release:end -->';

test('release rejects obvious local addresses and accepts public hostnames offline', () => {
  for (const url of [
    'http://localhost', 'http://demo.local', 'https://10.0.0.1', 'http://127.1',
    'https://100.64.8.2', 'http://169.254.1.1', 'http://[::1]', 'http://[::ffff:127.0.0.1]',
    'http://[fd12::3]', 'ftp://8.8.8.8', 'http://user:password@8.8.8.8',
  ]) assert.throws(() => publicUrl(url), url);
  assert.equal(publicUrl('https://maps.qala.kz/app'), 'https://maps.qala.kz/app');
});

test('release replaces only matching README markers and preserves line endings', () => {
  const original = 'Intro\r\n' + markers + '\r\nEnd';
  const updated = replaceReleaseBlock(original, 'https://8.8.8.8/', 'public/qr.svg');
  assert.match(updated, /^Intro\r\n<!-- public-release:start -->/);
  assert.match(updated, /<!-- public-release:end -->\r\nEnd$/);
  assert.doesNotMatch(updated, /(?<!\r)\n/);
  assert.throws(() => replaceReleaseBlock(markers + markers, '', ''));
  assert.throws(() => replaceReleaseBlock('# Missing', '', ''));
});

test('release writes a scannable SVG structure and makes repeated updates idempotent', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'qalatwin-release-test-'));
  assert.equal(dirname(resolve(directory)), resolve(tmpdir()));
  assert.ok(basename(directory).startsWith('qalatwin-release-test-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const readme = join(directory, 'README.md');
  await writeFile(readme, markers);
  const url = 'https://8.8.8.8/qalatwin?lang=kk';
  const first = await publishRelease(url, directory);
  const text = await readFile(readme, 'utf8');
  assert.ok(text.includes(`<${url}>`) && text.includes(`](${first})`));
  assert.match(await readFile(join(directory, first), 'utf8'), /<svg[^>]+viewBox="0 0 \d+ \d+"[^>]*>.*<path d="M/);
  assert.equal(await publishRelease(url, directory), first);
  assert.equal(await readFile(readme, 'utf8'), text);
  assert.notEqual(await publishRelease('https://[2606:4700:4700::1111]/', directory), first);
});

test('scenario QR encodes the full URL and writes only the scenario asset', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'qalatwin-scenario-test-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const cli = fileURLToPath(new URL('../scripts/scenario-qr.mjs', import.meta.url));
  const run = (url: string) => promisify(execFile)(process.execPath, [cli, url], { cwd: directory });
  const url = 'https://maps.qala.kz:8443/?lang=kk#d=center&p=center:r12x1200';
  const asset = join(directory, 'public', 'scenario-qr.svg');
  await writeFile(join(directory, 'README.md'), markers);
  await run(url);
  const svg = await readFile(asset, 'utf8');
  assert.deepEqual(await readdir(join(directory, 'public')), ['scenario-qr.svg']);
  assert.equal(await readFile(join(directory, 'README.md'), 'utf8'), markers);
  assert.equal(svg, await readFile(join(directory, await publishRelease(url, directory)), 'utf8'));
  await run(url.replace('1200', '1201'));
  assert.notEqual(await readFile(asset, 'utf8'), svg);
  await run('http://localhost:3000/?lang=kk#d=merey&p=merey:m3x3000');
  const localSvg = await readFile(asset, 'utf8');
  await assert.rejects(run('file:///scenario'));
  assert.equal(await readFile(asset, 'utf8'), localSvg);
});
