import { Style, TryOnAsset } from '../../models/index.js';
import { AppError } from '../../utils/AppError.js';

/**
 * Picks the garment image for a style + fabric: the exact fabric when we have
 * one, otherwise the style's default asset ("shown in the closest available fabric").
 */
export async function resolveGarment(styleId, fabricId) {
  const style = await Style.findOne({ _id: styleId, published: true }).lean();
  if (!style) throw AppError.notFound("We couldn't find that style.");
  if (!style.tryOnEnabled) throw AppError.badRequest("This style isn't available for try-on yet.");

  const assets = await TryOnAsset.find({ style: style._id }).sort({ isDefault: -1, createdAt: 1 }).lean();
  if (!assets.length) throw AppError.badRequest("This style isn't available for try-on yet.");

  const exact = fabricId ? assets.find((a) => a.fabric && String(a.fabric) === String(fabricId)) : null;
  const asset = exact || assets.find((a) => a.isDefault) || assets.find((a) => !a.fabric) || assets[0];
  const fabric = fabricId && (style.allowedFabrics || []).some((f) => String(f) === String(fabricId)) ? fabricId : asset.fabric || style.defaultFabric || null;
  return {
    style,
    asset,
    garment: {
      tryOnAsset: asset._id,
      style: style._id,
      fabric,
      garmentImageUrl: asset.garmentImageUrl,
      category: asset.category,
      usedClosestFabric: !!fabricId && !exact,
    },
  };
}
