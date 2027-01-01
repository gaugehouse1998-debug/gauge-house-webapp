import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const sourcePath = resolve('scripts/vendor-client-pack.pdf.base64');
const encoded = readFileSync(sourcePath, 'utf8').replace(/\\s/g, '');
const pdf = Buffer.from(encoded, 'base64');

if (!pdf.subarray(0, 8).toString('ascii').startsWith('%PDF-1.')) {
  throw new Error('Gauge House Client Pack assembly failed: invalid PDF header.');
}
if (!pdf.subarray(-8).toString('ascii').includes('%%EOF')) {
  throw new Error('Gauge House Client Pack assembly failed: PDF end marker is missing.');
}

const outputDirectory = resolve('public/vendor');
mkdirSync(outputDirectory, { recursive: true });
const outputPath = resolve(outputDirectory, 'Gauge_House_Client_Pack.pdf');
writeFileSync(outputPath, pdf);
console.log(`Prepared public/vendor/Gauge_House_Client_Pack.pdf (${pdf.length} bytes).`);
