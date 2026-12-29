export function socialUrl(value: string): string | null {
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:" || !url.hostname || url.username || url.password)
      return null;
    return url.href.length <= 1500 ? url.href : null;
  } catch {
    return null;
  }
}
