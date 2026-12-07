import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { groupHours } from '@northwear/shared/hours';
import { contentApi, qk } from '@/lib/endpoints';
import { site as defaults, applySiteContent } from '@/config/site';

/**
 * The business details, opening hours and home page wording an admin edits in
 * Settings and Content. The last copy is kept in this browser, so returning
 * visitors see the right details at once; first visits start from the built-in
 * defaults and update quietly when the request lands.
 */
const KEY = 'nw-site';

const cached = () => {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY));
    if (raw?.business) applySiteContent(raw);
    return raw?.business ? raw : undefined;
  } catch {
    return undefined;
  }
};

export const siteQuery = {
  queryKey: qk.site,
  queryFn: async () => {
    const data = await contentApi.site();
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
    } catch {
      /* private mode: fine, we just won't remember */
    }
    applySiteContent(data);
    return data;
  },
  initialData: cached,
  initialDataUpdatedAt: 0, // always check for a newer copy
  staleTime: 5 * 60_000,
};

/** "14 Bompai Road, Nassarawa, Kano" → ['14 Bompai Road', 'Nassarawa, Kano'] */
const addressLines = (address) => {
  const [first, ...rest] = String(address).split(',');
  return [first.trim(), rest.join(',').trim()].filter(Boolean);
};

/** A short, stable id for an announcement, so a new message shows again after someone dismissed the old one. */
const hash = (s) => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7).toString(36);

export function toSite(data) {
  if (!data?.business) return { ...defaults, rawHours: null, home: null, tryOnCredits: { enabled: true } };
  const b = data.business;
  const a = data.home?.announcement;
  return {
    ...defaults,
    name: b.name,
    city: b.city,
    address: addressLines(b.address),
    addressLine: b.address,
    mapQuery: b.mapQuery || b.address,
    phone: b.phone,
    whatsapp: b.whatsapp,
    email: b.email,
    social: { ...defaults.social, ...Object.fromEntries(Object.entries(b.social || {}).filter(([, v]) => v)) },
    hours: groupHours(data.hours),
    rawHours: data.hours,
    announcement: a?.enabled && a.text ? { id: hash(a.text), text: a.text, cta: a.ctaLabel && a.ctaTo ? { label: a.ctaLabel, to: a.ctaTo } : null } : null,
    home: data.home,
    tryOnCredits: data.tryOnCredits || { enabled: true },
  };
}

export function useSite() {
  const { data } = useQuery(siteQuery);
  return useMemo(() => toSite(data), [data]);
}
