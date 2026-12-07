import { newApplication, setStatus } from './logic'
import type { Application } from './types'

// Made-up companies, so demo data never points at a real business.
const daysAgo = (n: number) => new Date(Date.now() - n * 24 * 60 * 60 * 1000)

export function demoApps(): Application[] {
  const make = (company: string, position: string, started: number) =>
    newApplication({ company, position, url: '', appliedAt: '', status: 'interested', notes: '' }, daysAgo(started))

  const a = setStatus(make('Bluefin Studio', 'Game Programmer Intern', 30), 'applied', daysAgo(25))
  const b = setStatus(make('Nimbus Apps', 'Flutter Developer Intern', 20), 'applied', daysAgo(9))
  const c = setStatus(
    setStatus(make('Orchid Tech', 'Frontend Intern', 40), 'applied', daysAgo(35)),
    'interview',
    daysAgo(5),
  )
  const d = setStatus(make('Teak Systems', 'Backend Intern', 28), 'applied', daysAgo(26))
  const e = make('Lotus Labs', 'QA Intern', 2)
  return [a, b, c, d, e].map((x, i) => (i === 2 ? { ...x, notes: 'สัมภาษณ์รอบ 2 วันศุกร์ 10:00' } : x))
}
