// PhotoUploader (PA3 §4.2.1): file picker with preview and client-side JPG/PNG ≤ 5 MB check.
// It only keeps the selected File; the form uploads it on submit with uploadPhoto() (lib/photo.js).
import { useEffect, useId, useRef, useState } from 'react';
import { PHOTO_ACCEPT, validatePhotoFile } from '../lib/photo';

/**
 * @param {object} props
 * @param {{ file: File|null, url: string|null }} props.value  new file, or URL of the saved photo
 * @param {(value: {file: File|null, url: string|null}, error: string) => void} props.onChange
 * @param {string} [props.error]  message shown under the control (validation or "required")
 */
export default function PhotoUploader({ label = 'Photo', required = false, value, onChange, error, hint, disabled }) {
  const id = useId();
  const inputRef = useRef(null);
  const file = value?.file || null;
  const [previewUrl, setPreviewUrl] = useState(null);

  // Preview only files that passed validation; revoke object URLs to avoid leaks.
  useEffect(() => {
    if (!file || validatePhotoFile(file) || typeof URL.createObjectURL !== 'function') {
      setPreviewUrl(null);
      return undefined;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const shownUrl = previewUrl || (!file ? value?.url : null);

  function handleSelect(event) {
    const selected = event.target.files?.[0];
    event.target.value = ''; // allow re-selecting the same file
    if (!selected) return;
    onChange({ file: selected, url: null }, validatePhotoFile(selected));
  }

  function handleRemove() {
    onChange({ file: null, url: null }, '');
  }

  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;

  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium text-slate-700">
        {label}
        {required ? (
          <span className="ml-0.5 text-red-600" aria-hidden="true">*</span>
        ) : (
          <span className="ml-1 font-normal text-slate-500">(optional)</span>
        )}
      </label>

      <div
        className={`flex flex-col gap-3 rounded-lg border border-dashed p-3 sm:flex-row sm:items-center ${
          error ? 'border-red-400 bg-red-50/40' : 'border-slate-300 bg-white'
        }`}
      >
        <div className="h-28 w-full overflow-hidden rounded-md bg-slate-100 sm:w-40">
          {shownUrl ? (
            <img src={shownUrl} alt="Selected item" className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full items-center justify-center text-xs text-slate-400">No photo</div>
          )}
        </div>
        <div className="flex flex-1 flex-col gap-2 text-sm">
          {file && <p className="truncate text-slate-700" title={file.name}>{file.name}</p>}
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-secondary" onClick={() => inputRef.current?.click()} disabled={disabled}>
              {file || value?.url ? 'Change photo' : 'Choose photo'}
            </button>
            {(file || value?.url) && (
              <button type="button" className="btn text-slate-600 hover:bg-slate-100" onClick={handleRemove} disabled={disabled}>
                Remove
              </button>
            )}
          </div>
          <p id={hintId} className="text-xs text-slate-500">
            {hint || 'JPG or PNG, up to 5 MB.'}
          </p>
        </div>
        <input
          ref={inputRef}
          id={id}
          type="file"
          accept={PHOTO_ACCEPT}
          className="sr-only"
          onChange={handleSelect}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${errorId} ${hintId}` : hintId}
        />
      </div>

      {error && (
        <p id={errorId} className="text-xs font-medium text-red-600" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
