/**
 * Journal stories for the demo. Written as the workshop would write them;
 * replace with your own before launch (Admin → Content → Journal).
 */
const u = (id) => `https://images.unsplash.com/${id}`;
const daysAgo = (n) => new Date(Date.now() - n * 86_400_000);

export const posts = [
  {
    title: 'How to measure for a babban riga at home',
    excerpt: 'A grand robe is mostly air and drape, so two measurements matter more than all the others. Here is how to take them with a friend and a tape.',
    coverImage: u('photo-1771587756631-6cffb69fc434'),
    coverAlt: 'A tailor marking a paper pattern with chalk',
    tags: ['Measurements', 'Babban riga'],
    publishedAt: daysAgo(9),
    body: `A babban riga is forgiving in most places and very unforgiving in two: the **shoulder span** and the **full length**. Get those right and the robe falls the way it should. Get them wrong and no amount of embroidery will save it.

You will need a soft tape, a friend, and the shoes you plan to wear on the day.

## Shoulder span

Stand straight with your arms relaxed. Your friend runs the tape from the bony point of one shoulder, across the back of the neck, to the bony point of the other. Not along the top of the shoulders: across the back, just below the collar.

Most people measure this too tight. Let the tape lie flat against the body without pulling.

## Full length

Wear the shoes. Your friend measures from the top of the shoulder, beside the neck, straight down to where you want the robe to end. For a grand robe that is usually just above the ankle bone; for a wedding, many of our clients like it a finger lower.

## The rest

Chest, neck and sleeve length matter for the kaftan you wear underneath. Our measurement guide has a short video for each one, and you can switch between centimetres and inches at any point.

> If you are not sure, book a measurement visit. It takes twenty minutes and we keep your measurements on file for next time.

We check every set of measurements before we cut. If something looks unusual, a tailor will call you before a single thread is cut.`,
  },
  {
    title: 'Why we still finish buttonholes by hand',
    excerpt: 'A machine buttonhole takes eleven seconds. Ours take twenty minutes each. Malam Sani explains why he will not change.',
    coverImage: u('photo-1788033955883-e7e938162658'),
    coverAlt: 'A craftsman embroidering by hand under a desk lamp',
    tags: ['Craft', 'The workshop'],
    publishedAt: daysAgo(23),
    body: `Walk past the back bench at about four in the afternoon and you will find Malam Sani with a kaftan on his knee and a needle that never seems to stop.

"A machine buttonhole is a hole with thread around it," he says. "A hand buttonhole is a small piece of embroidery that happens to hold a button."

## What the difference looks like

A hand-worked buttonhole has a tiny knot at the edge of every stitch. Together those knots make a firm, raised ridge that does not fray, even after years of washing and pressing. On a heavy brocade the difference is obvious from across the room.

## Why it matters on a kaftan

The front placket of a kaftan is the first thing people see and the part you touch most. It is opened and closed several times a day, every day, for years. Machine buttonholes on our fabrics tend to loosen within a season.

## What it costs

Each one takes about twenty minutes. A kaftan has five; a senator usually six. That time is included in the price of every garment. We have never charged extra for it and we don't plan to.

Our apprentices practise buttonholes for their whole first month. By the end, most of them agree with Malam Sani, even if their fingers don't.`,
  },
  {
    title: 'Dressing the whole family for Sallah, without the last-minute rush',
    excerpt: 'Every year the last two weeks before Sallah are the busiest in the workshop. A simple plan, started six weeks out, makes it calm for everyone.',
    coverImage: u('photo-1788035963488-cbfabe82ed4a'),
    coverAlt: 'A couple in matching olive green Nigerian attire',
    tags: ['Sallah', 'Planning'],
    publishedAt: daysAgo(41),
    body: `Sallah orders arrive in a wave. Most families decide in the last fortnight, which is exactly when our calendar is fullest. Here is the plan we give friends who ask.

## Six weeks out: decide the colours

Choose one main colour for the family and one accent. Matching exactly is lovely in photos but can look like a uniform in person; two related shades usually look richer.

## Five weeks out: fabrics and fittings

Come in to see the fabrics in daylight, or try them on yourself in the app first. Book everyone's measurements on the same morning if you can. Children grow fast, so measure them last.

## Three weeks out: first fitting

The first fitting is where we check length and shoulders. It takes fifteen minutes per person.

## One week out: collect

Garments are pressed and ready to wear. Pay the balance online beforehand and collection takes two minutes.

### A note on caps

Hand-embroidered caps take longer than the robes. If you want a matching cap, order it with the first fitting.

Eid Mubarak in advance, from all of us at the workshop.`,
  },
  {
    title: 'Meet the class of January: eight weeks from first stitch to first kaftan',
    excerpt: 'Twelve students started Foundations of Tailoring in January. Eight weeks later, every one of them walked out wearing something they had made.',
    coverImage: u('photo-1746395592054-dc3aed101f72'),
    coverAlt: 'Students working at sewing machines in a bright classroom',
    tags: ['Academy', 'People'],
    publishedAt: daysAgo(64),
    body: `On the first morning of Foundations, half the class had never threaded a machine. By week eight, every student had cut, sewn and finished a kaftan of their own.

## The first fortnight

Straight seams, then curves, then corners. Nothing glamorous: just hours at the machine until the stitching is even without thinking about it.

## The middle weeks

Pattern drafting is where most students either fall in love with tailoring or decide it is not for them. Drafting a kaftan front from your own measurements is half maths and half patience.

## Final projects

Final projects are judged on fit, finishing and how well the student can explain their choices. This year's class made kaftans, two senators and one very ambitious babban riga.

> "I paid in two parts, which made it possible. Now I'm sewing for my whole family." Yakubu, Foundations graduate

Every graduate receives a certificate with a QR code that anyone can check online. Several have since joined our year-long workshop apprenticeship, where Academy graduates go straight into the next intake.

The next intake opens soon. If you are thinking about it, come and sit in on a class.`,
  },
];

/** Extra questions for the FAQ page (the original six stay first). */
export const moreFaqs = [
  { topic: 'measurements', question: 'Can I change my measurements after I order?', answer: 'Yes, until cutting starts. Edit them from your order page or call us. After cutting, small changes are made at the fitting.' },
  { topic: 'try-on', question: 'What happens to the photo I upload?', answer: 'It is used only to make your try-on. It is stored privately and deleted automatically after 30 days, or immediately if you ask from your account.' },
  { topic: 'try-on', question: 'How many try-ons do I get?', answer: 'Two a day without an account and ten a day with one. If you want more, you can buy a pack of try-ons from your account; they never expire.' },
  { topic: 'payments', question: 'Which payment methods do you take?', answer: 'Cards, bank transfer and USSD through Paystack. You can also pay in person at the workshop.' },
  { topic: 'academy', question: 'Can I pay Academy fees in instalments?', answer: 'Most programmes can be paid in two or three parts. The first part secures your place; we send a reminder before each one is due.' },
  { topic: 'academy', question: 'Do I need my own sewing machine?', answer: 'No. Every student has a machine at the workshop for every session. A starter kit of tools is included in the fee.' },
  { topic: 'careers', question: 'How does the apprenticeship work?', answer: 'It is a year at our bench beside master tailors, and like a traditional apprenticeship you pay a fee to learn, in parts if you like. Basic machine sewing is enough to start; if you have never sewn, begin with Foundations of Tailoring.' },
  { topic: 'general', question: 'Can I visit the workshop without an appointment?', answer: 'Of course, during opening hours. For a fitting or measurements, booking ahead means a tailor is free for you.' },
];

/** Two messages in the admin inbox. */
export const contactMessages = [
  { name: 'Musa Abdullahi', email: 'musa.abdullahi@example.com', phone: '08031234567', topic: 'fitting', message: 'Salam, can I bring my son for a fitting on Saturday morning? He needs a kaftan for a wedding in three weeks.', status: 'new', createdAt: daysAgo(1) },
  { name: 'Ngozi Eze', email: 'ngozi@example.com', topic: 'press', message: 'Hello, I write for a fashion magazine in Lagos and would love to feature your hand-finished babban riga in our February issue. Who is the best person to speak to?', status: 'new', createdAt: daysAgo(3) },
];
