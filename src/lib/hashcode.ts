/**
 * Java String.hashCode()。
 *
 * 规范定义：s[0]*31^(n-1) + s[1]*31^(n-2) + … + s[n-1]，在 32 位有符号整数上溢出回绕，
 * 空串为 0。Java 的 char 是 UTF-16 code unit，JS 的 charCodeAt 取的正是同一个东西，
 * 所以中文、emoji（按代理对拆成两个 char）算出来的结果和 JVM 完全一致。
 */

/** Math.imul 做 32 位乘法截断，| 0 把结果收回有符号 32 位 —— 直接用 * 会丢精度 */
export function javaHashCode(s: string): number {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0
  return h
}

/** 同一个值的无符号视角（Java 里的 Integer.toUnsignedLong） */
export function toUnsigned32(n: number): number {
  return n >>> 0
}

/** 补足 8 位的十六进制，和 Integer.toHexString 的字面值一致（后者不补零） */
export function toHex32(n: number): string {
  return (n >>> 0).toString(16).padStart(8, '0')
}

export function toBinary32(n: number): string {
  return (n >>> 0).toString(2).padStart(32, '0')
}

export interface HashStep {
  index: number
  char: string
  code: number
  hash: number
}

/** 逐字符推演，用来核对结果；只在短串上展示，长串没有阅读价值 */
export function javaHashCodeSteps(s: string, limit = 24): HashStep[] {
  const steps: HashStep[] = []
  let h = 0
  for (let i = 0; i < s.length && i < limit; i++) {
    const code = s.charCodeAt(i)
    h = (Math.imul(31, h) + code) | 0
    steps.push({ index: i, char: s[i], code, hash: h })
  }
  return steps
}
