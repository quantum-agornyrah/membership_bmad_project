// Seeds the two secretary accounts from .env (name + password pairs).
// Idempotent: re-running refreshes the rows; scrypt hash with a per-user salt.
import { randomBytes, scryptSync } from 'node:crypto'
import postgres from 'postgres'
import { loadEnv } from './lib/env.mjs'

const env = loadEnv()
const url = env.DATABASE_URL
if (!url) {
  console.error('DATABASE_URL is not set. Copy .env.example to .env and fill it in.')
  process.exit(1)
}

function hashPassword(password) {
  const salt = randomBytes(16).toString('hex')
  return `${salt}:${scryptSync(password, salt, 64).toString('hex')}`
}

const sql = postgres(url, { max: 1 })

try {
  for (const n of ['1', '2']) {
    const name = env[`SECRETARY_${n}_NAME`]
    const password = env[`SECRETARY_${n}_PASSWORD`]
    if (!name || !password) {
      console.error(`SECRETARY_${n}_NAME / SECRETARY_${n}_PASSWORD are not set in .env`)
      process.exit(1)
    }
    // Optional (0007): the sign-in card asks for an email; unset keeps
    // name-only sign-in for that secretary.
    const email = env[`SECRETARY_${n}_EMAIL`] || null
    const passwordHash = hashPassword(password)
    await sql`
      INSERT INTO secretaries (name, password_hash, email)
      VALUES (${name}, ${passwordHash}, ${email})
      ON CONFLICT (name) DO UPDATE SET
        password_hash = EXCLUDED.password_hash,
        email = COALESCE(EXCLUDED.email, secretaries.email)
    `
    console.log(`seeded  secretary "${name}"${email ? ` <${email}>` : ''}`)
  }
} finally {
  await sql.end()
}
