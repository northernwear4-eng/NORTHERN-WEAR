import { API_ORIGIN, ApiError, assetUrl } from './api';

/**
 * Uploads a file straight to storage with real progress (XHR, because fetch
 * can't report upload progress). Works with both backends the server can
 * sign for: Cloudinary, or our own local endpoint in development.
 *   params: { provider, uploadUrl, fields, publicId } from an upload-signature call
 */
export function uploadFile(params, file, { onProgress, signal } = {}) {
  return new Promise((resolve, reject) => {
    const form = new FormData();
    Object.entries(params.fields || {}).forEach(([k, v]) => form.append(k, v));
    form.append('file', file);

    const xhr = new XMLHttpRequest();
    const url = params.provider === 'local' ? `${API_ORIGIN}${params.uploadUrl}` : params.uploadUrl;
    xhr.open('POST', url);
    if (params.provider === 'local') xhr.withCredentials = true;
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => {
      let body = {};
      try {
        body = JSON.parse(xhr.responseText);
      } catch {
        /* non-JSON error page */
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        if (params.provider === 'local') return resolve({ publicId: body.data.publicId, url: assetUrl(body.data.url), width: body.data.width, height: body.data.height });
        // Cloudinary: public_id includes our folder prefix; keep our own key.
        return resolve({ publicId: params.publicId, url: body.secure_url, width: body.width, height: body.height });
      }
      const message = body?.error?.message || body?.error || "The upload didn't go through. Please try again.";
      reject(new ApiError({ status: xhr.status, code: body?.error?.code || 'UPLOAD_FAILED', message: typeof message === 'string' ? message : 'Upload failed.' }));
    };
    xhr.onerror = () => reject(new ApiError({ code: 'NETWORK', message: 'The upload was interrupted. Check your connection and try again.' }));
    xhr.onabort = () => reject(new ApiError({ code: 'ABORTED', message: 'Upload cancelled.' }));
    signal?.addEventListener('abort', () => xhr.abort());
    xhr.send(form);
  });
}

/** SHA-256 of a file, so re-uploading the same photo can reuse an earlier result. */
export async function fileHash(file) {
  try {
    const buf = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
  } catch {
    return undefined; // insecure context (plain http on a LAN IP): skip the optimisation
  }
}
