/**
 * A believable recruitment pipeline: applicants at every stage, one Verified
 * Graduate (Amina, certificate NWA-2026-0001), one whose certificate was
 * revoked, a talent-pool entry, and an interview already in the calendar.
 */
const photo = (id, caption) => ({ publicId: `seed/${id}`, url: `https://images.unsplash.com/${id}?w=1200&q=80`, caption });
const P = [
  'photo-1617244147299-5ef406921c35',
  'photo-1620511450270-47162b983078',
  'photo-1620932934121-64b011924f08',
  'photo-1630494693052-5bef2683bcaa',
  'photo-1639646259890-1713ef077f1b',
  'photo-1687052093309-7a14efa58ecb',
  'photo-1763823132521-72f373850de2',
  'photo-1771648761386-beeb4b7d658c',
  'photo-1776880470432-141435e80e0b',
  'photo-1782566208081-6b5135fddf23',
  'photo-1788033955883-e7e938162658',
  'photo-1771587756631-6cffb69fc434',
];
const pick = (from, n) => Array.from({ length: n }, (_, i) => P[(from + i) % P.length]);
const CAPTIONS = ['Front, finished', 'Chest embroidery close-up', 'Inside seams', 'At the fitting', 'Collar detail', 'Pressed and ready'];
const DAY = 86_400_000;

const NEW_PEOPLE = [
  { key: 'kabiru', name: 'Kabiru Sule', email: 'kabiru.sule@example.com', phone: '+2348031112233' },
  { key: 'hadiza', name: 'Hadiza Umar', email: 'hadiza.umar@example.com', phone: '+2348062223344' },
  { key: 'bashir', name: 'Bashir Aliyu', email: 'bashir.aliyu@example.com', phone: '+2348073334455' },
  { key: 'maryam', name: 'Maryam Isa', email: 'maryam.isa@example.com', phone: '+2348084445566' },
  { key: 'nafisa', name: 'Nafisa Bala', email: 'nafisa.bala@example.com', phone: '+2348095556677' },
  { key: 'yahaya', name: 'Yahaya Danladi', email: 'yahaya.danladi@example.com', phone: '+2348106667788' },
];

/** Next weekday at a Kano wall-clock time, at least `minDays` ahead. */
function nextWeekday(days, hhmm, minDays = 2) {
  const [h, m] = hhmm.split(':').map(Number);
  for (let i = minDays; i < minDays + 14; i++) {
    const d = new Date(Date.now() + i * DAY);
    const local = new Date(d.getTime() + 3_600_000);
    if (days.includes(local.getUTCDay())) {
      const ymd = local.toISOString().slice(0, 10);
      return new Date(`${ymd}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00+01:00`);
    }
  }
  return new Date(Date.now() + minDays * DAY);
}

export async function seedCareersProgress({ M, users, password, staffDocs }) {
  const people = { ...users };
  for (const p of NEW_PEOPLE) {
    const u = new M.User({ name: p.name, email: p.email, phone: p.phone, roles: ['customer', 'applicant'], emailVerified: true });
    await u.setPassword(password);
    people[p.key] = await u.save();
  }
  const sadiq = await M.User.findOne({ email: 'sadiq.aliyu@example.com' });
  if (sadiq) people.sadiq = sadiq;

  const jobs = Object.fromEntries((await M.Job.find({}).lean()).map((j) => [j.department === 'Embroidery' ? 'embroiderer' : j.department === 'Front of House' ? 'stylist' : 'master', j]));
  const certs = Object.fromEntries((await M.Certificate.find({}).lean()).map((c) => [c.certNo, c]));
  const admin = users.admin._id;

  const rows = [
    {
      who: 'kabiru', job: 'master', status: 'offer', days: 21, years: 14, rating: 5, location: 'Kano',
      skills: ['Pattern cutting', 'Babban riga', 'Fittings', 'Team leadership'],
      note: 'I have cut babban riga for twenty years, the last eight running my own shop on Zoo Road. I would like to work somewhere that takes the craft as seriously as I do, and teach the next lot.',
      path: ['shortlisted', 'practical_test', 'interview', 'offer'], notes: ['Practical test: cleanest yoke we’ve seen this year.', 'Agreed ₦450k. Starts after Sallah if he accepts.'],
    },
    {
      who: 'ibrahim', job: 'master', status: 'interview', days: 9, years: 9, rating: 4, location: 'Kaduna',
      skills: ['Pattern cutting', 'Babban riga', 'Fittings'],
      note: 'Nine years at the bench in Kaduna, mostly kaftans and senator suits. I want to move to Kano and work on grand robes. Happy to do a practical test.',
      path: ['shortlisted', 'practical_test', 'interview'], notes: ['Good test piece; a little slow on the collar.'], interview: true,
    },
    // Apprentices enrol (and pay) through the Academy, so graduates here are applying for paid work.
    {
      who: 'amina', job: 'embroiderer', status: 'shortlisted', days: 4, years: 1, rating: 4, location: 'Kano',
      skills: ['Hand embroidery', 'Finishing', 'Pressing'], certNo: 'NWA-2026-0001',
      note: 'I finished Foundations of Tailoring with a Distinction and I am in the Masterclass now, where I fell in love with chest embroidery. I would like to do it for you, piece by piece.',
      path: ['shortlisted'],
    },
    {
      who: 'sadiq', job: 'stylist', status: 'applied', days: 2, years: 1, location: 'Kano',
      skills: ['Measurements', 'Customer service', 'Hausa'], certNo: 'NWA-2026-0004',
      note: 'I studied Foundations at the Academy, so I can measure properly and I know what a good fit looks like. I am reliable and I like helping people choose.',
      path: [],
    },
    {
      who: 'yahaya', job: null, status: 'applied', days: 1, years: 0, location: 'Wudil',
      skills: ['Machine sewing', 'Pressing'],
      note: 'I sew trousers and simple kaftans for my neighbours on my mother’s machine. Any work in the workshop, pressing or finishing, and I can start straight away.',
      path: [],
    },
    {
      who: 'hadiza', job: 'embroiderer', status: 'practical_test', days: 12, years: 6, rating: 4, location: 'Kano',
      skills: ['Hand embroidery', 'Traditional motifs', 'Hausa'],
      note: 'I do hand embroidery from home: chest panels, necklines and caps. My mother taught me and I have six years of paid work. Photos of recent pieces attached.',
      path: ['shortlisted', 'practical_test'],
    },
    {
      who: 'nafisa', job: 'embroiderer', status: 'rejected', days: 18, years: 2, rating: 2, location: 'Zaria',
      skills: ['Machine embroidery'],
      note: 'Two years of machine embroidery for a boutique in Zaria.',
      path: ['rejected'], notes: ['Machine work only; the role is hand embroidery. Keep on file.'],
    },
    {
      who: 'bashir', job: 'stylist', status: 'applied', days: 3, years: 3, location: 'Kano',
      skills: ['Customer service', 'Measurements', 'Hausa', 'English'],
      note: 'Three years at a menswear shop in Ado Bayero Mall. I know fabric, I know our customers, and I like helping people choose.',
      path: [],
    },
    {
      who: 'maryam', job: null, status: 'applied', days: 6, years: 4, location: 'Kano',
      skills: ['Pattern cutting', 'Taking measurements', 'English'],
      note: 'I make women’s abaya and kaftans and would love to help North Wear grow its women’s line when the time comes.',
      path: [],
    },
  ];

  let photoIndex = 0;
  const created = [];
  for (const r of rows) {
    const u = people[r.who];
    if (!u) continue;
    const at = new Date(Date.now() - r.days * DAY);
    const history = [{ status: 'applied', at, by: u._id }];
    r.path.forEach((s, i) => history.push({ status: s, at: new Date(at.getTime() + (i + 1) * 2 * DAY), by: admin, emailed: true }));
    const cert = r.certNo ? certs[r.certNo] : null;
    const verified = !!cert && cert.status === 'valid' && String(cert.user) === String(u._id);
    const n = 3 + (photoIndex % 4);
    const portfolio = pick(photoIndex, n).map((id, i) => photo(id, CAPTIONS[i % CAPTIONS.length]));
    photoIndex += 3;
    const doc = await M.Application.create({
      job: r.job ? jobs[r.job]._id : null,
      user: u._id,
      details: { name: u.name, email: u.email, phone: u.phone },
      phone: u.phone,
      location: r.location,
      yearsExperience: r.years,
      coverNote: r.note,
      portfolioImages: portfolio,
      skills: r.skills,
      certNo: r.certNo,
      certificateId: cert?._id,
      verifiedGraduate: verified,
      certificateNote: cert && !verified ? `Certificate ${cert.certNo} has been revoked.` : undefined,
      status: r.status,
      stageHistory: history,
      rating: r.rating,
      rank: at.getTime(),
      notes: (r.notes || []).map((text, i) => ({ by: admin, text, at: new Date(at.getTime() + (i + 2) * DAY) })),
    });
    // createdAt is immutable in Mongoose, so back-date it on the raw collection.
    await M.Application.collection.updateOne({ _id: doc._id }, { $set: { createdAt: at, updatedAt: history.at(-1).at } });
    await M.User.updateOne({ _id: u._id }, { $addToSet: { roles: 'applicant' } });
    created.push(doc);

    if (r.interview) {
      const tutorStaff = staffDocs[1];
      // The next free Mon/Wed/Fri 10:00 slot: a database in use may already have a booking there.
      for (let minDays = 2; minDays < 30; minDays++) {
        const start = nextWeekday([1, 3, 5], '10:00', minDays);
        try {
          await M.Appointment.create({
            type: 'interview',
            start,
            end: new Date(start.getTime() + 45 * 60_000),
            user: u._id,
            staff: tutorStaff._id,
            application: doc._id,
            status: 'confirmed',
            location: 'North Wear Workshop, Kano',
            notes: 'Interview for Master Tailor. Bring two finished pieces.',
          });
          break;
        } catch (err) {
          if (err?.code !== 11000) throw err; // slot taken: try the next one
        }
      }
    }
  }
  return { applications: created.length, verified: created.filter((a) => a.verifiedGraduate).length };
}
