// PhotoUploader logic (PA3 §4.2.1): validates the file on the client (NFR-03) and uploads it to
// the image storage provider, which returns the public URL sent to the backend as photo_url.
// The provider is Cloudinary (unsigned upload preset), configured in .env.
import { cloudinaryConfig } from './config';

export const MAX_PHOTO_BYTES = 5 * 1024 * 1024; // 5 MB = 5,242,880 bytes (inclusive)
export const ALLOWED_PHOTO_TYPES = ['image/jpeg', 'image/png'];
export const ALLOWED_PHOTO_EXTENSIONS = ['.jpg', '.jpeg', '.png'];
export const PHOTO_ACCEPT = 'image/jpeg,image/png,.jpg,.jpeg,.png';
export const PHOTO_ERROR = 'You can only upload a jpg or png file that doesn\u2019t exceed 5 MB';

/** Returns '' when the file is a JPG/PNG of 1 byte to 5 MB, otherwise the error message. */
export function validatePhotoFile(file) {
  if (!file) return '';
  const name = (file.name || '').toLowerCase();
  const typeOk = ALLOWED_PHOTO_TYPES.includes(file.type);
  const extOk = ALLOWED_PHOTO_EXTENSIONS.some((ext) => name.endsWith(ext));
  if (!typeOk || !extOk) return PHOTO_ERROR;
  if (!file.size || file.size > MAX_PHOTO_BYTES) return PHOTO_ERROR;
  return '';
}

export const isPhotoUploadConfigured = Boolean(cloudinaryConfig.cloudName && cloudinaryConfig.uploadPreset);

/**
 * Uploads a validated photo and resolves with its HTTPS URL.
 * @param {File} file
 * @param {{ fetchImpl?: typeof fetch }} [options]
 */
export async function uploadPhoto(file, { fetchImpl } = {}) {
  const error = validatePhotoFile(file);
  if (!file || error) throw new Error(error || PHOTO_ERROR);
  if (!isPhotoUploadConfigured) {
    throw new Error('Photo upload is not configured (VITE_CLOUDINARY_CLOUD_NAME / VITE_CLOUDINARY_UPLOAD_PRESET).');
  }

  const form = new FormData();
  form.append('file', file);
  form.append('upload_preset', cloudinaryConfig.uploadPreset);

  const doFetch = fetchImpl || globalThis.fetch;
  let response;
  try {
    response = await doFetch(`https://api.cloudinary.com/v1_1/${cloudinaryConfig.cloudName}/image/upload`, {
      method: 'POST',
      body: form,
    });
  } catch {
    throw new Error('The photo could not be uploaded. Check your connection and try again.');
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.secure_url) {
    throw new Error(data?.error?.message || 'The photo could not be uploaded. Please try again.');
  }
  return data.secure_url;
}
