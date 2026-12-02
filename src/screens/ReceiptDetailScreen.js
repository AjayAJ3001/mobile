import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, Keyboard, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { api, formatWhen } from '../api';
import { expandedPartyName, partyChoices } from '../partyName';
import { downloadReceipt, printReceipt, shareReceipt } from '../receiptFile';
import StatementHeader, { StatementFields } from '../StatementHeader';
import { colors } from '../theme';
import { useAuth } from '../auth';

/** A set no is complete when no other set no could start with it (2–9, 10–18). "1" may still become 10–18. */
function finishedSet(value) {
  const text = String(value || '').trim();
  if (!/^\d{1,2}$/.test(text)) return false;
  const number = Number(text);
  if (number < 1 || number > 18) return false;
  return text !== '1';
}

function groupsFor(wagons) {
  const grouped = new Map();
  for (const wagon of wagons || []) {
    const setNo = String(wagon.shedNo || '').trim() || '—';
    if (!grouped.has(setNo)) grouped.set(setNo, []);
    grouped.get(setNo).push(wagon);
  }
  return [...grouped.entries()]
    .sort(([a], [b]) => Number(a) - Number(b))
    .map(([setNo, items]) => ({ setNo, wagons: items }));
}

export default function ReceiptDetailScreen({ route, navigation }) {
  const { user } = useAuth();
  const [receipt, setReceipt] = useState(route.params.receipt || null);
  const [partyName, setPartyName] = useState('');
  const [parties, setParties] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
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

  function queueNextSet(index, value) {
    if (jumpTimer.current) clearTimeout(jumpTimer.current);
    const text = String(value || '').trim();
    if (!text) return;
    if (text === '1') {
      // Wait briefly: the user may be typing 10–18.
      jumpTimer.current = setTimeout(() => focusSet(index + 1), 650);
      return;
    }
    if (finishedSet(text)) focusSet(index + 1);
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
  }, [route.params.id]));

  if (!receipt) {
    return <View style={styles.page}>{error ? <Text style={styles.error}>{error}</Text> : <Text>Loading…</Text>}</View>;
  }

  const saved = receipt.status === 'submitted';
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
          {saved && (
            <>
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
            <View key={wagon.id} style={styles.wagonLine}>
              <Text style={styles.wagonTitle}>S.no {wagon.sno}</Text>
              <Text style={styles.wagonNo}>Wagon no  {wagon.wagonNo}</Text>
              <Text style={styles.muted}>{wagon.owningRly} · {wagon.wagonType} · {wagon.articleCount} bags</Text>
            </View>
          ))}
        </View>
      ) : (
        <View style={styles.wagon}>
          <Text style={styles.wagonTitle}>S.no {item.sno}</Text>
          <Text style={styles.wagonNo}>Wagon no  {item.wagonNo}</Text>
          <Text style={styles.muted}>{item.owningRly} · {item.wagonType} · {item.articleCount} bags</Text>
          <TextInput
            ref={(node) => { setRefs.current[item.id] = node; }}
            style={styles.input}
            value={item.shedNo || ''}
            placeholder="Set no"
            keyboardType="number-pad"
            editable={canEdit}
            returnKeyType={index === receipt.wagons.length - 1 ? 'done' : 'next'}
            blurOnSubmit={index === receipt.wagons.length - 1}
            onSubmitEditing={() => focusSet(index + 1)}
            onChangeText={(value) => {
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
  );
}

const styles = StyleSheet.create({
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
