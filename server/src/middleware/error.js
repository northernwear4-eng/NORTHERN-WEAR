import { ZodError } from 'zod';
import mongoose from 'mongoose';
import { ERROR_CODES } from '@northwear/shared/constants';
import logger from '../config/logger.js';
import env from '../config/env.js';

export const notFound = (req, res) =>
  res.status(404).json({
    success: false,
    error: { code: ERROR_CODES.NOT_FOUND, message: `No route for ${req.method} ${req.originalUrl}` },
  });

/** Turns Zod issues into { fieldName: 'first message' } for inline form errors. */
const zodFields = (err) =>
  err.issues.reduce((acc, issue) => {
    const key = issue.path.join('.') || '_';
    if (!acc[key]) acc[key] = issue.message;
    return acc;
  }, {});

export const errorHandler = (err, req, res, _next) => {
  let status = err.status || 500;
  let code = err.code || ERROR_CODES.INTERNAL;
  let message = err.message;
  let fields = err.fields;

  if (err instanceof ZodError) {
    status = 422;
    code = ERROR_CODES.VALIDATION_ERROR;
    fields = zodFields(err);
    message = 'Please check the highlighted fields.';
  } else if (err instanceof mongoose.Error.ValidationError) {
    status = 422;
    code = ERROR_CODES.VALIDATION_ERROR;
    fields = Object.fromEntries(Object.entries(err.errors).map(([k, v]) => [k, v.message]));
    message = 'Please check the highlighted fields.';
  } else if (err instanceof mongoose.Error.CastError) {
    status = 400;
    code = ERROR_CODES.VALIDATION_ERROR;
    message = `Invalid ${err.path}.`;
  } else if (err?.code === 11000) {
    status = 409;
    code = ERROR_CODES.CONFLICT;
    const field = Object.keys(err.keyValue || {})[0] || 'value';
    fields = { [field]: `This ${field} is already in use.` };
    message = `This ${field} is already in use.`;
  } else if (err?.type === 'entity.parse.failed') {
    status = 400;
    code = ERROR_CODES.VALIDATION_ERROR;
    message = 'The request body is not valid JSON.';
  } else if (!err.isOperational) {
    status = 500;
    code = ERROR_CODES.INTERNAL;
    message = 'Something went wrong on our side. Please try again.';
  }

  if (status >= 500) logger.error({ err, url: req.originalUrl }, 'Unhandled error');

  res.status(status).json({
    success: false,
    error: { code, message, ...(fields ? { fields } : {}), ...(env.isProd || status < 500 ? {} : { stack: err.stack }) },
  });
};
