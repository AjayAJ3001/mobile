import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { brandHeader } from './printBrand';
import { pdfFromHtml, printHtml, RECEIPT_3IN, SLIP_MM } from './printPage';
import { escapeHtml } from './statementHtml';

function show(value) {
  return escapeHtml(value === 0 || value ? value : '—');
}

function truckHtml(truck) {
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Truck ${show(truck.truckNo)}</title>
  <style>
    @page { size: 76.2mm ${SLIP_MM}mm; margin: 0; }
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
    .fnr { font-size: 11px; font-weight: 700; padding: 2px 0; }
    .fnr b { font-weight: 800; }
    .auth { margin-top: 6px; display: flex; flex-direction: column; align-items: flex-end; }
    .sign { width: 38mm; height: 12mm; border-bottom: 1px solid #000; margin-bottom: 4px; }
    .who { font-size: 11px; font-weight: 800; letter-spacing: 0.04em; width: 38mm; text-align: center; }
  </style>
</head>
<body>
  ${brandHeader('slip')}
  <div class="line"></div>
  <div class="meta">
    <span>S.No ${show(truck.sno)}</span>
    <span class="mid">Truck Entry</span>
    <span class="end">${show(truck.date)}</span>
  </div>
  <div class="line"></div>
  <div class="truck">${show(truck.truckNo)}</div>
  <div class="row"><span>Trip :</span><b>Trip ${show(truck.trip || 1)}</b></div>
  <div class="row"><span>Delivery to :</span><b>${show(truck.deliveryTo)}</b></div>
  <div class="row"><span>Commodity :</span><b>${show(truck.commodity)}</b></div>
  <div class="row"><span>Party Name :</span><b>${show(truck.partyName)}</b></div>
  <div class="line"></div>
  <div class="pair"><span>RR No : <b>${show(truck.rrNo)}</b></span><span class="end">RR Date : <b>${show(truck.rrDate)}</b></span></div>
  <div class="fnr">FNR : <b>${show(truck.fnr)}</b></div>
  <div class="pair"><span>From : <b>${show(truck.stationFrom)}</b></span><span class="end">To : <b>${show(truck.stationTo)}</b></span></div>
  <div class="auth">
    <div class="sign"></div>
    <div class="who">KSP Authorised</div>
  </div>
</body>
</html>`;
}

async function createPdf(truck) {
  const file = await pdfFromHtml(truckHtml(truck), RECEIPT_3IN);
  return file.uri;
}

export async function printTruck(truck) {
  await printHtml(truckHtml(truck), RECEIPT_3IN);
}

export async function shareTruck(truck) {
  const uri = await createPdf(truck);
  const available = await Sharing.isAvailableAsync();
  if (!available) throw new Error('Sharing is not available on this phone.');
  await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: `Truck ${truck.truckNo}`, UTI: 'com.adobe.pdf' });
}

export async function downloadTruck(truck) {
  const uri = await createPdf(truck);
  const permission = await FileSystem.StorageAccessFramework.requestDirectoryPermissionsAsync();
  if (!permission.granted) throw new Error('Choose a folder, such as Downloads, to save the truck entry.');
  const base64 = await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 });
  const target = await FileSystem.StorageAccessFramework.createFileAsync(
    permission.directoryUri,
    `Truck-${truck.truckNo}-trip${truck.trip || 1}`,
    'application/pdf'
  );
  await FileSystem.writeAsStringAsync(target, base64, { encoding: FileSystem.EncodingType.Base64 });
}
