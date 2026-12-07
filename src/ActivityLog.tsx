import { ICON, type LogItem } from './activity'
import Icon from './Icon'

export default function ActivityLog({ log, busy }: { log: LogItem[]; busy: boolean }) {
  if (!log.length) return null
  return (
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
  )
}
