import { ErrorCode } from '../../types/mms';

export class AppError extends Error {
  public readonly code: ErrorCode;
  public readonly status: number;
  public readonly details?: unknown[];

  constructor(code: ErrorCode, message: string, status = 409, details?: unknown[]) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}
