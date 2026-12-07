import { extractJson } from './ai'
import { isStale } from './logic'
import { STATUS_LABEL, type Application } from './types'

/* Roles, prompts and answer checks for the company analyst, interview coach and planner. */

const PLAIN = 'ตอบภาษาไทย เป็นข้อความธรรมดา ไม่ใช้ markdown ไม่ใช้ตาราง ใช้หัวข้อสั้น ๆ และขีด - นำหน้ารายการ'
const job = (a: Application) => `บริษัท: ${a.company}\nตำแหน่ง: ${a.position || 'ไม่ระบุ'}${a.url ? `\nประกาศงาน: ${a.url}` : ''}`
const me = (skills: string) => `สกิลของผู้สมัคร: ${skills.trim() || 'ไม่ได้ระบุ'}`

/** Models sometimes add markdown anyway; strip the marks so plain text reads cleanly. */
export const plain = (text: string) => text.replace(/\*\*/g, '').replace(/^#+\s*/gm, '').trim()

export const ANALYST_ROLE = `คุณคือ "นักวิเคราะห์บริษัท" ช่วยนักศึกษาไทยเตรียมสมัครฝึกงาน
กฎ:
- ใช้ Google Search หาข้อมูลจริงจากเว็บบริษัท ข่าว และรีวิว ถ้าไม่พบให้เขียนว่า "ไม่พบข้อมูล" ห้ามเดา
- ${PLAIN}`

export const analysisPrompt = (a: Application, skills: string) => `วิเคราะห์บริษัทนี้ให้ผู้สมัครฝึกงาน
${job(a)}
${me(skills)}

หัวข้อ:
1. ธุรกิจและสินค้า/บริการหลัก
2. เทคโนโลยีและเครื่องมือที่ใช้
3. ทีมหรือสายงานที่เกี่ยวกับตำแหน่งนี้
4. ความเหมาะกับสกิลผู้สมัคร: คะแนน x/10 พร้อมเหตุผล และสิ่งที่ควรเตรียมเพิ่ม
5. ข้อควรรู้หรือข้อควรระวัง
ท้ายสุดใส่ลิงก์แหล่งข้อมูลที่ใช้`

export const COACH_ROLE = `คุณคือ "โค้ชสัมภาษณ์ฝึกงาน" ที่ใจดีแต่ตรงไปตรงมา
กฎ:
- คำถามต้องสมจริงสำหรับนักศึกษาฝึกงาน และตรงกับบริษัทและตำแหน่ง
- ตอบเป็น JSON อย่างเดียว ไม่มีข้อความอื่น`

export const questionsPrompt = (a: Application, skills: string) => `สร้างคำถามสัมภาษณ์ 6 ข้อ
${job(a)}
${me(skills)}
${a.analysis ? `ข้อมูลบริษัทที่วิเคราะห์ไว้:\n${a.analysis.slice(0, 1500)}\n` : ''}
ผสม: แนะนำตัว/แรงจูงใจ, เทคนิคตรงตำแหน่ง, สถานการณ์/พฤติกรรม, ความรู้เกี่ยวกับบริษัท
รูปแบบ: [{"q":"คำถาม","type":"ประเภท","tip":"สิ่งที่ผู้สัมภาษณ์อยากเห็น 1 บรรทัด"}]`

export const gradePrompt = (a: Application, q: string, answer: string) => `ให้คะแนนคำตอบสัมภาษณ์ฝึกงาน
${job(a)}
คำถาม: ${q}
คำตอบ: ${answer}
รูปแบบ: {"score":คะแนน 1-10,"good":"จุดที่ดี","improve":"สิ่งที่ควรปรับ","sample":"ตัวอย่างคำตอบที่ดีขึ้น สั้น ๆ"}`

export interface Question {
  q: string
  type: string
  tip: string
}
export interface Grade {
  score: number
  good: string
  improve: string
  sample: string
}

const str = (v: unknown, max = 600) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

/** AI output is untrusted: keep only rows with a question. */
export function parseQuestions(text: string): Question[] {
  const rows = extractJson(text, '[')
  if (!Array.isArray(rows)) throw new Error('Gemini ตอบผิดรูปแบบ')
  return rows
    .map((x) => {
      const r = (x ?? {}) as Record<string, unknown>
      return { q: str(r.q), type: str(r.type, 40), tip: str(r.tip) }
    })
    .filter((r) => r.q)
    .slice(0, 10)
}

export function parseGrade(text: string): Grade {
  const r = (extractJson(text, '{') ?? {}) as Record<string, unknown>
  const score = Math.round(Number(r.score))
  if (!Number.isFinite(score)) throw new Error('Gemini ไม่ได้ให้คะแนน ลองใหม่อีกครั้ง')
  return { score: Math.min(10, Math.max(1, score)), good: str(r.good), improve: str(r.improve), sample: str(r.sample, 1200) }
}

export const PLANNER_ROLE = `คุณคือ "ผู้จัดตาราง" ช่วยนักศึกษาไทยจัดเวลาหาที่ฝึกงานให้ได้จริง
กฎ:
- ใช้เฉพาะข้อมูลที่ให้ ห้ามแต่งวันสัมภาษณ์หรือกำหนดส่งเอง
- งานต่อวันต้องทำได้จริง ไม่เกิน 3 อย่าง
- ${PLAIN}`

export function planPrompt(apps: Application[], skills: string, extra: string, now = new Date()) {
  const today = now.toLocaleDateString('th-TH', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  const rows = apps
    .filter((a) => a.status !== 'rejected' && a.status !== 'withdrawn')
    .map((a) => `- ${a.company} | ${a.position || '-'} | ${STATUS_LABEL[a.status]} | สมัคร ${a.appliedAt || '-'}${isStale(a, now) ? ' | เงียบเกิน 14 วัน' : ''}${a.notes ? ` | โน้ต: ${a.notes.replace(/\s+/g, ' ').slice(0, 200)}` : ''}`)
  return `วันนี้: ${today}
วางแผน 7 วันข้างหน้า แยกรายวัน
${me(skills)}
${extra.trim() ? `ข้อมูลเพิ่มจากผู้ใช้: ${extra.trim()}\n` : ''}
ใบสมัครที่ยังเปิดอยู่:
${rows.join('\n') || '- ยังไม่มี'}

ให้ครอบคลุม: เตรียมสัมภาษณ์ที่นัดไว้ ส่งเมลตามบริษัทที่เงียบ สมัครที่ที่สนใจ และฝึกสกิลที่ขาด
ท้ายสุดสรุป 3 อย่างที่สำคัญที่สุดของสัปดาห์`
}
