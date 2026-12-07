/**
 * "Academy graduate? Enter your certificate number." Decides whether an
 * applicant earns the Verified Graduate badge.
 *
 * A number on its own proves little (they're printed on public pages), so the
 * badge needs a valid certificate that is either on the applicant's own
 * account or issued in their name. Anything else is kept with a note for the
 * team to check by hand, rather than silently dropped.
 */
import { Certificate } from '../../models/index.js';

const tokens = (name = '') =>
  name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z\s'-]/g, ' ')
    .split(/[\s'-]+/)
    .filter((t) => t.length >= 2);

/** Same person, allowing for order ("Yusuf Amina") and a middle name added or left out. */
export function sameName(a, b) {
  const x = new Set(tokens(a));
  const y = tokens(b);
  if (!x.size || !y.length) return false;
  const shared = y.filter((t) => x.has(t) && t.length >= 3).length;
  return shared >= Math.min(2, x.size, y.length);
}

/**
 * → { state: 'verified' | 'revoked' | 'other_person' | 'not_found', certificate?, note?, summary? }
 * `summary` is safe to show the applicant: programme, grade, year.
 */
export async function checkGraduate({ certNo, userId, name }) {
  const cert = await Certificate.findOne({ certNo }).lean();
  if (!cert) return { state: 'not_found', note: `No certificate numbered ${certNo}.` };
  const summary = { certNo: cert.certNo, programme: cert.snapshot?.programme, grade: cert.grade, year: new Date(cert.issuedAt).getUTCFullYear() };
  if (cert.status !== 'valid') return { state: 'revoked', certificate: cert, summary, note: `Certificate ${cert.certNo} has been revoked.` };
  const mine = userId && String(cert.user) === String(userId);
  if (mine || sameName(cert.snapshot?.name, name)) return { state: 'verified', certificate: cert, summary };
  return {
    state: 'other_person',
    certificate: cert,
    summary,
    note: `Certificate ${cert.certNo} is valid but was issued to “${cert.snapshot?.name}”, not “${name}”. Check before relying on it.`,
  };
}
