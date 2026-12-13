// Client voor de beat-generator API (one-man-band, contract v1.1).
// Relatieve paden: vue.config.js proxyt /api naar de .NET-API in dev
// (zie BeatGenerator:Enabled / BeatGenerator:Demo:Enabled op die kant).
const BASE = '/api/v1/beats'

export class BeatApiError extends Error {
  constructor(status, code, detail, errors) {
    super(detail || code || `Onbekende API-fout (${status})`)
    this.status = status
    this.code = code
    this.errors = errors || {}
  }
}

async function problem(response) {
  let body = null
  try {
    body = await response.json()
  } catch {
    // geen (geldige) JSON-body
  }
  if (!body) {
    // Geen Problem Details-body: dit komt niet van de API-controller zelf,
    // maar van iets ertussenin (dev-proxy die de API niet kon bereiken,
    // een inlogscherm, een verkeerd pad). Status alleen zegt dan weinig.
    return new BeatApiError(
      response.status,
      'API_UNREACHABLE',
      `De beat-generator API gaf geen geldig antwoord terug (status ${response.status}). Draait de API, en klopt het adres (OMB_API_URL in vue.config.js)?`,
    )
  }
  return new BeatApiError(response.status, body?.code, body?.detail || body?.title, body?.errors)
}

/** @param {{genre:string, bpm:number, bars:number, prompt?:string, key?:string, instruments?:string[]}} payload */
export async function createBeat(payload) {
  const res = await fetch(BASE, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  if (res.status !== 202) throw await problem(res)
  return res.json()
}

export async function getBeat(id) {
  const res = await fetch(`${BASE}/${id}`)
  if (!res.ok) throw await problem(res)
  return res.json()
}

export function stemUrl(id, instrument) {
  return `${BASE}/${id}/stems/${instrument}`
}

export function stemFirstPassUrl(id, instrument) {
  return `${BASE}/${id}/stems/${instrument}/first-pass`
}

export function audioUrl(id) {
  return `${BASE}/${id}/audio`
}

const FINAL_STATUSES = new Set(['done', 'failed'])

/**
 * Pollt GET /beats/{id} tot `done` of `failed`.
 * @param {{onUpdate?:(job:object)=>void, intervalMs?:number, signal?:AbortSignal}} [opts]
 */
export async function pollBeat(id, { onUpdate, intervalMs = 1000, signal } = {}) {
  for (;;) {
    const job = await getBeat(id)
    onUpdate?.(job)
    if (FINAL_STATUSES.has(job.status)) return job
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError')
    await new Promise((resolve) => setTimeout(resolve, intervalMs))
  }
}
