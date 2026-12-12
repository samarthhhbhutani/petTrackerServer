import { Alert, Platform } from 'react-native';

// Alert.alert does nothing in the browser, so use window.alert there.
export function notify(title, message) {
  if (Platform.OS === 'web') { window.alert(`${title}\n\n${message}`); return; }
  Alert.alert(title, message);
}
