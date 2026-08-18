/**
 * Application errors.
 * `code` is a stable machine code the frontend maps to a Kazakh message.
 * Technical details are never leaked to the client (§18).
 */
export class AppError extends Error {
  status: number;
  code: string;
  constructor(code: string, status = 400, message?: string) {
    super(message ?? code);
    this.name = 'AppError';
    this.code = code;
    this.status = status;
  }
}

export const Errors = {
  unauthenticated: () => new AppError('UNAUTHENTICATED', 401),
  notAuthorized: () => new AppError('NOT_AUTHORIZED', 403),
  forbidden: () => new AppError('FORBIDDEN', 403),
  notFound: () => new AppError('NOT_FOUND', 404),
  qrInvalid: () => new AppError('QR_INVALID', 400),
  qrExpired: () => new AppError('QR_EXPIRED', 400),
  qrRevoked: () => new AppError('QR_REVOKED', 400),
  duplicate: () => new AppError('DUPLICATE', 409),
  wrongGroup: () => new AppError('WRONG_GROUP', 403),
  validation: () => new AppError('VALIDATION_ERROR', 422),
  rateLimited: () => new AppError('RATE_LIMITED', 429),
  internal: () => new AppError('INTERNAL_ERROR', 500),
};
