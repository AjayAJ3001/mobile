import { lineSets, loadSetsLabel } from './sharedSets';

function text(value) {
  return value === 0 || value ? String(value) : '—';
}

function wagonOf(truck, line) {
  const set = (truck.sets || []).find((item) => String(item.setNo) === String(line?.setNo));
  return (set?.wagons || []).find((item) => Number(item.id) === Number(line?.wagonId)) || null;
}

/** Load slip data. `lines` has one entry per set/wagon the truck took bags from. */
export function loadSlip(truck) {
  const saved = truck.load?.lines?.length ? truck.load.lines : (truck.load ? [truck.load] : []);
  const lines = saved.map((line) => {
    const wagon = wagonOf(truck, line);
    return {
      // Shared wagon -> "1,2"
      setNo: text(lineSets(truck.sets, line).label || line.setNo),
      shared: lineSets(truck.sets, line).shared,
      wagonNo: text(line.wagonNo),
      bags: text(line.bags),
      totalBags: text(wagon?.articleCount),
      // Balance after this truck; older data without it falls back to the wagon's current balance.
      balanceBags: text(line.balanceAfter ?? wagon?.balanceBags),
    };
  });
  const first = lines[0] || {};
  return {
    sno: text(truck.sno),
    trip: text(truck.trip ? `Trip ${truck.trip}` : 'Trip 1'),
    date: text(truck.date),
    truckNo: text(truck.truckNo),
    bags: text(truck.load?.bags),
    deliveryTo: text(truck.deliveryTo),
    setNo: text(loadSetsLabel(truck.sets, saved) || truck.load?.setNo),
    commodity: text(truck.commodity),
    partyName: text(truck.partyName),
    rrNo: text(truck.rrNo),
    rrDate: text(truck.rrDate),
    fnr: text(truck.fnr),
    stationFrom: text(truck.stationFrom),
    stationTo: text(truck.stationTo),
    lines,
    multi: lines.length > 1,
    totalBags: first.totalBags || '—',
    wagonNo: first.wagonNo || '—',
    balanceBags: first.balanceBags || '—',
  };
}
