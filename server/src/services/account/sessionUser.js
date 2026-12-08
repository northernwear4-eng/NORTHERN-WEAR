/**
 * The signed-in user as the web app gets them, plus `hasShopped`: whether they have done
 * anything as a customer (an order, a fitting, saved measurements, a design, a wishlist, a
 * try-on). Every account starts out as a customer, so the role alone can't tell a shopper from
 * someone who signed up only to apply for a job; the app uses this to give applicants a
 * careers dashboard instead of an empty shop one.
 */
import { CUSTOMER_APPOINTMENT_TYPES } from '@northwear/shared/constants';
import { Appointment, MeasurementProfile, Order, SavedDesign, TryOnJob, toPublicUser } from '../../models/index.js';

export async function hasShopped(user) {
  if (user.wishlist?.length) return true;
  const id = user._id;
  const found = await Promise.all([
    Order.exists({ user: id }),
    Appointment.exists({ user: id, type: { $in: CUSTOMER_APPOINTMENT_TYPES.values } }),
    MeasurementProfile.exists({ user: id }),
    SavedDesign.exists({ user: id }),
    TryOnJob.exists({ user: id }),
  ]);
  return found.some(Boolean);
}

export async function sessionUser(user) {
  return { ...toPublicUser(user), hasShopped: await hasShopped(user) };
}
