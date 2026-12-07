import { ERROR_CODES } from '@northwear/shared/constants';

/** An expected, user-facing error. The error middleware turns it into JSON. */
export class AppError extends Error {
  constructor(status, code, message, fields) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
    this.isOperational = true;
  }

  static badRequest(message, fields) {
    return new AppError(400, ERROR_CODES.VALIDATION_ERROR, message, fields);
  }
  static unauthenticated(message = 'Please sign in to continue.', code = ERROR_CODES.UNAUTHENTICATED) {
    return new AppError(401, code, message);
  }
  static forbidden(message = "You don't have access to this.") {
    return new AppError(403, ERROR_CODES.FORBIDDEN, message);
  }
  static notFound(message = "We couldn't find that.") {
    return new AppError(404, ERROR_CODES.NOT_FOUND, message);
  }
  static conflict(message, fields) {
    return new AppError(409, ERROR_CODES.CONFLICT, message, fields);
  }
}
