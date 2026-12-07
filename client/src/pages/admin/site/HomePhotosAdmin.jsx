import { useRef, useState } from 'react';
import { useFormContext, useWatch } from 'react-hook-form';
import clsx from 'clsx';
import { ImagePlus, Loader2, RotateCcw } from 'lucide-react';
import { adminCatalogueApi } from '@/lib/endpoints';
import { assetUrl } from '@/lib/api';
import { uploadFile } from '@/lib/upload';
import { HOME_PHOTO_DEFAULTS, HOME_PHOTO_GROUPS } from '@/config/homePhotos';
import { Button, Input } from '@/components/ui';
import { Img } from '@/components/ui/Img';
import { SettingCard, err } from './shared';
import s from './site.module.scss';

const TYPES = /^image\/(jpeg|png|webp)$/;
const MAX_MB = 10;

/**
 * One home page photo: shows what the site shows now (the replacement, or the original),
 * uploads a new one straight to storage, and asks for a description where it matters.
 * Nothing changes on the site until the card is saved.
 */
function PhotoSlot({ slot }) {
  const { control, setValue, register, formState } = useFormContext();
  const name = `value.${slot.key}`;
  const current = useWatch({ control, name });
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState(null);
  const [over, setOver] = useState(false);
  const input = useRef(null);
  const altId = `photo-alt-${slot.key}`;

  const shown = current?.url ? assetUrl(current.url) : HOME_PHOTO_DEFAULTS[slot.key].src;
  const busy = progress !== null;

  async function upload(file) {
    setError(null);
    if (!file) return;
    if (!TYPES.test(file.type)) return setError('Use a JPG, PNG or WebP photo.');
    if (file.size > MAX_MB * 1024 * 1024) return setError(`That photo is over ${MAX_MB} MB. Try a smaller one.`);
    setProgress(0);
    try {
      const params = await adminCatalogueApi.signature('home');
      const up = await uploadFile(params, file, { onProgress: setProgress });
      setValue(name, { url: up.url, alt: '' }, { shouldDirty: true });
      // Ask for the description straight away, while the photo is in mind.
      if (!slot.decorative) requestAnimationFrame(() => document.getElementById(altId)?.focus());
    } catch (e) {
      setError(e.message || 'That upload didn’t finish. Try again.');
    } finally {
      setProgress(null);
    }
  }

  return (
    <div className={s.photoSlot}>
      <div
        className={clsx(s.photoThumb, over && s.photoOver)}
        onDragOver={(e) => (e.preventDefault(), setOver(true))}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          if (!busy) upload(e.dataTransfer.files?.[0]);
        }}
      >
        <Img src={shown} alt="" ratio={slot.ratio} sizes="220px" position="50% 25%" />
        {current?.url && <span className={s.photoBadge}>New</span>}
        {busy && (
          <span className={s.photoBusy} role="progressbar" aria-label={`Uploading the ${slot.label} photo`} aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
            <Loader2 className={s.spin} size={20} aria-hidden="true" /> {progress}%
          </span>
        )}
      </div>
      <p className={s.photoLabel}>{slot.label}</p>
      <div className={s.photoActions}>
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="visually-hidden" tabIndex={-1} aria-hidden="true" onChange={(e) => (upload(e.target.files?.[0]), (e.target.value = ''))} />
        <Button size="sm" variant="secondary" iconLeft={<ImagePlus />} onClick={() => input.current?.click()} disabled={busy} aria-label={`Replace the ${slot.label} photo`}>
          Replace
        </Button>
        {current?.url && (
          <Button size="sm" variant="ghost" iconLeft={<RotateCcw />} onClick={() => setValue(name, null, { shouldDirty: true })} disabled={busy} aria-label={`Use the original ${slot.label} photo`}>
            Original
          </Button>
        )}
      </div>
      {error && (
        <p className={s.rowError} role="alert">
          {error}
        </p>
      )}
      {err(formState.errors, `${name}.url`) && <p className={s.rowError}>{err(formState.errors, `${name}.url`)}</p>}
      {current?.url && !slot.decorative && <Input id={altId} label="Describe the photo" placeholder="A man in a white babban riga" maxLength={200} error={err(formState.errors, `${name}.alt`)} {...register(`${name}.alt`)} />}
    </div>
  );
}

function PhotoGroups() {
  return HOME_PHOTO_GROUPS.map((g) => (
    <fieldset key={g.title} className={s.fieldset}>
      <legend>{g.title}</legend>
      {g.hint && <p className={s.footnote}>{g.hint}</p>}
      <div className={s.photoGrid}>
        {g.slots.map((slot) => (
          <PhotoSlot key={slot.key} slot={slot} />
        ))}
      </div>
    </fieldset>
  ));
}

export function HomePhotos({ value }) {
  return (
    <SettingCard
      settingKey="home.photos"
      value={value || {}}
      title="Home page photos"
      description="Replace any photo on the home page with your own. Drop a photo on a tile, or choose Replace. Anything you leave keeps its original photo."
      footnote="Photos go live when you save. Shared links can take a day to show a new hero photo."
      savedMessage="Saved: the home page has your photos"
    >
      {() => <PhotoGroups />}
    </SettingCard>
  );
}
