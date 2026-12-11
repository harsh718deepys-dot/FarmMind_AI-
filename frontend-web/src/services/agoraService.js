// Agora RTC SDK Integration for Farmer–Expert Audio/Video Consultation
// Reads VITE_AGORA_APP_ID (and optional VITE_AGORA_TEMP_TOKEN) from environment.

import AgoraRTC from 'agora-rtc-sdk-ng';

export function isAgoraConfigured() {
  return Boolean(import.meta.env.VITE_AGORA_APP_ID);
}

export function createAgoraClient() {
  return AgoraRTC.createClient({ mode: 'rtc', codec: 'vp8' });
}

export async function joinConsultationRoom({ client, channel, localVideoContainer, onRemoteUser }) {
  const appId = import.meta.env.VITE_AGORA_APP_ID;
  if (!appId) {
    throw new Error('Agora App ID (VITE_AGORA_APP_ID) is not configured in .env.');
  }

  let token = import.meta.env.VITE_AGORA_TEMP_TOKEN || null;
  const backendBase = import.meta.env.VITE_API_BASE_URL || '';
  if (!token && backendBase) {
    const res = await fetch(`${backendBase}/api/v1/agora/token?channel=${encodeURIComponent(channel)}`);
    if (res.ok) {
      const data = await res.json();
      token = data.token || null;
    }
  }

  client.on('user-published', async (user, mediaType) => {
    await client.subscribe(user, mediaType);
    onRemoteUser?.(user, mediaType);
  });

  await client.join(appId, channel, token, null);
  const [micTrack, camTrack] = await AgoraRTC.createMicrophoneAndCameraTracks();
  if (localVideoContainer) {
    camTrack.play(localVideoContainer);
  }
  await client.publish([micTrack, camTrack]);

  return { micTrack, camTrack };
}

export async function leaveConsultationRoom({ client, micTrack, camTrack }) {
  micTrack?.stop();
  micTrack?.close();
  camTrack?.stop();
  camTrack?.close();
  if (client) {
    await client.leave();
  }
}
