import 'server-only';
import { PDFDocument, PageSizes } from 'pdf-lib';

export const ACCEPTED_TYPES: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
};
export const MAX_FILE_BYTES = 25 * 1024 * 1024;
export const MAX_PAGES = 300;

export class DocumentError extends Error {}

function sniff(buf: Buffer): string | null {
  if (buf.subarray(0, 5).toString('latin1') === '%PDF-') return 'application/pdf';
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  return null;
}

/**
 * Turn an upload into a print-ready PDF and count its pages.
 * Images become one A4 page, scaled to fit inside a 10 mm margin.
 */
export async function preparePrintFile(buf: Buffer): Promise<{ pdf: Buffer; pages: number; converted: boolean }> {
  const kind = sniff(buf);
  if (!kind) throw new DocumentError('This file is not a PDF, JPG or PNG.');

  if (kind === 'application/pdf') {
    let doc: PDFDocument;
    try {
      doc = await PDFDocument.load(buf, { updateMetadata: false });
    } catch (e) {
      if (String(e).includes('encrypted')) throw new DocumentError('This PDF is password-protected. Remove the password and try again.');
      throw new DocumentError('This PDF could not be read. It may be damaged.');
    }
    const pages = doc.getPageCount();
    if (pages < 1) throw new DocumentError('This PDF has no pages.');
    if (pages > MAX_PAGES) throw new DocumentError(`PDFs can have up to ${MAX_PAGES} pages.`);
    return { pdf: buf, pages, converted: false };
  }

  const doc = await PDFDocument.create();
  const img = kind === 'image/png' ? await doc.embedPng(buf) : await doc.embedJpg(buf);
  const landscape = img.width > img.height;
  const [w, h] = landscape ? [PageSizes.A4[1], PageSizes.A4[0]] : PageSizes.A4;
  const margin = 28.35; // 10 mm
  const scale = Math.min((w - 2 * margin) / img.width, (h - 2 * margin) / img.height, 1.5);
  const dw = img.width * scale;
  const dh = img.height * scale;
  const page = doc.addPage([w, h]);
  page.drawImage(img, { x: (w - dw) / 2, y: (h - dh) / 2, width: dw, height: dh });
  return { pdf: Buffer.from(await doc.save()), pages: 1, converted: true };
}
