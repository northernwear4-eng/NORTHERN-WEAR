/**
 * Shared enums and constants. The server uses them in Mongoose schemas and the
 * client uses them for labels, filters and badges, so a status can never drift
 * between the two.
 */

/** Builds a frozen enum object plus a plain array of its values. */
const makeEnum = (values) => Object.freeze({ ...Object.fromEntries(values.map((v) => [v.toUpperCase(), v])), values });

export const ROLES = makeEnum(['customer', 'student', 'applicant', 'tutor', 'staff', 'admin']);

export const ROLE_LABELS = {
  customer: 'Customer',
  student: 'Student',
  applicant: 'Applicant',
  tutor: 'Tutor',
  staff: 'Staff',
  admin: 'Admin',
};

export const ORDER_STATUS = makeEnum([
  'awaiting_measurements',
  'received',
  'confirmed',
  'cutting',
  'sewing',
  'fitting',
  'finishing',
  'ready',
  'delivered',
  'cancelled',
]);

/** The production stages a garment moves through, in order (used by tracking + Kanban). */
export const ORDER_STAGES = ['received', 'confirmed', 'cutting', 'sewing', 'fitting', 'finishing', 'ready', 'delivered'];

export const ORDER_STATUS_LABELS = {
  awaiting_measurements: 'Awaiting measurements',
  received: 'Order received',
  confirmed: 'Confirmed',
  cutting: 'Cutting',
  sewing: 'Sewing',
  fitting: 'Fitting',
  finishing: 'Finishing',
  ready: 'Ready',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

export const PAYMENT_PLAN = makeEnum(['full', 'deposit']);
export const PAYMENT_STATUS = makeEnum(['pending', 'success', 'failed', 'abandoned', 'refunded']);
export const PAYMENT_PURPOSE = makeEnum(['order', 'enrolment', 'tryon_credits']);
export const PAYMENT_PROVIDERS = makeEnum(['paystack', 'flutterwave', 'stripe', 'mock', 'manual']);
export const MANUAL_PAYMENT_METHODS = { cash: 'Cash', transfer: 'Bank transfer', pos: 'POS' };
export const PAYMENT_PLAN_LABELS = { full: 'Pay in full', deposit: 'Pay a deposit now' };
export const PAYMENT_STATUS_LABELS = { pending: 'Pending', success: 'Paid', failed: 'Failed', abandoned: 'Abandoned', refunded: 'Refunded' };

/** Orders still being made (shown on the Kanban). */
export const ORDER_ACTIVE_STATUSES = ['awaiting_measurements', 'received', 'confirmed', 'cutting', 'sewing', 'fitting', 'finishing', 'ready'];

/** What each stage means to the customer, shown under the timeline step. */
export const ORDER_STATUS_DESCRIPTIONS = {
  awaiting_measurements: 'We need your measurements before we can cut.',
  received: 'Your order and payment are in. We are checking the details.',
  confirmed: 'Your tailor has your measurements and fabric reserved.',
  cutting: 'Your fabric is being cut to your pattern.',
  sewing: 'Your garment is being sewn and embroidered.',
  fitting: 'Time to try it on, so we can adjust anything that needs it.',
  finishing: 'Final pressing, buttons and checks.',
  ready: 'Your garment is ready for pickup or delivery.',
  delivered: 'Collected or delivered. We hope you wear it well.',
  cancelled: 'This order was cancelled.',
};

/**
 * A Market-only order never visits the cutting table: it is packed, then collected or delivered.
 * The team can still move it through any status; customers see this shorter journey.
 */
export const MARKET_ORDER_STAGES = ['received', 'ready', 'delivered'];
const MARKET_STATUS_LABELS = { received: 'Order received', ready: 'Packed and ready', delivered: 'Delivered' };
const MARKET_STATUS_DESCRIPTIONS = {
  received: 'Your order and payment are in. We’re packing your items.',
  confirmed: 'Your items are set aside and being packed.',
  ready: 'Packed and ready for pickup or delivery.',
  delivered: 'Collected or delivered. Enjoy them.',
};
/** The label for a status, worded for the kind of order ('tailored', 'market' or 'mixed'). */
export const statusLabel = (status, kind) => (kind === 'market' && MARKET_STATUS_LABELS[status]) || ORDER_STATUS_LABELS[status];
/** What a status means to the customer, worded for the kind of order. */
export const statusDescription = (status, kind) => (kind === 'market' && MARKET_STATUS_DESCRIPTIONS[status]) || ORDER_STATUS_DESCRIPTIONS[status];

export const APPOINTMENT_TYPES = makeEnum(['fitting', 'consultation', 'measurement', 'home_visit', 'interview', 'practical_test']);
/** What customers can book themselves; interviews and practical tests are arranged by the team. */
export const CUSTOMER_APPOINTMENT_TYPES = makeEnum(['fitting', 'consultation', 'measurement', 'home_visit']);
export const APPOINTMENT_STATUS = makeEnum(['pending', 'confirmed', 'completed', 'cancelled', 'no_show']);
export const APPOINTMENT_TYPE_LABELS = {
  fitting: 'Fitting',
  consultation: 'Style consultation',
  measurement: 'Measurement at the workshop',
  home_visit: 'Home measurement visit',
  interview: 'Interview',
  practical_test: 'Practical test',
};
export const APPOINTMENT_STATUS_LABELS = { pending: 'Pending', confirmed: 'Confirmed', completed: 'Completed', cancelled: 'Cancelled', no_show: 'No-show' };
/** Minutes per appointment type. */
export const APPOINTMENT_DURATIONS = { fitting: 30, consultation: 45, measurement: 30, home_visit: 90, interview: 45, practical_test: 120 };
/** Business time zone. Nigeria has no daylight saving, so a fixed offset is exact. */
export const BUSINESS_TZ = 'Africa/Lagos';
export const BUSINESS_UTC_OFFSET_MIN = 60;

export const STYLE_CATEGORIES = makeEnum([
  'kaftan',
  'babban_riga',
  'agbada',
  'senator',
  'suit',
  'shirt',
  'trouser',
  'abaya',
  'gown',
  'bridal',
  'kids',
  'cap',
]);

export const STYLE_CATEGORY_LABELS = {
  kaftan: 'Kaftans',
  babban_riga: 'Babban Riga',
  agbada: 'Agbada',
  senator: 'Senator',
  suit: 'Suits',
  shirt: 'Shirts',
  trouser: 'Trousers',
  abaya: 'Abaya',
  gown: 'Gowns',
  bridal: 'Bridal',
  kids: 'Kids',
  cap: 'Caps',
};

export const GENDERS = makeEnum(['men', 'women', 'unisex', 'boys', 'girls']);
export const MEASUREMENT_UNITS = makeEnum(['cm', 'in']);
export const MEASUREMENT_SOURCES = makeEnum(['self', 'in_person']);

/** Every measurement we may capture, in the order the wizard asks for them. */
export const MEASUREMENT_FIELDS = [
  'neck', 'chest', 'waist', 'hips', 'shoulder', 'sleeve', 'bicep', 'wrist',
  'shirtLength', 'kaftanLength', 'agbadaLength', 'trouserLength', 'inseam',
  'thigh', 'knee', 'ankle', 'capSize',
];

export const TRYON_STATUS = makeEnum(['queued', 'processing', 'succeeded', 'failed', 'expired']);
export const TRYON_CATEGORIES = makeEnum(['upper', 'lower', 'full']);

export const PROGRAMME_LEVELS = makeEnum(['beginner', 'intermediate', 'advanced']);
export const PROGRAMME_MODES = makeEnum(['in_person', 'online', 'hybrid']);
export const COHORT_STATUS = makeEnum(['open', 'full', 'running', 'completed']);
export const LESSON_TYPES = makeEnum(['video', 'reading', 'pattern', 'live']);
export const ENROLLMENT_STATUS = makeEnum(['pending_payment', 'active', 'completed', 'withdrawn']);
export const SUBMISSION_STATUS = makeEnum(['submitted', 'graded', 'resubmit']);
export const ATTENDANCE_METHODS = makeEnum(['qr', 'manual']);
export const CERTIFICATE_STATUS = makeEnum(['valid', 'revoked']);

export const PROGRAMME_LEVEL_LABELS = { beginner: 'Beginner', intermediate: 'Intermediate', advanced: 'Advanced' };
export const PROGRAMME_MODE_LABELS = { in_person: 'In person, Kano', online: 'Online', hybrid: 'Hybrid' };
export const COHORT_STATUS_LABELS = { open: 'Enrolling', full: 'Full', running: 'In session', completed: 'Completed' };
export const LESSON_TYPE_LABELS = { video: 'Video', reading: 'Reading', pattern: 'Pattern', live: 'Live session' };
export const ENROLLMENT_STATUS_LABELS = { pending_payment: 'Awaiting payment', active: 'Active', completed: 'Completed', withdrawn: 'Withdrawn' };
export const SUBMISSION_STATUS_LABELS = { submitted: 'Awaiting grading', graded: 'Graded', resubmit: 'Resubmit requested' };
export const ENROL_PAYMENT_PLANS = makeEnum(['full', 'instalments']);
export const WEEKDAY_LABELS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** Academy rules that sit outside a programme's own certificate rules. */
export const ACADEMY = Object.freeze({
  /** Days after an instalment falls due before new lessons are held back. */
  GRACE_DAYS: 7,
  /** Prefix for certificate numbers, e.g. NWA-2026-0142. */
  CERT_PREFIX: 'NWA',
  /** Practical photos per submission. */
  MAX_SUBMISSION_IMAGES: 8,
  /** Grade bands on the average practical score (percent). */
  GRADE_BANDS: [
    { min: 80, label: 'Distinction' },
    { min: 65, label: 'Merit' },
    { min: 0, label: 'Pass' },
  ],
});

export const JOB_TYPES = makeEnum(['full_time', 'part_time', 'contract', 'apprenticeship']);
export const JOB_TYPE_LABELS = {
  full_time: 'Full-time',
  part_time: 'Part-time',
  contract: 'Contract',
  apprenticeship: 'Apprenticeship',
};
export const APPLICATION_STATUS = makeEnum([
  'applied',
  'shortlisted',
  'practical_test',
  'interview',
  'offer',
  'hired',
  'rejected',
]);

export const APPLICATION_STATUS_LABELS = {
  applied: 'Applied',
  shortlisted: 'Shortlisted',
  practical_test: 'Practical test',
  interview: 'Interview',
  offer: 'Offer',
  hired: 'Hired',
  rejected: 'Not this time',
};
/** The pipeline in order; "rejected" sits outside it. */
export const APPLICATION_STAGES = ['applied', 'shortlisted', 'practical_test', 'interview', 'offer', 'hired'];
/** What the applicant reads at each stage (their tracker), in plain words. */
export const APPLICATION_STAGE_HINTS = {
  applied: 'We have your application and portfolio.',
  shortlisted: 'Your work caught our eye. We’ll be in touch about next steps.',
  practical_test: 'A short test at the bench, so we can see you work.',
  interview: 'A conversation with the team.',
  offer: 'We’d like you to join us.',
  hired: 'Welcome to North Wear.',
};
export const CAREERS = Object.freeze({
  MIN_PORTFOLIO: 3,
  MAX_PORTFOLIO: 10,
  MAX_CV_MB: 5,
  /** Skills offered as a checklist on every application, alongside the job's own. */
  COMMON_SKILLS: ['Machine sewing', 'Hand finishing', 'Pattern cutting', 'Taking measurements', 'Embroidery', 'Pressing', 'Fittings with clients', 'Hausa', 'English'],
});

export const DELIVERY_METHODS = makeEnum(['pickup', 'delivery']);

/** How a customer's own fabric reaches the workshop when they bring their own. */
export const OWN_FABRIC_HANDOVER = makeEnum(['dropoff', 'courier']);
export const OWN_FABRIC_HANDOVER_LABELS = {
  dropoff: 'I’ll bring it to the workshop',
  courier: 'I’ll send it by courier',
};
export const NIGERIAN_STATES = ['Abia','Adamawa','Akwa Ibom','Anambra','Bauchi','Bayelsa','Benue','Borno','Cross River','Delta','Ebonyi','Edo','Ekiti','Enugu','FCT Abuja','Gombe','Imo','Jigawa','Kaduna','Kano','Katsina','Kebbi','Kogi','Kwara','Lagos','Nasarawa','Niger','Ogun','Ondo','Osun','Oyo','Plateau','Rivers','Sokoto','Taraba','Yobe','Zamfara'];

/** Error codes returned in `{ success:false, error:{ code } }`. */
export const ERROR_CODES = Object.freeze({
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  UNAUTHENTICATED: 'UNAUTHENTICATED',
  TOKEN_EXPIRED: 'TOKEN_EXPIRED',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  RATE_LIMITED: 'RATE_LIMITED',
  INVALID_CREDENTIALS: 'INVALID_CREDENTIALS',
  INVALID_TOKEN: 'INVALID_TOKEN',
  TOKEN_REUSED: 'TOKEN_REUSED',
  QUOTA_EXCEEDED: 'QUOTA_EXCEEDED',
  ALREADY_APPLIED: 'ALREADY_APPLIED',
  JOB_CLOSED: 'JOB_CLOSED',
  CONSENT_REQUIRED: 'CONSENT_REQUIRED',
  PRICE_CHANGED: 'PRICE_CHANGED',
  SLOT_TAKEN: 'SLOT_TAKEN',
  PAYMENT_MISMATCH: 'PAYMENT_MISMATCH',
  COHORT_FULL: 'COHORT_FULL',
  ALREADY_ENROLLED: 'ALREADY_ENROLLED',
  INTERNAL: 'INTERNAL',
});

export const PAGINATION = Object.freeze({ DEFAULT_LIMIT: 20, MAX_LIMIT: 100 });

/** Why a try-on failed: drives the friendly message and next step shown to the customer. */
export const TRYON_ERRORS = Object.freeze({
  NO_PERSON: 'NO_PERSON', // pose / person not detected → show the photo guide again
  BAD_IMAGE: 'BAD_IMAGE', // unreadable or invalid image
  MODERATION: 'MODERATION', // rejected by content moderation → neutral message
  TIMEOUT: 'TIMEOUT', // provider took too long even after a retry
  PROVIDER_UNAVAILABLE: 'PROVIDER_UNAVAILABLE', // configuration / credits problem on our side
  FAILED: 'FAILED', // anything else
});

export const OCCASIONS = ['everyday', 'jumaat', 'sallah', 'wedding', 'ceremony', 'office'];
export const OCCASION_LABELS = {
  everyday: 'Everyday',
  jumaat: "Jumu'ah",
  sallah: 'Sallah',
  wedding: 'Weddings',
  ceremony: 'Ceremonies',
  office: 'Office',
};

export const FABRIC_PATTERNS = ['plain', 'damask', 'stripe', 'check', 'lace', 'beaded lace', 'print', 'tie-dye', 'resist-dye'];

/* ── Site content, settings and the admin desk (Phase 6) ── */
export const CONTACT_TOPICS = makeEnum(['order', 'fitting', 'academy', 'careers', 'press', 'other']);
export const CONTACT_TOPIC_LABELS = {
  order: 'An order or a garment',
  fitting: 'Fittings and measurements',
  academy: 'The Academy',
  careers: 'Working with us',
  press: 'Press and partnerships',
  other: 'Something else',
};
export const CONTACT_STATUS = makeEnum(['new', 'replied', 'archived']);

export const FAQ_TOPICS = makeEnum(['orders', 'measurements', 'try-on', 'payments', 'delivery', 'academy', 'careers', 'general']);
export const FAQ_TOPIC_LABELS = {
  orders: 'Orders',
  measurements: 'Measurements',
  'try-on': 'AI Try-On',
  payments: 'Payments',
  delivery: 'Delivery',
  academy: 'Academy',
  careers: 'Careers',
  general: 'General',
};

/** Home page sections an admin can switch off (the hero and "Visit us" always show). */
export const HOME_SECTIONS = makeEnum(['intro', 'services', 'categories', 'howItWorks', 'tryOn', 'wedding', 'testimonials', 'academy', 'careers', 'gallery']);
export const HOME_SECTION_LABELS = {
  intro: 'Introduction',
  services: 'Services',
  categories: 'Shop by category',
  howItWorks: 'How it works',
  tryOn: 'AI Try-On band',
  wedding: 'Weddings feature',
  testimonials: 'Testimonials',
  academy: 'Academy band',
  careers: 'Careers band',
  gallery: 'Gallery',
};

/**
 * Every photo on the home page an admin can replace (Admin → Content → Home page photos).
 * A slot nobody has replaced shows the photo it was designed with.
 */
export const HOME_PHOTO_SLOTS = makeEnum([
  'heroLeft',
  'heroRight',
  'serviceBespoke',
  'serviceMeasure',
  'serviceGroup',
  'category_babban_riga',
  'category_kaftan',
  'category_senator',
  'category_suit',
  'category_abaya',
  'category_bridal',
  'category_gown',
  'category_caps',
  'tryOn',
  'weddingMain',
  'weddingSide',
  'testimonials',
  'academy',
  'visit',
  'gallery1',
  'gallery2',
  'gallery3',
  'gallery4',
  'gallery5',
  'gallery6',
]);
/** Slots that are pure decoration (a background, or a tile whose link already says what it is): no description needed. */
export const HOME_PHOTO_DECORATIVE = ['testimonials', 'gallery1', 'gallery2', 'gallery3', 'gallery4', 'gallery5', 'gallery6'];

export const ANALYTICS_PERIODS = makeEnum(['7d', '30d', '90d', '12m']);
export const ANALYTICS_PERIOD_LABELS = { '7d': 'Last 7 days', '30d': 'Last 30 days', '90d': 'Last 90 days', '12m': 'Last 12 months' };

export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/* ─────────────────────────── Market ─────────────────────────── */
/** How a market product is sold: one garment, a yard of cloth, a set (cap + kaftan), a pack. */
export const PRODUCT_UNITS = makeEnum(['piece', 'yard', 'set', 'pack']);
export const PRODUCT_UNIT_LABELS = { piece: 'piece', yard: 'yard', set: 'set', pack: 'pack' };
export const PRODUCT_UNIT_PLURALS = { piece: 'pieces', yard: 'yards', set: 'sets', pack: 'packs' };
/** "₦4,500 per yard", "5 yards": the unit in a sentence. */
export const unitLabel = (unit, n = 1) => (n === 1 ? PRODUCT_UNIT_LABELS[unit] || 'piece' : PRODUCT_UNIT_PLURALS[unit] || 'pieces');
export const PRODUCT_SORTS = makeEnum(['featured', 'newest', 'price_asc', 'price_desc', 'popular']);
export const PRODUCT_SORT_LABELS = { featured: 'Featured', newest: 'Newest', price_asc: 'Price: low to high', price_desc: 'Price: high to low', popular: 'Most bought' };
/** Most of one line a customer can take at once (a bolt of cloth is about 60 yards). */
export const PRODUCT_MAX_QTY = 100;
/** Under this many left, the shop says "Only N left" and the admin list flags it. */
export const LOW_STOCK_AT = 5;

/* ── Your own style: a customer's design, sewn in one of our fabrics, priced by the workshop ── */
export const STYLE_REQUEST_STATUS = makeEnum(['new', 'quoted', 'ordered', 'declined', 'cancelled']);
export const STYLE_REQUEST_STATUS_LABELS = {
  new: 'Waiting for a price',
  quoted: 'Priced',
  ordered: 'Ordered',
  declined: 'We can’t make it',
  cancelled: 'Withdrawn',
};
/** One garment, for "a ___ in Sky Shadda" (the category labels are plural, for menus). */
export const GARMENT_LABELS = {
  kaftan: 'Kaftan',
  babban_riga: 'Babban Riga',
  agbada: 'Agbada',
  senator: 'Senator',
  suit: 'Suit',
  shirt: 'Shirt',
  trouser: 'Trousers',
  abaya: 'Abaya',
  gown: 'Gown',
  bridal: 'Bridal outfit',
  kids: 'Children’s outfit',
  cap: 'Cap',
};
/** Who a custom piece is for: men, women or children ('unisex' is for catalogue styles only). */
export const WEARER_LABELS = { men: 'A man', women: 'A woman', boys: 'A boy', girls: 'A girl' };
