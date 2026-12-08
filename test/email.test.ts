import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import test from 'node:test'
import { generateEmailVerificationCode } from '../utils/crypto.ts'

test('every character in an email verification code is accepted by the SimpleMailer template', (t) => {
  let index = 0
  t.mock.method(crypto, 'randomInt', (max: number) => index++ % max)

  const characters = new Set<string>()
  for (let i = 0; i < 6; i++) {
    const code = generateEmailVerificationCode()
    assert.match(code, /^[0-9A-JL-Z]{6}$/)
    for (const character of code) {
      characters.add(character)
    }
  }
  assert.equal(characters.size, 35)
})
