export const WEB_VOICE_AUDIO_CONSTRAINTS = {
  echoCancellation: { ideal: true },
  noiseSuppression: { ideal: true },
  autoGainControl: { ideal: true },
} satisfies MediaTrackConstraints;

export const ANDROID_VOICE_AUDIO_SOURCE = "voice_recognition" as const;
