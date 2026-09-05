import CryptoJS from 'crypto-js'

export type WordArray = CryptoJS.lib.WordArray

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

/** WordArray 的字节长度，用来提示密钥位数。 */
export function bitLength(wa: WordArray): number {
  return wa.sigBytes * 8
}
