import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const sourcePath = resolve('scripts/vendor-client-pack.pdf.base64');
const encoded = readFileSync(sourcePath, 'utf8').replace(/\s/g, '');
const pdf = Buffer.from(encoded, 'base64');

if (!pdf.subarray(0, 8).toString('ascii').startsWith('%PDF-1.')) {
  throw new Error('Gauge House Client Pack assembly failed: invalid PDF header.');
}
if (!pdf.subarray(-8).toString('ascii').includes('%%EOF')) {
  throw new Error('Gauge House Client Pack assembly failed: PDF end marker is missing.');
}

// Repair the original ReportLab cross-reference entry for object 19.
// Its stored offset is 133393, but the object starts at byte 13393.
// Invalid xref offsets can cause certain browser PDF viewers to show a page blank.
const brokenXrefLine = Buffer.from('0000133393 00000 n ');
const xrefEntryOffset = pdf.indexOf(brokenXrefLine);
const object19Offset = pdf.indexOf(Buffer.from('19 0 obj\n'));
if (xrefEntryOffset < 0 || object19Offset < 0) {
  throw new Error('Gauge House Client Pack repair failed: expected PDF cross-reference entry was not found.');
}
const repairedXrefLine = Buffer.from(`${String(object19Offset).padStart(10, '0')} 00000 n `);
if (repairedXrefLine.length !== brokenXrefLine.length) {
  throw new Error('Gauge House Client Pack repair failed: corrected cross-reference length is invalid.');
}
repairedXrefLine.copy(pdf, xrefEntryOffset);

const outputDirectory = resolve('public/vendor');
mkdirSync(outputDirectory, { recursive: true });
const outputPath = resolve(outputDirectory, 'Gauge_House_Client_Pack.pdf');
writeFileSync(outputPath, pdf);
console.log(`Prepared and repaired public/vendor/Gauge_House_Client_Pack.pdf (${pdf.length} bytes; object 19 offset ${object19Offset}).`);
