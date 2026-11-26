const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  ANDROID_VOICE_AUDIO_SOURCE,
  WEB_VOICE_AUDIO_CONSTRAINTS,
} = require('../src/voiceAudioOptions.ts');

test('Android captures voice with the recognition microphone source', () => {
  assert.equal(ANDROID_VOICE_AUDIO_SOURCE, 'voice_recognition');
});

test('web capture requests available voice cleanup processing', () => {
  assert.deepEqual(WEB_VOICE_AUDIO_CONSTRAINTS, {
    echoCancellation: { ideal: true },
    noiseSuppression: { ideal: true },
    autoGainControl: { ideal: true },
  });
});
