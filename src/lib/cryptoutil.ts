import CryptoJS from 'crypto-js'

export type WordArray = CryptoJS.lib.WordArray

/** Uint8Array → CryptoJS WordArray（用于文件哈希等场景）。 */
export function wordArrayFromBytes(u8: Uint8Array): WordArray {
  const words = new Array<number>(Math.ceil(u8.length / 4)).fill(0)
  for (let i = 0; i < u8.length; i++) {
    words[i >>> 2] |= u8[i] << (24 - (i % 4) * 8)
  }
  return CryptoJS.lib.WordArray.create(words, u8.length)
}

export type TextEnc = 'utf8' | 'hex' | 'base64'

/** 按指定编码把用户输入解析成 WordArray（密钥、IV 常用）。 */
export function parseBy(enc: TextEnc, text: string): WordArray {
  switch (enc) {
    case 'hex':
      return CryptoJS.enc.Hex.parse(text.replace(/[^0-9a-f]/gi, ''))
    case 'base64':
      return CryptoJS.enc.Base64.parse(text.trim())
    default:
      return CryptoJS.enc.Utf8.parse(text)
  }
}

export type OutEnc = 'hex' | 'base64'

export function stringifyBy(enc: OutEnc, wa: WordArray): string {
  return enc === 'base64' ? CryptoJS.enc.Base64.stringify(wa) : CryptoJS.enc.Hex.stringify(wa)
}

/** WordArray 的字节长度，用来提示密钥位数。 */
export function bitLength(wa: WordArray): number {
  return wa.sigBytes * 8
}
