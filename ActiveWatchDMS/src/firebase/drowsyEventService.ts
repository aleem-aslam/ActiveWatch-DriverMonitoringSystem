// src/firebase/drowsyEventService.ts
// The snapshot is a small (192x192) JPEG stored as base64 text,
// far below Firestore's 1 MB document limit (typically ~10-20 KB).
import { addDoc, collection, getFirestore, serverTimestamp } from '@react-native-firebase/firestore';

export type DrowsyEventInput = {
  imageBase64: string;
  ear: number;
  eyesClosedForMs: number;
  drowsyTimeSeconds: number;
};

export async function saveDrowsyEvent(uid: string, event: DrowsyEventInput) {
  return addDoc(collection(getFirestore(), 'users', uid, 'drowsyEvents'), {
    ...event,
    imageMime: 'image/jpeg',
    imageSizePx: 192,
    createdAt: serverTimestamp(),
  });
}