export async function hashCustomerEmail(email: string): Promise<string> {
  const normalized = email.trim().toLowerCase();
  if (!normalized || !normalized.includes('@')) {
    throw new Error('A valid customer email address is required.');
  }
  if (!globalThis.crypto?.subtle) {
    throw new Error('Secure account verification is unavailable in this browser. Please use the latest browser over HTTPS.');
  }
  const bytes = new TextEncoder().encode(normalized);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((value) => value.toString(16).padStart(2, '0'))
    .join('');
}
