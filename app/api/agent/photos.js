import crypto from 'crypto';
import { mosyUploadFile, mosyDeleteFile } from '../apiUtils/dataControl/dataUtils';
import { AgentError } from './agentDb';

const MAX_BYTES = 5 * 1024 * 1024;

// checks every photo first, so nothing is written if one is missing or bad
export async function readPhotos(form, labels) {
  const photos = {};
  for (const [key, label] of Object.entries(labels)) {
    const file = form.get(key);
    if (!file?.size) throw new AgentError(`Add the ${label}.`);
    if (file.size > MAX_BYTES) throw new AgentError(`The ${label} is too large.`);
    const head = Buffer.from(await file.slice(0, 3).arrayBuffer());
    if (head.toString('hex') !== 'ffd8ff') throw new AgentError(`The ${label} is not a JPEG photo.`);
    photos[key] = file;
  }
  return photos;
}

// returns { key: storedPath }; names are random so they cannot be guessed
export async function savePhotos(photos) {
  const paths = {};
  for (const [key, file] of Object.entries(photos)) {
    const named = new File([file], `${crypto.randomBytes(16).toString('hex')}.jpg`, { type: 'image/jpeg' });
    paths[key] = await mosyUploadFile(named, 'media/agent');
  }
  return paths;
}

export const removePhotos = (paths) => Promise.all(Object.values(paths).map((p) => mosyDeleteFile(p).catch(() => {})));
