import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, Keyboard, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import KeyboardScreen from '../KeyboardScreen';
import { useFocusEffect } from '@react-navigation/native';
import { api, formatWhen } from '../api';
import { expandedPartyName, partyChoices } from '../partyName';
import { downloadReceipt, printReceipt, shareReceipt } from '../receiptFile';
import { downloadRrBags, printRrBags, shareRrBags } from '../rrBagFile';
import StatementHeader, { StatementFields } from '../StatementHeader';
import { colors } from '../theme';
import { useAuth } from '../auth';
import { groupWagonsBySet, isShared, SHARED_COLOR, setsLabel } from '../sharedSets';

/**
 * Set no entry: one set ("3") or two sets sharing the wagon ("1,2" / "1.2").
 * Complete = only numbers 1-18 with separators between them, and ending in a number.
 */
function completeSets(value) {
  const text = String(value || '').trim();
  if (!/^[0-9]+([^0-9]+[0-9]+)*$/.test(text)) return false;
  return text.split(/[^0-9]+/).every((part) => Number(part) >= 1 && Number(part) <= 18);
}

/** Move to the next wagon this long after the last key press (time to type 10-18 or ",2"). */
const AUTO_NEXT_MS = 1500;

/** Saved RR: wagons by set; a shared wagon ("1,2") shows under each of its sets. */
const groupsFor = groupWagonsBySet;

export default function ReceiptDetailScreen({ route, navigation }) {
  const { user } = useAuth();
  const [receipt, setReceipt] = useState(route.params.receipt || null);
  const [partyName, setPartyName] = useState('');
  const [parties, setParties] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [summary, setSummary] = useState(null);
  const listRef = useRef(null);
  const setRefs = useRef({});
  const jumpTimer = useRef(null);

  useEffect(() => () => {
    if (jumpTimer.current) clearTimeout(jumpTimer.current);
  }, []);

  function focusSet(index) {
    const wagons = receipt?.wagons || [];
    if (index >= wagons.length) {
      Keyboard.dismiss();
      return;
    }
    listRef.current?.scrollToIndex({ index, viewPosition: 0.35, animated: true });
    setTimeout(() => setRefs.current[wagons[index].id]?.focus(), 180);
  }

  /** Every key press restarts the wait; once the entry is complete and typing stops, go to the next wagon. */
  function queueNextSet(index, value) {
    if (jumpTimer.current) clearTimeout(jumpTimer.current);
    if (!completeSets(value)) return;
    jumpTimer.current = setTimeout(() => focusSet(index + 1), AUTO_NEXT_MS);
  }

  useEffect(() => {
    api('/api/parties').then((data) => setParties(data.parties || [])).catch(() => {});
  }, []);

  useFocusEffect(useCallback(() => {
    api(`/api/receipts/${route.params.id}`)
      .then((data) => {
        setReceipt(data.receipt);
        setPartyName(data.receipt.partyName || '');
      })
      .catch((err) => setError(err.message));
    // Trucks used, bags taken and balance for this RR (older servers without it: no summary card).
    api(`/api/receipts/${route.params.id}/summary`)
      .then((data) => setSummary(data.summary || null))
      .catch(() => setSummary(null));
  }, [route.params.id]));

  if (!receipt) {
    return <View style={styles.page}>{error ? <Text style={styles.error}>{error}</Text> : <Text>Loading…</Text>}</View>;
  }

  const saved = receipt.status === 'submitted';
  // Shared wagons need the new server (it adds setNos to each set's wagons). Older server: no "2 sets" button.
  const sharedSupported = (receipt.sets || []).some((set) => (set.wagons || []).some((wagon) => Array.isArray(wagon.setNos)));
  const canEdit = true; // admin and managers can both enter RR details

  async function save() {
    setBusy(true);
    setError('');
    try {
      const data = await api(`/api/receipts/${receipt.id}/submit`, {
        method: 'POST',
        body: {
          partyName: expandedPartyName(parties, partyName, partyName),
          sheds: receipt.wagons.map((wagon) => ({ id: wagon.id, shedNo: wagon.shedNo })),
        },
      });
      setReceipt(data.receipt);
      setPartyName(data.receipt.partyName || '');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function run(action) {
    setError('');
    try {
      await action(receipt);
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <KeyboardScreen>
      <FlatList
        ref={listRef}
        keyboardShouldPersistTaps="handled"
        onScrollToIndexFailed={(info) => {
          listRef.current?.scrollToOffset({ offset: Math.max(0, info.averageItemLength * info.index), animated: true });
        }}
        data={saved ? groupsFor(receipt.wagons) : receipt.wagons}
        keyExtractor={(item) => saved ? `set-${item.setNo}` : String(item.id)}
        contentContainerStyle={styles.page}
        ListHeaderComponent={(
          <View style={styles.sheet}>
            {error ? <Text style={styles.error}>{error}</Text> : null}
            <StatementHeader title="RAILWAY RECEIPT" reference={`RR ${receipt.rrNo}`} />
            {receipt.closed ? <Text style={styles.closed}>Closed</Text> : null}
            <StatementFields rows={[
              ['RR No', receipt.rrNo],
              ['RR Date', receipt.rrDate],
              ['Station From', receipt.stationFrom],
              ['Station To', receipt.stationTo],
              ['FNR', receipt.fnr],
              ['Commodity', receipt.commodityDescription],
              ...(saved ? [['Party name', receipt.partyName]] : []),
            ]} />
            <Text style={styles.muted}>Uploaded {formatWhen(receipt.uploadedAt)} by {receipt.uploadedBy.name}</Text>
            {!saved ? (
              <Text style={styles.pendingNote}>
                {route.params.justUploaded ? 'RR saved. ' : ''}Party name and set no are pending. Enter them now, or come back later from the RR register.
              </Text>
            ) : null}
            {!saved && canEdit ? (
              <>
                <Text style={styles.label}>Party name</Text>
                <TextInput
                  style={styles.input}
                  value={partyName}
                  placeholder="Enter party name"
                  returnKeyType="next"
                  blurOnSubmit={false}
                  onSubmitEditing={() => {
                    setPartyName((current) => expandedPartyName(parties, current, current));
                    focusSet(0);
                  }}
                  onChangeText={(value) => setPartyName(expandedPartyName(parties, value, partyName))}
                />
                {partyChoices(parties, partyName).map((party) => (
                  <Pressable key={party.id} style={styles.suggestion} onPress={() => { setPartyName(party.name); focusSet(0); }}>
                    <Text style={styles.suggestionText}>{party.name}</Text>
                  </Pressable>
                ))}
              </>
            ) : null}
            {saved && summary ? (
              <View style={styles.summary}>
                <Text style={styles.summaryTitle}>RR summary</Text>
                <View style={styles.summaryGrid}>
                  {[
                    ['Trucks used', summary.vehicleCount],
                    ['Total bags', summary.totalBags],
                    ['Bags taken', summary.bagsTaken],
                    ['Balance bags', summary.balanceBags],
                  ].map(([label, value]) => (
                    <View key={label} style={styles.summaryTile}>
                      <Text style={styles.summaryLabel}>{label}</Text>
                      <Text style={[styles.summaryValue, label === 'Balance bags' && Number(value) < 0 && { color: colors.danger }]}>{value ?? 0}</Text>
                    </View>
                  ))}
                </View>
                <View style={styles.actions}>
                  <Pressable style={styles.action} onPress={() => navigation.navigate('RrBagView', { rr: summary })}><Text style={styles.actionText}>View</Text></Pressable>
                  <Pressable style={styles.action} onPress={() => run(() => printRrBags(summary))}><Text style={styles.actionText}>Print</Text></Pressable>
                  <Pressable style={styles.action} onPress={() => run(() => shareRrBags(summary))}><Text style={styles.actionText}>Share</Text></Pressable>
                  <Pressable style={styles.action} onPress={() => run(() => downloadRrBags(summary))}><Text style={styles.actionText}>Download</Text></Pressable>
                </View>
              </View>
            ) : null}
            {saved && (
              <>
                <Text style={styles.summaryTitle}>Railway receipt</Text>
                <View style={styles.actions}>
                  <Pressable style={styles.action} onPress={() => run(printReceipt)}><Text style={styles.actionText}>Print</Text></Pressable>
                  <Pressable style={styles.action} onPress={() => run(shareReceipt)}><Text style={styles.actionText}>Share</Text></Pressable>
                  <Pressable style={styles.action} onPress={() => run(downloadReceipt)}><Text style={styles.actionText}>Download</Text></Pressable>
                </View>
                {!receipt.closed ? (
                  <Pressable style={styles.close} onPress={() => navigation.navigate('RrClose', { id: receipt.id })}>
                    <Text style={styles.closeText}>RR closed</Text>
                  </Pressable>
                ) : null}
                {receipt.closed ? (
                  <Pressable style={styles.reopen} onPress={() => {
                    setError('');
                    api(`/api/receipts/${receipt.id}/open`, { method: 'POST' })
                      .then((data) => setReceipt(data.receipt))
                      .catch((err) => setError(err.message));
                  }}>
                    <Text style={styles.reopenText}>Reopen RR</Text>
                  </Pressable>
                ) : null}
                <Pressable style={styles.dashboard} onPress={() => navigation.navigate('Dashboard')}>
                  <Text style={styles.dashboardText}>Home</Text>
                </Pressable>
              </>
            )}
          </View>
        )}
        renderItem={({ item, index }) => saved ? (
          <View style={styles.setCard}>
            <Text style={styles.shed}>Set no: {item.setNo}</Text>
            <Text style={styles.row}><Text style={styles.rowLabel}>Total bags: </Text>{(receipt.sets || []).find((set) => String(set.setNo) === String(item.setNo))?.totalBags ?? item.wagons.reduce((sum, wagon) => sum + Number(wagon.articleCount || 0), 0)}</Text>
            <Text style={styles.row}><Text style={styles.rowLabel}>Balance bags: </Text>{(receipt.sets || []).find((set) => String(set.setNo) === String(item.setNo))?.balanceBags ?? item.wagons.reduce((sum, wagon) => sum + Number(wagon.articleCount || 0), 0)}</Text>
            {item.wagons.map((wagon) => (
              <View key={wagon.id} style={[styles.wagonLine, wagon.shared && styles.sharedLine]}>
                {wagon.shared ? <Text style={styles.sharedBadge}>Shared · {setsLabel(wagon.shedNo)}</Text> : null}
                <Text style={styles.wagonTitle}>S.no {wagon.sno}</Text>
                <Text style={styles.wagonNo}>Wagon no  {wagon.wagonNo}</Text>
                <Text style={styles.muted}>{wagon.owningRly} · {wagon.wagonType} · {wagon.articleCount} bags{wagon.shared ? ' · one balance for both sets' : ''}</Text>
              </View>
            ))}
          </View>
        ) : (
          <View style={[styles.wagon, isShared(item.shedNo) && styles.sharedCard]}>
            <View style={styles.wagonHead}>
              <View style={styles.wagonHeadText}>
                <Text style={styles.wagonTitle}>S.no {item.sno}</Text>
                <Text style={styles.wagonNo}>Wagon no  {item.wagonNo}</Text>
              </View>
            </View>
            <Text style={styles.muted}>{item.owningRly} · {item.wagonType} · {item.articleCount} bags</Text>
            {isShared(item.shedNo) ? (
              <Text style={styles.sharedBadge}>Shared · {setsLabel(item.shedNo)} · one balance</Text>
            ) : null}
            <TextInput
              ref={(node) => { setRefs.current[item.id] = node; }}
              style={[styles.input, isShared(item.shedNo) && styles.sharedInput]}
              value={item.shedNo || ''}
              placeholder={sharedSupported ? 'Set no, e.g. 3 or 1,2' : 'Set no (1–18)'}
              keyboardType={sharedSupported ? 'decimal-pad' : 'number-pad'}
              maxLength={sharedSupported ? 5 : 2}
              editable={canEdit}
              returnKeyType={index === receipt.wagons.length - 1 ? 'done' : 'next'}
              blurOnSubmit={index === receipt.wagons.length - 1}
              onSubmitEditing={() => {
                if (jumpTimer.current) clearTimeout(jumpTimer.current);
                focusSet(index + 1);
              }}
              onChangeText={(raw) => {
                // Older server: one set only, numbers only.
                const value = sharedSupported ? raw : raw.replace(/[^0-9]/g, '');
                setReceipt((current) => ({
                  ...current,
                  wagons: current.wagons.map((wagon) => wagon.id === item.id ? { ...wagon, shedNo: value } : wagon),
                }));
                queueNextSet(index, value);
              }}
            />
          </View>
        )}
        ListFooterComponent={saved ? (
          <Pressable style={styles.dashboard} onPress={() => navigation.navigate('Dashboard')}>
            <Text style={styles.dashboardText}>Home</Text>
          </Pressable>
        ) : canEdit ? (
          <View style={{ gap: 10, marginTop: 8 }}>
            <Pressable style={styles.primary} disabled={busy} onPress={save}>
              <Text style={styles.primaryText}>{busy ? 'Saving…' : 'Submit'}</Text>
            </Pressable>
            <Pressable style={styles.dashboard} disabled={busy} onPress={() => navigation.navigate('Dashboard')}>
              <Text style={styles.dashboardText}>Enter details later</Text>
            </Pressable>
          </View>
        ) : null}
      />
    </KeyboardScreen>
  );
}

const styles = StyleSheet.create({
  wagonHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  wagonHeadText: { flex: 1, gap: 2 },
  sharedCard: { backgroundColor: SHARED_COLOR.bg, borderColor: SHARED_COLOR.line, borderWidth: 2 },
  sharedInput: { borderColor: SHARED_COLOR.line, borderWidth: 2 },
  sharedLine: { backgroundColor: SHARED_COLOR.bg, borderRadius: 10, padding: 8, borderTopColor: SHARED_COLOR.line },
  sharedBadge: { alignSelf: 'flex-start', backgroundColor: SHARED_COLOR.badge, color: '#fff', fontWeight: '800', fontSize: 12, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3, overflow: 'hidden' },
  summary: { backgroundColor: colors.okSoft, borderRadius: 14, padding: 12, gap: 10, borderWidth: 1, borderColor: colors.line },
  summaryTitle: { fontSize: 16, fontWeight: '800', color: colors.ink },
  summaryGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  summaryTile: { flexBasis: '47%', flexGrow: 1, backgroundColor: '#fff', borderRadius: 10, padding: 10, borderWidth: 1, borderColor: colors.line },
  summaryLabel: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  summaryValue: { color: colors.ink, fontSize: 20, fontWeight: '800', marginTop: 2 },
  page: { padding: 18, gap: 10 },
  sheet: { backgroundColor: colors.panel, borderRadius: 18, padding: 16, borderWidth: 1, borderColor: colors.line, gap: 10 },
  closed: { alignSelf: 'flex-start', backgroundColor: colors.dangerSoft, color: colors.danger, fontWeight: '700', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4, overflow: 'hidden' },
  shed: { fontSize: 20, fontWeight: '700', marginTop: 6 },
  row: { color: colors.ink },
  rowLabel: { fontWeight: '700' },
  label: { fontWeight: '700', marginTop: 8 },
  pendingNote: { backgroundColor: colors.toneAmber.bg, borderColor: colors.toneAmber.line, borderWidth: 1, color: colors.toneAmber.ink, fontWeight: '700', borderRadius: 12, padding: 10 },
  muted: { color: colors.muted },
  input: { backgroundColor: '#fff', borderWidth: 1, borderColor: colors.line, borderRadius: 12, padding: 12 },
  suggestion: { backgroundColor: '#fff', borderWidth: 1, borderColor: colors.line, borderRadius: 12, padding: 12 },
  suggestionText: { fontWeight: '700', color: colors.ink },
  setCard: { backgroundColor: colors.panel, borderRadius: 14, padding: 12, borderWidth: 1, borderColor: colors.line, gap: 8 },
  wagonLine: { borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 8, gap: 2 },
  wagon: { backgroundColor: colors.panel, borderRadius: 14, padding: 12, borderWidth: 1, borderColor: colors.line, gap: 4 },
  wagonTitle: { fontWeight: '700' },
  wagonNo: { fontWeight: '700', color: colors.ink, letterSpacing: 0.3 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  action: { flexGrow: 1, flexBasis: '30%', backgroundColor: colors.green, borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  actionText: { color: colors.onYellow, fontWeight: '700' },
  close: { backgroundColor: colors.danger, borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  closeText: { color: '#fff', fontWeight: '800' },
  reopen: { backgroundColor: colors.green, borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  reopenText: { color: colors.onYellow, fontWeight: '800' },
  dashboard: { marginTop: 8, borderWidth: 1, borderColor: colors.line, backgroundColor: '#fff', borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  dashboardText: { color: colors.ink, fontWeight: '700' },
  primary: { backgroundColor: colors.green, borderRadius: 14, padding: 14, alignItems: 'center', marginTop: 8 },
  primaryText: { color: colors.onYellow, fontWeight: '700' },
  error: { backgroundColor: colors.dangerSoft, color: colors.danger, padding: 12, borderRadius: 12 },
});
