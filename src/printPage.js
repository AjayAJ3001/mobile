import * as Print from 'expo-print';

const A4 = { width: 595, height: 842 };
export const LANDSCAPE = { width: 842, height: 595 };
/** 3-inch roll slip height in mm: logo header + slip details (13.2 cm). */
export const SLIP_MM = 132;
/** 3-inch roll: 76.2mm wide × SLIP_MM tall, in points. */
export const RECEIPT_3IN = { width: 216, height: Math.round((SLIP_MM * 72) / 25.4) };

export function printHtml(html, page = A4) {
  return Print.printAsync({ html, width: page.width, height: page.height });
}

export function pdfFromHtml(html, page = A4) {
  return Print.printToFileAsync({ html, width: page.width, height: page.height });
}
