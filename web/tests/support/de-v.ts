// Decrypt a V value made with the throwaway TEST key pair in tests/fixtures/php/cry.json, as PHP's u\decry('V') does:
// RSA with the private key, drop the random bytes, then xor. For tests only: node itself never decrypts V.

import { constants, privateDecrypt } from 'node:crypto'
import fx from '../fixtures/php/cry.json'
import { CRYPT_FLAG, PP_TRASH_LEN } from '../../src/lib/server/cry'
import { cryHow } from '../../src/lib/server/cgconf'

export function deV(v: Buffer | string) {
  const b = Buffer.isBuffer(v) ? v : Buffer.from(v, 'latin1')
  if (b.subarray(0, 3).toString('latin1') !== CRYPT_FLAG + 'V') throw new Error('not a V value')
  const p = privateDecrypt({ key: fx.v.privateKey, padding: constants.RSA_PKCS1_PADDING }, b.subarray(3))
  const { pw, iv } = cryHow('V'), mask = Buffer.concat([pw, iv])
  return Buffer.from(p.subarray(0, p.length - PP_TRASH_LEN).map((c, i) => c ^ mask[i % mask.length]))
}
