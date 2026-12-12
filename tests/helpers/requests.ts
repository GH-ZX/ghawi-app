/** A JSON POST as a browser would send it, from a given client IP. */
export function postJson(url: string, body: unknown, ip = "203.0.113.7"): Request {
  return new Request(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "cf-connecting-ip": ip },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

/** A PBKDF2 hash in ADMIN_PASSWORD_HASH's format, with few iterations so tests stay fast. */
export async function hashPassword(password: string, iterations = 1000): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), { name: "PBKDF2" }, false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, key, 256);
  const b64 = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64");
  return `pbkdf2$${iterations}$${b64(salt)}$${b64(new Uint8Array(bits))}`;
}
