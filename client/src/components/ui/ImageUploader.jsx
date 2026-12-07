import { useCallback, useEffect, useState } from 'react';
import { useDropzone } from 'react-dropzone';
import imageCompression from 'browser-image-compression';
import clsx from 'clsx';
import { Camera, ChevronLeft, ChevronRight, ImagePlus, Loader2, X } from 'lucide-react';
import s from './ImageUploader.module.scss';

const ACCEPT = { 'image/jpeg': [], 'image/png': [], 'image/webp': [], 'image/heic': ['.heic'], 'image/heif': ['.heif'] };

const readDimensions = (file) =>
  new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
      URL.revokeObjectURL(url);
    };
    img.onerror = () => {
      resolve(null);
      URL.revokeObjectURL(url);
    };
    img.src = url;
  });

/**
 * Drag-and-drop / pick / camera uploader. Compresses in the browser before
 * anything is uploaded, so phones on slow networks upload ~300 KB, not 6 MB.
 *
 * value: [{ id, file, preview, width, height, progress?, error? }]
 * onChange(nextValue)  ·  maxFiles  ·  maxSizeMB  ·  minHeight  ·  maxDimension
 * capture: 'user' | 'environment' shows a "Take a photo" button on phones.
 * reorderable: drag thumbnails (or use the arrow buttons) to change the order.
 */
export function ImageUploader({
  value = [],
  onChange,
  maxFiles = 1,
  maxSizeMB = 10,
  minHeight,
  maxDimension = 1600,
  capture,
  label = 'Drop a photo here',
  hint = 'JPG, PNG or WebP, up to 10 MB',
  disabled,
  reorderable = false,
  className,
}) {
  const [busy, setBusy] = useState(false);
  const [dragFrom, setDragFrom] = useState(null);
  const [announce, setAnnounce] = useState('');
  const [error, setError] = useState(null);
  const multiple = maxFiles > 1;

  // Free object URLs when items are removed or the component unmounts.
  useEffect(() => () => value.forEach((v) => v.preview && URL.revokeObjectURL(v.preview)), []); // eslint-disable-line react-hooks/exhaustive-deps

  const process = useCallback(
    async (files) => {
      setError(null);
      const room = multiple ? maxFiles - value.length : 1;
      if (room <= 0) return setError(`You can add up to ${maxFiles} photos.`);
      setBusy(true);
      const accepted = [];
      for (const file of files.slice(0, room)) {
        if (file.size > maxSizeMB * 1024 * 1024) {
          setError(`"${file.name}" is over ${maxSizeMB} MB. Try a smaller photo.`);
          continue;
        }
        try {
          const compressed = await imageCompression(file, { maxWidthOrHeight: maxDimension, maxSizeMB: 1, useWebWorker: true, fileType: 'image/jpeg', initialQuality: 0.85 });
          const dims = await readDimensions(compressed);
          if (!dims) throw new Error('decode');
          if (minHeight && dims.height < minHeight) {
            setError(`This photo is a little small (${dims.height}px tall). Please use one at least ${minHeight}px tall.`);
            continue;
          }
          const out = new File([compressed], file.name.replace(/\.\w+$/, '.jpg'), { type: 'image/jpeg' });
          accepted.push({ id: crypto.randomUUID(), file: out, preview: URL.createObjectURL(out), ...dims });
        } catch {
          setError(`We couldn't read "${file.name}". If it's an iPhone HEIC photo, try sharing it as a JPG.`);
        }
      }
      setBusy(false);
      if (accepted.length) onChange?.(multiple ? [...value, ...accepted] : accepted);
    },
    [maxDimension, maxFiles, maxSizeMB, minHeight, multiple, onChange, value]
  );

  const { getRootProps, getInputProps, isDragActive, open } = useDropzone({
    accept: ACCEPT,
    multiple,
    disabled: disabled || busy,
    noClick: true,
    onDrop: (acceptedFiles, rejections) => {
      if (rejections.length && !acceptedFiles.length) setError('That file type is not supported. Please use a JPG, PNG or WebP photo.');
      if (acceptedFiles.length) process(acceptedFiles);
    },
  });

  const remove = (id) => {
    const item = value.find((v) => v.id === id);
    if (item?.preview) URL.revokeObjectURL(item.preview);
    onChange?.(value.filter((v) => v.id !== id));
  };

  const move = (from, to) => {
    if (to < 0 || to >= value.length || from === to) return;
    const next = [...value];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    onChange?.(next);
    setAnnounce(`Photo moved to position ${to + 1} of ${next.length}`);
  };
  const full = value.length >= maxFiles;

  return (
    <div className={clsx(s.wrap, className)}>
      {!full && (
        <div {...getRootProps({ className: clsx(s.zone, isDragActive && s.active, disabled && s.disabled) })}>
          <input {...getInputProps()} aria-label={label} />
          <div className={s.icon} aria-hidden="true">
            {busy ? <Loader2 className={s.spin} /> : <ImagePlus />}
          </div>
          <p className={s.label}>{busy ? 'Preparing your photo…' : isDragActive ? 'Drop to add' : label}</p>
          <p className={s.hint}>{hint}</p>
          <div className={s.actions}>
            <button type="button" className={s.pick} onClick={open} disabled={disabled || busy}>
              Choose {multiple ? 'photos' : 'a photo'}
            </button>
            {capture && (
              <label className={clsx(s.pick, s.camera)}>
                <Camera size={16} aria-hidden="true" /> Take a photo
                <input type="file" accept="image/*" capture={capture} className="visually-hidden" onChange={(e) => e.target.files?.length && process([...e.target.files])} />
              </label>
            )}
          </div>
        </div>
      )}

      {error && (
        <p className={s.error} role="alert">
          {error}
        </p>
      )}

      {value.length > 0 && (
        <ul className={clsx(s.previews, !multiple && s.single)}>
          {value.map((v, i) => (
            <li
              key={v.id}
              className={clsx(s.preview, reorderable && s.draggable, dragFrom === i && s.dragging)}
              draggable={reorderable && !disabled}
              onDragStart={reorderable ? (e) => (setDragFrom(i), e.dataTransfer.setData('text/plain', String(i)), (e.dataTransfer.effectAllowed = 'move')) : undefined}
              onDragOver={reorderable ? (e) => e.preventDefault() : undefined}
              onDrop={reorderable ? (e) => (e.preventDefault(), e.stopPropagation(), move(dragFrom ?? Number(e.dataTransfer.getData('text/plain')), i), setDragFrom(null)) : undefined}
              onDragEnd={reorderable ? () => setDragFrom(null) : undefined}
            >
              <img src={v.preview || v.url} alt={reorderable ? `Photo ${i + 1}` : 'Selected upload preview'} draggable={false} />
              {reorderable && value.length > 1 && (
                <>
                  <span className={s.position} aria-hidden="true">
                    {i + 1}
                  </span>
                  <span className={s.moves}>
                    <button type="button" onClick={() => move(i, i - 1)} disabled={i === 0 || disabled} aria-label={`Move photo ${i + 1} earlier`}>
                      <ChevronLeft size={16} />
                    </button>
                    <button type="button" onClick={() => move(i, i + 1)} disabled={i === value.length - 1 || disabled} aria-label={`Move photo ${i + 1} later`}>
                      <ChevronRight size={16} />
                    </button>
                  </span>
                </>
              )}
              {typeof v.progress === 'number' && v.progress < 100 && (
                <div className={s.progress} role="progressbar" aria-valuenow={v.progress} aria-valuemin={0} aria-valuemax={100} aria-label="Upload progress">
                  <span style={{ width: `${v.progress}%` }} />
                </div>
              )}
              <button type="button" className={s.remove} onClick={() => remove(v.id)} aria-label={reorderable ? `Remove photo ${i + 1}` : 'Remove photo'} disabled={disabled}>
                <X size={16} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {reorderable && (
        <span className="visually-hidden" aria-live="polite">
          {announce}
        </span>
      )}
    </div>
  );
}
