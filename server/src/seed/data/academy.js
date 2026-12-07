import { img } from './media.js';

export const programmes = [
  {
    title: 'Foundations of Tailoring',
    level: 'beginner',
    durationWeeks: 8,
    mode: 'in_person',
    fee: 150000,
    instalmentPlan: { allowed: true, parts: 2 },
    summary: 'Never sewn before? Start here. In eight weeks you will go from threading a machine to sewing a finished kaftan you can wear.',
    outcomes: [
      'Set up, thread and maintain an industrial straight-stitch machine',
      'Take accurate body measurements and record them properly',
      'Cut and sew a lined kaftan and a pair of wando from scratch',
      'Finish seams cleanly so your work looks professional inside and out',
    ],
    curriculum: [
      { week: 1, title: 'The machine and the needle', topics: ['Machine safety and threading', 'Straight lines and curves', 'Hand stitches every tailor needs'] },
      { week: 2, title: 'Measuring a body', topics: ['The 14 key measurements', 'Ease and why it matters', 'Recording a measurement card'] },
      { week: 3, title: 'Fabrics and cutting', topics: ['Grain, nap and shrinkage', 'Laying out a pattern', 'Cutting without waste'] },
      { week: 4, title: 'Seams and finishes', topics: ['French and flat-felled seams', 'Overlocking', 'Pressing as you sew'] },
      { week: 5, title: 'The wando', topics: ['Drafting trousers', 'Drawstring and elastic waists', 'Hemming'] },
      { week: 6, title: 'The kaftan body', topics: ['Drafting the body block', 'Setting sleeves', 'Side pockets'] },
      { week: 7, title: 'Necklines', topics: ['Facings and plackets', 'Round and V necklines', 'Simple neckline embroidery'] },
      { week: 8, title: 'Final project', topics: ['Sew a complete kaftan set', 'Fitting on a classmate', 'Presentation day'] },
    ],
    kitIncluded: ['Tape measure and tailor’s chalk', 'Fabric scissors', '6 yards of practice fabric', 'Workbook'],
    coverImage: img('photo-1746395592054-dc3aed101f72', 'Students sewing at machines in a workshop'),
    certificateRules: { minAttendancePct: 80, mustPassAllPracticals: true, passMarkPct: 50, finalProject: true },
    faqs: [
      { q: 'Do I need my own machine?', a: 'No. Every student has a machine in the workshop for every session.' },
      { q: 'Can I pay in two parts?', a: 'Yes: half to secure your seat and half by the start of week four.' },
    ],
    cohorts: [
      { key: 'foundationsPast', suffix: '(Weekday mornings)', startWeeksAgo: 22, schedule: [{ day: 1, start: '09:00', end: '12:00' }, { day: 3, start: '09:00', end: '12:00' }, { day: 5, start: '09:00', end: '11:00' }], capacity: 16, enrolledCount: 0, status: 'completed' },
      { name: 'January 2027 (Weekday mornings)', start: '2027-01-11', schedule: [{ day: 1, start: '09:00', end: '12:00' }, { day: 3, start: '09:00', end: '12:00' }, { day: 5, start: '09:00', end: '11:00' }], capacity: 16, enrolledCount: 11 },
      { name: 'March 2027 (Weekends)', start: '2027-03-06', schedule: [{ day: 6, start: '10:00', end: '15:00' }], capacity: 16, enrolledCount: 3 },
    ],
  },
  {
    title: 'Kaftan & Babban Riga Masterclass',
    level: 'intermediate',
    durationWeeks: 6,
    mode: 'hybrid',
    fee: 220000,
    instalmentPlan: { allowed: true, parts: 2 },
    summary: 'For tailors who can already sew. Learn how we draft, cut and finish the grand robe, including traditional chest embroidery layouts.',
    outcomes: [
      'Draft a babban riga pattern to individual measurements',
      'Plan and transfer traditional embroidery layouts',
      'Line and finish a yoke the way the best Kano workshops do',
      'Price your work properly',
    ],
    curriculum: [
      { week: 1, title: 'Anatomy of the grand robe', topics: ['Proportions and drape', 'Fabric choice: voile, brocade, shadda'] },
      { week: 2, title: 'Drafting', topics: ['The body block', 'Sleeve openings and gussets'] },
      { week: 3, title: 'Embroidery layouts', topics: ['Traditional motifs', 'Transferring a design', 'Machine vs. hand'] },
      { week: 4, title: 'Construction', topics: ['Lining the yoke', 'Pocket placement', 'Weighted hems'] },
      { week: 5, title: 'The inner set', topics: ['Matching kaftan and wando', 'Caps'] },
      { week: 6, title: 'Final project and pricing', topics: ['Complete robe', 'Costing your time and materials'] },
    ],
    kitIncluded: ['Embroidery transfer kit', 'Pattern paper', 'Workbook'],
    coverImage: img('photo-1788033955883-e7e938162658', 'Woman embroidering fabric under a desk lamp'),
    certificateRules: { minAttendancePct: 85, mustPassAllPracticals: true, passMarkPct: 60, finalProject: true },
    faqs: [
      { q: 'How good do I need to be already?', a: 'You should be able to sew a straight seam and finish a simple kaftan. If you are not sure, message us a photo of something you have made.' },
      { q: 'What does “hybrid” mean here?', a: 'Theory and pattern lessons are online, so you can watch them at home. Construction and embroidery sessions are in the workshop.' },
      { q: 'Can I bring my own machine?', a: 'You can, but you do not need to. Every student has an industrial machine for each session.' },
    ],
    cohorts: [
      { key: 'masterclassNow', suffix: '', startWeeksAgo: 4, schedule: [{ day: 2, start: '14:00', end: '17:00' }, { day: 4, start: '14:00', end: '17:00' }], capacity: 12, enrolledCount: 0, status: 'running' },
      { name: 'February 2027', start: '2027-02-08', schedule: [{ day: 2, start: '14:00', end: '17:00' }, { day: 4, start: '14:00', end: '17:00' }], capacity: 12, enrolledCount: 12, status: 'full' }],
  },
  {
    title: 'Pattern Drafting & Fashion Design Diploma',
    level: 'advanced',
    durationWeeks: 24,
    mode: 'hybrid',
    fee: 600000,
    instalmentPlan: { allowed: true, parts: 3 },
    summary: 'Six months that take you from tailor to designer: flat pattern drafting, grading, womenswear, suiting and building a small collection.',
    outcomes: ['Draft and grade blocks for menswear and womenswear', 'Construct a half-canvassed jacket', 'Design and produce a five-piece capsule collection', 'Present a professional portfolio'],
    curriculum: Array.from({ length: 6 }, (_, i) => ({
      week: i * 4 + 1,
      title: ['Blocks and grading', 'Womenswear', 'Suiting', 'Draping', 'Collection development', 'Portfolio and showcase'][i],
      topics: [['Bodice and trouser blocks', 'Grading sizes'], ['Gowns and abayas', 'Bias cutting'], ['Canvas and structure', 'Jacket construction'], ['Draping on the stand', 'Creative cutting'], ['Research and sketching', 'Sampling'], ['Photographing your work', 'Showcase night']][i],
    })),
    kitIncluded: ['Half-scale dress form', 'Pattern master ruler set', 'Portfolio book'],
    coverImage: img('photo-1771587756631-6cffb69fc434', 'Person drawing on a clothing pattern'),
    certificateRules: { minAttendancePct: 80, mustPassAllPracticals: true, passMarkPct: 60, finalProject: true },
    faqs: [
      { q: 'Is the diploma recognised?', a: 'It is a North Wear Academy diploma. Every certificate has a number and a public verification page, so employers can check it in seconds.' },
      { q: 'Can I pay in three parts?', a: 'Yes. One part secures your seat; the other two fall at the end of months two and four.' },
      { q: 'What happens at the showcase?', a: 'You present your five-piece collection to an audience of tailors, buyers and families. Many graduates take their first orders that night.' },
    ],
    cohorts: [{ name: 'April 2027 Diploma', start: '2027-04-05', schedule: [{ day: 1, start: '10:00', end: '14:00' }, { day: 4, start: '10:00', end: '14:00' }], capacity: 10, enrolledCount: 4 }],
  },
];

/*
 * Public sample clips stand in for lesson videos in development. Replace them
 * with the academy's own recordings (any direct .mp4 link works).
 */
const SAMPLE_VIDEOS = [
  'https://storage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4',
  'https://storage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4',
  'https://storage.googleapis.com/gtv-videos-bucket/sample/ForBiggerJoyrides.mp4',
];

function notesFor(topic, type, week) {
  if (type === 'video')
    return `Watch this before class. Pause whenever you need to; the video remembers where you stopped.

Watch for:
- How the tutor holds the fabric and keeps it moving evenly
- Where the hands are, and where they are not
- The order of steps: it matters more than speed

Bring your questions about “${topic}” to the next session.`;
  if (type === 'pattern')
    return `Print the pattern sheet at 100% (not “fit to page”) and check the 5 cm test square with your tape measure before you cut anything.

Steps:
- Write your own measurements in the boxes at the top
- Draft the lines in pencil first, then go over them in pen
- Mark the grainline and notches before cutting

Bring the sheet to week ${week}’s class so your tutor can check it.`;
  return `${topic} is one of those things that looks simple and isn’t. Read this before class and you will get far more out of the practical.

Key points:
- Work slowly the first time; speed comes on its own
- Press every seam as you go. A good iron does half the tailoring
- If something looks wrong, stop and ask. Unpicking is part of learning

Keep notes in your workbook: you will want them when you are sewing for customers.`;
}

/** Builds lessons and assignments from the curriculum so every week has content. */
export function lessonsFor(programme) {
  let v = 0;
  return programme.curriculum.flatMap((wk) =>
    wk.topics.map((topic, i) => {
      const type = i === 0 ? 'video' : i === 1 ? 'reading' : 'pattern';
      return {
        week: wk.week,
        order: i,
        title: topic,
        type,
        durationMin: type === 'video' ? 12 : type === 'pattern' ? 20 : 8,
        content: notesFor(topic, type, wk.week),
        videoUrl: type === 'video' ? SAMPLE_VIDEOS[v++ % SAMPLE_VIDEOS.length] : undefined,
      };
    })
  );
}

export function assignmentsFor(programme) {
  const practicals = programme.curriculum.slice(1, -1).filter((_, i) => i % 2 === 0);
  const list = practicals.map((wk) => ({
    week: wk.week,
    title: `Practical: ${wk.title}`,
    brief: `Photograph your finished practical for “${wk.title}” from the front, back and inside seams.`,
    rubric: [
      { criterion: 'Accuracy to measurements', maxScore: 10 },
      { criterion: 'Seam quality', maxScore: 10 },
      { criterion: 'Finishing and pressing', maxScore: 10 },
    ],
    dueOffsetDays: 7,
    isPractical: true,
  }));
  const last = programme.curriculum.at(-1);
  list.push({
    week: last.week,
    title: 'Final project',
    brief: 'Produce and present your final garment. Include fitting photos and a short note on what you would change.',
    rubric: [
      { criterion: 'Fit', maxScore: 20 },
      { criterion: 'Construction', maxScore: 20 },
      { criterion: 'Finishing', maxScore: 20 },
      { criterion: 'Presentation', maxScore: 10 },
    ],
    dueOffsetDays: 5,
    isPractical: true,
    isFinalProject: true,
  });
  return list;
}
