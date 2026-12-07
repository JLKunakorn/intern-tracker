import type { AiEvent } from './ai'
import type { IconName } from './Icon'

export interface LogItem {
  kind: 'start' | 'model' | 'search' | 'read' | 'readfail' | 'thought' | 'writing' | 'done' | 'result' | 'error'
  text: string
}

export const ICON: Record<LogItem['kind'], IconName> = {
  start: 'inbox', model: 'model', search: 'search', read: 'file', readfail: 'alert', thought: 'thought', writing: 'pen', done: 'done', result: 'list', error: 'error',
}

/** Turns a stream event into a log line. Thinking arrives in pieces, so it is appended to the open thought. */
export function addEvent(log: LogItem[], ev: AiEvent): LogItem[] {
  switch (ev.kind) {
    case 'model':
      return [...log, { kind: 'model', text: `ใช้โมเดล ${ev.text}` }]
    case 'search':
      return [...log, { kind: 'search', text: `ค้น Google: ${ev.text}` }]
    case 'read':
      return [...log, { kind: ev.ok ? 'read' : 'readfail', text: `${ev.ok ? 'อ่านหน้า' : 'เปิดไม่ได้'}: ${ev.text}` }]
    case 'thought': {
      const last = log[log.length - 1]
      const piece = ev.text.replace(/\*\*/g, '')
      if (last?.kind === 'thought') return [...log.slice(0, -1), { ...last, text: last.text + piece }]
      return [...log, { kind: 'thought', text: piece }]
    }
    case 'writing':
      return [...log, { kind: 'writing', text: 'กำลังเขียนคำตอบ…' }]
    case 'done':
      return [...log, { kind: 'done', text: `เสร็จใน ${ev.seconds} วิ${ev.tokens ? ` · ใช้ ${ev.tokens.toLocaleString()} token` : ''}` }]
  }
}
