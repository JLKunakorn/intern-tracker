import { extractJson } from './ai'

export const JOB_SITES = [
  { name: 'InternTH', domain: 'internth.com' },
  { name: 'ฝึกงาน.com', domain: 'xn--12cas3c2av3m3a0g7c.com' },
  { name: 'JobsDB', domain: 'th.jobsdb.com' },
] as const

export interface ScoutQuery {
  field: string
  location: string
  period: string
}

export interface Listing {
  company: string
  position: string
  url: string
  site: string
  location: string
  deadline: string
  summary: string
}

export const SCOUT_ROLE = `คุณคือ "ผู้หาที่ฝึกงาน" ผู้ช่วยนักศึกษาไทยหาประกาศรับฝึกงาน
กฎ:
- ใช้ Google Search ค้นเฉพาะเว็บที่กำหนด แล้วเปิดอ่านหน้าประกาศจริง
- ห้ามแต่งบริษัท ตำแหน่ง หรือลิงก์ขึ้นเอง ถ้าไม่เจอหน้าประกาศจริงให้ข้าม
- ข้ามประกาศที่ปิดรับไปแล้ว
- ตอบเป็น JSON array อย่างเดียว ไม่มีข้อความอื่น`

export function scoutPrompt(q: ScoutQuery): string {
  const searches = JOB_SITES.map((s) => `site:${s.domain} ฝึกงาน ${q.field} ${q.location}`.trim())
  return `หาประกาศรับนักศึกษาฝึกงาน
สายงาน: ${q.field}
พื้นที่: ${q.location || 'ไม่จำกัด'}
ช่วงฝึกงาน: ${q.period || 'ไม่ระบุ'}

ค้นจากเว็บเหล่านี้เท่านั้น:
${searches.map((s) => `- ${s}`).join('\n')}

ตอบไม่เกิน 10 รายการ รูปแบบ:
[{"company":"ชื่อบริษัท","position":"ตำแหน่ง","url":"ลิงก์หน้าประกาศ","site":"${JOB_SITES.map((s) => s.name).join('|')}","location":"สถานที่","deadline":"วันปิดรับ ถ้ามี","summary":"สรุปงานสั้น ๆ 1 บรรทัด"}]`
}

/** AI output is untrusted: keep only well-formed rows with a real http(s) link. */
export function parseListings(text: string): Listing[] {
  const str = (v: unknown, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
  const seen = new Set<string>()
  const rows = extractJson(text, '[')
  if (!Array.isArray(rows)) throw new Error('Gemini ตอบผิดรูปแบบ')
  return rows
    .map((x) => {
      const r = (x ?? {}) as Record<string, unknown>
      return {
        company: str(r.company),
        position: str(r.position),
        url: str(r.url, 500),
        site: str(r.site, 40),
        location: str(r.location),
        deadline: str(r.deadline, 60),
        summary: str(r.summary, 300),
      }
    })
    .filter((l) => l.company && /^https?:\/\/[^\s]+$/.test(l.url) && !seen.has(l.url) && seen.add(l.url))
}
