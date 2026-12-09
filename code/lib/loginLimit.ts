// Counts failed admin logins per IP in memory. Resets on restart, which is fine for one instance.

const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES = 5;

const failures = new Map<string, { count: number; first: number }>();

function entry(ip: string, now: number) {
  const current = failures.get(ip);
  if (!current || now - current.first > WINDOW_MS) return null;
  return current;
}

// Minutes left before this IP can try again, or 0 if it may try now.
export function loginLockedMinutes(ip: string, now = Date.now()) {
  const current = entry(ip, now);
  if (!current || current.count < MAX_FAILURES) return 0;
  return Math.max(1, Math.ceil((current.first + WINDOW_MS - now) / 60000));
}

export function recordLoginFailure(ip: string, now = Date.now()) {
  const current = entry(ip, now);
  if (current) current.count += 1;
  else failures.set(ip, { count: 1, first: now });
  if (failures.size > 5000) {
    for (const [key, value] of failures) {
      if (now - value.first > WINDOW_MS) failures.delete(key);
    }
  }
}

export function clearLoginFailures(ip: string) {
  failures.delete(ip);
}
