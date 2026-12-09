/** Terms of sale, in plain words: how ordering, paying, own fabric and alterations work. */
import { PrefetchLink } from '@/components/layout/PrefetchLink';
import { Policy } from './Policy';

const SECTIONS = [
  {
    id: 'orders',
    title: 'Made to measure',
    body: <p>Every garment is cut from your measurements after you order. The time it takes is shown on each style and confirmed in your order email; we start once we have your measurements (and your fabric, if you bring your own).</p>,
  },
  {
    id: 'paying',
    title: 'Paying',
    body: (
      <>
        <p>You can pay in full, or pay a deposit to start and the balance when your garment is ready. The balance is due before you collect or before we send it.</p>
        <p>Goods from the Market, cloth included, are paid in full when you order.</p>
      </>
    ),
  },
  {
    id: 'measurements',
    title: 'Measurements',
    body: (
      <p>
        Fit depends on the measurements we are given. If you’re unsure, <PrefetchLink to="/book">book a measurement visit</PrefetchLink> and we’ll take them for you.
      </p>
    ),
  },
  {
    id: 'own-fabric',
    title: 'Your own fabric',
    body: <p>When you bring your own fabric you pay only for the making. We check it before we cut, and if it isn’t enough or isn’t right for the style we’ll call you before going further. We look after it with care, but we can’t answer for faults in cloth we didn’t supply, such as colour that runs or shrinkage.</p>,
  },
  {
    id: 'alterations',
    title: 'Alterations and problems',
    body: <p>If something isn’t right with the fit, a seam or anything we made, bring it back within 30 days and we’ll adjust it free. Because each garment is made for one person, we can’t take it back for a change of mind.</p>,
  },
  {
    id: 'cancel',
    title: 'Changing or cancelling',
    body: <p>Tell us as soon as you can. Before cutting starts we can usually change or cancel an order; once the cloth is cut, the work done so far is not refundable.</p>,
  },
  {
    id: 'delivery',
    title: 'Collection and delivery',
    body: <p>Collect from the workshop in Kano, or we deliver anywhere in Nigeria for the fee shown at checkout. We’ll tell you when it leaves us.</p>,
  },
];

export default function TermsPage() {
  return (
    <Policy
      title="Terms of sale"
      description="How ordering, paying, alterations and bringing your own fabric work at North Wear."
      updated="9 December 2026"
      summary="How ordering from North Wear works, in plain words: paying, measurements, your own fabric, alterations and cancelling."
      sections={SECTIONS}
    />
  );
}
