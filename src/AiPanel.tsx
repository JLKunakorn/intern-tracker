import { useEffect, useState, type ChangeEvent } from 'react'
import { addEvent, ICON, type LogItem } from './activity'
import * as ai from './ai'
import Icon from './Icon'
import { JOB_SITES, parseListings, scoutPrompt, SCOUT_ROLE, type Listing, type ScoutQuery } from './scout'
import type { Application } from './types'

export default function AiPanel({ apps, onAdd }: { apps: Application[]; onAdd: (l: Listing) => void }) {
  const [hasKey, setHasKey] = useState(() => !!ai.loadKey())
  return (
    <div className="stack">
      {hasKey ? (
        <p className="note">
          <Icon name="check" /> เชื่อม Gemini แล้ว{ai.currentModel() && ` (${ai.currentModel()})`}
          <button className="link" onClick={() => (ai.deleteKey(), setHasKey(false))}>ลบ API key</button>
        </p>
      ) : (
        <KeySetup onSaved={() => setHasKey(true)} />
      )}
      {hasKey && <Scout apps={apps} onAdd={onAdd} />}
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

function Scout({ apps, onAdd }: { apps: Application[]; onAdd: (l: Listing) => void }) {
  const [q, setQ] = useState<ScoutQuery>({ field: '', location: 'กรุงเทพ', period: '' })
  const [results, setResults] = useState<Listing[]>([])
  const [sources, setSources] = useState<ai.Source[]>([])
  const [busy, setBusy] = useState(false)
  const [log, setLog] = useState<LogItem[]>([])
  const seconds = useSeconds(busy)
  const added = new Set(apps.map((a) => a.url))
  const field = (k: keyof ScoutQuery) => ({ value: q[k], onChange: (e: ChangeEvent<HTMLInputElement>) => setQ({ ...q, [k]: e.target.value }) })

  async function search() {
    setBusy(true)
    setResults([])
    setSources([])
    setLog([{ kind: 'start', text: `รับงานแล้ว: หาที่ฝึกงานสาย ${q.field}${q.location && ` แถว${q.location}`}${q.period && ` ช่วง${q.period}`}` }])
    try {
      const r = await ai.ask(scoutPrompt(q), { system: SCOUT_ROLE, onEvent: (ev) => setLog((l) => addEvent(l, ev)) })
      const list = parseListings(r.text)
      setResults(list)
      setSources(r.sources)
      setLog((l) => [...l, { kind: 'result', text: list.length ? `คัดได้ ${list.length} ประกาศที่มีลิงก์จริง` : 'ไม่เจอประกาศที่ตรง ลองเปลี่ยนคำค้น' }])
    } catch (err) {
      setLog((l) => [...l, { kind: 'error', text: (err as Error).message }])
    } finally {
      setBusy(false)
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
        <button className="primary" disabled={busy}>{busy ? `กำลังค้น… ${seconds} วิ` : 'ค้นหา'}</button>
      </form>

      {log.length > 0 && (
        <details className="activity" open={busy || undefined}>
          <summary>{busy ? 'AI กำลังทำงาน…' : `ขั้นตอนที่ AI ทำ (${log.length})`}</summary>
          <ol aria-live="polite">
            {log.map((item, i) => (
              <li key={i} className={item.kind}>
                <Icon name={ICON[item.kind]} /> <span>{item.text}</span>
              </li>
            ))}
            {busy && <li className="dots" aria-label="กำลังทำงาน"><i /><i /><i /></li>}
          </ol>
        </details>
      )}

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

function useSeconds(running: boolean): number {
  const [s, setS] = useState(0)
  useEffect(() => {
    if (!running) return
    const start = Date.now()
    const t = setInterval(() => setS(Math.round((Date.now() - start) / 1000)), 1000)
    return () => clearInterval(t)
  }, [running])
  return s
}
