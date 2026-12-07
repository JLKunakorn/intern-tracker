import { useState, type ChangeEvent } from 'react'
import { useAiRun } from './activity'
import ActivityLog from './ActivityLog'
import * as ai from './ai'
import Icon from './Icon'
import { ANALYST_ROLE, analysisPrompt, COACH_ROLE, gradePrompt, parseGrade, parseQuestions, plain, PLANNER_ROLE, planPrompt, questionsPrompt, type Grade, type Question } from './roles'
import { JOB_SITES, parseListings, scoutPrompt, SCOUT_ROLE, type Listing, type ScoutQuery } from './scout'
import { loadSkills, saveSkills } from './storage'
import type { Application } from './types'

export default function AiPanel({ apps, onAdd }: { apps: Application[]; onAdd: (l: Listing) => void }) {
  const [hasKey, setHasKey] = useState(() => !!ai.loadKey())
  if (!hasKey) return <KeySetup onSaved={() => setHasKey(true)} />
  return (
    <div className="stack">
      <p className="note">
        <Icon name="check" /> เชื่อม Gemini แล้ว{ai.currentModel() && ` (${ai.currentModel()})`}
        <button className="link" onClick={() => (ai.deleteKey(), setHasKey(false))}>ลบ API key</button>
      </p>
      <Skills />
      <Scout apps={apps} onAdd={onAdd} />
      <Coach apps={apps} />
      <Planner apps={apps} />
    </div>
  )
}

function KeySetup({ onSaved }: { onSaved: () => void }) {
  const [key, setKey] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <form
      className="glass panel"
      onSubmit={async (e) => {
        e.preventDefault()
        setBusy(true)
        setError('')
        ai.saveKey(key)
        try {
          await ai.testKey() // only keep a key that works
          onSaved()
        } catch (err) {
          ai.deleteKey()
          setError((err as Error).message)
        } finally {
          setBusy(false)
        }
      }}
    >
      <h2>เชื่อมต่อ Gemini</h2>
      <small>
        ขอ API key ฟรีที่{' '}
        <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">Google AI Studio <Icon name="external" /></a>{' '}
        key เก็บในเบราว์เซอร์นี้เท่านั้น และส่งไปที่ Gemini ของ Google อย่างเดียว อย่าใช้บนเครื่องสาธารณะ
      </small>
      <div className="row">
        <input className="grow" type="password" autoComplete="off" required value={key} onChange={(e) => setKey(e.target.value)} placeholder="Gemini API key" aria-label="Gemini API key" />
        <button className="primary" disabled={busy}>{busy ? 'กำลังตรวจ…' : 'บันทึก'}</button>
      </div>
      {error && <p className="note">{error}</p>}
    </form>
  )
}

function Skills() {
  const [skills, setSkills] = useState(loadSkills)
  return (
    <label className="glass panel">
      <h2><Icon name="pen" /> สกิลของฉัน</h2>
      <small>ผู้ช่วยทุกตัวใช้ข้อมูลนี้ วิเคราะห์ความเหมาะ สร้างคำถาม และวางแผน (บันทึกในเบราว์เซอร์นี้)</small>
      <textarea rows={2} placeholder="เช่น ปี 3 วิศวะคอม, Flutter, Python, เคยทำเกม Roblox" value={skills} onChange={(e) => (setSkills(e.target.value), saveSkills(e.target.value))} />
    </label>
  )
}

/** Company analysis, shown inside a card's edit dialog. The result is saved on the application. */
export function Analysis({ app, onDone }: { app: Application; onDone: (text: string) => void }) {
  const [text, setText] = useState(app.analysis ?? '')
  const run = useAiRun()
  const hasKey = !!ai.loadKey()

  async function analyze() {
    const r = await run.run(`รับงานแล้ว: วิเคราะห์ ${app.company}`, analysisPrompt(app, loadSkills()), { system: ANALYST_ROLE })
    if (!r) return
    setText(plain(r.text))
    onDone(plain(r.text))
  }

  return (
    <div className="stack">
      <div className="row">
        <span className="strong grow"><Icon name="search" /> วิเคราะห์บริษัทด้วย AI</span>
        <button type="button" disabled={!hasKey || run.busy} onClick={analyze}>
          {run.busy ? `กำลังวิเคราะห์… ${run.seconds} วิ` : text ? 'วิเคราะห์ใหม่' : 'วิเคราะห์'}
        </button>
      </div>
      {!hasKey && <small>ใส่ Gemini key ในแท็บผู้ช่วย AI ก่อน</small>}
      <ActivityLog log={run.log} busy={run.busy} />
      {text && <div className="prose">{text}</div>}
    </div>
  )
}

function Scout({ apps, onAdd }: { apps: Application[]; onAdd: (l: Listing) => void }) {
  const [q, setQ] = useState<ScoutQuery>({ field: '', location: 'กรุงเทพ', period: '' })
  const [results, setResults] = useState<Listing[]>([])
  const [sources, setSources] = useState<ai.Source[]>([])
  const run = useAiRun()
  const added = new Set(apps.map((a) => a.url))
  const field = (k: keyof ScoutQuery) => ({ value: q[k], onChange: (e: ChangeEvent<HTMLInputElement>) => setQ({ ...q, [k]: e.target.value }) })

  async function search() {
    setResults([])
    setSources([])
    const r = await run.run(`รับงานแล้ว: หาที่ฝึกงานสาย ${q.field}${q.location && ` แถว${q.location}`}${q.period && ` ช่วง${q.period}`}`, scoutPrompt(q), { system: SCOUT_ROLE })
    if (!r) return
    try {
      const list = parseListings(r.text)
      setResults(list)
      setSources(r.sources)
      run.note('result', list.length ? `คัดได้ ${list.length} ประกาศที่มีลิงก์จริง` : 'ไม่เจอประกาศที่ตรง ลองเปลี่ยนคำค้น')
    } catch (e) {
      run.note('error', (e as Error).message)
    }
  }

  return (
    <section className="glass panel">
      <h2><Icon name="search" /> ผู้หาที่ฝึกงาน</h2>
      <small>ค้นประกาศจาก {JOB_SITES.map((s) => s.name).join(', ')} ด้วย Gemini + Google Search ผลอาจไม่ครบหรือเก่า กดลิงก์เช็กทุกครั้ง</small>
      <form className="row end" onSubmit={(e) => (e.preventDefault(), search())}>
        <label>สายงาน *<input required placeholder="เช่น Flutter, Game, Frontend" {...field('field')} /></label>
        <label>พื้นที่<input {...field('location')} /></label>
        <label>ช่วงฝึกงาน<input placeholder="เช่น มิ.ย.–ส.ค. 2027" {...field('period')} /></label>
        <button className="primary" disabled={run.busy}>{run.busy ? `กำลังค้น… ${run.seconds} วิ` : 'ค้นหา'}</button>
      </form>
      <ActivityLog log={run.log} busy={run.busy} />
      <div className="listings">
        {results.map((l) => (
          <article key={l.url} className="card">
            <b>{l.company}</b>
            {l.position}
            {l.summary && <small>{l.summary}</small>}
            <small>{[l.location, l.deadline && `ปิดรับ ${l.deadline}`, l.site].filter(Boolean).join(' · ')}</small>
            <div className="row">
              <a className="grow" href={l.url} target="_blank" rel="noreferrer">ดูประกาศ <Icon name="external" /></a>
              <button className="primary" disabled={added.has(l.url)} onClick={() => onAdd(l)}>
                <Icon name={added.has(l.url) ? 'check' : 'plus'} /> {added.has(l.url) ? 'อยู่ในตารางแล้ว' : 'เพิ่มลงตาราง'}
              </button>
            </div>
          </article>
        ))}
      </div>
      {sources.length > 0 && (
        <details>
          <summary>หน้าเว็บที่ Gemini ค้นเจอ ({sources.length})</summary>
          <ul>
            {sources.map((s) => (
              <li key={s.uri}><a href={s.uri} target="_blank" rel="noreferrer">{s.title || s.uri}</a></li>
            ))}
          </ul>
        </details>
      )}
    </section>
  )
}

function Coach({ apps }: { apps: Application[] }) {
  const [id, setId] = useState('')
  const [questions, setQuestions] = useState<Question[]>([])
  const run = useAiRun()
  const app = apps.find((a) => a.id === id) ?? apps[0]

  async function generate() {
    setQuestions([])
    const r = await run.run(`รับงานแล้ว: สร้างคำถามสัมภาษณ์ ${app.company}`, questionsPrompt(app, loadSkills()), { system: COACH_ROLE })
    if (!r) return
    try {
      const qs = parseQuestions(r.text)
      setQuestions(qs)
      run.note('result', `ได้ ${qs.length} คำถาม ลองตอบแล้วกดให้คะแนน`)
    } catch (e) {
      run.note('error', (e as Error).message)
    }
  }

  return (
    <section className="glass panel">
      <h2><Icon name="thought" /> โค้ชสัมภาษณ์</h2>
      {!app ? (
        <small>เพิ่มใบสมัครลงตารางก่อน แล้วเลือกบริษัทที่จะซ้อม</small>
      ) : (
        <>
          <small>เลือกบริษัทจากตาราง AI จะสร้างคำถามตามบริษัทและตำแหน่ง ตอบแล้วกดให้คะแนนได้ทีละข้อ ถ้าวิเคราะห์บริษัทไว้แล้ว คำถามจะตรงขึ้น</small>
          <div className="row end">
            <label>บริษัท
              <select value={app.id} onChange={(e) => (setId(e.target.value), setQuestions([]))}>
                {apps.map((a) => <option key={a.id} value={a.id}>{a.company}{a.position && ` · ${a.position}`}</option>)}
              </select>
            </label>
            <button className="primary" disabled={run.busy} onClick={generate}>{run.busy ? `กำลังคิดคำถาม… ${run.seconds} วิ` : 'สร้างคำถาม'}</button>
          </div>
          <ActivityLog log={run.log} busy={run.busy} />
          {questions.map((q, i) => <Answer key={`${app.id}-${i}`} n={i + 1} q={q} app={app} />)}
        </>
      )}
    </section>
  )
}

function Answer({ n, q, app }: { n: number; q: Question; app: Application }) {
  const [answer, setAnswer] = useState('')
  const [grade, setGrade] = useState<Grade | null>(null)
  const run = useAiRun()

  async function score() {
    setGrade(null)
    const r = await run.run(`รับงานแล้ว: ให้คะแนนคำตอบข้อ ${n}`, gradePrompt(app, q.q, answer), { system: COACH_ROLE, search: false })
    if (!r) return
    try {
      setGrade(parseGrade(r.text))
    } catch (e) {
      run.note('error', (e as Error).message)
    }
  }

  return (
    <article className="card">
      <b>{n}. {q.q}</b>
      <small>{[q.type, q.tip].filter(Boolean).join(' · ')}</small>
      <textarea rows={3} placeholder="พิมพ์คำตอบของคุณ" value={answer} onChange={(e) => setAnswer(e.target.value)} aria-label={`คำตอบข้อ ${n}`} />
      <div className="row">
        <span className="grow" />
        <button disabled={run.busy || !answer.trim()} onClick={score}>{run.busy ? `กำลังให้คะแนน… ${run.seconds} วิ` : 'ให้คะแนน'}</button>
      </div>
      {run.log.some((l) => l.kind === 'error') && <ActivityLog log={run.log} busy={run.busy} />}
      {grade && (
        <div className="grade">
          <b className="score">{grade.score}/10</b>
          {grade.good && <p><span className="strong">จุดที่ดี:</span> {grade.good}</p>}
          {grade.improve && <p><span className="strong">ควรปรับ:</span> {grade.improve}</p>}
          {grade.sample && <p><span className="strong">ตัวอย่างคำตอบ:</span> {grade.sample}</p>}
        </div>
      )}
    </article>
  )
}

function Planner({ apps }: { apps: Application[] }) {
  const [extra, setExtra] = useState('')
  const [plan, setPlan] = useState('')
  const run = useAiRun()

  async function make() {
    setPlan('')
    const r = await run.run('รับงานแล้ว: วางแผน 7 วันข้างหน้า', planPrompt(apps, loadSkills(), extra), { system: PLANNER_ROLE, search: false })
    if (r) setPlan(plain(r.text))
  }

  return (
    <section className="glass panel">
      <h2><Icon name="list" /> ผู้จัดตาราง</h2>
      <small>วางแผน 7 วันจากใบสมัครบนตาราง ใส่วันสัมภาษณ์หรือกำหนดส่งไว้ในโน้ตของการ์ด AI จะเห็นด้วย</small>
      <div className="row end">
        <label>ข้อมูลเพิ่ม (ไม่บังคับ)<input placeholder="เช่น ว่างเฉพาะเย็น, สอบกลางภาควันพุธ" value={extra} onChange={(e) => setExtra(e.target.value)} /></label>
        <button className="primary" disabled={run.busy} onClick={make}>{run.busy ? `กำลังวางแผน… ${run.seconds} วิ` : 'วางแผนสัปดาห์นี้'}</button>
      </div>
      <ActivityLog log={run.log} busy={run.busy} />
      {plan && <div className="prose">{plan}</div>}
    </section>
  )
}
