import { TRYON_ERRORS } from '@northwear/shared/constants';

/** A provider failure, classified so the worker knows whether to retry. */
export class ProviderError extends Error {
  constructor(code, message, { retryable = false, raw } = {}) {
    super(message);
    this.code = code;
    this.retryable = retryable;
    this.raw = raw;
  }
}

/** What the customer sees for each failure. Specific, kind, and always with a next step. */
export const FRIENDLY = {
  [TRYON_ERRORS.NO_PERSON]: "We couldn't see a full body in this photo. Try one taken head to feet, facing the camera.",
  [TRYON_ERRORS.BAD_IMAGE]: "We couldn't read this photo. Please try a different one.",
  [TRYON_ERRORS.MODERATION]: "This photo can't be used for try-on. Please choose a different one.",
  [TRYON_ERRORS.TIMEOUT]: 'This took longer than it should. Please try again in a moment.',
  [TRYON_ERRORS.PROVIDER_UNAVAILABLE]: "Try-on is resting for a moment on our side. Please try again shortly. We've been told.",
  [TRYON_ERRORS.FAILED]: 'Something went wrong while creating your look. Please try again.',
};

export const transient = (message, raw) => new ProviderError(TRYON_ERRORS.FAILED, message, { retryable: true, raw });
