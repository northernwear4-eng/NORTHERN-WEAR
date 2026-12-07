import { ZodError } from 'zod';

/**
 * Validates and coerces req.body / req.query / req.params against Zod schemas.
 * Parsed values replace the originals, so handlers only ever see clean data.
 *   router.post('/', validate({ body: schema }), handler)
 */
export const validate = (schemas) => (req, _res, next) => {
  try {
    for (const key of ['params', 'query', 'body']) {
      if (schemas[key]) req[key] = schemas[key].parse(req[key] ?? {});
    }
    next();
  } catch (err) {
    next(err instanceof ZodError ? err : err);
  }
};
