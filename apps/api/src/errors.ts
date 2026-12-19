export class ApiError extends Error {
  constructor(
    readonly statusCode: number,
    message: string,
    readonly code: string = 'error',
    readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export const badRequest = (message: string, details?: unknown) =>
  new ApiError(400, message, 'validation', details);
export const unauthorized = (message = 'Sign in to continue') =>
  new ApiError(401, message, 'unauthorized');
export const forbidden = (message = 'You do not have access to this') =>
  new ApiError(403, message, 'forbidden');
export const notFound = (message = 'Not found') => new ApiError(404, message, 'not_found');
export const conflict = (message: string) => new ApiError(409, message, 'conflict');
export const serviceUnavailable = (message: string) => new ApiError(503, message, 'service_unavailable');
export const tooMany = (message: string, details?: unknown) =>
  new ApiError(429, message, 'rate_limited', details);
