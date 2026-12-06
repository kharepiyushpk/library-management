import { ConflictException } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';

export function isUniqueViolation(error: unknown): error is Prisma.PrismaClientKnownRequestError {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

/** Turns a unique-constraint error into a 409. Email/phone get their own message; anything else gets `message`. */
export function rethrowUniqueViolation(error: unknown, message = 'Already exists'): never {
  if (isUniqueViolation(error)) {
    const target = JSON.stringify(error.meta ?? {});
    if (target.includes('email')) throw new ConflictException('This email is already registered');
    if (target.includes('phone')) throw new ConflictException('This mobile number is already registered');
    throw new ConflictException(message);
  }
  throw error;
}
