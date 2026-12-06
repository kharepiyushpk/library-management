import { ConflictException } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';

/** Turns a unique-constraint error on email/phone into a 409 with a clear message. */
export function rethrowUniqueViolation(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
    const target = JSON.stringify(error.meta ?? {});
    if (target.includes('email')) throw new ConflictException('This email is already registered');
    if (target.includes('phone')) throw new ConflictException('This mobile number is already registered');
    throw new ConflictException('Already exists');
  }
  throw error;
}
