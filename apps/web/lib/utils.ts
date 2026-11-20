export { cn } from "cn"

export function generateAutoCode(prefix: string) {
  const timestamp = Date.now().toString(36).toUpperCase().slice(-5);
  const random = Math.floor(100 + Math.random() * 900);
  return `${prefix}${timestamp}${random}`;
}
