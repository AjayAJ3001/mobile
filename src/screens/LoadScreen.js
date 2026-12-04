import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import KeyboardScreen from '../KeyboardScreen';
import { lineSets, SHARED_COLOR } from '../sharedSets';
import { confirmDeleteTruck } from '../deleteTruck';
import { api, apiOr } from '../api';
import { downloadLoad, printLoad, shareLoad } from '../loadFile';
import { colors } from '../theme';

function setChoices(truck) {
  if (truck.sets?.length) return truck.sets;
  return Array.from({ length: 18 }, (_, index) => ({ setNo: String(index + 1), totalBags: null, balanceBags: null, wagons: [] }));
}

function matchParty(parties, typed) {
  const query = String(typed || '').trim().toLowerCase();
  if (!query) return null;
  const exact = parties.find((item) => item.name.toLowerCase() === query);
  if (exact) return exact;
  return parties.find((item) => {
    const name = item.name.toLowerCase();
    return name.includes(query) || query.includes(name);
  }) || null;
}

function Field({ label, value }) {
  return (
    <View style={styles.pairItem}>
      <Text style={styles.pairLabel}>{label}</Text>
      <Text style={styles.pairValue}>{value || '—'}</Text>
    </View>
  );
}

function Details({ truck }) {
  return (
    <>
      <View style={styles.rrBlock}>
        <View style={styles.pair}>
          <Field label="RR No" value={truck.rrNo} />
          <Field label="RR Date" value={truck.rrDate} />
        </View>
        <Field label="FNR" value={truck.fnr} />
        <View style={styles.pair}>
          <Field label="Station From" value={truck.stationFrom} />
          <Field label="Station To" value={truck.stationTo} />
        </View>
      </View>
      <View style={styles.pair}>
        <Field label="S.no" value={truck.sno} />
        <Field label="Trip" value={`Trip ${truck.trip || 1}`} />
      </View>
      <Field label="Truck number" value={truck.truckNo} />
      <Field label="Commodity" value={truck.commodity} />
      <Field label="Party name" value={truck.partyName} />
      <View style={styles.pair}>
        <Field label="Delivery to" value={truck.deliveryTo} />
        <Field label="Date" value={truck.date} />
      </View>
    </>
  );
}

let lineKey = 0;
function newLine(from = {}) {
  lineKey += 1;
  return {
    key: `line-${lineKey}`,
    setNo: from.setNo != null && from.setNo !== '' ? Number(from.setNo) : null,
    setText: from.setNo != null && from.setNo !== '' ? String(from.setNo) : '',
    wagonId: from.wagonId ?? null,
    bags: from.bags ? String(from.bags) : '',
    setOpen: false,
    wagonOpen: false,
  };
}

/** The truck's saved lines, as editable lines. */
function linesOf(truck) {
  const saved = truck.load?.lines?.length ? truck.load.lines : (truck.load ? [truck.load] : []);
  return saved.length ? saved.map((line) => newLine(line)) : [newLine()];
}

/**
 * One load line, in the order the user works: set no → wagon no → bags (next to the wagon).
 * `savedOnWagon` / `savedOnSet` are this truck's already-saved bags, added back while editing.
 */
function LoadLine({ line, index, count, choices, otherLines, savedBags, onChange, onRemove }) {
  const bagsRef = useRef(null);
  const typed = String(line.setText || '').trim();
  const visibleSets = typed ? choices.filter((item) => String(item.setNo).startsWith(typed)) : choices;
  const unknownSet = typed && !line.setNo && !choices.some((item) => String(item.setNo).startsWith(typed));
  const set = choices.find((item) => Number(item.setNo) === Number(line.setNo)) || null;
  const wagons = set?.wagons || [];
  const wagon = wagons.find((item) => Number(item.id) === Number(line.wagonId)) || null;
  const takenWagons = new Set(otherLines.map((item) => Number(item.wagonId)).filter(Boolean));
  const typedBags = Number(line.bags) || 0;

  // Available = server balance + what this truck already had saved there (when editing).
  const wagonAvail = wagon ? Number(wagon.balanceBags || 0) + (savedBags.wagon.get(Number(wagon.id)) || 0) : null;
  const otherOnSet = otherLines
    .filter((item) => Number(item.setNo) === Number(line.setNo))
    .reduce((sum, item) => sum + (Number(item.bags) || 0), 0);
  const setAvail = set && set.balanceBags != null
    ? Number(set.balanceBags || 0) + (savedBags.set.get(String(set.setNo)) || 0) - otherOnSet
    : null;

  function pickSet(value) {
    onChange({ setNo: Number(value), setText: String(value), setOpen: false, wagonId: null, wagonOpen: true });
  }

  function typeSet(next) {
    const match = choices.find((item) => String(item.setNo) === String(Number(next)));
    const number = next && match ? Number(match.setNo) : null;
    onChange({
      setText: next,
      setOpen: Boolean(next),
      ...(number !== line.setNo ? { setNo: number, wagonId: null, wagonOpen: false } : {}),
    });
  }

  function pickWagon(id) {
    onChange({ wagonId: id, wagonOpen: false });
    setTimeout(() => bagsRef.current?.focus(), 150);
  }

  return (
    <View style={styles.lineCard}>
      <View style={styles.lineHead}>
        <Text style={styles.lineTitle}>{count > 1 ? `Line ${index + 1}` : 'Load'}</Text>
        {count > 1 ? (
          <Pressable hitSlop={10} onPress={onRemove}>
            <Text style={styles.lineRemove}>Remove</Text>
          </Pressable>
        ) : null}
      </View>

      <Text style={styles.label}>1. Set no</Text>
      <View style={[styles.dropdown, styles.typeRow]}>
        <TextInput
          style={styles.typeInput}
          value={line.setText}
          placeholder="Type or choose set no"
          placeholderTextColor={colors.muted}
          keyboardType="number-pad"
          inputMode="numeric"
          maxLength={2}
          onChangeText={(next) => typeSet(next.replace(/[^0-9]/g, ''))}
        />
        <Pressable hitSlop={12} onPress={() => onChange({ setOpen: !line.setOpen, wagonOpen: false })} style={styles.typeToggle}>
          <View style={[styles.chevron, line.setOpen && styles.chevronUp]} />
        </Pressable>
      </View>
      {unknownSet ? (
        <Text style={styles.typeHint}>Set {typed} is not in this RR. Sets: {choices.map((item) => item.setNo).join(', ') || '—'}</Text>
      ) : null}
      {line.setOpen ? (
        <View style={styles.menu}>
          {visibleSets.map((item) => {
            const typedElsewhere = otherLines
              .filter((other) => Number(other.setNo) === Number(item.setNo))
              .reduce((sum, other) => sum + (Number(other.bags) || 0), 0);
            const avail = item.balanceBags == null ? null : Number(item.balanceBags || 0) + (savedBags.set.get(String(item.setNo)) || 0) - typedElsewhere;
            const on = Number(item.setNo) === Number(line.setNo);
            return (
              <Pressable key={item.setNo} style={[styles.menuItem, on && styles.optionOn]} onPress={() => pickSet(item.setNo)}>
                <Text style={on ? styles.optionOnText : styles.optionText}>
                  {avail == null ? `Set ${item.setNo}` : `Set ${item.setNo} · balance ${avail}`}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      <View style={styles.wagonBagsRow}>
        <View style={styles.wagonCol}>
          <Text style={styles.label}>2. Wagon no</Text>
          <Pressable
            style={[styles.dropdown, !line.setNo && styles.disabled]}
            disabled={!line.setNo}
            onPress={() => onChange({ wagonOpen: !line.wagonOpen, setOpen: false })}
          >
            <Text style={wagon ? styles.dropdownText : styles.dropdownPlaceholder} numberOfLines={1}>
              {wagon?.wagonNo || (line.setNo ? 'Choose wagon' : 'Set first')}
            </Text>
            <View style={[styles.chevron, line.wagonOpen && styles.chevronUp]} />
          </Pressable>
        </View>
        <View style={styles.bagsCol}>
          <Text style={styles.label}>3. Bags</Text>
          <TextInput
            ref={bagsRef}
            style={[styles.input, !wagon && styles.disabled]}
            editable={Boolean(wagon)}
            value={line.bags}
            placeholder="Bags"
            placeholderTextColor={colors.muted}
            keyboardType="number-pad"
            inputMode="numeric"
            onChangeText={(value) => onChange({ bags: value.replace(/[^0-9]/g, '') })}
          />
        </View>
      </View>
      {line.wagonOpen ? (
        <View style={styles.menu}>
          {wagons.map((item) => {
            const avail = Number(item.balanceBags || 0) + (savedBags.wagon.get(Number(item.id)) || 0);
            const on = Number(item.id) === Number(line.wagonId);
            const used = takenWagons.has(Number(item.id));
            return (
              <Pressable
                key={item.id}
                disabled={used}
                style={[styles.menuItem, item.shared && styles.sharedOption, on && styles.optionOn, used && styles.disabled]}
                onPress={() => pickWagon(item.id)}
              >
                <Text style={on ? styles.optionOnText : styles.optionText}>
                  {item.wagonNo} · {avail} left{used ? ' · already on another line' : ''}
                </Text>
                {item.shared ? (
                  <Text style={styles.sharedNote}>Shared · Set {(item.setNos || []).join(' + ')} · one balance</Text>
                ) : null}
              </Pressable>
            );
          })}
          {!wagons.length ? <Text style={styles.menuItem}>This set has no wagons.</Text> : null}
        </View>
      ) : null}

      {wagon ? (
        <View style={styles.balanceCard}>
          {wagon.shared ? (
            <Text style={styles.sharedNote}>Shared wagon · Set {(wagon.setNos || []).join(' + ')} take from the same {wagon.articleCount} bags</Text>
          ) : null}
          <View style={styles.balanceCardRow}>
            <Text style={styles.balanceCardLabel}>Wagon {wagon.wagonNo}</Text>
            <Text style={styles.balanceCardValue}>Total {wagon.articleCount} · Available {wagonAvail}</Text>
          </View>
          {setAvail != null ? (
            <View style={styles.balanceCardRow}>
              <Text style={styles.balanceCardLabel}>Set {set.setNo}</Text>
              <Text style={styles.balanceCardValue}>Total {set.totalBags} · Available {setAvail}</Text>
            </View>
          ) : null}
          <View style={[styles.balanceCardRow, styles.balanceAfter]}>
            <Text style={[styles.balanceCardLabel, styles.strong]}>After this line</Text>
            <Text style={[styles.balanceCardValue, styles.strong, wagonAvail - typedBags < 0 && { color: colors.danger }]}>
              Wagon {wagonAvail - typedBags}{setAvail != null ? ` · Set ${setAvail - typedBags}` : ''}
            </Text>
          </View>
        </View>
      ) : null}
    </View>
  );
}

export default function LoadScreen({ route, navigation }) {
  const [truck, setTruck] = useState(route.params.truck);
  const [lines, setLines] = useState(() => linesOf(route.params.truck));
  const [isEditing, setIsEditing] = useState(false);
  const [editTruckNo, setEditTruckNo] = useState('');
  const [editUnitId, setEditUnitId] = useState(null);
  const [editDeliveryTo, setEditDeliveryTo] = useState('');
  const [editUnitOpen, setEditUnitOpen] = useState(false);
  const [partyUnits, setPartyUnits] = useState(route.params.truck?.partyUnits || []);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const cur = route.params.truck;
    setTruck(cur);
    setLines(cur.load ? [newLine()] : linesOf(cur));
    setIsEditing(false);
    setEditTruckNo(cur.truckNo || '');
    setEditUnitId(cur.unitId || null);
    setEditDeliveryTo(cur.deliveryTo || '');
    setEditUnitOpen(false);
    setPartyUnits(cur.partyUnits || []);
    setError('');
  }, [route.params.truck]);

  // Delivery units for the edit form (small parties list, not every truck).
  useEffect(() => {
    apiOr('/api/party-units', '/api/trucks')
      .then((data) => {
        const allParties = data.parties || [];
        const party = matchParty(allParties, truck.partyName) || allParties.find((p) => p.id === truck.partyId);
        let units = party?.units || [];
        if (!units.length) {
          const seen = new Set();
          const list = [];
          for (const p of allParties) {
            for (const u of (p.units || [])) {
              const key = u.name.trim().toLowerCase();
              if (!seen.has(key)) {
                seen.add(key);
                list.push(u);
              }
            }
          }
          units = list;
        }
        if (units.length) {
          setPartyUnits(units);
          const currentName = (editDeliveryTo || truck.deliveryTo || '').trim().toLowerCase();
          if (currentName) {
            const matched = units.find((u) => u.name.trim().toLowerCase() === currentName);
            if (matched) {
              setEditUnitId(matched.id);
              if (!editDeliveryTo) setEditDeliveryTo(matched.name);
            }
          }
        }
      })
      .catch(() => {});
  }, [truck?.partyName, truck?.partyId, truck?.deliveryTo, editDeliveryTo]);

  // Latest load and set/wagon balances (other phones may have taken bags meanwhile).
  function refreshBalances() {
    // Only this truck and its RR's balances; older servers fall back to the full list.
    return apiOr(`/api/loads/${truck.id}`, '/api/loads')
      .then((data) => {
        const fresh = data.truck || (data.trucks || []).find((t) => t.id === truck.id);
        if (fresh) {
          setTruck((prev) => ({
            ...prev,
            ...fresh,
            trip: prev.trip,
            sets: fresh.sets || prev.sets,
            partyUnits: fresh.partyUnits?.length ? fresh.partyUnits : prev.partyUnits,
          }));
        }
      })
      .catch(() => {});
  }

  useEffect(() => {
    refreshBalances();
  }, [truck?.id]);

  const saved = Boolean(truck.load);
  const choices = setChoices(truck);
  const selectedUnit = partyUnits.find((u) => u.id === editUnitId) || null;
  const savedLines = truck.load?.lines || [];

  // While editing, this truck's saved bags are added back to the balances shown.
  const savedBags = { wagon: new Map(), set: new Map() };
  if (isEditing) {
    for (const line of savedLines) {
      savedBags.wagon.set(Number(line.wagonId), (savedBags.wagon.get(Number(line.wagonId)) || 0) + Number(line.bags || 0));
      savedBags.set.set(String(line.setNo), (savedBags.set.get(String(line.setNo)) || 0) + Number(line.bags || 0));
    }
  }

  const totalTyped = lines.reduce((sum, line) => sum + (Number(line.bags) || 0), 0);

  function changeLine(key, patch) {
    setLines((current) => current.map((line) => (line.key === key ? { ...line, ...patch } : line)));
  }

  function addLine() {
    setLines((current) => [...current.map((line) => ({ ...line, setOpen: false, wagonOpen: false })), newLine()]);
  }

  function removeLine(key) {
    setLines((current) => (current.length > 1 ? current.filter((line) => line.key !== key) : current));
  }

  /** Check every line before saving. Returns the lines to send, or null after showing the problem. */
  function checkedLines() {
    const out = [];
    for (const [index, line] of lines.entries()) {
      const label = lines.length > 1 ? `Line ${index + 1}: ` : '';
      const set = choices.find((item) => Number(item.setNo) === Number(line.setNo));
      const wagon = (set?.wagons || []).find((item) => Number(item.id) === Number(line.wagonId));
      const count = Number(line.bags);
      if (!line.setNo) return fail(`${label}Choose a set number.`);
      if (!wagon) return fail(`${label}Choose the wagon number.`);
      if (!Number.isInteger(count) || count < 1) return fail(`${label}Enter the number of bags.`);
      // What is left in the wagon now, plus this truck's own saved bags there when editing.
      const left = Number(wagon.balanceBags || 0) + (savedBags.wagon.get(Number(wagon.id)) || 0);
      if (count > left) {
        return fail(`${label}Wagon ${wagon.wagonNo} has only ${Math.max(left, 0)} bags left (total ${wagon.articleCount}).`);
      }
      out.push({ setNo: Number(line.setNo), wagonId: Number(wagon.id), bags: count });
    }
    if (new Set(out.map((line) => line.wagonId)).size !== out.length) {
      return fail('The same wagon is chosen on two lines. Put all its bags on one line.');
    }
    return out;
  }

  function fail(message) {
    setError(message);
    return null;
  }

  async function submit() {
    const body = checkedLines();
    if (!body) return;
    setBusy(true);
    setError('');
    try {
      const data = await api('/api/loads', { method: 'POST', body: { truckId: truck.id, lines: body } });
      setTruck((prev) => ({ ...data.truck, trip: prev.trip, partyUnits: data.truck?.partyUnits?.length ? data.truck.partyUnits : partyUnits }));
      setLines([newLine()]);
    } catch (err) {
      setError(err.message);
      refreshBalances();
    } finally {
      setBusy(false);
    }
  }

  function startEditing() {
    setEditTruckNo(truck.truckNo || '');
    setEditUnitId(truck.unitId || null);
    setEditDeliveryTo(truck.deliveryTo || '');
    setLines(linesOf(truck));
    setEditUnitOpen(false);
    setError('');
    setIsEditing(true);
  }

  function cancelEditing() {
    setLines([newLine()]);
    setEditUnitOpen(false);
    setError('');
    setIsEditing(false);
  }

  async function saveEdit() {
    if (!editTruckNo.trim()) {
      setError('Enter the truck number.');
      return;
    }
    const body = checkedLines();
    if (!body) return;
    setBusy(true);
    setError('');
    const resolvedDelivery = selectedUnit?.name || editDeliveryTo || truck.deliveryTo;
    try {
      const data = await api(`/api/loads/${truck.id}`, {
        method: 'PUT',
        body: {
          truckId: truck.id,
          truckNo: editTruckNo.trim().toUpperCase(),
          unitId: editUnitId,
          deliveryTo: resolvedDelivery,
          lines: body,
        },
      });
      setTruck((prev) => ({
        ...prev,
        ...data.truck,
        partyUnits: data.truck?.partyUnits?.length ? data.truck.partyUnits : partyUnits,
      }));
      setLines([newLine()]);
      setIsEditing(false);
      Alert.alert('Saved', 'Load details updated.');
    } catch (err) {
      setError(err.message);
      refreshBalances();
    } finally {
      setBusy(false);
    }
  }

  function deleteLoad() {
    const load = truck.load;
    if (!load) return;
    const detail = (load.lines || []).map((line) => `Set ${line.setNo} · Wagon ${line.wagonNo || '—'} · ${line.bags} bags`);
    Alert.alert(
      'Delete load entry?',
      [
        `Truck ${truck.truckNo} · S.no ${truck.sno} · Trip ${truck.trip || 1}`,
        ...detail,
        '',
        `These ${load.bags} bags go back to the set and wagon balance. The truck entry stays, so you can enter the load again.`,
      ].join('\n'),
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete load',
          style: 'destructive',
          onPress: async () => {
            setBusy(true);
            setError('');
            try {
              const data = await api(`/api/loads/${truck.id}`, { method: 'DELETE' });
              setTruck((current) => ({
                ...current,
                ...(data.truck || {}),
                trip: current.trip,
                partyUnits: current.partyUnits,
                load: null,
              }));
              setLines([newLine()]);
            } catch (err) {
              setError(err.message);
            } finally {
              setBusy(false);
            }
          },
        },
      ]
    );
  }

  async function deleteTruck() {
    setError('');
    try {
      if (await confirmDeleteTruck(truck)) navigation.goBack();
    } catch (err) {
      setError(err.message);
    }
  }

  async function run(action) {
    setError('');
    try {
      await action(truck);
    } catch (err) {
      setError(err.message);
    }
  }

  const displayedDeliveryTo = selectedUnit?.name || editDeliveryTo || truck.deliveryTo;

  const lineEditor = (
    <>
      {lines.map((line, index) => (
        <LoadLine
          key={line.key}
          line={line}
          index={index}
          count={lines.length}
          choices={choices}
          otherLines={lines.filter((item) => item.key !== line.key)}
          savedBags={savedBags}
          onChange={(patch) => changeLine(line.key, patch)}
          onRemove={() => removeLine(line.key)}
        />
      ))}
      <Pressable style={styles.addLine} onPress={addLine}>
        <Text style={styles.addLineText}>+ Add another set / wagon</Text>
      </Pressable>
      <View style={styles.totalRow}>
        <Text style={styles.totalLabel}>Total bags for this truck</Text>
        <Text style={styles.totalValue}>{totalTyped}</Text>
      </View>
    </>
  );

  return (
    <KeyboardScreen>
      <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <View style={styles.card}>
          {isEditing ? (
            <>
              <View style={styles.editHeader}>
                <Text style={styles.editTitle}>Edit Load Entry</Text>
                <Text style={styles.editSub}>S.no: {truck.sno} · Trip {truck.trip || 1}</Text>
              </View>

              <View style={styles.rrBlock}>
                <View style={styles.pair}>
                  <Field label="RR No" value={truck.rrNo} />
                  <Field label="RR Date" value={truck.rrDate} />
                </View>
                <Field label="Party name" value={truck.partyName} />
                <Field label="Commodity" value={truck.commodity} />
              </View>

              <Text style={styles.label}>Truck number</Text>
              <TextInput
                style={styles.input}
                value={editTruckNo}
                autoCapitalize="characters"
                placeholder="Truck number"
                onChangeText={(value) => setEditTruckNo(value.toUpperCase())}
              />

              <Text style={styles.label}>Delivery to</Text>
              <Pressable style={styles.dropdown} onPress={() => setEditUnitOpen((open) => !open)}>
                <Text style={displayedDeliveryTo ? styles.dropdownText : styles.dropdownPlaceholder}>
                  {displayedDeliveryTo || 'Choose delivery to'}
                </Text>
                <View style={[styles.chevron, editUnitOpen && styles.chevronUp]} />
              </Pressable>
              {editUnitOpen ? (
                <View style={styles.menu}>
                  {partyUnits.map((item) => {
                    const isSelected = item.id === editUnitId || item.name.toLowerCase() === (displayedDeliveryTo || '').toLowerCase();
                    return (
                      <Pressable
                        key={item.id}
                        style={[styles.menuItem, isSelected && styles.optionOn]}
                        onPress={() => {
                          setEditUnitId(item.id);
                          setEditDeliveryTo(item.name);
                          setEditUnitOpen(false);
                        }}
                      >
                        <Text style={isSelected ? styles.optionOnText : styles.optionText}>{item.name}</Text>
                      </Pressable>
                    );
                  })}
                  {!partyUnits.length ? <Text style={[styles.menuItem, { color: colors.muted }]}>Loading delivery units…</Text> : null}
                </View>
              ) : null}

              {lineEditor}

              <Pressable style={styles.primary} disabled={busy} onPress={saveEdit}>
                <Text style={styles.primaryText}>{busy ? 'Saving changes…' : 'Save Changes'}</Text>
              </Pressable>
              <Pressable style={styles.cancelButton} disabled={busy} onPress={cancelEditing}>
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </Pressable>
            </>
          ) : (
            <>
              <Details truck={truck} />
              {truck.closed && !saved ? (
                <Text style={styles.pending}>Load not entered. This RR is closed.</Text>
              ) : saved ? (
                <>
                  <View style={styles.savedBox}>
                    {savedLines.map((line, index) => {
                      // A shared wagon (set 1,2) shows both sets, in the shared colour.
                      const lineSet = lineSets(truck.sets, line);
                      return (
                      <View key={line.id || index} style={[styles.savedLine, index > 0 && styles.savedLineBorder, lineSet.shared && styles.savedShared]}>
                        <View style={{ flex: 1 }}>
                          {lineSet.shared ? <Text style={styles.sharedChip}>Shared wagon · Set {lineSet.label}</Text> : null}
                          <Text style={styles.savedTitle}>Set {lineSet.label} · Wagon {line.wagonNo || '—'}</Text>
                          {line.balanceAfter != null ? (
                            <Text style={styles.savedSub}>Wagon balance after this truck: {line.balanceAfter}</Text>
                          ) : null}
                        </View>
                        <Text style={styles.savedBags}>{line.bags} bags</Text>
                      </View>
                      );
                    })}
                    <View style={[styles.savedLine, styles.savedTotal]}>
                      <Text style={styles.savedTitle}>Total bags</Text>
                      <Text style={styles.savedBags}>{truck.load.bags}</Text>
                    </View>
                  </View>
                  <View style={styles.actions}>
                    <Pressable style={[styles.action, styles.editAction]} onPress={startEditing}>
                      <Text style={[styles.actionText, styles.editActionText]}>Edit</Text>
                    </Pressable>
                    {!truck.closed ? (
                      <Pressable style={[styles.action, styles.deleteAction]} disabled={busy} onPress={deleteLoad}>
                        <Text style={[styles.actionText, styles.editActionText]}>Delete load</Text>
                      </Pressable>
                    ) : null}
                    <Pressable style={styles.action} onPress={() => navigation.navigate('LoadView', { truck })}>
                      <Text style={styles.actionText}>View</Text>
                    </Pressable>
                    <Pressable style={styles.action} onPress={() => run(printLoad)}>
                      <Text style={styles.actionText}>Print</Text>
                    </Pressable>
                    <Pressable style={styles.action} onPress={() => run(shareLoad)}>
                      <Text style={styles.actionText}>Share</Text>
                    </Pressable>
                    <Pressable style={styles.action} onPress={() => run(downloadLoad)}>
                      <Text style={styles.actionText}>Download</Text>
                    </Pressable>
                  </View>
                </>
              ) : (
                <>
                  {lineEditor}
                  <Pressable style={styles.primary} disabled={busy} onPress={submit}>
                    <Text style={styles.primaryText}>{busy ? 'Submitting…' : 'Submit'}</Text>
                  </Pressable>
                </>
              )}
            </>
          )}
          {!isEditing && !truck.closed ? (
            <Pressable style={styles.deleteTruck} disabled={busy} onPress={deleteTruck}>
              <Text style={styles.deleteTruckText}>Delete truck and load</Text>
            </Pressable>
          ) : null}
          <View style={styles.buttonRow}>
            <Pressable style={styles.navButton} onPress={() => navigation.goBack()}>
              <Text style={styles.navText}>Back</Text>
            </Pressable>
            <Pressable style={styles.navButton} onPress={() => navigation.navigate('Dashboard')}>
              <Text style={styles.navText}>Home</Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </KeyboardScreen>
  );
}

const styles = StyleSheet.create({
  savedShared: { backgroundColor: SHARED_COLOR.bg, borderLeftWidth: 4, borderLeftColor: SHARED_COLOR.line, borderRadius: 8, paddingHorizontal: 8 },
  sharedChip: { alignSelf: 'flex-start', backgroundColor: SHARED_COLOR.badge, color: '#fff', fontWeight: '800', fontSize: 11, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, overflow: 'hidden', marginBottom: 3 },
  sharedOption: { backgroundColor: SHARED_COLOR.bg, borderLeftWidth: 4, borderLeftColor: SHARED_COLOR.line },
  sharedNote: { color: SHARED_COLOR.badge, fontWeight: '800', fontSize: 12, marginTop: 2 },
  page: { padding: 18 },
  card: { backgroundColor: colors.panel, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: colors.line, gap: 8 },
  rrBlock: { backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.line, borderRadius: 12, padding: 12, gap: 10 },
  pair: { flexDirection: 'row', gap: 12 },
  pairItem: { flex: 1, gap: 2 },
  pairLabel: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  pairValue: { color: colors.ink, fontSize: 16, fontWeight: '700' },
  buttonRow: { flexDirection: 'row', gap: 8, marginTop: 8 },
  navButton: { flex: 1, borderWidth: 1, borderColor: colors.line, backgroundColor: '#fff', borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  navText: { color: colors.ink, fontWeight: '700' },
  label: { marginTop: 8, marginBottom: 4, fontWeight: '700', color: colors.ink },
  deleteTruck: { marginTop: 12, backgroundColor: colors.danger, borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  deleteTruckText: { color: '#fff', fontWeight: '800' },
  input: { backgroundColor: '#fff', borderWidth: 1, borderColor: colors.line, borderRadius: 12, padding: 12, fontWeight: '700', color: colors.ink },
  dropdown: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#fff', borderWidth: 1, borderColor: colors.line, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 12 },
  dropdownText: { flex: 1, fontWeight: '700', color: colors.ink },
  dropdownPlaceholder: { flex: 1, color: colors.muted },
  disabled: { opacity: 0.5 },
  typeRow: { paddingVertical: 0, paddingRight: 4 },
  typeInput: { flex: 1, paddingVertical: 12, fontWeight: '700', color: colors.ink, fontSize: 15 },
  typeToggle: { paddingHorizontal: 12, paddingVertical: 14 },
  typeHint: { color: colors.danger, fontWeight: '600', fontSize: 13, marginTop: 4 },
  chevron: { width: 9, height: 9, borderRightWidth: 2, borderBottomWidth: 2, borderColor: colors.green, transform: [{ rotate: '45deg' }], marginTop: -4, marginLeft: 8 },
  chevronUp: { transform: [{ rotate: '-135deg' }], marginTop: 4 },
  menu: { borderWidth: 1, borderColor: colors.line, borderRadius: 12, overflow: 'hidden', backgroundColor: '#fff', marginTop: 6 },
  menuItem: { padding: 12, borderBottomWidth: 1, borderBottomColor: colors.line },
  optionOn: { backgroundColor: colors.green, borderColor: colors.green },
  optionText: { color: colors.ink },
  optionOnText: { color: colors.onYellow, fontWeight: '700' },
  lineCard: { borderWidth: 1, borderColor: colors.line, backgroundColor: colors.paper, borderRadius: 14, padding: 12, marginTop: 6 },
  lineHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  lineTitle: { fontWeight: '800', color: colors.greenDeep, fontSize: 15 },
  lineRemove: { color: colors.danger, fontWeight: '800' },
  wagonBagsRow: { flexDirection: 'row', gap: 10, alignItems: 'flex-end' },
  wagonCol: { flex: 1.6 },
  bagsCol: { flex: 1 },
  addLine: { borderWidth: 1, borderStyle: 'dashed', borderColor: colors.greenDeep, borderRadius: 12, paddingVertical: 12, alignItems: 'center', marginTop: 8 },
  addLineText: { color: colors.greenDeep, fontWeight: '800' },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: colors.okSoft, borderRadius: 12, padding: 12, marginTop: 8 },
  totalLabel: { fontWeight: '800', color: colors.ink },
  totalValue: { fontWeight: '800', color: colors.ok, fontSize: 18 },
  savedBox: { borderWidth: 1, borderColor: colors.line, borderRadius: 12, overflow: 'hidden', marginTop: 4 },
  savedLine: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 10, backgroundColor: '#fff' },
  savedLineBorder: { borderTopWidth: 1, borderTopColor: colors.line },
  savedTotal: { borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: colors.okSoft, justifyContent: 'space-between' },
  savedTitle: { fontWeight: '800', color: colors.ink },
  savedSub: { color: colors.muted, fontSize: 12, marginTop: 2 },
  savedBags: { fontWeight: '800', color: colors.greenDeep, fontSize: 16 },
  primary: { backgroundColor: colors.green, borderRadius: 14, padding: 14, alignItems: 'center', marginTop: 12 },
  primaryText: { color: colors.onYellow, fontWeight: '700' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  action: { flexGrow: 1, flexBasis: '45%', backgroundColor: colors.green, borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  actionText: { color: colors.onYellow, fontWeight: '700' },
  editAction: { backgroundColor: '#1d4ed8' },
  editActionText: { color: '#ffffff', fontWeight: '800' },
  deleteAction: { backgroundColor: colors.danger },
  editHeader: { backgroundColor: '#eff6ff', borderWidth: 1, borderColor: '#bfdbfe', borderRadius: 12, padding: 12, marginBottom: 4 },
  editTitle: { color: '#1d4ed8', fontSize: 18, fontWeight: '800' },
  editSub: { color: '#3b82f6', fontSize: 13, fontWeight: '700', marginTop: 2 },
  cancelButton: { borderWidth: 1, borderColor: colors.line, backgroundColor: '#fff', borderRadius: 12, paddingVertical: 12, alignItems: 'center', marginTop: 8 },
  cancelButtonText: { color: colors.ink, fontWeight: '700' },
  error: { backgroundColor: colors.dangerSoft, color: colors.danger, padding: 12, borderRadius: 12, marginBottom: 12 },
  pending: { backgroundColor: colors.dangerSoft, color: colors.danger, fontWeight: '700', padding: 12, borderRadius: 12 },
  balanceCard: { backgroundColor: '#f0fdf4', borderWidth: 1, borderColor: '#bbf7d0', borderRadius: 12, padding: 10, gap: 4, marginTop: 8 },
  balanceCardRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  balanceAfter: { marginTop: 4, paddingTop: 6, borderTopWidth: 1, borderTopColor: '#bbf7d0' },
  balanceCardLabel: { fontSize: 13, fontWeight: '700', color: '#166534' },
  balanceCardValue: { fontSize: 13, fontWeight: '600', color: colors.ink, flexShrink: 1, textAlign: 'right' },
  strong: { fontWeight: '800', color: '#166534' },
});
