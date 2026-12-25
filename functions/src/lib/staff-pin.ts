// Staff sign-in PINs: hashing, checking and the lockout rule.
// A PIN is only ever stored as a salted scrypt hash in staffPins/{employeeId}
// (server-only, no client rule), never on the employee record and never logged.
import { randomBytes, scrypt as scryptCb, timingSafeEqual, type ScryptOptions } from "node:crypto";

const N = 16384, R = 8, P = 1, KEYLEN = 32;
export const MAX_TRIES = 5;
export const LOCK_MS = 15 * 60 * 1000;

function scrypt(pin: string, salt: Buffer, opts: ScryptOptions): Promise<Buffer> {
  return new Promise((resolve, reject) => scryptCb(pin, salt, KEYLEN, opts, (err, key) => (err ? reject(err) : resolve(key))));
}

/** "scrypt$N$r$p$salt$hash", base64 parts. */
export async function hashPin(pin: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(pin, salt, { N, r: R, p: P });
  return ["scrypt", N, R, P, salt.toString("base64"), key.toString("base64")].join("$");
}

export async function pinMatches(pin: string, stored: string): Promise<boolean> {
  const [kind, n, r, p, salt, hash] = stored.split("$");
  if (kind !== "scrypt" || !salt || !hash) return false;
  const want = Buffer.from(hash, "base64");
  const got = await scrypt(pin, Buffer.from(salt, "base64"), { N: Number(n), r: Number(r), p: Number(p) });
  return got.length === want.length && timingSafeEqual(got, want);
}

/** PINs anyone would guess first: one digit repeated, or a straight run up or down. */
export function isWeakPin(pin: string): boolean {
  if (/^(\d)\1{3}$/.test(pin)) return true;
  const d = [...pin].map(Number);
  const up = d.every((x, i) => i === 0 || x === (d[i - 1]! + 1) % 10);
  const down = d.every((x, i) => i === 0 || x === (d[i - 1]! + 9) % 10);
  return up || down;
}

export interface PinRecord {
  employeeId: string;
  tenantId: string;
  hash: string;
  failed: number;
  lockedUntil: string | null;
  updatedAt: string;
}

/** After a wrong PIN: the new failure count and, at MAX_TRIES, when the lock ends. */
export function afterWrongPin(rec: Pick<PinRecord, "failed">, now: number): { failed: number; lockedUntil: string | null } {
  const failed = rec.failed + 1;
  return failed >= MAX_TRIES ? { failed: 0, lockedUntil: new Date(now + LOCK_MS).toISOString() } : { failed, lockedUntil: null };
}

export function isLocked(rec: Pick<PinRecord, "lockedUntil">, now: number): boolean {
  return rec.lockedUntil !== null && Date.parse(rec.lockedUntil) > now;
}

/** An account made only for the PIN sign-in. Someone who used Google keeps their own account, which may also be a customer's. */
export const isPinAccount = (e: { id: string; authUid: string }): boolean => e.authUid === `staff_${e.id}`;
