const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export function validEmail(v: unknown): v is string {
  return typeof v === "string" && v.length <= 254 && EMAIL.test(v.trim());
}
