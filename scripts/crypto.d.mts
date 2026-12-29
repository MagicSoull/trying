export function seal(value: unknown): string;
export function open(value: string): { token: string; secret: string };
