import { useEffect, useState, type ChangeEvent } from 'react'
import AiPanel, { Analysis } from './AiPanel'
import Icon from './Icon'
import { demoApps } from './demo'
import { editApplication, isStale, newApplication, setStatus, stats, type Draft } from './logic'
import type { Listing } from './scout'
import { clearAllData, loadApps, parseApps, saveApps } from './storage'
import { STATUSES, STATUS_LABEL, type Application, type Status } from './types'

const EMPTY: Draft = { company: '', position: '', url: '', appliedAt: '', status: 'interested', notes: '' }

export default function App() {
  const [tab, setTab] = useState<'board' | 'ai'>('board')
  const [demo, setDemo] = useState(() => new URLSearchParams(location.search).has('demo'))
  const [mine, setMine] = useState<Application[]>(loadApps)
  const [demoData, setDemoData] = useState<Application[]>(demoApps)
  const [editing, setEditing] = useState<Application | 'new' | null>(null)
  const apps = demo ? demoData : mine
  const setApps = demo ? setDemoData : setMine
  const s = stats(apps)

  useEffect(() => saveApps(mine), [mine]) // demo data is never saved

  function switchMode(toDemo: boolean) {
    setDemo(toDemo)
    history.replaceState(null, '', toDemo ? '?demo' : location.pathname)
  }

  const add = (d: Draft) => setApps((list) => [...list, newApplication(d)])
  const move = (id: string, to: Status) => setApps((list) => list.map((a) => (a.id === id ? setStatus(a, to) : a)))

  function addListing(l: Listing) {
    const notes = [l.summary, l.deadline && `ปิดรับ ${l.deadline}`, l.location, `จาก ${l.site}`].filter(Boolean).join('\n')
    add({ ...EMPTY, company: l.company, position: l.position, url: l.url, notes })
  }

  function save(d: Draft) {
    if (editing === 'new') add(d)
    else if (editing) setApps((list) => list.map((a) => (a.id === editing.id ? editApplication(a, d) : a)))
    setEditing(null)
  }

  function remove(id: string) {
    if (confirm('ลบรายการนี้? กู้คืนไม่ได้')) setApps((list) => list.filter((a) => a.id !== id))
    setEditing(null)
  }

  function clearAll() {
    if (!confirm('ล้างใบสมัครและ Gemini key ทั้งหมดในเบราว์เซอร์นี้? กู้คืนไม่ได้ ถ้ายังอยากเก็บ กด "สำรองเป็นไฟล์" ก่อน')) return
    clearAllData()
    location.reload() // resets every panel, including the AI key form
  }

  function exportJson() {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([JSON.stringify(mine, null, 2)], { type: 'application/json' }))
    a.download = 'intern-tracker.json'
    a.click()
    URL.revokeObjectURL(a.href)
  }

  async function importJson(file: File) {
    try {
      const list = parseApps(await file.text())
      if (confirm(`นำเข้า ${list.length} รายการ แทนที่ข้อมูลเดิมทั้งหมด?`)) setMine(list)
    } catch (e) {
      alert('นำเข้าไม่ได้: ' + (e as Error).message)
    }
  }

  return (
    <div className="app">
      <header>
        <h1>
          <span className="logo"><Icon name="logo" /></span> Intern Tracker
        </h1>
        <nav className="seg" aria-label="หัวข้อ">
          <button className={tab === 'board' ? 'on' : ''} onClick={() => setTab('board')}><Icon name="board" /> ตารางฝึกงาน</button>
          <button className={tab === 'ai' ? 'on' : ''} onClick={() => setTab('ai')}><Icon name="bot" /> ผู้ช่วย AI</button>
        </nav>
        <div className="seg">
          <button className={!demo ? 'on' : ''} onClick={() => switchMode(false)}>ข้อมูลของฉัน</button>
          <button className={demo ? 'on' : ''} onClick={() => switchMode(true)}>ลองเดโม</button>
        </div>
        <button className="primary" onClick={() => setEditing('new')}><Icon name="plus" /> เพิ่มใบสมัคร</button>
      </header>

      {/* Both stay mounted so AI results and a running search survive switching tabs. */}
      <div hidden={tab !== 'ai'}>
        <AiPanel apps={apps} onAdd={addListing} />
      </div>
      <div hidden={tab !== 'board'}>
        {demo && <p className="note">โหมดเดโม: ข้อมูลสมมติ แก้ได้แต่ไม่บันทึก กลับไป "ข้อมูลของฉัน" ได้ทุกเมื่อ</p>}
        <section className="stats">
          <Stat n={s.total} label="ทั้งหมด" />
          <Stat n={s.applied} label="สมัครแล้ว" />
          <Stat n={s.interview} label="ได้สัมภาษณ์" />
          <Stat n={s.offer} label="ได้ข้อเสนอ" />
          <Stat n={s.stale} label="เงียบเกิน 14 วัน" />
        </section>
        {apps.length === 0 ? (
          <div className="empty">
            <p>ยังไม่มีใบสมัคร</p>
            <button className="primary" onClick={() => setEditing('new')}><Icon name="plus" /> เพิ่มใบสมัครแรก</button>
            <button onClick={() => switchMode(true)}>หรือลองเดโมก่อน</button>
          </div>
        ) : (
          <Board apps={apps} onMove={move} onOpen={setEditing} />
        )}
      </div>

      {!demo && (
        <footer>
          ข้อมูลเก็บในเบราว์เซอร์นี้เท่านั้น · <button className="link" onClick={exportJson}>สำรองเป็นไฟล์</button> ·{' '}
          <label className="link">
            นำเข้าไฟล์
            <input type="file" accept="application/json" hidden onChange={(e) => e.target.files?.[0] && importJson(e.target.files[0])} />
          </label>{' '}
          · <button className="link" onClick={clearAll}>ล้างข้อมูลทั้งหมด</button>
        </footer>
      )}

      {editing && (
        <AppForm
          initial={editing === 'new' ? null : editing}
          onSave={save}
          onDelete={editing !== 'new' ? () => remove(editing.id) : undefined}
          onClose={() => setEditing(null)}
          onAnalysis={(text) => editing !== 'new' && setApps((list) => list.map((a) => (a.id === editing.id ? { ...a, analysis: text } : a)))}
        />
      )}
    </div>
  )
}

function Stat({ n, label }: { n: number; label: string }) {
  return (
    <div className="glass stat">
      <b>{n}</b>
      {label}
    </div>
  )
}

function Board({ apps, onMove, onOpen }: { apps: Application[]; onMove: (id: string, to: Status) => void; onOpen: (a: Application) => void }) {
  const [over, setOver] = useState<Status | null>(null)
  return (
    <main className="board">
      {STATUSES.map((st) => {
        const items = apps.filter((a) => a.status === st).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        return (
          <section
            key={st}
            className={'glass column' + (over === st ? ' over' : '')}
            onDragOver={(e) => {
              e.preventDefault()
              setOver(st)
            }}
            onDragLeave={() => setOver(null)}
            onDrop={(e) => {
              onMove(e.dataTransfer.getData('text/plain'), st)
              setOver(null)
            }}
          >
            <h2>
              {STATUS_LABEL[st]} <span className="count">{items.length}</span>
            </h2>
            {items.map((a) => (
              <article
                key={a.id}
                className={'card' + (isStale(a) ? ' stale' : '')}
                draggable
                onDragStart={(e) => e.dataTransfer.setData('text/plain', a.id)}
                onClick={() => onOpen(a)}
              >
                <b>{a.company}</b>
                {a.position}
                {a.appliedAt && <small>สมัคร {a.appliedAt}</small>}
                {isStale(a) && <small className="strong">เงียบนาน ลองส่งเมลตาม</small>}
                {/* Keyboard and touch friendly alternative to drag and drop */}
                <select
                  value={a.status}
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) => onMove(a.id, e.target.value as Status)}
                  aria-label={`สถานะของ ${a.company}`}
                >
                  {STATUSES.map((x) => <option key={x} value={x}>{STATUS_LABEL[x]}</option>)}
                </select>
              </article>
            ))}
          </section>
        )
      })}
    </main>
  )
}

function AppForm({ initial, onSave, onDelete, onClose, onAnalysis }: { initial: Application | null; onSave: (d: Draft) => void; onDelete?: () => void; onClose: () => void; onAnalysis: (text: string) => void }) {
  // Copy only the editable fields, so saving cannot overwrite history or a fresh AI analysis.
  const [d, setD] = useState<Draft>(() =>
    initial ? { company: initial.company, position: initial.position, url: initial.url, appliedAt: initial.appliedAt, status: initial.status, notes: initial.notes } : EMPTY,
  )
  const field = (k: keyof Draft) => ({
    value: d[k],
    onChange: (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setD({ ...d, [k]: e.target.value }),
  })
  return (
    <div className="overlay" onClick={onClose}>
      <form
        className="glass dialog"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault()
          onSave(d)
        }}
      >
        <h2>{initial ? 'แก้ไขใบสมัคร' : 'เพิ่มใบสมัคร'}</h2>
        <label>บริษัท *<input required autoFocus {...field('company')} /></label>
        <label>ตำแหน่ง<input {...field('position')} /></label>
        <label>ลิงก์ประกาศ<input type="url" placeholder="https://" {...field('url')} /></label>
        <div className="row">
          <label>สถานะ
            <select {...field('status')}>
              {STATUSES.map((x) => <option key={x} value={x}>{STATUS_LABEL[x]}</option>)}
            </select>
          </label>
          <label>วันที่สมัคร<input type="date" {...field('appliedAt')} /></label>
        </div>
        <label>โน้ต<textarea rows={3} {...field('notes')} /></label>
        {/^https?:\/\//.test(d.url) && <a href={d.url} target="_blank" rel="noreferrer">เปิดประกาศงาน <Icon name="external" /></a>}
        {initial && <Analysis app={initial} onDone={onAnalysis} />}
        {initial && (
          <details>
            <summary>ประวัติสถานะ</summary>
            <ul>
              {initial.history.map((h, i) => (
                <li key={i}>{new Date(h.at).toLocaleDateString('th-TH')}: {h.from && <>{STATUS_LABEL[h.from]} <Icon name="arrow" /> </>}{STATUS_LABEL[h.to]}</li>
              ))}
            </ul>
          </details>
        )}
        <div className="row">
          {onDelete && <button type="button" onClick={onDelete}>ลบ</button>}
          <span className="grow" />
          <button type="button" onClick={onClose}>ยกเลิก</button>
          <button className="primary">บันทึก</button>
        </div>
      </form>
    </div>
  )
}
