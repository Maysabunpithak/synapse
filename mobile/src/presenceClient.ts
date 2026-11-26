import { uuid } from 'expo';
import { File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';
import { installationId } from './installationIdentity';

let cachedId: string | undefined;

export function presenceClient() {
  if (Platform.OS !== 'android') throw new Error('Wi-Fi presence is Android-only');
  if (!cachedId) {
    const file = new File(Paths.document, 'installation-id.json');
    cachedId = installationId({ read: () => file.exists ? file.textSync() : null,
      write: text => file.write(text) }, () => uuid.v4());
  }
  const name = [Platform.constants.Brand, Platform.constants.Model].filter(Boolean).join(' ').trim();
  return { client_device_id: cachedId, client_device_name: (name || 'Android').slice(0, 100) };
}
