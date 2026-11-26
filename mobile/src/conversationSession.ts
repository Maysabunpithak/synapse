import { uuid } from 'expo';

// Each app runtime / browser tab has its own short-lived conversation.
let sessionId: string | undefined;
export function conversationSession() {
  return sessionId ??= uuid.v4();
}
