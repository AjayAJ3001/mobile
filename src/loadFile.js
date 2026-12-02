import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { loadSlip } from './loadStatement';
import { brandHeader } from './printBrand';
import { pdfFromHtml, printHtml, RECEIPT_3IN, SLIP_MM } from './printPage';
import { escapeHtml } from './statementHtml';

function show(value) {
  return escapeHtml(value || '—');
}

/** Each extra set/wagon line makes the 3-inch slip this much taller. */
const EXTRA_LINE_MM = 16;

function slipPage(slip) {
  const extra = slip.multi ? slip.lines.length * EXTRA_LINE_MM : 0;
  return { width: RECEIPT_3IN.width, height: Math.round(RECEIPT_3IN.height + (extra * 72) / 25.4), heightMm: SLIP_MM + extra };
}

function linesHtml(slip) {
  if (!slip.multi) {
    return `<div class="row"><span>Set No :</span><b>${show(slip.setNo)}</b></div>`;
  }
  return slip.lines.map((line, index) => `
  <div class="part">
    <div class="pair"><span>${index + 1}. Set <b>${show(line.setNo)}</b></span><span class="end">Bags : <b>${show(line.bags)}</b></span></div>
    <div class="pair"><span>Wagon : <b>${show(line.wagonNo)}</b></span><span class="end">Total : <b>${show(line.totalBags)}</b></span></div>
    <div class="row"><span>Balance Bags :</span><b>${show(line.balanceBags)}</b></div>
  </div>`).join('');
}

function loadHtml(truck) {
  const slip = loadSlip(truck);
  const page = slipPage(slip);
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Load ${show(slip.truckNo)}</title>
  <style>
    @page { size: 76.2mm ${page.heightMm}mm; margin: 0; }
    .part { border-top: 1px dashed #000; margin-top: 3px; padding-top: 2px; }
    * { box-sizing: border-box; }
    body { width: 76.2mm; margin: 0; padding: 3mm 3mm 4mm; font-family: Arial, Helvetica, sans-serif; color: #000; }
    .brand { text-align: center; font-size: 18px; font-weight: 800; letter-spacing: 0.16em; }
    .place { text-align: center; font-size: 11px; font-weight: 700; margin-top: 2px; }
    .line { border-top: 1px solid #000; margin: 6px 0; }
    .meta { display: flex; align-items: center; font-size: 10px; font-weight: 700; }
    .meta span { flex: 1; }
    .mid { text-align: center; }
    .end { text-align: right; }
    .truck { text-align: center; font-size: 18px; font-weight: 800; letter-spacing: 0.04em; margin: 4px 0 2px; }
    .row, .pair { display: flex; justify-content: space-between; gap: 6px; padding: 2px 0; font-size: 11px; }
    .row span:first-child { flex: none; }
    .row b, .pair b { flex: 1; min-width: 0; font-weight: 800; text-align: right; word-break: break-word; }
    .pair span { flex: 1; min-width: 0; }
    .pair span.end { text-align: right; }
    .auth { margin-top: 6px; display: flex; flex-direction: column; align-items: flex-end; }
    .sign { width: 38mm; height: 12mm; border-bottom: 1px solid #000; margin-bottom: 4px; }
    .fnr { font-size: 11px; font-weight: 700; padding: 2px 0; }
    .fnr b { font-weight: 800; }
    .who { font-size: 11px; font-weight: 800; letter-spacing: 0.04em; width: 38mm; text-align: center; }
  </style>
</head>
<body>
  ${brandHeader('slip')}
  <div class="line"></div>
  <div class="meta">
    <span>S.No ${show(slip.sno)}</span>
    <span class="mid">Load Entry</span>
    <span class="end">${show(slip.date)}</span>
  </div>
  <div class="line"></div>
  <div class="truck">${show(slip.truckNo)}</div>
  <div class="row"><span>Trip :</span><b>${show(slip.trip)}</b></div>
  <div class="row"><span>${slip.multi ? 'Total Bags' : 'Bags'} :</span><b>${show(slip.bags)}</b></div>
  <div class="row"><span>Delivery to :</span><b>${show(slip.deliveryTo)}</b></div>
  ${slip.multi ? '' : linesHtml(slip)}
  <div class="row"><span>Commodity :</span><b>${show(slip.commodity)}</b></div>
  <div class="row"><span>Party Name :</span><b>${show(slip.partyName)}</b></div>
  <div class="line"></div>
  <div class="pair"><span>RR No : <b>${show(slip.rrNo)}</b></span><span class="end">RR Date : <b>${show(slip.rrDate)}</b></span></div>
  <div class="fnr">FNR : <b>${show(slip.fnr)}</b></div>
  <div class="pair"><span>From : <b>${show(slip.stationFrom)}</b></span><span class="end">To : <b>${show(slip.stationTo)}</b></span></div>
  ${slip.multi ? linesHtml(slip) : `<div class="pair"><span>Total Bags : <b>${show(slip.totalBags)}</b></span><span class="end">Wagon : <b>${show(slip.wagonNo)}</b></span></div>
  <div class="row"><span>Balance Bags :</span><b>${show(slip.balanceBags)}</b></div>`}
  <div class="auth">
    <div class="sign"></div>
    <div class="who">KSP Authorised</div>
  </div>
</body>
</html>`;
}

async function createPdf(truck) {
  const file = await pdfFromHtml(loadHtml(truck), slipPage(loadSlip(truck)));
  return file.uri;
}

export async function printLoad(truck) {
  await printHtml(loadHtml(truck), slipPage(loadSlip(truck)));
}

export async function shareLoad(truck) {
  const uri = await createPdf(truck);
  const available = await Sharing.isAvailableAsync();
  if (!available) throw new Error('Sharing is not available on this phone.');
  await Sharing.shareAsync(uri, {
    mimeType: 'application/pdf',
    dialogTitle: `Load ${truck.truckNo}`,
    UTI: 'com.adobe.pdf',
  });
}

export async function downloadLoad(truck) {
  const uri = await createPdf(truck);
  const filename = `Load-${truck.truckNo}.pdf`;
  const permission = await FileSystem.StorageAccessFramework.requestDirectoryPermissionsAsync();
  if (!permission.granted) {
    throw new Error('Choose a folder, such as Downloads, to save the load entry.');
  }
  const base64 = await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 });
  const target = await FileSystem.StorageAccessFramework.createFileAsync(
    permission.directoryUri,
    filename.replace(/\.pdf$/i, ''),
    'application/pdf'
  );
  await FileSystem.writeAsStringAsync(target, base64, { encoding: FileSystem.EncodingType.Base64 });
}
