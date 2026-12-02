import { Alert } from 'react-native';
import { api } from './api';

/** Ask first, then delete the truck entry and its load entry. Resolves true when deleted. */
export function confirmDeleteTruck(truck) {
  const load = truck.load?.bags
    ? `Its load entry (${truck.load.bags} bags, set ${truck.load.setNo}) will also be deleted.`
    : 'Its load entry, if entered, will also be deleted.';
  const message = [
    `Truck ${truck.truckNo} · S.no ${truck.sno} · Trip ${truck.trip || 1}`,
    truck.rrNo ? `RR ${truck.rrNo}` : '',
    '',
    load,
    '',
    'This cannot be undone. Later trucks in this RR will be renumbered.',
  ].filter((line, index) => line || index > 1).join('\n');

  return new Promise((resolve, reject) => {
    Alert.alert(
      'Delete truck?',
      message,
      [
        { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => api(`/api/trucks/${truck.id}`, { method: 'DELETE' }).then(() => resolve(true), reject),
        },
      ],
      { cancelable: true, onDismiss: () => resolve(false) }
    );
  });
}
