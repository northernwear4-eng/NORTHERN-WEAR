/**
 * The browser's own guest id, sent with every API call as X-Guest-Id.
 *
 * The API also keeps a guest cookie, but when the site and the API live on different hosts many
 * browsers (Safari on every iPhone, private windows, Brave, strict Chrome) refuse it as a
 * third-party cookie. Without this id a guest's bag, try-ons and uploads would belong to nobody,
 * and vanish the moment they sign up. It is only ever a random UUID; it identifies a bag, not a person.
 */
const KEY = 'nw_gid';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A v4 UUID, even where crypto.randomUUID isn't available (plain http on a phone's LAN address). */
function uuid() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

let memo = null;

/** This browser's guest id, made on first use. Null on the server (prerendering) or if storage is off. */
export function getGuestId() {
  if (memo) return memo;
  if (typeof window === 'undefined') return null;
  try {
    let id = window.localStorage.getItem(KEY);
    if (!id || !UUID.test(id)) {
      id = uuid();
      window.localStorage.setItem(KEY, id);
    }
    memo = id;
  } catch {
    // Storage blocked: keep one id for this visit at least.
    memo = uuid();
  }
  return memo;
}
