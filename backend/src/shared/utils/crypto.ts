import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';

const BCRYPT_ROUNDS = 12;

export async function hashPassword(plainPassword: string): Promise<string> {
  return bcrypt.hash(plainPassword, BCRYPT_ROUNDS);
}

export async function verifyPassword(
  plainPassword: string,
  passwordHash: string,
): Promise<boolean> {
  return bcrypt.compare(plainPassword, passwordHash);
}

export function generateGatewayId(): string {
  return `px_${crypto.randomBytes(6).toString('hex')}`;
}

export function generateApiKey(): string {
  return `proxyon_live_${crypto.randomBytes(24).toString('hex')}`;
}

/**
 * Hashes a high-entropy API key with SHA-256 for fast, constant-time lookup
 * on proxied requests without blocking the event loop.
 */
export function hashApiKey(plainApiKey: string): string {
  return crypto.createHash('sha256').update(plainApiKey).digest('hex');
}

export function verifyApiKey(plainApiKey: string, expectedHash: string): boolean {
  const actualBuffer = Buffer.from(hashApiKey(plainApiKey), 'hex');
  const expectedBuffer = Buffer.from(expectedHash, 'hex');

  if (actualBuffer.length !== expectedBuffer.length) {
    return false;
  }

  return crypto.timingSafeEqual(actualBuffer, expectedBuffer);
}
