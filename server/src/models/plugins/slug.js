import slugify from 'slugify';

/** Fills `slug` from `source` on create if it was not provided. */
export function autoSlug(schema, { source = 'name' } = {}) {
  schema.pre('validate', function () {
    if (!this.slug && this[source]) this.slug = slugify(this[source], { lower: true, strict: true });
  });
}
