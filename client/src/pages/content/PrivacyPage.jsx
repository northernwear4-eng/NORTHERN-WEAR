/** Privacy notice: what we keep, why, for how long, and how to have it removed. */
import { PrefetchLink } from '@/components/layout/PrefetchLink';
import { Policy } from './Policy';

const SECTIONS = [
  {
    id: 'what',
    title: 'What we keep',
    body: (
      <>
        <p>Only what we need to make and deliver your clothes, run the Academy and answer you:</p>
        <ul>
          <li>Your name, email, phone number and delivery address.</li>
          <li>Your measurements, and any measurement profiles you save.</li>
          <li>Your orders, bookings, reviews and saved designs.</li>
          <li>For students and applicants: your enrolment, coursework, application and the files you send us.</li>
        </ul>
      </>
    ),
  },
  {
    id: 'photos',
    title: 'Try-on photos',
    body: (
      <p>
        A photo you upload to the try-on studio is used only to make your preview. We delete it automatically after 30 days, and you can delete it sooner from{' '}
        <PrefetchLink to="/account/try-ons">your try-ons</PrefetchLink>.
      </p>
    ),
  },
  {
    id: 'payments',
    title: 'Payments',
    body: <p>Card and bank payments go through Paystack. We never see or store your card number; we keep the payment reference and amount so we can match it to your order.</p>,
  },
  {
    id: 'emails',
    title: 'Emails and messages',
    body: (
      <p>
        We email you about your orders, bookings and classes. The newsletter is only for people who signed up, and every letter has a way out. You can turn order emails off in{' '}
        <PrefetchLink to="/account/settings">your settings</PrefetchLink>.
      </p>
    ),
  },
  {
    id: 'sharing',
    title: 'Who sees it',
    body: <p>Our team, to do the work you asked for, and the services that help us do it (payments, email and secure file storage). We don’t sell your details or share them for advertising.</p>,
  },
  {
    id: 'rights',
    title: 'Seeing, correcting or deleting it',
    body: <p>You can change most of your details in your account. To get a copy of what we hold, or to have your account and its data deleted, write to us and we’ll do it within 30 days. We keep invoices as long as the law asks us to.</p>,
  },
];

export default function PrivacyPage() {
  return (
    <Policy
      title="Privacy"
      description="What North Wear keeps about you, why, for how long, and how to have it removed."
      updated="9 December 2026"
      summary="We keep what we need to make your clothes and nothing more. Here is what that is, who sees it, and how to have it removed."
      sections={SECTIONS}
    />
  );
}
