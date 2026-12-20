import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import type { Box } from './types';

export type Photo = { uri: string; width: number; height: number; base64: string };

/** Lets the shopper choose a photo, or take one. Null when they cancel. */
export async function pickPhoto(camera: boolean): Promise<string | null> {
  if (camera) {
    const p = await ImagePicker.requestCameraPermissionsAsync();
    if (!p.granted) throw new Error('camera');
  }
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1 };
  const r = camera ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  if (r.canceled || !r.assets || !r.assets[0]) return null;
  return r.assets[0].uri;
}

/** Turns the photo upright, at most 1280 pixels on its long side, as a JPEG, like the website does. */
export async function preparePhoto(uri: string): Promise<Photo> {
  const full = await ImageManipulator.manipulate(uri).renderAsync();
  const k = Math.min(1, 1280 / Math.max(full.width, full.height));
  const ref = k < 1 ? await ImageManipulator.manipulate(full).resize({ width: Math.round(full.width * k), height: Math.round(full.height * k) }).renderAsync() : full;
  const out = await ref.saveAsync({ format: SaveFormat.JPEG, compress: 0.85, base64: true });
  if (!out.base64) throw new Error('image');
  return { uri: out.uri, width: out.width, height: out.height, base64: stripPrefix(out.base64) };
}

/** Cuts one piece out of the photo, with a little room around it. */
export async function cropPiece(photo: Photo, box: Box | null | undefined, maxEdge: number, withData: boolean) {
  let x = 0, y = 0, w = photo.width, h = photo.height;
  if (box) {
    const pad = 0.06;
    x = Math.max(0, (box.x - pad * box.w) * photo.width);
    y = Math.max(0, (box.y - pad * box.h) * photo.height);
    w = Math.min(photo.width - x, Math.max(64, box.w * (1 + 2 * pad) * photo.width));
    h = Math.min(photo.height - y, Math.max(64, box.h * (1 + 2 * pad) * photo.height));
  }
  const k = Math.min(1, maxEdge / Math.max(w, h));
  const ref = await ImageManipulator.manipulate(photo.uri)
    .crop({ originX: Math.round(x), originY: Math.round(y), width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) })
    .resize({ width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) })
    .renderAsync();
  const out = await ref.saveAsync({ format: SaveFormat.JPEG, compress: withData ? 0.85 : 0.8, base64: withData });
  return { uri: out.uri, base64: out.base64 ? stripPrefix(out.base64) : '' };
}

/** A profile photo: a square from the middle of the picture, small enough to upload (at most 200,000 characters). */
export async function facePhoto(uri: string): Promise<Photo> {
  const full = await ImageManipulator.manipulate(uri).renderAsync();
  const side = Math.min(full.width, full.height);
  for (const [edge, q] of [[480, 0.85], [400, 0.75], [320, 0.7]] as const) {
    const ref = await ImageManipulator.manipulate(full)
      .crop({ originX: Math.round((full.width - side) / 2), originY: Math.round((full.height - side) / 2), width: side, height: side })
      .resize({ width: Math.min(edge, side), height: Math.min(edge, side) })
      .renderAsync();
    const out = await ref.saveAsync({ format: SaveFormat.JPEG, compress: q, base64: true });
    if (!out.base64) throw new Error('image');
    const b64 = stripPrefix(out.base64);
    if (b64.length <= 200_000 || edge === 320) return { uri: out.uri, width: out.width, height: out.height, base64: b64 };
  }
  throw new Error('image');
}

/** A photo of an item for sale: upright, at most 1200 pixels, small enough to upload (about 330 KB). */
export async function listingPhoto(uri: string): Promise<Photo> {
  const full = await ImageManipulator.manipulate(uri).renderAsync();
  for (const [edge, q] of [[1200, 0.8], [1000, 0.7], [800, 0.6]] as const) {
    const k = Math.min(1, edge / Math.max(full.width, full.height));
    const ref = k < 1 ? await ImageManipulator.manipulate(full).resize({ width: Math.round(full.width * k), height: Math.round(full.height * k) }).renderAsync() : full;
    const out = await ref.saveAsync({ format: SaveFormat.JPEG, compress: q, base64: true });
    if (!out.base64) throw new Error('image');
    const b64 = stripPrefix(out.base64);
    if (b64.length <= 440_000 || edge === 800) return { uri: out.uri, width: out.width, height: out.height, base64: b64 };
  }
  throw new Error('image');
}

const stripPrefix = (b64: string) => b64.replace(/^data:image\/\w+;base64,/, '');
