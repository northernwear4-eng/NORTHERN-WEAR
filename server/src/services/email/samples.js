/**
 * Realistic sample data for every email, so admins can preview each one
 * (Settings → Emails) and send themselves a test. Keep one entry per template.
 */
import env from '../../config/env.js';

const site = () => env.CLIENT_URL;

export const EMAIL_SAMPLES = {
  verifyEmail: { group: 'Account', label: 'Confirm your email', when: 'Right after someone creates an account', data: { name: 'Aisha Bello', url: `${site()}/verify-email/sample-token` } },
  passwordReset: { group: 'Account', label: 'Reset your password', when: 'When someone asks to reset their password', data: { name: 'Aisha Bello', url: `${site()}/reset-password/sample-token` } },
  passwordChanged: { group: 'Account', label: 'Password changed', when: 'After a password is changed', data: { name: 'Aisha Bello' } },

  tryOnReady: { group: 'Try-on', label: 'Your try-on is ready', when: 'When a try-on finishes after the person has left the page', data: { name: 'Aminu Danladi', styleName: 'The Emir Babban Riga', url: `${site()}/account/try-ons` } },
  creditsAdded: { group: 'Try-on', label: 'Try-ons added', when: 'After someone buys a pack of try-ons', data: { name: 'Aminu Danladi', credits: 15, balance: 17, amount: '₦2,500', ref: 'NW_SAMPLE_7F3A', url: `${site()}/try-on` } },

  orderConfirmation: {
    group: 'Orders',
    label: 'Order confirmed',
    when: 'When a payment for a new order is verified',
    data: {
      name: 'Aminu Danladi',
      orderNo: 'NW-1042',
      items: [
        { name: 'The Emir Babban Riga', fabric: 'Ivory Getzner brocade', qty: 1, price: '₦185,000' },
        { name: 'Classic Kaftan', fabric: 'Navy cashmere wool', qty: 2, price: '₦90,000' },
      ],
      total: '₦275,000',
      paid: '₦137,500',
      balance: '₦137,500',
      awaitingMeasurements: false,
      dueDate: '12 January',
      pickup: true,
      url: `${site()}/account/orders`,
    },
  },
  orderStatus: {
    group: 'Orders',
    label: 'Order update',
    when: 'Each time an order moves to a new stage',
    data: { name: 'Aminu Danladi', orderNo: 'NW-1042', status: 'ready', statusLabel: 'Ready', description: 'Your garments are finished, pressed and waiting for you.', note: 'We added a spare button inside the left pocket.', url: `${site()}/account/orders`, balanceDue: '₦137,500', pickup: true },
  },
  styleQuoted: {
    group: 'Orders',
    label: 'Your own style: priced',
    when: 'When the workshop prices a design a customer sent (or changes the price)',
    data: { name: 'Aminu Danladi', garment: 'Senator', fabric: 'Sky Shadda', price: '₦98,000', turnaroundDays: 14, message: 'We’ll do the chest embroidery in a tonal thread, as in your photo.', repriced: false, url: `${site()}/account/your-styles` },
  },
  styleDeclined: {
    group: 'Orders',
    label: 'Your own style: can’t be made',
    when: 'When the workshop turns down a design a customer sent',
    data: { name: 'Aminu Danladi', garment: 'Agbada', fabric: 'Blush Shadda', message: 'The beading in your photo needs a heavier cloth than shadda. Try it in our Champagne Austrian Brocade.', url: `${site()}/account/your-styles` },
  },
  orderAssigned: {
    group: 'Orders',
    label: 'New work for a tailor (to the team)',
    when: 'Sent to a tailor when they are assigned to an order',
    data: {
      name: 'Musa Bello',
      orderNo: 'NW-1042',
      assignedBy: 'Hauwa Garba',
      customer: 'Aminu Danladi',
      items: ['The Emir Babban Riga', '2 × Classic Kaftan'],
      stage: 'Cutting',
      dueDate: 'Monday 12 January',
      measurementsNeeded: false,
      ownFabric: 'awaited',
      customerNotes: 'Please keep the neckline embroidery subtle.',
      url: `${site()}/admin/orders`,
    },
  },
  paymentReceived: { group: 'Orders', label: 'Balance received', when: 'When the balance on an order is paid', data: { name: 'Aminu Danladi', orderNo: 'NW-1042', amount: '₦137,500', ref: 'NW_SAMPLE_9B21', url: `${site()}/account/orders` } },
  measurementReminder: { group: 'Orders', label: 'We need your measurements', when: 'Two and five days after an order with no measurements', data: { name: 'Aminu Danladi', orderNo: 'NW-1042', url: `${site()}/account/orders`, bookUrl: `${site()}/book`, count: 1 } },

  appointmentConfirmed: { group: 'Bookings', label: 'Booking confirmed', when: 'When a fitting, consultation or visit is booked', data: { name: 'Zainab Sani', typeLabel: 'Fitting', when: 'Thursday 15 January, 10:00', location: '14 Bompai Road, Nassarawa, Kano', staffName: 'Malam Sani', url: `${site()}/account/appointments` } },
  appointmentReminder: { group: 'Bookings', label: 'Booking reminder', when: 'A day before, and two hours before', data: { name: 'Zainab Sani', typeLabel: 'Fitting', when: 'Thursday 15 January, 10:00', location: '14 Bompai Road, Nassarawa, Kano', lead: 'tomorrow', url: `${site()}/account/appointments` } },

  enrolmentWelcome: {
    group: 'Academy',
    label: 'Welcome to the Academy',
    when: 'When the first payment for a place is verified',
    data: { name: 'Ibrahim Musa', programme: 'Foundations of Tailoring', cohort: 'January 2027', startDate: 'Monday 12 January', firstSession: 'Monday 12 January, 9:00', location: 'North Wear Academy, Kano', paid: '₦60,000', balance: '₦60,000', nextDue: '12 February', url: `${site()}/account/learning` },
  },
  feePaymentReceived: { group: 'Academy', label: 'Fees received', when: 'When an instalment is paid', data: { name: 'Ibrahim Musa', programme: 'Foundations of Tailoring', amount: '₦60,000', balance: null, ref: 'NW_SAMPLE_C4D2', url: `${site()}/account/learning` } },
  instalmentReminder: { group: 'Academy', label: 'Instalment reminder', when: 'Three days before, on the day and three days after a due date', data: { name: 'Ibrahim Musa', programme: 'Foundations of Tailoring', amount: '₦60,000', due: '12 February', stage: 'pre', graceEnds: '19 February', url: `${site()}/account/learning` } },
  assignmentGraded: { group: 'Academy', label: 'Work graded', when: 'When a tutor grades or returns a piece of work', data: { name: 'Ibrahim Musa', assignment: 'Practical 2: a kaftan front', programme: 'Foundations of Tailoring', decision: 'graded', score: 78, feedback: 'Clean neckline and even topstitching. Press the seams open before you join the side panels next time.', url: `${site()}/account/learning` } },
  certificateIssued: { group: 'Academy', label: 'Certificate issued', when: 'When a student meets every rule for their certificate', data: { name: 'Ibrahim Musa', programme: 'Foundations of Tailoring', certNo: 'NWA-2026-0001', grade: 'Merit', url: `${site()}/account/certificates`, verifyUrl: `${site()}/verify/NWA-2026-0001` } },
  waitlistSeat: { group: 'Academy', label: 'A place has opened', when: 'When a seat frees up in a full cohort', data: { name: 'Hauwa Garba', programme: 'Kaftan & Babban Riga Masterclass', cohort: 'February 2027', url: `${site()}/academy` } },

  applicationReceived: { group: 'Careers', label: 'Application received', when: 'Right after someone applies', data: { name: 'Hadiza Umar', job: 'Hand Embroiderer', talentPool: false, verifiedGraduate: true, url: `${site()}/account/applications` } },
  applicationStage: {
    group: 'Careers',
    label: 'Application update',
    when: 'When an applicant moves stage (wording is edited in Applicants → Stage emails)',
    data: {
      subject: 'Your application for Hand Embroiderer',
      paragraphs: ['Salam Hadiza,', 'Thank you for your patience. We loved the chest panels in your portfolio and would like to invite you for a practical test at the workshop.', 'We’ll be in touch with a time that suits you.'],
      url: `${site()}/account/applications`,
    },
  },

  contactReceived: { group: 'Contact', label: 'New message (to you)', when: 'Sent to the business email when someone writes in', data: { name: 'Musa Abdullahi', email: 'musa@example.com', phone: '08031234567', topic: 'Fittings and measurements', message: 'Salam, can I bring my son for a fitting on Saturday? He needs a kaftan for a wedding in three weeks.', url: `${site()}/admin/content?tab=messages` } },
  contactThanks: { group: 'Contact', label: 'We’ve got your message', when: 'Sent to the person who wrote in', data: { name: 'Musa Abdullahi', topic: 'Fittings and measurements', message: 'Salam, can I bring my son for a fitting on Saturday? He needs a kaftan for a wedding in three weeks.', hours: 'Monday – Thursday 9:00 – 18:00, Friday 14:30 – 18:00, Saturday 10:00 – 16:00', whatsappUrl: 'https://wa.me/2348000000000' } },
};
