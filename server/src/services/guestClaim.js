import logger from '../config/logger.js';
import { TryOnJob, Cart } from '../models/index.js';

/**
 * When a guest signs in or registers, their try-ons and cart move to the
 * account, so "Order this look" survives the login modal.
 */
export async function claimGuestData(user, guestId) {
  try {
    await TryOnJob.updateMany({ user: null, guestId }, { $set: { user: user._id } });

    const guestCart = await Cart.findOne({ guestId });
    if (!guestCart?.items.length) return;
    const cart = (await Cart.findOne({ user: user._id })) || new Cart({ user: user._id, items: [] });
    const seen = new Set(cart.items.filter((i) => i.tryOnJob).map((i) => String(i.tryOnJob)));
    for (const item of guestCart.items) {
      if (item.tryOnJob && seen.has(String(item.tryOnJob))) continue;
      cart.items.push(item.toObject({ depopulate: true }));
    }
    await cart.save();
    await Cart.deleteOne({ _id: guestCart._id });
  } catch (err) {
    // Never block a sign-in over this.
    logger.error({ err }, 'Could not move guest data to the account');
  }
}
