/** 编解码相关的纯函数集合，全部按 UTF-8 处理。 */

export function bytesToBinary(bytes: Uint8Array): string {
  let s = ''
  const CHUNK = 0x8000
  for (let i = 0; i < bytes.length; i += CHUNK) {
    s += String.fromCharCode(...bytes.subarray(i, i + CHUNK))
  }
  return s
}

export function base64FromBytes(bytes: Uint8Array, urlSafe = false): string {
  const out = btoa(bytesToBinary(bytes))
  return urlSafe ? out.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : out
}

export function bytesFromBase64(input: string): Uint8Array {
  let t = input.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/')
  while (t.length % 4 !== 0) t += '='
  const bin = atob(t)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return bytes
}

export function base64Encode(text: string, urlSafe = false): string {
  return base64FromBytes(new TextEncoder().encode(text), urlSafe)
}

export function base64Decode(text: string): string {
  return new TextDecoder('utf-8', { fatal: false }).decode(bytesFromBase64(text))
}

export function hexFromBytes(bytes: Uint8Array, sep = ''): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join(sep)
}

export function bytesFromHex(hex: string): Uint8Array {
  const clean = hex.replace(/0x/gi, '').replace(/[^0-9a-f]/gi, '')
  if (clean.length % 2 !== 0) throw new Error('十六进制长度必须是偶数')
  const out = new Uint8Array(clean.length / 2)
  for (let i = 0; i < out.length; i++) out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16)
  return out
}

export function humanSize(n: number): string {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / 1024 / 1024).toFixed(2)} MB`
}

export function errText(e: unknown): string {
  return e instanceof Error ? e.message : String(e)
}
