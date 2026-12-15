import { createError } from 'h3'
import { buildPrompt, normalizeProposals, REQUEST_TIMEOUT_MS, type Proposals } from './extraction'

/**
 * Story 2.5 — the ONLY module that talks to Cloudflare (INV-5). Selected by
 * EXTRACTION_VENDOR=cloudflare through the shared preflight in extraction.ts
 * (kill switch, ≤4 MB re-check and daily cap bind this path too; the daily
 * cap and the ≤25 s timeout are enforced upstream/here, nothing else).
 * Cloudflare Workers AI was the owner's pick (2026-12-14): free 10k
 * neurons/day, no credit card, and a written no-training/no-retention
 * commitment for the children's photos.
 *
 * Deliberately NOT used (2026-12-14 spike findings):
 *  - `…/ai/compat/…` (404s on the accounts API),
 *  - the native `…/ai/run/{model}` endpoint for chat+vision — it silently
 *    IGNORES images, so the model hallucinates an answer from the prompt
 *    alone,
 *  - `@cf/meta/llama-3.2-11b-vision-instruct` (its agreement flow 500s) and
 *    moondream (returns empty results).
 * The OpenAI-compatible `…/ai/v1/chat/completions` endpoint with the scan
 * attached as a data-URL `image_url` part is the ONLY path that actually
 * reads the photo (spike: every field correct, 7.4 s).
 *
 * Hallucination traps fenced here: a request without a real image part is a
 * hard error BEFORE any network call, and an empty / non-JSON answer is a
 * failure — never an empty success stored as a completed read. Nothing about
 * images or vendor bodies is ever logged; only HTTP status codes inform the
 * error mapping.
 */

const CF_CHAT_COMPLETIONS = 'https://api.cloudflare.com/client/v4/accounts'
const DEFAULT_CF_MODEL = '@cf/meta/llama-4-scout-17b-16e-instruct'

/**
 * Pull the JSON object a chat model actually answered with out of the text:
 * fenced ```json blocks (models wrap even with temperature 0), plain JSON, or
 * a single object between leading/trailing prose. Returns the FIRST object
 * that parses, or null when the answer contains none — callers MUST treat
 * null as a failed read (the empty-result/hallucination trap), never as an
 * empty success. Pure — safe to unit-check offline.
 */
export function parseJsonAnswer(text: string): Record<string, unknown> | null {
  const candidates: string[] = []
  const fence = /```(?:json)?\s*([\s\S]*?)```/gi
  let m: RegExpExecArray | null
  while ((m = fence.exec(text)) !== null) candidates.push(m[1])
  candidates.push(text)
  const first = text.indexOf('{')
  const last = text.lastIndexOf('}')
  if (first !== -1 && last > first) candidates.push(text.slice(first, last + 1))
  for (const candidate of candidates) {
    try {
      const parsed: unknown = JSON.parse(candidate.trim())
      if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>
      }
    } catch {
      // try the next candidate
    }
  }
  return null
}

/**
 * One Cloudflare Workers AI read → normalized proposals. Errors are mapped
 * for the review screen exactly like the Google path: missing CF config →
 * 503 naming Cloudflare (with NO network call), bad token (401/403) → 503,
 * free-quota 429 → 429, timeout/DNS/other non-2xx → 502, an answer with no
 * JSON object → 502 "unreadable reply". The caller (extract route) persists
 * the result only on success.
 */
export async function extractViaCloudflare(scan: Uint8Array, mime: string): Promise<Proposals> {
  // Hard precondition BEFORE anything else: never send a "photo question"
  // whose image part was not actually attached — 0 bytes or a blank mime
  // means there is no photo, and asking anyway invites a hallucination.
  if (scan.byteLength === 0 || mime.trim() === '') {
    throw createError({ statusCode: 502, statusMessage: 'There is no scan image to read', fatal: true })
  }
  const accountId = (process.env.CF_ACCOUNT_ID ?? '').trim()
  const apiToken = (process.env.CF_API_TOKEN ?? '').trim()
  if (!accountId || !apiToken) {
    // Config error, not this photo's fault — and NO network call happens.
    // The word "Cloudflare" lets the verify script prove THIS vendor's path.
    throw createError({ statusCode: 503, statusMessage: 'The Cloudflare AI reader is not set up on this server', fatal: true })
  }

  const model = (process.env.CF_AI_MODEL ?? '').trim() || DEFAULT_CF_MODEL
  let res: Response
  try {
    res = await fetch(`${CF_CHAT_COMPLETIONS}/${encodeURIComponent(accountId)}/ai/v1/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${apiToken}` },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      body: JSON.stringify({
        model,
        temperature: 0,
        max_tokens: 1024,
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: buildPrompt() },
              { type: 'image_url', image_url: { url: `data:${mime.trim()};base64,${Buffer.from(scan).toString('base64')}` } }
            ]
          }
        ]
      })
    })
  } catch {
    // timeout (AbortSignal), DNS, connection reset — the read simply failed.
    throw createError({ statusCode: 502, statusMessage: 'The AI reader could not reach the service', fatal: true })
  }

  if (res.status === 401 || res.status === 403) {
    // Token is wrong/revoked: a setup problem, not this photo's fault.
    throw createError({ statusCode: 503, statusMessage: 'The Cloudflare AI reader is not set up correctly on this server', fatal: true })
  }
  if (res.status === 429) {
    // The free 10k-neurons/day quota is spent — manual entry is unaffected.
    throw createError({ statusCode: 429, statusMessage: "Today's AI reading limit is reached", fatal: true })
  }
  if (!res.ok) {
    throw createError({ statusCode: 502, statusMessage: 'The AI reader failed to read this photo', fatal: true })
  }

  let body: unknown
  try {
    body = await res.json()
  } catch {
    throw createError({ statusCode: 502, statusMessage: 'The AI reader sent an unreadable reply', fatal: true })
  }

  const content = (body as { choices?: { message?: { content?: unknown } }[] })?.choices?.[0]?.message?.content
  const text =
    typeof content === 'string'
      ? content
      : Array.isArray(content)
        ? (content as { type?: string; text?: string }[])
            .map((p) => (p?.type === 'text' && typeof p.text === 'string' ? p.text : ''))
            .join('')
        : ''
  const parsed = parseJsonAnswer(text)
  if (parsed === null) {
    // Empty or JSON-less answer: a failed read, NEVER an empty success.
    throw createError({ statusCode: 502, statusMessage: 'The AI reader sent an unreadable reply', fatal: true })
  }
  return normalizeProposals(parsed)
}
