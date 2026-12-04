import { httpUrl, writeQrSvg } from './release-url.mjs';

const args = process.argv.slice(2);
const usage = 'Usage: npm run qr:scenario -- "<scenario URL>"';
if (args.length === 1 && args[0] === '--help') {
  console.log(usage);
} else if (args.length !== 1) {
  console.error(usage);
  process.exitCode = 2;
} else {
  try {
    const url = httpUrl(args[0]);
    const asset = 'public/scenario-qr.svg';
    await writeQrSvg(url.href, asset);
    console.log(`Wrote ${asset}`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
