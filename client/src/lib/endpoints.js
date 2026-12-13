import { http, get, getPage, post, patch, put, del, download } from './api';

export const authApi = {
  register: (body) => post('/auth/register', body),
  login: (body) => post('/auth/login', body),
  logout: () => post('/auth/logout'),
  logoutAll: () => post('/auth/logout-all'),
  me: () => get('/auth/me'),
  verifyEmail: (token) => post('/auth/verify-email', { token }),
  resendVerification: () => post('/auth/resend-verification'),
  forgotPassword: (email) => post('/auth/forgot-password', { email }),
  resetPassword: (body) => post('/auth/reset-password', body),
};

export const userApi = {
  updateMe: (body) => patch('/users/me', body),
  changePassword: (body) => post('/users/me/password', body),
};

export const adminApi = {
  stats: () => get('/admin/stats'),
  users: (params) => getPage('/admin/users', params),
  updateRoles: (id, roles) => patch(`/admin/users/${id}/roles`, { roles }),
};

export const contentApi = {
  site: () => get('/content/site'),
  testimonials: () => get('/content/testimonials'),
  faqs: (topic) => get('/content/faqs', { topic }),
  posts: (params) => getPage('/content/posts', params),
  post: (slug) => get(`/content/posts/${slug}`),
  contact: (body) => post('/content/contact', body),
};

/** Try-on credit packs: extra try-ons once the daily allowance is used. */
export const creditsApi = {
  packs: () => get('/tryon/credit-packs'),
  buy: (pack) => post('/tryon/credits', { pack }),
};

/** Admin only: settings, content, analytics and email previews. */
export const adminSiteApi = {
  settings: () => get('/admin/site/settings'),
  saveSetting: (key, value) => put(`/admin/site/settings/${key}`, { value }),
  posts: (params) => getPage('/admin/site/posts', params),
  post: (id) => get(`/admin/site/posts/${id}`),
  createPost: (body) => post('/admin/site/posts', body),
  updatePost: (id, body) => put(`/admin/site/posts/${id}`, body),
  removePost: (id) => del(`/admin/site/posts/${id}`),
  list: (kind) => get(`/admin/site/${kind}`),
  create: (kind, body) => post(`/admin/site/${kind}`, body),
  update: (kind, id, body) => put(`/admin/site/${kind}/${id}`, body),
  remove: (kind, id) => del(`/admin/site/${kind}/${id}`),
  reorder: (kind, ids) => put(`/admin/site/${kind}/order`, { ids }),
  messages: (params) => getPage('/admin/site/messages', params),
  updateMessage: (id, status) => patch(`/admin/site/messages/${id}`, { status }),
  analytics: (period) => get('/admin/site/analytics', { period }),
  emails: () => get('/admin/site/emails'),
  email: (name) => get(`/admin/site/emails/${name}`),
  testEmail: (name, to) => post(`/admin/site/emails/${name}/test`, to ? { to } : {}),
};

/** Everyone who works here: one search box and the bell. */
export const deskApi = {
  search: (q, signal) =>
    http.get('/admin/desk/search', { params: { q }, signal }).then((r) => r.data.data),
  notifications: () => get('/admin/desk/notifications'),
  seen: () => post('/admin/desk/notifications/seen'),
};

export const newsletterApi = {
  subscribe: (email, source) => post('/newsletter', { email, source }),
};

export const catalogueApi = {
  styles: (params) => getPage('/styles', params),
  filters: () => get('/styles/filters'),
  style: (slug) => get(`/styles/${slug}`),
  collections: () => get('/collections'),
  collection: (slug) => get(`/collections/${slug}`),
  fabrics: (params) => getPage('/fabrics', params),
  fabric: (slug) => get(`/fabrics/${slug}`),
};

export const tryOnApi = {
  quota: () => get('/tryon/quota'),
  signature: () => post('/tryon/upload-signature'),
  savedPhoto: () => get('/tryon/photo'),
  deleteSavedPhoto: () => del('/tryon/photo'),
  create: (body) => post('/tryon/jobs', body),
  job: (id) => get(`/tryon/jobs/${id}`),
  mine: (params) => getPage('/tryon/jobs', { mine: true, ...params }),
  feedback: (id, rating) => post(`/tryon/jobs/${id}/feedback`, { rating }),
  update: (id, body) => patch(`/tryon/jobs/${id}`, body),
  addToCart: (id) => post(`/tryon/jobs/${id}/add-to-cart`),
  remove: (id) => del(`/tryon/jobs/${id}`),
  deleteAll: () => del('/tryon/photos'),
};

const crud = (path) => ({
  list: (params) => getPage(`/admin/catalogue/${path}`, params),
  get: (id) => get(`/admin/catalogue/${path}/${id}`),
  create: (body) => post(`/admin/catalogue/${path}`, body),
  update: (id, body) => put(`/admin/catalogue/${path}/${id}`, body),
  remove: (id) => del(`/admin/catalogue/${path}/${id}`),
});

export const adminCatalogueApi = {
  styles: crud('styles'),
  fabrics: crud('fabrics'),
  collections: crud('collections'),
  options: () => get('/admin/catalogue/options'),
  assets: (params) => getPage('/admin/catalogue/tryon-assets', params),
  createAsset: (body) => post('/admin/catalogue/tryon-assets', body),
  updateAsset: (id, body) => put(`/admin/catalogue/tryon-assets/${id}`, body),
  removeAsset: (id) => del(`/admin/catalogue/tryon-assets/${id}`),
  signature: (folder) => post('/admin/catalogue/uploads/signature', { folder }),
  tryOnStats: (days) => get('/admin/catalogue/tryon/stats', { days }),
};

/** The Market: ready-made clothes, cloth by the yard, caps and accessories. */
export const marketApi = {
  categories: () => get('/market/categories'),
  products: (params) => getPage('/market/products', params),
  product: (slug) => get(`/market/products/${slug}`),
  /** Styles we'll sew from Market cloth, with the sewing charge and the yards each takes. */
  sewingStyles: () => get('/market/sewing-styles'),
};

/** Admin and staff: stock the Market. Photos upload through catalogueAdminApi.signature('market'). */
export const adminMarketApi = {
  categories: () => get('/admin/market/categories'),
  createCategory: (body) => post('/admin/market/categories', body),
  updateCategory: (id, body) => put(`/admin/market/categories/${id}`, body),
  removeCategory: (id) => del(`/admin/market/categories/${id}`),
  products: (params) => getPage('/admin/market/products', params),
  product: (id) => get(`/admin/market/products/${id}`),
  createProduct: (body) => post('/admin/market/products', body),
  updateProduct: (id, body) => put(`/admin/market/products/${id}`, body),
  setPublished: (id, published) => patch(`/admin/market/products/${id}/published`, { published }),
  adjustStock: (id, body) => post(`/admin/market/products/${id}/stock`, body),
  removeProduct: (id) => del(`/admin/market/products/${id}`),
};

/* ── Phase 3: bespoke commerce ── */
export const cartApi = {
  get: () => get('/cart'),
  add: (body) => post('/cart/items', body),
  /** A Market product: { product, variant?, qty }. */
  addProduct: (body) => post('/cart/products', body),
  update: (id, body) => patch(`/cart/items/${id}`, body),
  remove: (id) => del(`/cart/items/${id}`),
  clear: () => del('/cart'),
};

export const measurementsApi = {
  list: () => get('/measurements'),
  create: (body) => post('/measurements', body),
  update: (id, body) => put(`/measurements/${id}`, body),
  setDefault: (id) => post(`/measurements/${id}/default`),
  remove: (id) => del(`/measurements/${id}`),
};

export const wishlistApi = {
  get: () => get('/wishlist'),
  add: (styleId) => put(`/wishlist/${styleId}`),
  remove: (styleId) => del(`/wishlist/${styleId}`),
  merge: (styles) => post('/wishlist/merge', { styles }),
};

export const designsApi = {
  list: () => get('/designs'),
  create: (body) => post('/designs', body),
  update: (id, body) => patch(`/designs/${id}`, body),
  remove: (id) => del(`/designs/${id}`),
};

export const draftsApi = {
  get: (key) => get(`/drafts/${encodeURIComponent(key)}`),
  save: (key, data) => put(`/drafts/${encodeURIComponent(key)}`, { data }),
  remove: (key) => del(`/drafts/${encodeURIComponent(key)}`),
};

export const checkoutApi = {
  info: () => get('/checkout'),
  start: (body) => post('/checkout', body),
  payment: (ref) => get(`/payments/${ref}`),
  cancel: (ref) => post(`/payments/${ref}/cancel`),
  mock: (ref, outcome = 'success') => post(`/payments/${ref}/mock`, { outcome }),
};

export const ordersApi = {
  list: (params) => getPage('/orders', params),
  get: (id) => get(`/orders/${id}`),
  attachMeasurements: (id, body) => post(`/orders/${id}/measurements`, body),
  payBalance: (id) => post(`/orders/${id}/pay-balance`),
  invoice: (id, orderNo) => download(`/orders/${id}/invoice.pdf`, {}, `north-wear-${orderNo}.pdf`),
};

export const appointmentsApi = {
  slots: (params) => get('/appointments/slots', params),
  create: (body) => post('/appointments', body),
  mine: () => get('/appointments/mine'),
  cancel: (id) => post(`/appointments/${id}/cancel`),
};

export const reviewsApi = {
  forStyle: (slug, params) => getPage(`/styles/${slug}/reviews`, params),
  signature: () => post('/reviews/upload-signature'),
  create: (body) => post('/reviews', body),
};

/** Your own style: a design the customer sends, priced by the workshop. */
export const styleRequestsApi = {
  signature: () => post('/style-requests/upload-signature'),
  create: (body) => post('/style-requests', body),
  mine: () => get('/style-requests/mine'),
  cancel: (id) => post(`/style-requests/${id}/cancel`),
};

export const adminStyleRequestsApi = {
  list: (status = 'open') => get('/admin/style-requests', { status }),
  quote: (id, body) => post(`/admin/style-requests/${id}/quote`, body),
  decline: (id, body) => post(`/admin/style-requests/${id}/decline`, body),
};

export const adminCommerceApi = {
  stats: () => get('/admin/commerce/stats'),
  staff: () => get('/admin/staff'),
  orders: (params) => getPage('/admin/orders', params),
  ordersCsv: (params) =>
    download(
      '/admin/orders',
      { ...params, format: 'csv', page: undefined, limit: undefined },
      'north-wear-orders.csv'
    ),
  board: () => get('/admin/orders/board'),
  myWork: () => get('/admin/orders/mine'),
  order: (id) => get(`/admin/orders/${id}`),
  setStatus: (id, body) => post(`/admin/orders/${id}/status`, body),
  bulkStatus: (body) => post('/admin/orders/bulk-status', body),
  update: (id, body) => patch(`/admin/orders/${id}`, body),
  addNote: (id, text) => post(`/admin/orders/${id}/notes`, { text }),
  recordMeasurements: (id, body) => post(`/admin/orders/${id}/measurements`, body),
  fabricReceived: (id, itemId, received) => post(`/admin/orders/${id}/items/${itemId}/fabric`, { received }),
  recordPayment: (id, body) => post(`/admin/orders/${id}/payments`, body),
  photoSignature: (id) => post(`/admin/orders/${id}/photos/signature`),
  invoice: (id, orderNo) =>
    download(`/admin/orders/${id}/invoice.pdf`, {}, `north-wear-${orderNo}.pdf`),
  appointments: (params) => getPage('/admin/appointments', params),
  createAppointment: (body) => post('/admin/appointments', body),
  updateAppointment: (id, body) => patch(`/admin/appointments/${id}`, body),
  customers: (params) => getPage('/admin/customers', params),
  customer: (id) => get(`/admin/customers/${id}`),
  reviews: (params) => getPage('/admin/reviews', params),
  moderateReview: (id, approved) => patch(`/admin/reviews/${id}`, { approved }),
  removeReview: (id) => del(`/admin/reviews/${id}`),
  payments: (params) => getPage('/admin/payments', params),
  paymentsCsv: (params) =>
    download(
      '/admin/payments',
      { ...params, format: 'csv', page: undefined, limit: undefined },
      'north-wear-payments.csv'
    ),
};

export const academyApi = {
  programmes: () => get('/academy/programmes'),
  programme: (slug) => get(`/academy/programmes/${slug}`),
  cohort: (id) => get(`/academy/cohorts/${id}`),
  enrol: (id, body) => post(`/academy/cohorts/${id}/enrol`, body),
  joinWaitlist: (id) => post(`/academy/cohorts/${id}/waitlist`),
  leaveWaitlist: (id) => del(`/academy/cohorts/${id}/waitlist`),
  verify: (certNo) => get(`/verify/${encodeURIComponent(certNo)}`),
};

export const learnApi = {
  courses: () => get('/learn'),
  overview: (id) => get(`/learn/${id}`),
  lessons: (id) => get(`/learn/${id}/lessons`),
  progress: (id, lessonId, body) => patch(`/learn/${id}/lessons/${lessonId}`, body),
  patternSheet: (id, lesson) =>
    download(
      `/learn/${id}/lessons/${lesson.id}/pattern.pdf`,
      {},
      `pattern-week-${lesson.week}-${lesson.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.pdf`
    ),
  assignments: (id) => get(`/learn/${id}/assignments`),
  signature: (id) => post(`/learn/${id}/uploads/signature`),
  submit: (id, assignmentId, body) =>
    post(`/learn/${id}/assignments/${assignmentId}/submission`, body),
  attendance: (id) => get(`/learn/${id}/attendance`),
  pay: (id, scope = 'next') => post(`/learn/${id}/pay`, { scope }),
  certificates: () => get('/certificates/mine'),
  certificatePdf: (certNo) =>
    download(
      `/certificates/${encodeURIComponent(certNo)}/pdf`,
      {},
      `north-wear-certificate-${certNo}.pdf`
    ),
};

export const adminAcademyApi = {
  stats: () => get('/admin/academy/stats'),
  tutors: () => get('/admin/academy/tutors'),
  programmes: () => get('/admin/academy/programmes'),
  programme: (id) => get(`/admin/academy/programmes/${id}`),
  createProgramme: (body) => post('/admin/academy/programmes', body),
  updateProgramme: (id, body) => put(`/admin/academy/programmes/${id}`, body),
  removeProgramme: (id) => del(`/admin/academy/programmes/${id}`),
  createLesson: (programmeId, body) =>
    post(`/admin/academy/programmes/${programmeId}/lessons`, body),
  updateLesson: (id, body) => put(`/admin/academy/lessons/${id}`, body),
  removeLesson: (id) => del(`/admin/academy/lessons/${id}`),
  createAssignment: (programmeId, body) =>
    post(`/admin/academy/programmes/${programmeId}/assignments`, body),
  updateAssignment: (id, body) => put(`/admin/academy/assignments/${id}`, body),
  removeAssignment: (id) => del(`/admin/academy/assignments/${id}`),
  cohorts: (params) => get('/admin/academy/cohorts', params),
  cohort: (id) => get(`/admin/academy/cohorts/${id}`),
  createCohort: (body) => post('/admin/academy/cohorts', body),
  updateCohort: (id, body) => put(`/admin/academy/cohorts/${id}`, body),
  attendance: (id, date) => get(`/admin/academy/cohorts/${id}/attendance`, { date }),
  saveAttendance: (id, body) => put(`/admin/academy/cohorts/${id}/attendance`, body),
  scan: (id, body) => post(`/admin/academy/cohorts/${id}/attendance/scan`, body),
  enrollments: (params) => getPage('/admin/academy/enrollments', params),
  enrollment: (id) => get(`/admin/academy/enrollments/${id}`),
  updateEnrollment: (id, body) => patch(`/admin/academy/enrollments/${id}`, body),
  recordPayment: (id, body) => post(`/admin/academy/enrollments/${id}/payments`, body),
  submissions: (params) => getPage('/admin/academy/submissions', params),
  submission: (id) => get(`/admin/academy/submissions/${id}`),
  grade: (id, body) => post(`/admin/academy/submissions/${id}/grade`, body),
  certificates: (params) => getPage('/admin/academy/certificates', params),
  candidates: () => get('/admin/academy/certificates/candidates'),
  issue: (body) => post('/admin/academy/certificates', body),
  revoke: (id, reason) => post(`/admin/academy/certificates/${id}/revoke`, { reason }),
  reinstate: (id) => post(`/admin/academy/certificates/${id}/reinstate`),
  certificatePdf: (c) =>
    download(`/admin/academy/certificates/${c.id}/pdf`, {}, `certificate-${c.certNo}.pdf`),
};

export const careersApi = {
  jobs: (params) => get('/careers/jobs', params),
  job: (slug) => get(`/careers/jobs/${slug}`),
  signature: () => post('/careers/uploads/signature'),
  /** CVs go through the API (they're private), with progress. */
  uploadCv: (file, { onProgress } = {}) => {
    const form = new FormData();
    form.append('file', file);
    return http
      .post('/careers/cv', form, {
        timeout: 60_000,
        onUploadProgress: (e) => e.total && onProgress?.(Math.round((e.loaded / e.total) * 100)),
      })
      .then((r) => r.data.data);
  },
  checkCertificate: (body) => post('/careers/certificate-check', body),
  apply: (body) => post('/careers/applications', body),
  mine: () => get('/careers/applications/mine'),
  cv: (id, name = 'CV.pdf') => download(`/careers/applications/${id}/cv`, {}, name),
};

export const adminCareersApi = {
  jobs: () => get('/admin/careers/jobs'),
  job: (id) => get(`/admin/careers/jobs/${id}`),
  createJob: (body) => post('/admin/careers/jobs', body),
  updateJob: (id, body) => put(`/admin/careers/jobs/${id}`, body),
  removeJob: (id) => del(`/admin/careers/jobs/${id}`),
  board: (params) => get('/admin/careers/board', params),
  applications: (params) => getPage('/admin/careers/applications', params),
  application: (id) => get(`/admin/careers/applications/${id}`),
  move: (id, body) => post(`/admin/careers/applications/${id}/status`, body),
  update: (id, body) => patch(`/admin/careers/applications/${id}`, body),
  schedule: (id, body) => post(`/admin/careers/applications/${id}/appointments`, body),
  hire: (id, body) => post(`/admin/careers/applications/${id}/hire`, body),
  slots: (params) => get('/admin/careers/slots', params),
  stageEmails: () => get('/admin/careers/stage-emails'),
  saveStageEmails: (body) => put('/admin/careers/stage-emails', body),
  staff: () => get('/admin/careers/staff'),
  updateStaff: (id, body) => put(`/admin/careers/staff/${id}`, body),
};

/** Query keys in one place so invalidation never misses. */
export const qk = {
  myStyleRequests: ['style-requests', 'mine'],
  adminStyleRequests: (status) => ['admin', 'style-requests', status],
  me: ['me'],
  testimonials: ['public', 'testimonials'],
  adminStats: ['admin', 'stats'],
  adminUsers: (params) => ['admin', 'users', params],
  styles: (params) => ['public', 'styles', params],
  styleFilters: ['public', 'styles', 'filters'],
  style: (slug) => ['public', 'style', slug],
  collections: ['public', 'collections'],
  collection: (slug) => ['public', 'collection', slug],
  fabrics: (params) => ['public', 'fabrics', params],
  fabric: (slug) => ['public', 'fabric', slug],
  tryOnQuota: ['tryon', 'quota'],
  tryOnPhoto: ['tryon', 'photo'],
  tryOnJobs: (params) => ['tryon', 'jobs', params],
  adminCatalogue: (kind, params) => ['admin', 'catalogue', kind, params],
  adminOptions: ['admin', 'catalogue', 'options'],
  adminAssets: ['admin', 'catalogue', 'assets'],
  adminTryOnStats: (days) => ['admin', 'tryon-stats', days],
  cart: ['cart'],
  marketCategories: ['public', 'market', 'categories'],
  marketProducts: (params) => ['public', 'market', 'products', params],
  marketProduct: (slug) => ['public', 'market', 'product', slug],
  marketSewingStyles: ['public', 'market', 'sewing-styles'],
  adminMarketCategories: ['admin', 'market', 'categories'],
  adminMarketProducts: (params) => ['admin', 'market', 'products', params],
  adminMarketProduct: (id) => ['admin', 'market', 'product', id],
  measurements: ['me', 'measurements'],
  wishlist: ['me', 'wishlist'],
  designs: ['me', 'designs'],
  draft: (key) => ['me', 'draft', key],
  checkout: ['me', 'checkout'],
  payment: (ref) => ['me', 'payment', ref],
  orders: (params) => ['me', 'orders', params],
  order: (id) => ['me', 'order', id],
  myAppointments: ['me', 'appointments'],
  slots: (params) => ['public', 'slots', params],
  styleReviews: (slug, params) => ['public', 'reviews', slug, params],
  adminCommerceStats: ['admin', 'commerce-stats'],
  adminStaff: ['admin', 'staff'],
  adminOrders: (params) => ['admin', 'orders', 'list', params],
  adminBoard: ['admin', 'orders', 'board'],
  adminMyWork: ['admin', 'orders', 'mine'],
  adminOrder: (id) => ['admin', 'orders', 'detail', id],
  adminAppointments: (params) => ['admin', 'appointments', params],
  adminCustomers: (params) => ['admin', 'customers', params],
  adminCustomer: (id) => ['admin', 'customer', id],
  adminReviews: (params) => ['admin', 'reviews', params],
  adminPayments: (params) => ['admin', 'payments', params],
  programmes: ['public', 'programmes'],
  programme: (slug) => ['public', 'programme', slug],
  cohort: (id) => ['public', 'cohort', id],
  verify: (certNo) => ['public', 'verify', certNo],
  courses: ['me', 'learn'],
  course: (id) => ['me', 'learn', id],
  lessons: (id) => ['me', 'learn', id, 'lessons'],
  courseAssignments: (id) => ['me', 'learn', id, 'assignments'],
  attendancePass: (id) => ['me', 'learn', id, 'attendance'],
  myCertificates: ['me', 'certificates'],
  adminAcademyStats: ['admin', 'academy', 'stats'],
  adminTutors: ['admin', 'academy', 'tutors'],
  adminProgrammes: ['admin', 'academy', 'programmes'],
  adminProgramme: (id) => ['admin', 'academy', 'programme', id],
  adminCohorts: (params) => ['admin', 'academy', 'cohorts', params],
  adminCohort: (id) => ['admin', 'academy', 'cohort', id],
  adminAttendance: (id, date) => ['admin', 'academy', 'attendance', id, date],
  adminEnrollments: (params) => ['admin', 'academy', 'enrollments', params],
  adminEnrollment: (id) => ['admin', 'academy', 'enrollment', id],
  adminSubmissions: (params) => ['admin', 'academy', 'submissions', params],
  adminCertificates: (params) => ['admin', 'academy', 'certificates', params],
  jobs: (params) => ['public', 'jobs', params],
  job: (slug) => ['public', 'job', slug],
  myApplications: ['me', 'applications'],
  adminJobs: ['admin', 'careers', 'jobs'],
  adminCareersBoard: (params) => ['admin', 'careers', 'board', params],
  adminApplication: (id) => ['admin', 'careers', 'application', id],
  adminInterviewSlots: (params) => ['admin', 'careers', 'slots', params],
  adminStageEmails: ['admin', 'careers', 'stage-emails'],
  adminTeam: ['admin', 'careers', 'staff'],
  site: ['public', 'site'],
  faqs: (topic) => ['public', 'faqs', topic || 'all'],
  posts: (params) => ['public', 'posts', params],
  post: (slug) => ['public', 'post', slug],
  creditPacks: ['me', 'credit-packs'],
  adminSettings: ['admin', 'site', 'settings'],
  adminPosts: (params) => ['admin', 'site', 'posts', params],
  adminPost: (id) => ['admin', 'site', 'post', id],
  adminContent: (kind) => ['admin', 'site', kind],
  adminMessages: (params) => ['admin', 'site', 'messages', params],
  adminAnalytics: (period) => ['admin', 'site', 'analytics', period],
  adminEmails: ['admin', 'site', 'emails'],
  adminEmail: (name) => ['admin', 'site', 'email', name],
  deskSearch: (q) => ['admin', 'desk', 'search', q],
  deskNotifications: ['admin', 'desk', 'notifications'],
};
