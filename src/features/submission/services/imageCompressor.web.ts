import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { fitWithin } from '../domain/photoSize';

/** Longest side after compression (brief §13). */
export const MAX_PHOTO_SIDE = 1280;
/** JPEG quality after compression (brief §13). */
export const PHOTO_QUALITY = 0.7;
/** The backend rejects images over 5 MB (API_CONTRACT §6.1). */
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

export interface PhotoFile {
  uri: string;
  width: number;
  height: number;
}

/**
 * Web fallback for imageCompressor.ts (avoids expo-file-system's native File class).
 */
export async function compressPhoto(photo: PhotoFile): Promise<PhotoFile> {
  const resize = fitWithin(photo.width, photo.height, MAX_PHOTO_SIDE);
  const context = ImageManipulator.manipulate(photo.uri);
  if (resize) context.resize(resize);
  const image = await context.renderAsync();
  try {
    const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: PHOTO_QUALITY });
    return { uri: saved.uri, width: saved.width, height: saved.height };
  } finally {
    image.release();
    context.release();
  }
}
