// PhotoUploader rules – NFR-03, PA4 TC-12, TC-13, TC-14.
import { describe, expect, it, vi } from 'vitest';
import { makeFile } from '../test/utils';
import { MAX_PHOTO_BYTES, PHOTO_ERROR, uploadPhoto, validatePhotoFile } from './photo';

describe('validatePhotoFile', () => {
  it('TC-12: accepts a JPG of exactly 5 MB (5,242,880 bytes)', () => {
    expect(MAX_PHOTO_BYTES).toBe(5242880);
    expect(validatePhotoFile(makeFile('photo_5MB.jpg', 'image/jpeg', 5242880))).toBe('');
  });

  it('TC-13: rejects 5 MB + 1 byte', () => {
    expect(validatePhotoFile(makeFile('photo_5MB_plus.jpg', 'image/jpeg', 5242881))).toBe(PHOTO_ERROR);
  });

  it('TC-14: rejects formats other than JPG / PNG', () => {
    expect(validatePhotoFile(makeFile('document.pdf', 'application/pdf', 1000))).toBe(PHOTO_ERROR);
    expect(validatePhotoFile(makeFile('image.gif', 'image/gif', 1000))).toBe(PHOTO_ERROR);
    expect(validatePhotoFile(makeFile('fake.jpg', 'image/gif', 1000))).toBe(PHOTO_ERROR);
  });

  it('accepts PNG and rejects an empty (0-byte) file', () => {
    expect(validatePhotoFile(makeFile('item.PNG', 'image/png', 1024))).toBe('');
    expect(validatePhotoFile(makeFile('empty.jpg', 'image/jpeg', 0))).toBe(PHOTO_ERROR);
  });
});

describe('uploadPhoto', () => {
  it('posts the file to the unsigned upload preset and returns the HTTPS URL', async () => {
    const fetchImpl = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ secure_url: 'https://res.cloudinary.com/x.jpg' }) });
    const url = await uploadPhoto(makeFile('photo.jpg', 'image/jpeg', 1000), { fetchImpl });

    expect(url).toBe('https://res.cloudinary.com/x.jpg');
    const [endpoint, init] = fetchImpl.mock.calls[0];
    expect(endpoint).toBe('https://api.cloudinary.com/v1_1/test-cloud/image/upload');
    expect(init.body.get('upload_preset')).toBe('test-preset');
  });

  it('never uploads an invalid file', async () => {
    const fetchImpl = vi.fn();
    await expect(uploadPhoto(makeFile('big.jpg', 'image/jpeg', 6 * 1024 * 1024), { fetchImpl })).rejects.toThrow(PHOTO_ERROR);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('reports a failed upload', async () => {
    const fetchImpl = vi.fn().mockResolvedValue({ ok: false, json: async () => ({ error: { message: 'Upload preset not found' } }) });
    await expect(uploadPhoto(makeFile('photo.jpg', 'image/jpeg', 1000), { fetchImpl })).rejects.toThrow('Upload preset not found');
  });
});
