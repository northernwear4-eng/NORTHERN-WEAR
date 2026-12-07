import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ArrowRight, Lock, RefreshCw, UserRound } from 'lucide-react';
import { tryOnApi, qk } from '@/lib/endpoints';
import { assetUrl } from '@/lib/api';
import { uploadFile, fileHash } from '@/lib/upload';
import { useAuth } from '@/hooks/useAuth';
import { useTryOn } from '@/stores/tryOnStore';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { ImageUploader } from '@/components/ui/ImageUploader';
import { PhotoGuide } from './PhotoGuide';
import s from './studio.module.scss';

export function PhotoStep({ onNext }) {
  const { user } = useAuth();
  const photo = useTryOn((st) => st.photo);
  const setPhoto = useTryOn((st) => st.setPhoto);
  const consentLocal = useTryOn((st) => st.consent);
  const setConsent = useTryOn((st) => st.setConsent);
  const savePhoto = useTryOn((st) => st.savePhoto);
  const setSavePhoto = useTryOn((st) => st.setSavePhoto);
  const problem = useTryOn((st) => st.problem);

  const accountConsent = !!user?.consent?.tryOnPhotos;
  const consent = accountConsent || consentLocal;
  const [files, setFiles] = useState([]);
  const [uploadError, setUploadError] = useState(null);
  const [consentError, setConsentError] = useState(problem?.code === 'CONSENT_REQUIRED');
  const [uploading, setUploading] = useState(false);
  const abortRef = useRef(null);

  const saved = useQuery({ queryKey: qk.tryOnPhoto, queryFn: tryOnApi.savedPhoto, enabled: !!user, staleTime: 60_000 });
  const savedPhoto = saved.data && saved.data.publicId !== photo?.publicId ? saved.data : null;

  async function handleFiles(next) {
    const item = next[0];
    setUploadError(null);
    if (!item) {
      abortRef.current?.abort();
      return setFiles([]);
    }
    setFiles([{ ...item, progress: 0 }]);
    setUploading(true);
    abortRef.current = new AbortController();
    try {
      const [params, hash] = await Promise.all([tryOnApi.signature(), fileHash(item.file)]);
      const up = await uploadFile(params, item.file, {
        signal: abortRef.current.signal,
        onProgress: (p) => setFiles([{ ...item, progress: p }]),
      });
      setPhoto({ publicId: up.publicId, url: up.url, hash, width: item.width, height: item.height, source: 'upload' });
      setFiles([]);
    } catch (err) {
      if (err.code !== 'ABORTED') setUploadError(err.message);
      setFiles([]);
    } finally {
      setUploading(false);
    }
  }

  const landscape = photo?.width && photo.height && photo.width > photo.height;

  function next() {
    if (!consent) {
      setConsentError(true);
      document.getElementById('tryon-consent')?.focus();
      return;
    }
    onNext();
  }

  return (
    <div className={s.step}>
      <header className={s.stepHead}>
        <h3 className={s.stepTitle}>Start with a photo of you</h3>
        <p className={s.stepLead}>One full-length photo, head to feet. It stays private to you.</p>
      </header>

      {problem?.code === 'PHOTO_EXPIRED' && (
        <p className={s.notice} role="alert">
          <AlertTriangle size={16} aria-hidden="true" /> {problem.message}
        </p>
      )}

      {photo ? (
        <div className={s.chosen}>
          <div className={s.chosenImg} style={{ aspectRatio: photo.width && photo.height ? `${photo.width}/${photo.height}` : '3/4' }}>
            <img src={assetUrl(photo.url)} alt="Your photo" onError={() => setPhoto(null)} />
          </div>
          <div className={s.chosenBody}>
            <p className={s.chosenTitle}>{photo.source === 'saved' ? 'Your saved photo' : 'Looking good'}</p>
            {landscape ? (
              <p className={s.warn}>
                <AlertTriangle size={15} aria-hidden="true" /> This photo is landscape. A tall, portrait photo usually gives a better result.
              </p>
            ) : (
              <p className={s.muted}>Check your whole body is in the frame, from the top of your head to your feet.</p>
            )}
            <Button variant="secondary" size="sm" iconLeft={<RefreshCw size={15} />} onClick={() => setPhoto(null)}>
              Use a different photo
            </Button>
          </div>
        </div>
      ) : (
        <>
          {savedPhoto && (
            <button type="button" className={s.savedPhoto} onClick={() => setPhoto({ ...savedPhoto, source: 'saved' })}>
              <img src={assetUrl(savedPhoto.url)} alt="" />
              <span>
                <strong>Use my saved photo</strong>
                <span className={s.muted}>One tap, no upload</span>
              </span>
              <ArrowRight size={18} aria-hidden="true" />
            </button>
          )}
          <ImageUploader
            value={files}
            onChange={handleFiles}
            capture="user"
            minHeight={768}
            maxDimension={1600}
            disabled={uploading}
            label="Drop your photo here"
            hint="JPG, PNG, WebP or HEIC · up to 10 MB · at least 768 px tall"
          />
          {uploading && (
            <div className={s.progressRow}>
              <span>Uploading… {files[0]?.progress ?? 0}%</span>
              <Button variant="link" size="sm" onClick={() => abortRef.current?.abort()}>
                Cancel
              </Button>
            </div>
          )}
          {uploadError && (
            <p className={s.error} role="alert">
              {uploadError}
            </p>
          )}
          <PhotoGuide highlight={problem?.code === 'NO_PERSON'} />
        </>
      )}

      <div className={s.consentBox}>
        {!accountConsent && (
          <Checkbox
            id="tryon-consent"
            checked={consentLocal}
            onChange={(e) => {
              setConsent(e.target.checked);
              if (e.target.checked) setConsentError(false);
            }}
            label="I agree North Wear can use this photo to create my try-on"
            description={
              <>
                Your photo is private, never shown to anyone else and deleted automatically after 30 days. <Link to="/faq">How we handle photos</Link>
              </>
            }
            error={consentError ? 'Please tick this box to continue.' : undefined}
          />
        )}
        {user && photo?.source === 'upload' && (
          <Checkbox checked={savePhoto} onChange={(e) => setSavePhoto(e.target.checked)} label="Keep this photo for my next try-on" description="Saved privately to your account. Delete it any time." />
        )}
        {!user && (
          <p className={s.mutedSmall}>
            <UserRound size={13} aria-hidden="true" /> Trying as a guest. Sign in to keep your photo and looks across devices.
          </p>
        )}
      </div>

      <div className={s.actions}>
        <p className={s.privacyNote}>
          <Lock size={13} aria-hidden="true" /> Private and encrypted
        </p>
        <Button onClick={next} disabled={!photo || uploading} iconRight={<ArrowRight size={18} />}>
          Choose a garment
        </Button>
      </div>
    </div>
  );
}
