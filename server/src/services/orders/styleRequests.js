import { StyleRequest } from '../../models/index.js';

/**
 * Once an order is paid, any customer designs in it ("your own style", a private Style
 * made from a priced StyleRequest) are ordered: the request now points at the order.
 */
export async function markRequestsOrdered(order) {
  const styles = order.items.filter((i) => i.style).map((i) => i.style);
  if (!styles.length) return;
  await StyleRequest.updateMany({ style: { $in: styles }, status: 'quoted' }, { $set: { status: 'ordered', order: order._id } });
}
