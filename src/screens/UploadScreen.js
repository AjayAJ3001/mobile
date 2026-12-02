import { useState } from 'react';
import { FlatList, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { api } from '../api';
import StatementHeader, { StatementFields } from '../StatementHeader';
import { colors } from '../theme';

export default function UploadScreen({ navigation }) {
  const [receipt, setReceipt] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function pickPdf() {
    setError('');
    const picked = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true });
    if (picked.canceled) return;
    const file = picked.assets[0];
    setBusy(true);
    try {
      const body = new FormData();
      if (Platform.OS === 'web') {
        const local = await fetch(file.uri);
        const source = await local.blob();
        const pdf = source.type === 'application/pdf' ? source : new Blob([source], { type: 'application/pdf' });
        body.append('file', pdf, file.name || 'receipt.pdf');
      } else {
        body.append('file', {
          uri: file.uri,
          name: file.name || 'receipt.pdf',
          type: file.mimeType || 'application/pdf',
        });
      }
      const data = await api('/api/receipts/upload', { method: 'POST', body });
      setReceipt(data.receipt);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function save(enterDetails) {
    setBusy(true);
    setError('');
    try {
      const saved = await api('/api/receipts/submit', {
        method: 'POST',
        body: { pendingId: receipt.pendingId, draft: true },
      });
      if (enterDetails) {
        navigation.replace('Receipt', { id: saved.receipt.id, receipt: saved.receipt, justUploaded: true });
      } else {
        navigation.navigate('Dashboard');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (!receipt) {
    return (
      <View style={styles.page}>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Text style={styles.lead}>Upload the RR PDF. Check the details read from it and tap Save. Enter the party name and set no later from the RR register.</Text>
        <Pressable style={styles.primary} disabled={busy} onPress={pickPdf}>
          <Text style={styles.primaryText}>{busy ? 'Reading PDF…' : 'Upload PDF'}</Text>
        </Pressable>
      </View>
    );
  }

  const totalBags = receipt.wagons.reduce((sum, wagon) => sum + Number(wagon.articleCount || 0), 0);

  return (
    <FlatList
      data={receipt.wagons}
      keyExtractor={(wagon) => String(wagon.sno)}
      contentContainerStyle={styles.page}
      ListHeaderComponent={(
        <View style={styles.formCard}>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <StatementHeader title="RAILWAY RECEIPT" reference={`RR ${receipt.rrNo}`} />
          <StatementFields rows={[
            ['RR No', receipt.rrNo],
            ['RR Date', receipt.rrDate],
            ['Station From', receipt.stationFrom],
            ['Station To', receipt.stationTo],
            ['FNR', receipt.fnr],
            ['Commodity', receipt.commodityDescription],
            ['Wagons', receipt.wagonCount],
            ['Total bags', totalBags],
          ]} />
          <Pressable style={styles.primary} disabled={busy} onPress={() => save(false)}>
            <Text style={styles.primaryText}>{busy ? 'Saving…' : 'Save RR'}</Text>
          </Pressable>
          <Pressable style={styles.details} disabled={busy} onPress={() => save(true)}>
            <Text style={styles.detailsText}>Save and enter set details</Text>
          </Pressable>
          <Pressable style={styles.secondary} disabled={busy} onPress={() => { setReceipt(null); setError(''); }}>
            <Text style={styles.secondaryText}>Cancel, upload a different PDF</Text>
          </Pressable>
          <Text style={styles.muted}>Save RR goes to Home. Enter the party name and set no later from the RR register.</Text>
        </View>
      )}
      renderItem={({ item }) => (
        <View style={styles.wagon}>
          <Text style={styles.wagonTitle}>S.no {item.sno}</Text>
          <Text style={styles.wagonNo}>Wagon no  {item.wagonNo}</Text>
          <Text style={styles.muted}>{item.owningRly} · {item.wagonType} · {item.articleCount} bags</Text>
        </View>
      )}
    />
  );
}

const styles = StyleSheet.create({
  page: { padding: 18, gap: 12 },
  lead: { fontSize: 16, lineHeight: 22 },
  formCard: { backgroundColor: colors.panel, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: colors.line, gap: 10 },
  primary: { backgroundColor: colors.green, borderRadius: 14, padding: 14, alignItems: 'center' },
  primaryText: { color: colors.onYellow, fontWeight: '700' },
  details: { backgroundColor: colors.greenDeep, borderRadius: 14, padding: 14, alignItems: 'center' },
  detailsText: { color: '#fff', fontWeight: '700' },
  secondary: { borderWidth: 1, borderColor: colors.line, backgroundColor: '#fff', borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  secondaryText: { color: colors.ink, fontWeight: '700' },
  wagon: { backgroundColor: colors.panel, borderRadius: 14, padding: 12, borderWidth: 1, borderColor: colors.line, gap: 4 },
  wagonTitle: { fontWeight: '700', fontSize: 16 },
  wagonNo: { fontWeight: '700', fontSize: 16, color: colors.ink, letterSpacing: 0.3 },
  muted: { color: colors.muted },
  error: { backgroundColor: colors.dangerSoft, color: colors.danger, padding: 12, borderRadius: 12 },
});
