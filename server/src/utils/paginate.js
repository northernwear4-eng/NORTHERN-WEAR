/**
 * Runs a paginated query and returns { items, meta }.
 * `sort` accepts "field" or "-field"; only fields listed in `sortable` are honoured.
 */
export async function paginate(Model, { filter = {}, page = 1, limit = 20, sort, sortable = [], select, populate, defaultSort = '-createdAt' }) {
  const field = sort?.replace(/^-/, '');
  const safeSort = sort && sortable.includes(field) ? sort : defaultSort;
  const query = Model.find(filter).sort(safeSort).skip((page - 1) * limit).limit(limit).lean();
  if (select) query.select(select);
  if (populate) query.populate(populate);
  const [items, total] = await Promise.all([query, Model.countDocuments(filter)]);
  return { items, meta: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) } };
}

/** Escapes user text so it can be used safely inside a RegExp. */
export const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
