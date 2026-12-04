import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { api } from '../api';
import { calcTruckTrip } from '../truckTrip';
import { tripTone } from '../tripColors';
import { cached, remember } from '../screenCache';
import { colors } from '../theme';
import { printTruck, shareTruck } from '../truckFile';
import { confirmDeleteTruck } from '../deleteTruck';

function Field({ label, value }) {
  return (
    <View style={styles.pairItem}>
      <Text style={styles.pairLabel}>{label}</Text>
      <Text style={styles.pairValue}>{value || '—'}</Text>
    </View>
  );
}

/**
 * One entry per RR: the open (active) RRs first, then other RRs that have trucks (closed / stopped).
 * Each holds its trucks, newest S.no first.
 */
function rrList(sources, trucks) {
  const open = new Set(sources.map((source) => source.id));
  const byId = new Map();
  for (const source of sources) {
    byId.set(source.id, {
      id: source.id,
      rrNo: source.rrNo,
      rrDate: source.rrDate,
      fnr: source.fnr,
      stationFrom: source.stationFrom,
      stationTo: source.stationTo,
      commodity: source.commodity,
      partyName: source.partyName,
      open: true,
      trucks: [],
    });
  }
  for (const truck of trucks) {
    if (!byId.has(truck.receiptId)) {
      byId.set(truck.receiptId, {
        id: truck.receiptId,
        rrNo: truck.rrNo,
        rrDate: truck.rrDate,
        fnr: truck.fnr,
        stationFrom: truck.stationFrom,
        stationTo: truck.stationTo,
        commodity: truck.commodity,
        partyName: truck.partyName,
        open: open.has(truck.receiptId),
        trucks: [],
      });
    }
    byId.get(truck.receiptId).trucks.push(truck);
  }
  const all = [...byId.values()];
  return {
    openRrs: all.filter((rr) => rr.open),
    otherRrs: all.filter((rr) => !rr.open).sort((a, b) => Number(b.id) - Number(a.id)),
  };
}

export default function TruckListScreen({ navigation }) {
  // Start from the last list (instant), then refresh from the server.
  const last = cached('truckList');
  const [sources, setSources] = useState(last?.sources || []);
  const [trucks, setTrucks] = useState(last?.trucks || []);
  const [openId, setOpenId] = useState(cached('truckListRr') ?? null);
  const [error, setError] = useState('');

  async function run(action, truck) {
    setError('');
    try {
      await action(truck);
    } catch (err) {
      setError(err.message);
    }
  }

  const reload = useCallback(() => {
    api('/api/trucks')
      .then((data) => {
        remember('truckList', { sources: data.sources || [], trucks: data.trucks || [] });
        setError('');
        setSources(data.sources || []);
        setTrucks(data.trucks || []);
      })
      .catch((err) => setError(err.message));
  }, []);

  useFocusEffect(reload);

  function choose(id) {
    const next = id === openId ? null : id;
    setOpenId(next);
    remember('truckListRr', next);
  }

  async function remove(truck) {
    setError('');
    try {
      if (await confirmDeleteTruck(truck)) reload();
    } catch (err) {
      setError(err.message);
    }
  }

  const { openRrs, otherRrs } = rrList(sources, trucks);
  const opened = [...openRrs, ...otherRrs].find((rr) => rr.id === openId) || null;
  const rrTrucks = opened ? opened.trucks : [];

  function rrCard(rr, wide) {
    const on = rr.id === openId;
    return (
      <Pressable key={rr.id} style={[styles.rrPick, wide && styles.rrWide, on && styles.rrPickOn]} onPress={() => choose(rr.id)}>
        <View style={styles.rrPickTop}>
          <Text style={styles.pickLabel}>RR No</Text>
          <Text style={[styles.badge, rr.open ? styles.badgeOpen : styles.badgeClosed]}>{rr.open ? 'Active' : 'Closed'}</Text>
        </View>
        <Text style={styles.pickNo}>{rr.rrNo}</Text>
        <Text style={styles.pickRoute}>{rr.stationFrom || '—'} → {rr.stationTo || '—'}</Text>
        <Text style={styles.pickCount}>{rr.trucks.length} truck{rr.trucks.length === 1 ? '' : 's'}</Text>
      </Pressable>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.page}>
      {error ? <Text style={styles.error}>{error}</Text> : null}

      {openRrs.length ? (
        <View style={styles.parallel}>{openRrs.map((rr) => rrCard(rr, false))}</View>
      ) : !error ? <Text style={styles.empty}>No active RR right now.</Text> : null}

      {otherRrs.length ? (
        <View style={styles.picks}>
          <Text style={styles.lead}>Other RR</Text>
          {otherRrs.map((rr) => rrCard(rr, true))}
        </View>
      ) : null}

      {opened ? (
        <View style={styles.detail}>
          <Text style={styles.detailTitle}>RR No: {opened.rrNo}</Text>
          <View style={styles.pair}>
            <Field label="RR Date" value={opened.rrDate} />
            <Field label="FNR" value={opened.fnr} />
          </View>
          <View style={styles.pair}>
            <Field label="Station From" value={opened.stationFrom} />
            <Field label="Station To" value={opened.stationTo} />
          </View>
          <Field label="Commodity" value={opened.commodity} />
          <Field label="Party name" value={opened.partyName} />
          <View style={styles.statBox}>
            <Text style={styles.statLabel}>Trucks entered</Text>
            <Text style={styles.statValue}>{rrTrucks.length}</Text>
          </View>
        </View>
      ) : (openRrs.length || otherRrs.length) && !error ? (
        <Text style={styles.empty}>Choose an RR to see its trucks.</Text>
      ) : null}

      {rrTrucks.map((rawTruck) => {
        const trip = calcTruckTrip(rawTruck, rrTrucks);
        const truck = { ...rawTruck, trip };
        // Same trip colour as Load entry: Trip 1, Trip 2 … Trip 10 each have their own colour.
        const tone = tripTone(trip);
        const ink = { color: tone.ink };
        return (
          <View key={truck.id} style={[styles.card, { borderColor: tone.line, borderWidth: 2 }]}>
          <View style={[styles.entry, styles.tripPanel, { backgroundColor: tone.bg }]}>
            <Pressable style={styles.entryBody} onPress={() => navigation.navigate('Truck', { truck })}>
              <View style={styles.entryTop}>
                <Text style={[styles.sno, ink]}>S.no: {truck.sno} · Trip {trip}</Text>
                <Text style={[styles.rrNo, ink]}>RR No: {truck.rrNo}</Text>
              </View>
              <Text style={[styles.entryTitle, ink]}>{truck.truckNo}</Text>
              <Text style={[styles.route, ink]}>{truck.stationFrom || '—'} → {truck.stationTo || '—'}</Text>
              <Text style={[styles.deliveryText, ink]}>Delivery: {truck.deliveryTo || '—'}</Text>
            </Pressable>
            <View style={styles.actionsRight}>
              <Pressable
                style={styles.cardEditBtn}
                onPress={() => navigation.navigate('Truck', { truck, autoEdit: true })}
              >
                <Text style={styles.cardEditBtnText}>Edit</Text>
              </Pressable>
              <Pressable onPress={() => navigation.navigate('Truck', { truck })}>
                <View style={[styles.chevronRight, { borderColor: tone.ink }]} />
              </Pressable>
            </View>
          </View>
          <View style={styles.fileRow}>
            <Pressable style={styles.fileButton} onPress={() => run(printTruck, truck)}>
              <Text style={styles.fileButtonText}>Print</Text>
            </Pressable>
            <Pressable style={styles.fileButton} onPress={() => run(shareTruck, truck)}>
              <Text style={styles.fileButtonText}>Share</Text>
            </Pressable>
            <Pressable style={styles.fileButton} onPress={() => navigation.navigate('TruckView', { truck })}>
              <Text style={styles.fileButtonText}>View</Text>
            </Pressable>
            {opened?.open ? (
              <Pressable style={[styles.fileButton, styles.deleteButton]} onPress={() => remove(truck)}>
                <Text style={[styles.fileButtonText, styles.deleteText]}>Delete</Text>
              </Pressable>
            ) : null}
          </View>
          </View>
        );
      })}
      {opened && !rrTrucks.length ? <Text style={styles.empty}>No truck entered for this RR yet.</Text> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 18, gap: 12 },
  parallel: { flexDirection: 'row', gap: 10 },
  picks: { gap: 8 },
  lead: { fontWeight: '800', color: colors.ink },
  rrPick: { flex: 1, backgroundColor: colors.panel, borderRadius: 16, padding: 12, borderWidth: 1, borderColor: colors.line, gap: 4 },
  rrWide: { flex: 0 },
  rrPickOn: { borderColor: colors.ok, backgroundColor: colors.okSoft, borderWidth: 2 },
  rrPickTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6 },
  pickLabel: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  pickNo: { color: colors.ink, fontSize: 17, fontWeight: '800' },
  pickRoute: { color: colors.muted, fontSize: 12 },
  pickCount: { color: colors.greenDeep, fontSize: 12, fontWeight: '800' },
  badge: { fontSize: 11, fontWeight: '800', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, overflow: 'hidden' },
  badgeOpen: { backgroundColor: colors.okSoft, color: colors.ok },
  badgeClosed: { backgroundColor: colors.dangerSoft, color: colors.danger },
  detail: { backgroundColor: colors.panel, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: colors.line, gap: 8 },
  detailTitle: { fontSize: 17, fontWeight: '800', color: colors.ink },
  pair: { flexDirection: 'row', gap: 10 },
  pairItem: { flex: 1, gap: 2 },
  pairLabel: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  pairValue: { color: colors.ink, fontWeight: '700' },
  statBox: { backgroundColor: colors.okSoft, borderRadius: 12, padding: 10, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  statLabel: { color: colors.ink, fontWeight: '700' },
  statValue: { color: colors.ok, fontWeight: '800', fontSize: 18 },
  card: { backgroundColor: colors.panel, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: colors.line, gap: 10 },
  entry: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  tripPanel: { borderRadius: 12, padding: 10 },
  fileRow: { flexDirection: 'row', gap: 8 },
  fileButton: { flex: 1, backgroundColor: colors.green, borderRadius: 10, paddingVertical: 9, alignItems: 'center' },
  deleteButton: { backgroundColor: colors.danger },
  deleteText: { color: '#fff' },
  fileButtonText: { color: colors.onYellow, fontWeight: '800', fontSize: 13 },
  entryBody: { flex: 1, gap: 4 },
  entryTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  sno: { fontWeight: '700', color: colors.ink },
  entryTitle: { fontSize: 18, fontWeight: '700', color: colors.ink, letterSpacing: 1 },
  route: { color: colors.muted },
  deliveryText: { color: colors.greenDeep, fontSize: 13, fontWeight: '700' },
  rrNo: { fontWeight: '700', color: colors.green },
  actionsRight: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cardEditBtn: { backgroundColor: '#1d4ed8', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 6 },
  cardEditBtnText: { color: '#ffffff', fontWeight: '800', fontSize: 13 },
  chevronRight: { width: 9, height: 9, borderRightWidth: 2, borderTopWidth: 2, borderColor: colors.green, transform: [{ rotate: '45deg' }] },
  empty: { color: colors.muted },
  error: { backgroundColor: colors.dangerSoft, color: colors.danger, padding: 12, borderRadius: 12 },
});
