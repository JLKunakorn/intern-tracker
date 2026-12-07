import { describe, expect, it } from 'vitest'
import { addEvent, type LogItem } from './activity'
import { pickModel, type AiEvent } from './ai'
import { editApplication, isStale, newApplication, setStatus, stats } from './logic'
import { JOB_SITES, parseListings, scoutPrompt } from './scout'
import { analysisPrompt, parseGrade, parseQuestions, plain, planPrompt, questionsPrompt } from './roles'
import { parseApps } from './storage'

const T0 = new Date('2026-01-01T00:00:00Z')
const days = (n: number) => new Date(T0.getTime() + n * 86_400_000)
const app = (status: 'interested' | 'applied' = 'applied') =>
  newApplication({ company: ' Acme ', position: 'Intern', url: '', appliedAt: '', status, notes: '' }, T0)

describe('applications', () => {
  it('trims the name, fills the applied date and records history', () => {
    expect(app().company).toBe('Acme')
    const a = setStatus(app('interested'), 'applied', days(2))
    expect(a.appliedAt).toBe('2026-01-03')
    expect(a.history.map((h) => h.to)).toEqual(['interested', 'applied'])
    expect(setStatus(a, 'applied')).toBe(a)
  })
  it('is stale only for applied after 14 days', () => {
    expect(isStale(app(), days(14))).toBe(false)
    expect(isStale(app(), days(15))).toBe(true)
    expect(isStale(setStatus(app(), 'interview', T0), days(30))).toBe(false)
  })
  it('keeps the follow-up clock on text edits, moves it on status change', () => {
    const a = app()
    expect(editApplication(a, { ...a, notes: 'hi' }, days(5)).updatedAt).toBe(a.updatedAt)
    expect(editApplication(a, { ...a, status: 'interview' }, days(5)).history).toHaveLength(2)
  })
  it('counts every stage an application reached', () => {
    const a = setStatus(setStatus(app(), 'interview', days(1)), 'rejected', days(2))
    expect(stats([a, app('interested')], days(3))).toMatchObject({ total: 2, applied: 1, interview: 1, offer: 0 })
  })
  it('rejects broken import files', () => {
    expect(() => parseApps('{}')).toThrow()
    expect(() => parseApps('[{"id":"1","company":"A","status":"hired"}]')).toThrow()
    expect(parseApps('[{"id":"1","company":"A","status":"applied"}]')[0].history).toHaveLength(1)
  })
})

describe('ai scout', () => {
  it('picks the newest stable flash model', () => {
    expect(pickModel(['models/gemini-2.5-flash', 'models/gemini-3.5-flash', 'models/gemini-3.5-flash-lite', 'models/gemini-4-flash-preview', 'models/gemini-3.1-pro'])).toBe('gemini-3.5-flash')
    expect(pickModel([])).toBe('gemini-2.5-flash')
  })
  it('asks only the three job sites', () => {
    const p = scoutPrompt({ field: 'Flutter', location: 'กรุงเทพ', period: '' })
    for (const s of JOB_SITES) expect(p).toContain(`site:${s.domain}`)
  })
  it('keeps only real-looking listings from a fenced reply', () => {
    const reply = 'นี่คือผล\n```json\n[{"company":"A","position":"Dev","url":"https://internth.com/x"},{"company":"B","url":"not a link"},{"company":"A","url":"https://internth.com/x"},{"url":"https://x.com"}]\n```'
    const l = parseListings(reply)
    expect(l).toHaveLength(1)
    expect(l[0]).toMatchObject({ company: 'A', position: 'Dev', deadline: '' })
    expect(() => parseListings('ขอโทษ ไม่เจอ')).toThrow()
  })
  it('appends thinking pieces into one log line and logs the rest in order', () => {
    let log: LogItem[] = []
    for (const ev of [
      { kind: 'model', text: 'gemini-x-flash' },
      { kind: 'thought', text: '**Plan** look at ' },
      { kind: 'thought', text: 'InternTH' },
      { kind: 'search', text: 'site:internth.com AI' },
      { kind: 'read', text: 'https://internth.com/a', ok: false },
      { kind: 'done', seconds: 12, tokens: 1500 },
    ] as AiEvent[]) log = addEvent(log, ev)
    expect(log.map((l) => l.kind)).toEqual(['model', 'thought', 'search', 'readfail', 'done'])
    expect(log[1].text).toBe('Plan look at InternTH')
    expect(log[4].text).toContain('12 วิ')
  })
})

describe('ai roles', () => {
  const a = { ...app(), position: 'Flutter Intern', notes: 'สัมภาษณ์ 12 ม.ค.' }
  it('feeds skills, analysis and notes into the prompts', () => {
    expect(analysisPrompt(a, 'Flutter')).toContain('สกิลของผู้สมัคร: Flutter')
    expect(questionsPrompt({ ...a, analysis: 'ทำแอปธนาคาร' }, '')).toContain('ทำแอปธนาคาร')
    const plan = planPrompt([a, setStatus(app(), 'rejected', T0)], '', 'ว่างเย็น', days(20))
    expect(plan).toContain('สัมภาษณ์ 12 ม.ค.')
    expect(plan).toContain('เงียบเกิน 14 วัน')
    expect(plan.match(/\| สมัครแล้ว/g)).toHaveLength(1) // rejected one left out
  })
  it('checks questions and grades from the AI', () => {
    expect(parseQuestions('```json\n[{"q":"แนะนำตัว","type":"ทั่วไป"},{"type":"x"}]\n```')).toEqual([{ q: 'แนะนำตัว', type: 'ทั่วไป', tip: '' }])
    expect(parseGrade('{"score": 14, "good": "ชัด"}')).toMatchObject({ score: 10, good: 'ชัด', improve: '' })
    expect(() => parseGrade('{"good":"x"}')).toThrow()
    expect(plain('## หัวข้อ\n**ตัวหนา**')).toBe('หัวข้อ\nตัวหนา')
  })
})
