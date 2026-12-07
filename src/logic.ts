import type { Application, Status } from './types'

const STALE_MS = 14 * 24 * 60 * 60 * 1000

export type Draft = Pick<Application, 'company' | 'position' | 'url' | 'appliedAt' | 'status' | 'notes'>

/** Waiting on the company for too long: only "applied" can go stale. */
export const isStale = (app: Application, now = new Date()) =>
  app.status === 'applied' && now.getTime() - new Date(app.updatedAt).getTime() > STALE_MS

export function setStatus(app: Application, to: Status, now = new Date()): Application {
  if (app.status === to) return app
  const at = now.toISOString()
  return {
    ...app,
    status: to,
    appliedAt: to === 'applied' && !app.appliedAt ? at.slice(0, 10) : app.appliedAt,
    updatedAt: at,
    history: [...app.history, { from: app.status, to, at }],
  }
}

export function newApplication(d: Draft, now = new Date()): Application {
  const at = now.toISOString()
  return {
    ...d,
    company: d.company.trim(),
    appliedAt: d.appliedAt || (d.status === 'interested' ? '' : at.slice(0, 10)),
    id: crypto.randomUUID(),
    updatedAt: at,
    history: [{ from: null, to: d.status, at }],
  }
}

/** Text edits keep the "waiting since" clock; only a status change moves it and records history. */
export const editApplication = (app: Application, d: Draft, now = new Date()) =>
  setStatus({ ...app, ...d, company: d.company.trim(), status: app.status }, d.status, now)

/** Counts every stage an application ever reached, not just where it sits now. */
export function stats(apps: Application[], now = new Date()) {
  const reached = (s: Status) => apps.filter((a) => a.history.some((h) => h.to === s)).length
  return {
    total: apps.length,
    applied: reached('applied'),
    interview: reached('interview'),
    offer: reached('offer'),
    stale: apps.filter((a) => isStale(a, now)).length,
  }
}
