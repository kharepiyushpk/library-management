import { ConflictException } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';

export function isUniqueViolation(
  error: unknown,
): error is Prisma.PrismaClientKnownRequestError {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  );
}

/** Turns a unique-constraint error into a 409. Email/phone get their own message; anything else gets `message`. */
export function rethrowUniqueViolation(
  error: unknown,
  message = 'Already exists',
): never {
  if (isUniqueViolation(error)) {
    const target = JSON.stringify(error.meta ?? {});
    if (target.includes('email'))
      throw new ConflictException('This email is already registered');
    if (target.includes('phone'))
      throw new ConflictException('This mobile number is already registered');
    throw new ConflictException(message);
  }
  throw error;
}

/** A row another row still points at (onDelete: Restrict), e.g. a seat with bookings. */
export function isForeignKeyViolation(error: unknown): boolean {
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2003'
  )
    return true;
  return /foreign key constraint|23503/i.test(errorText(error));
}

/** The database's clash rule (exclusion constraint, SQLSTATE 23P01) refused a booking. */
export function isExclusionViolation(error: unknown): boolean {
  return /23P01|exclusion constraint|bookings_no_(seat|student)_clash/i.test(
    errorText(error),
  );
}

function errorText(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  const meta = (error as { meta?: unknown }).meta;
  const cause = (error as { cause?: unknown }).cause;
  return [
    error.message,
    JSON.stringify(meta ?? {}),
    cause instanceof Error ? cause.message : '',
  ].join(' ');
}

/** A CHECK constraint refused the write (SQLSTATE 23514), e.g. paying more than an invoice's total. */
export function isCheckViolation(error: unknown, constraint?: string): boolean {
  const text = errorText(error);
  if (!/23514|check constraint/i.test(text)) return false;
  return constraint ? text.includes(constraint) : true;
}
