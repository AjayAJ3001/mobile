import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { loadSlip } from '../loadStatement';

function Line() {
  return <View style={styles.line} />;
}

function Row({ label, value }) {
  return (
    <View style={styles.row}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value}>{value}</Text>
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

export default function LoadViewScreen({ route }) {
  const slip = loadSlip(route.params.truck);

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
          <Text style={styles.metaText}>S.No {slip.sno}</Text>
          <Text style={[styles.metaText, styles.metaMid]}>Load Entry</Text>
          <Text style={[styles.metaText, styles.metaEnd]}>{slip.date}</Text>
        </View>
        <Line />
        <Text style={styles.truck}>{slip.truckNo}</Text>
        <Row label="Trip :" value={slip.trip} />
        <Row label={slip.multi ? 'Total Bags :' : 'Bags :'} value={slip.bags} />
        <Row label="Delivery to :" value={slip.deliveryTo} />
        {slip.multi ? null : <Row label="Set No :" value={slip.setNo} />}
        <Row label="Commodity :" value={slip.commodity} />
        <Row label="Party Name :" value={slip.partyName} />
        <Line />
        <Pair left={`RR No : ${slip.rrNo}`} right={`RR Date : ${slip.rrDate}`} />
        <Text style={styles.fnrText}>FNR : <Text style={styles.fnrValue}>{slip.fnr}</Text></Text>
        <Pair left={`From : ${slip.stationFrom}`} right={`To : ${slip.stationTo}`} />
        {slip.multi ? slip.lines.map((line, index) => (
          <View key={`${line.wagonNo}-${index}`} style={styles.part}>
            <Pair left={`${index + 1}. Set ${line.setNo}`} right={`Bags : ${line.bags}`} />
            <Pair left={`Wagon : ${line.wagonNo}`} right={`Total : ${line.totalBags}`} />
            <Row label="Balance Bags :" value={line.balanceBags} />
          </View>
        )) : (
          <>
            <Pair left={`Total Bags : ${slip.totalBags}`} right={`Wagon : ${slip.wagonNo}`} />
            <Row label="Balance Bags :" value={slip.balanceBags} />
          </>
        )}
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
  part: { borderTopWidth: 1, borderTopColor: '#000', borderStyle: 'dashed', marginTop: 6, paddingTop: 4 },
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
