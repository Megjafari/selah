// A clear message for a failed sign-in or sign-up.
// `fallback` is used for a 400/401 without a readable reason.
export function authErrorMessage(err: unknown, fallback: string): string {
  const e = err as { status?: number; error?: unknown };
  if (e?.status === 0) return "Can't reach Selah. Check your connection and try again.";
  if (e?.status === 429) return 'Too many attempts. Wait a minute and try again.';
  if (e?.status === 401) return fallback;
  if (typeof e?.error === 'string' && e.error.length > 0 && e.error.length < 200) return e.error;
  if (e?.status && e.status >= 500) return 'Something went wrong on our side. Try again.';
  return fallback;
}
