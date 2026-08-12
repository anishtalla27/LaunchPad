export function safeAuthNext(value: string | null): string {
  return value && /^\/(?![\\/])/.test(value) ? value : "/tracker";
}
