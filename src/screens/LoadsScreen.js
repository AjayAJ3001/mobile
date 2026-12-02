import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { api } from '../api';
import { calcTruckTrip } from '../truckTrip';
import { colors } from '../theme';

/** Light colour for each repeat trip of the same truck (trip 1 stays dark green). */
const TRIP_TONES = [
  { bg: '#BAE6FD', line: '#38BDF8', ink: '#0C4A6E' }, // Trip 2: light blue
  { bg: '#FED7AA', line: '#FB923C', ink: '#7C2D12' }, // Trip 3: light orange
  { bg: '#E9D5FF', line: '#C084FC', ink: '#581C87' }, // Trip 4: light purple
  { bg: '#FBCFE8', line: '#F472B6', ink: '#831843' }, // Trip 5: light pink
  { bg: '#FEF08A', line: '#FACC15', ink: '#713F12' }, // Trip 6: light yellow
];

function tripTone(trip) {
  return TRIP_TONES[(trip - 2) % TRIP_TONES.length];
}

function Field({ label, value }) {
  return (
    <View style={styles.pairItem}>
      <Text style={styles.pairLabel}>{label}</Text>
      <Text style={styles.pairValue}>{value || '—'}</Text>
    </View>
  );
}

export default function LoadsScreen({ navigation }) {
  const [sources, setSources] = useState([]);
  const [trucks, setTrucks] = useState([]);
  const [closed, setClosed] = useState([]);
  const [openId, setOpenId] = useState(null);
  const [error, setError] = useState('');

  useFocusEffect(useCallback(() => {
    api('/api/loads')
      .then((data) => {
        setSources(data.sources || []);
        setTrucks(data.trucks || []);
        setClosed(data.closed || []);
      })
      .catch((err) => setError(err.message));
  }, []));

  const opened = sources.find((source) => source.id === openId) || null;
  const openedTrucks = opened ? trucks.filter((truck) => truck.receiptId === opened.id) : [];
  const loadedTrucks = openedTrucks.filter((truck) => truck.load?.bags != null);
  const totalBagsTaken = loadedTrucks.reduce((sum, t) => sum + (Number(t.load.bags) || 0), 0);
  const openedSets = openedTrucks[0]?.sets || [];
  const totalBags = openedSets.reduce((sum, s) => sum + (Number(s.totalBags) || 0), 0);
  const balanceBags = openedSets.length ? openedSets.reduce((sum, s) => sum + (Number(s.balanceBags) || 0), 0) : null;

  return (
    <ScrollView contentContainerStyle={styles.page}>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {sources.length ? (
        <View style={styles.parallel}>
          {sources.map((source) => {
            const on = source.id === openId;
            return (
              <Pressable key={source.id} style={[styles.rrPick, on && styles.rrPickOn]} onPress={() => setOpenId(on ? null : source.id)}>
                <Text style={styles.pickLabel}>RR No</Text>
                <Text style={styles.pickNo}>{source.rrNo}</Text>
                <Text style={styles.pickRoute}>{source.stationFrom || '—'} → {source.stationTo || '—'}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : !error ? <Text style={styles.empty}>No open RR. An admin starts an uploaded RR before load entry.</Text> : null}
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

          <View style={styles.statsBar}>
            <View style={styles.statBox}>
              <Text style={styles.statLabel}>Trucks loaded</Text>
              <Text style={styles.statValue}>{loadedTrucks.length} / {openedTrucks.length}</Text>
            </View>
            <View style={styles.statBox}>
              <Text style={styles.statLabel}>Total bags taken</Text>
              <Text style={[styles.statValue, { color: colors.green }]}>{totalBagsTaken}</Text>
            </View>
            {totalBags > 0 ? (
              <View style={styles.statBox}>
                <Text style={styles.statLabel}>Balance bags</Text>
                <Text style={[styles.statValue, { color: balanceBags < 0 ? colors.danger : colors.ink }]}>{balanceBags}</Text>
              </View>
            ) : null}
          </View>
          {openedTrucks.map((rawTruck) => {
            const trip = calcTruckTrip(rawTruck, openedTrucks);
            const truck = { ...rawTruck, trip };
            const filled = Boolean(truck.load);
            const tone = filled && trip > 1 ? tripTone(trip) : null;
            const textStyle = filled && (tone ? { color: tone.ink } : styles.filledText);
            return (
              <Pressable key={truck.id} style={[styles.entry, filled && (tone ? { backgroundColor: tone.bg, borderColor: tone.line } : styles.filled)]} onPress={() => navigation.navigate('Load', { truck })}>
                <View style={styles.entryBody}>
                  <Text style={[styles.sno, textStyle]}>S.no: {truck.sno} · Trip {trip}</Text>
                  <Text style={[styles.truckNo, textStyle]}>{truck.truckNo}</Text>
                  <Text style={[styles.route, textStyle]}>
                    {filled
                      ? `Bags ${truck.load.bags} · Set ${truck.load.setNo} · Wagon ${truck.load.wagonNo || '—'} · ${truck.deliveryTo || '—'}`
                      : `Bags — · Set — · Wagon — · ${truck.deliveryTo || '—'}`}
                  </Text>
                </View>
                <View style={[styles.chevronRight, filled && (tone ? { borderColor: tone.ink } : styles.filledChevron)]} />
              </Pressable>
            );
          })}
          {!openedTrucks.length ? <Text style={styles.empty}>No truck entry for this RR.</Text> : null}
        </View>
      ) : null}
      {closed.length ? (
        <View style={styles.picks}>
          <Text style={styles.lead}>Closed RR</Text>
          {closed.map((item) => (
            <Pressable key={item.id} style={styles.entry} onPress={() => navigation.navigate('ClosedLoad', { id: item.id, rrNo: item.rrNo })}>
              <View style={styles.entryBody}>
                <Text style={styles.truckNo}>RR No: {item.rrNo}</Text>
                <Text style={styles.route}>{item.stationFrom || '—'} → {item.stationTo || '—'}</Text>
                <Text style={styles.route}>{item.partyName || 'Party not entered'}</Text>
              </View>
              <View style={styles.chevronRight} />
            </Pressable>
          ))}
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 18, gap: 12 },
  parallel: { flexDirection: 'row', gap: 10 },
  rrPick: { flex: 1, backgroundColor: colors.panel, borderRadius: 16, padding: 12, borderWidth: 1, borderColor: colors.line, gap: 4 },
  rrPickOn: { borderColor: colors.ok, backgroundColor: colors.okSoft },
  pickLabel: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  pickNo: { color: colors.ink, fontSize: 16, fontWeight: '800' },
  pickRoute: { color: colors.muted, fontSize: 12 },
  detail: { backgroundColor: colors.panel, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: colors.line, gap: 10 },
  detailTitle: { fontSize: 20, fontWeight: '800', color: colors.ink },
  pair: { flexDirection: 'row', gap: 12 },
  pairItem: { flex: 1, gap: 2 },
  pairLabel: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  pairValue: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  statsBar: { flexDirection: 'row', gap: 8, backgroundColor: '#f0fdf4', borderWidth: 1, borderColor: '#bbf7d0', borderRadius: 12, padding: 10, marginVertical: 4 },
  statBox: { flex: 1, alignItems: 'center' },
  statLabel: { fontSize: 11, fontWeight: '700', color: colors.muted, marginBottom: 2 },
  statValue: { fontSize: 16, fontWeight: '800', color: colors.ink },
  picks: { gap: 8 },
  lead: { fontWeight: '800', color: colors.ink },
  entry: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.panel, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: colors.line, gap: 10 },
  filled: { backgroundColor: '#067647', borderColor: '#067647' },
  filledText: { color: '#ffffff' },
  filledChevron: { borderColor: '#ffffff' },
  entryBody: { flex: 1, gap: 4 },
  sno: { fontWeight: '700', color: colors.ink },
  truckNo: { fontSize: 18, fontWeight: '700', color: colors.ink, letterSpacing: 1 },
  route: { color: colors.muted },
  chevronRight: { width: 9, height: 9, borderRightWidth: 2, borderTopWidth: 2, borderColor: colors.green, transform: [{ rotate: '45deg' }] },
  empty: { color: colors.muted },
  error: { backgroundColor: colors.dangerSoft, color: colors.danger, padding: 12, borderRadius: 12 },
});
