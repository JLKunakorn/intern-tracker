import { STATUSES, type Application } from './types'

// Everything lives in this browser only. No server ever sees the data.
const KEY = 'intern-tracker:v1'

export function loadApps(): Application[] {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? parseApps(raw) : []
  } catch {
    return []
  }
}

export function saveApps(apps: Application[]): void {
  localStorage.setItem(KEY, JSON.stringify(apps))
}

/** Validates imported JSON so a bad file cannot break the board. */
export function parseApps(json: string): Application[] {
  const data: unknown = JSON.parse(json)
  if (!Array.isArray(data)) throw new Error('ไฟล์ต้องเป็นรายการ (array)')
  return data.map((d, i) => {
    const a = d as Partial<Application>
    if (typeof a.id !== 'string' || typeof a.company !== 'string' || !STATUSES.includes(a.status as never)) {
      throw new Error(`รายการที่ ${i + 1} ข้อมูลไม่ครบ`)
    }
    return {
      id: a.id,
      company: a.company,
      position: String(a.position ?? ''),
      url: String(a.url ?? ''),
      appliedAt: String(a.appliedAt ?? ''),
      status: a.status!,
      notes: String(a.notes ?? ''),
      analysis: typeof a.analysis === 'string' ? a.analysis : undefined,
      updatedAt: String(a.updatedAt ?? new Date().toISOString()),
      history: Array.isArray(a.history) && a.history.length ? a.history : [{ from: null, to: a.status!, at: String(a.updatedAt ?? new Date().toISOString()) }],
    }
  })
}

/** Remove everything this app saved in this browser: applications and the Gemini key. */
export function clearAllData(): void {
  for (const k of Object.keys(localStorage)) if (k.startsWith('intern-tracker:')) localStorage.removeItem(k)
}

const SKILLS_KEY = 'intern-tracker:skills'
export const loadSkills = () => localStorage.getItem(SKILLS_KEY) ?? ''
export const saveSkills = (s: string) => localStorage.setItem(SKILLS_KEY, s)
