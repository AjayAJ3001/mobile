import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';

/** On-screen copy of the 3-inch truck slip (same content as Print / Share). */
function show(value) {
  return value === 0 || value ? String(value) : '—';
}

function Line() {
  return <View style={styles.line} />;
}

function Row({ label, value }) {
  return (
    <View style={styles.row}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value}>{show(value)}</Text>
    </View>
  );
}

function Pair({ left, right }) {
  return (
    <View style={styles.row}>
      <Text style={styles.pairText}>{left}</Text>
      <Text style={[styles.pairText, styles.pairEnd]}>{right}</Text>
    </View>
  );
}

export default function TruckViewScreen({ route }) {
  const truck = route.params.truck;

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <View style={styles.slip}>
        <View style={styles.logos}>
          <Image source={require('../../assets/ksp-logo.png')} style={styles.logo} resizeMode="contain" />
          <View style={styles.brandText}>
            <Text style={styles.brand}>KSP</Text>
            <Text style={styles.place}>Railway Goods Shed - Erode</Text>
          </View>
          {/* Blank space as wide as the logo, so the two lines sit in the middle. */}
          <View style={styles.logoSpace} />
        </View>
        <Line />
        <View style={styles.meta}>
          <Text style={styles.metaText}>S.No {show(truck.sno)}</Text>
          <Text style={[styles.metaText, styles.metaMid]}>Truck Entry</Text>
          <Text style={[styles.metaText, styles.metaEnd]}>{show(truck.date)}</Text>
        </View>
        <Line />
        <Text style={styles.truck}>{show(truck.truckNo)}</Text>
        <Row label="Trip :" value={`Trip ${truck.trip || 1}`} />
        <Row label="Delivery to :" value={truck.deliveryTo} />
        <Row label="Commodity :" value={truck.commodity} />
        <Row label="Party Name :" value={truck.partyName} />
        <Line />
        <Pair left={`RR No : ${show(truck.rrNo)}`} right={`RR Date : ${show(truck.rrDate)}`} />
        <Text style={styles.fnrText}>FNR : <Text style={styles.fnrValue}>{show(truck.fnr)}</Text></Text>
        <Pair left={`From : ${show(truck.stationFrom)}`} right={`To : ${show(truck.stationTo)}`} />
        <View style={styles.auth}>
          <View style={styles.sign} />
          <Text style={styles.who}>KSP Authorised</Text>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, alignItems: 'center' },
  slip: { width: '100%', maxWidth: 320, backgroundColor: '#fff', borderWidth: 1, borderColor: '#111', paddingHorizontal: 12, paddingVertical: 14 },
  logos: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 2 },
  logo: { width: 56, height: 56 },
  brandText: { flex: 1, alignItems: 'center' },
  logoSpace: { width: 56, height: 56 },
  brand: { color: '#000', fontSize: 22, fontWeight: '800', letterSpacing: 3, textAlign: 'center' },
  place: { color: '#000', fontSize: 11, fontWeight: '700', marginTop: 2, textAlign: 'center' },
  line: { borderTopWidth: 1, borderTopColor: '#000', marginVertical: 8 },
  meta: { flexDirection: 'row', alignItems: 'center' },
  metaText: { flex: 1, color: '#000', fontSize: 11, fontWeight: '700' },
  metaMid: { textAlign: 'center' },
  metaEnd: { textAlign: 'right' },
  truck: { textAlign: 'center', color: '#000', fontSize: 22, fontWeight: '800', letterSpacing: 0.4, marginBottom: 6 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8, paddingVertical: 2 },
  label: { color: '#000', fontSize: 13 },
  value: { flex: 1, color: '#000', fontSize: 13, fontWeight: '800', textAlign: 'right' },
  pairText: { flex: 1, color: '#000', fontSize: 12, fontWeight: '700' },
  pairEnd: { textAlign: 'right' },
  fnrText: { color: '#000', fontSize: 12, fontWeight: '700', paddingVertical: 2 },
  fnrValue: { fontWeight: '800' },
  auth: { marginTop: 8, alignItems: 'flex-end' },
  sign: { width: 140, height: 56, borderBottomWidth: 1, borderBottomColor: '#000', marginBottom: 6 },
  who: { width: 140, textAlign: 'center', color: '#000', fontSize: 13, fontWeight: '800' },
});
