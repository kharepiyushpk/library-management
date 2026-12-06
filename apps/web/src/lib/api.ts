import type { HealthResponse } from '@libms/shared';

const API_URL = process.env.API_URL ?? 'http://localhost:4000';

export async function getHealth(): Promise<HealthResponse | null> {
  try {
    const res = await fetch(`${API_URL}/api/health`);
    return (await res.json()) as HealthResponse;
  } catch {
    return null;
  }
}
