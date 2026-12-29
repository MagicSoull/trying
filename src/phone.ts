export function normalizePhone(value: string): string | null {
  const v = value.trim();
  if (!/^(?:\+7|7|8)?[0-9 ()-]+$/.test(v)) return null;
  let digits = v.replace(/\D/g, "");
  if (digits.length === 11 && /^[78]/.test(digits)) digits = digits.slice(1);
  if (!/^(?:9\d{9}|49[59]\d{7})$/.test(digits)) return null;
  return "+7" + digits;
}
export function formatPhone(value: string) {
  const n = normalizePhone(value);
  return n
    ? `+7 (${n.slice(2, 5)}) ${n.slice(5, 8)}-${n.slice(8, 10)}-${n.slice(10, 12)}`
    : value;
}
