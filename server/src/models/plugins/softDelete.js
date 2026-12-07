/**
 * Soft delete: documents get `deletedAt` and are hidden from find/count queries
 * unless the query opts in with `.setOptions({ withDeleted: true })`.
 */
export function softDelete(schema) {
  schema.add({ deletedAt: { type: Date, default: null, index: true } });

  const hideDeleted = function () {
    if (this.getOptions().withDeleted) return;
    const filter = this.getFilter();
    if (!('deletedAt' in filter)) this.where({ deletedAt: null });
  };

  ['find', 'findOne', 'findOneAndUpdate', 'countDocuments', 'updateMany', 'updateOne'].forEach((op) =>
    schema.pre(op, hideDeleted)
  );
  schema.pre('aggregate', function () {
    if (!this.options?.withDeleted) this.pipeline().unshift({ $match: { deletedAt: null } });
  });

  schema.methods.softDelete = function () {
    this.deletedAt = new Date();
    return this.save();
  };
  schema.methods.restore = function () {
    this.deletedAt = null;
    return this.save();
  };
}
