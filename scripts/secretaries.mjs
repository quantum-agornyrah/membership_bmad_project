// Secretary account tool — the admin UI this app deliberately never grew.
// Same posture as seed.mjs: run from the repo folder to manage the DEMO
// database, or from the scratch directory (see docs/DEPLOYMENT.md §1) with a
// .env holding the Neon DIRECT url to manage production. Passwords are
// scrypt-hashed exactly like seed.mjs (per-user random salt, "salt:hash").
//
//   node scripts/secretaries.mjs list
//   node scripts/secretaries.mjs add "Grace Boateng" 'her password'
//   node scripts/secretaries.mjs password "Grace Boateng" 'new password'
//   node scripts/secretaries.mjs rename "Old Name" "New Name"
//   node scripts/secretaries.mjs remove "Grace Boateng"          (no history)
//   node scripts/secretaries.mjs disable "Grace Boateng"         (keeps history)
//
// History matters: digitizations.created_by and submissions.decided_by point
// at the account row, so a secretary who ever confirmed an upload or decided
// a submission is part of the register's record forever. `remove` refuses for
// those; `disable` keeps the row (history intact) and sets a random unknown
// password so nobody can sign in with it again.
import { randomBytes, scryptSync } from 'node:crypto'
import postgres from 'postgres'
import { loadEnv } from './lib/env.mjs'

const env = loadEnv()
const url = env.DATABASE_URL
if (!url) {
  console.error('DATABASE_URL is not set. Run from the repo folder (demo DB) or the scratch directory (production).')
  process.exit(1)
}

function hashPassword(password) {
  const salt = randomBytes(16).toString('hex')
  return `${salt}:${scryptSync(password, salt, 64).toString('hex')}`
}

async function secretaryId(sql, name) {
  const [row] = await sql`SELECT id FROM secretaries WHERE name = ${name}`
  return row ? row.id : null
}

async function historyOf(sql, id) {
  const [row] = await sql`
    SELECT
      (SELECT COUNT(*)::int FROM digitizations WHERE created_by = ${id}) AS scans,
      (SELECT COUNT(*)::int FROM submissions   WHERE decided_by = ${id}) AS decisions`
  return row
}

const [cmd, ...args] = process.argv.slice(2)
const sql = postgres(url, { max: 1 })

try {
  if (cmd === 'list') {
    const rows = await sql`
      SELECT s.id, s.name,
        (SELECT COUNT(*)::int FROM digitizations d WHERE d.created_by = s.id) AS scans,
        (SELECT COUNT(*)::int FROM submissions   s2 WHERE s2.decided_by = s.id) AS decisions
      FROM secretaries s ORDER BY s.id`
    for (const r of rows) {
      console.log(`#${r.id}  ${r.name}  (scans: ${r.scans}, decisions: ${r.decisions})`)
    }
    if (rows.length === 0) console.log('no secretary accounts')
  } else if (cmd === 'add') {
    const [name, password] = args
    if (!name || !password) throw new Error('usage: add "<Name>" "<password>"')
    if (await secretaryId(sql, name)) throw new Error(`"${name}" already exists — use password to change it`)
    const [row] = await sql`
      INSERT INTO secretaries (name, password_hash) VALUES (${name}, ${hashPassword(password)}) RETURNING id`
    console.log(`added secretary #${row.id} "${name}" — they can sign in now`)
  } else if (cmd === 'password') {
    const [name, password] = args
    if (!name || !password) throw new Error('usage: password "<Name>" "<new password>"')
    const id = await secretaryId(sql, name)
    if (!id) throw new Error(`no secretary named "${name}" (names are case-sensitive — check list)`)
    await sql`UPDATE secretaries SET password_hash = ${hashPassword(password)} WHERE id = ${id}`
    console.log(`password updated for "${name}" — a live session stays valid up to 12 h; sign out signs out`)
  } else if (cmd === 'rename') {
    const [oldName, newName] = args
    if (!oldName || !newName) throw new Error('usage: rename "<old>" "<new>"')
    const id = await secretaryId(sql, oldName)
    if (!id) throw new Error(`no secretary named "${oldName}" (names are case-sensitive — check list)`)
    if (await secretaryId(sql, newName)) throw new Error(`"${newName}" already exists`)
    await sql`UPDATE secretaries SET name = ${newName} WHERE id = ${id}`
    console.log(`renamed #${id} "${oldName}" -> "${newName}" — history kept, sign in with the new name`)
  } else if (cmd === 'remove') {
    const [name] = args
    if (!name) throw new Error('usage: remove "<Name>"')
    const id = await secretaryId(sql, name)
    if (!id) throw new Error(`no secretary named "${name}"`)
    const h = await historyOf(sql, id)
    if (h.scans > 0 || h.decisions > 0) {
      throw new Error(
        `"${name}" confirmed ${h.scans} scan(s) and decided ${h.decisions} submission(s) — ` +
          'that history belongs to this account and the database protects it. ' +
          'Use: disable (keeps history, blocks sign-in) instead.'
      )
    }
    await sql`DELETE FROM secretaries WHERE id = ${id}`
    console.log(`secretary "${name}" removed (no history existed)`)
  } else if (cmd === 'disable') {
    const [name] = args
    if (!name) throw new Error('usage: disable "<Name>"')
    const id = await secretaryId(sql, name)
    if (!id) throw new Error(`no secretary named "${name}"`)
    await sql`UPDATE secretaries SET password_hash = ${hashPassword(randomBytes(32).toString('hex'))} WHERE id = ${id}`
    console.log(
      `secretary "${name}" disabled — history kept, sign-in impossible. ` +
        'Existing sessions end by themselves within 12 h.'
    )
  } else {
    console.error('commands: list | add | password | rename | remove | disable — see the file header for usage')
    process.exit(1)
  }
} catch (err) {
  console.error(`error: ${err.message}`)
  process.exit(1)
} finally {
  await sql.end()
}
