import { KeyboardAvoidingView, StyleSheet } from 'react-native';
import { useHeaderHeight } from '@react-navigation/elements';

/**
 * Keeps form fields above the phone keyboard.
 * The app is edge-to-edge on Android, so the window no longer shrinks for the keyboard;
 * this view adds bottom padding the size of the keyboard instead, so the ScrollView /
 * list inside can scroll every field (including the last one) into view.
 */
export default function KeyboardScreen({ children }) {
  const headerHeight = useHeaderHeight();
  return (
    <KeyboardAvoidingView style={styles.fill} behavior="padding" keyboardVerticalOffset={headerHeight}>
      {children}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
});
