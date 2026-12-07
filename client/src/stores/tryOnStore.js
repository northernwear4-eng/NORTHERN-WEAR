import { create } from 'zustand';
import { persist } from 'zustand/middleware';

const PHOTO_TTL = 50 * 60 * 1000; // signed preview URLs last an hour

/**
 * The Try-On Studio's state lives here, not in the component, so:
 *  - the studio can open as a sheet from any page and pick up where it left off,
 *  - closing the sheet never cancels a running job (a watcher keeps listening),
 *  - a refresh restores the photo, garment and running job.
 */
export const useTryOn = create(
  persist(
    (set, get) => ({
      isOpen: false,
      step: 'photo', // 'photo' | 'garment' (job views are derived from `job.status`)
      styleSlug: null,
      fabricId: null,
      selections: null,
      photo: null, // { publicId, url, hash, width, height, at }
      jobId: null,
      streamToken: null,
      job: null,
      slow: false,
      readyUnseen: false,
      consent: false,
      savePhoto: true,
      problem: null, // { code, message } for quota / consent / expired-photo problems

      /** Open the studio, optionally pre-selecting a garment. */
      openStudio({ styleSlug, fabricId, selections } = {}) {
        const s = get();
        const garmentChanged = styleSlug && (styleSlug !== s.styleSlug || (fabricId || null) !== s.fabricId);
        const next = { isOpen: true, readyUnseen: false, problem: null };
        if (styleSlug) Object.assign(next, { styleSlug, fabricId: fabricId || null, selections: selections || null });
        // A new garment while an old result is showing: start a fresh look with the same photo.
        if (garmentChanged && s.job && s.job.status !== 'processing' && s.job.status !== 'queued') {
          Object.assign(next, { jobId: null, job: null, streamToken: null, slow: false });
        }
        if (!s.job || garmentChanged) next.step = s.photo ? 'garment' : 'photo';
        set(next);
      },
      /** Open straight onto an existing job (from the gallery or the ready pill). */
      openJob(job, streamToken) {
        set({ isOpen: true, jobId: job.id, job, streamToken: streamToken || get().streamToken, readyUnseen: false, problem: null, styleSlug: job.style?.slug || get().styleSlug });
      },
      close() {
        set({ isOpen: false });
      },

      setStep: (step) => set({ step, problem: null }),
      setPhoto: (photo) => set({ photo: photo ? { ...photo, at: Date.now() } : null, problem: null }),
      setGarment: ({ styleSlug, fabricId = null, selections = null }) => set({ styleSlug, fabricId, selections }),
      setConsent: (consent) => set({ consent }),
      setSavePhoto: (savePhoto) => set({ savePhoto }),
      setProblem: (problem) => set({ problem }),

      startJob(job, streamToken) {
        set({ jobId: job.id, job, streamToken, slow: false, readyUnseen: false, problem: null });
      },
      updateJob(job) {
        const s = get();
        if (job.id !== s.jobId) return;
        const justFinished = job.status === 'succeeded' && s.job?.status !== 'succeeded';
        const onStudioPage = typeof window !== 'undefined' && window.location.pathname === '/try-on';
        set({ job, readyUnseen: justFinished && !s.isOpen && !onStudioPage ? true : s.readyUnseen, slow: job.status === 'succeeded' || job.status === 'failed' ? false : s.slow });
      },
      markSlow: () => set({ slow: true }),
      /** Back to choosing (keeps the photo). */
      newLook(step = 'garment') {
        set({ jobId: null, job: null, streamToken: null, slow: false, step, problem: null });
      },
      /** Start over completely: used after deleting photos. */
      reset() {
        set({ jobId: null, job: null, streamToken: null, photo: null, step: 'photo', slow: false, readyUnseen: false, problem: null });
      },
    }),
    {
      name: 'nw-tryon',
      version: 1,
      partialize: (s) => ({
        step: s.step,
        styleSlug: s.styleSlug,
        fabricId: s.fabricId,
        selections: s.selections,
        photo: s.photo,
        jobId: s.jobId,
        streamToken: s.streamToken,
        consent: s.consent,
        savePhoto: s.savePhoto,
      }),
      // Signed photo previews expire: forget old ones rather than show a broken image.
      merge: (persisted, current) => {
        const p = { ...(persisted || {}) };
        if (p.photo && Date.now() - (p.photo.at || 0) > PHOTO_TTL) p.photo = null;
        return { ...current, ...p };
      },
    }
  )
);

export const isRunning = (job) => job && (job.status === 'queued' || job.status === 'processing');
