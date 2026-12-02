import { StyleSheet, Text, View } from 'react-native';
import { colors } from './theme';

export default function ReportTotals({ summary }) {
  if (!summary) return null;
  const cells = [
    ['Total trucks', summary.totalTrucks],
    ['Bags taken', summary.bagsTaken],
    ['Total RR bags', summary.rrBags],
    ['Balance bags', summary.balanceBags],
  ];
  return (
    <View style={styles.box}>
      <Text style={styles.title}>Total</Text>
      <View style={styles.grid}>
        {cells.map(([label, value]) => (
          <View key={label} style={styles.cell}>
            <Text style={styles.label}>{label}</Text>
            <Text style={[styles.value, label === 'Balance bags' && value < 0 && { color: colors.danger }]}>{value}</Text>
          </View>
        ))}
      </View>
      {summary.rrCount > 1 ? <Text style={styles.note}>RR bags and balance are for the {summary.rrCount} RRs in this report.</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { backgroundColor: colors.okSoft, borderWidth: 1, borderColor: colors.toneGreen.line, borderRadius: 14, padding: 12, gap: 8 },
  title: { fontWeight: '800', color: colors.ink, fontSize: 15 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cell: { flexGrow: 1, flexBasis: '45%', backgroundColor: '#fff', borderRadius: 10, padding: 10 },
  label: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  value: { color: colors.ok, fontSize: 20, fontWeight: '800', marginTop: 2 },
  note: { color: colors.muted, fontSize: 12 },
});
