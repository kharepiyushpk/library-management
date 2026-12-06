import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { AuthResponse } from '@libms/shared';

/** Unique per call, so tests never collide in a shared database. */
export function uniqueEmail(prefix = 'user'): string {
  return `${prefix}.${randomUUID().slice(0, 12)}@test.libms.in`;
}

/** A random valid Indian mobile number (10 digits, starts with 9). */
export function uniquePhone(): string {
  return `9${Math.floor(Math.random() * 1e9).toString().padStart(9, '0')}`;
}

export const PASSWORD = 'Secret@1234';

export async function signupOwner(app: INestApplication, libraryName = 'Test Library') {
  const email = uniqueEmail('owner');
  const res = await request(app.getHttpServer())
    .post('/api/auth/signup')
    .send({ libraryName, ownerName: 'Owner Name', email, password: PASSWORD })
    .expect(201);
  return { ...(res.body as AuthResponse), email };
}

export const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
