import { useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { ORDER_STATUS_LABEL, type AdminOrder } from '@yuto-aikatsu/shared'
import './catalog-card-select.css'

interface Props {
  id: string
  orders: AdminOrder[]
  value: string
  disabled?: boolean
  onChange: (id: string) => void
  onValidityChange: (valid: boolean) => void
  onConfirm?: () => void
}

const label = (order: AdminOrder) => `${order.id} · ${order.member_nickname} · ${order.batch_name}`
const normalize = (text: string) => text.normalize('NFKC').trim().toUpperCase().replace(/\s/g, '')
const orderNumber = (text: string) => normalize(text).match(/^O?(\d+)$/)?.[1].replace(/^0+(?=\d)/, '')
const isExact = (order: AdminOrder, text: string) => normalize(label(order)) === normalize(text) ||
  (!!orderNumber(text) && orderNumber(order.id) === orderNumber(text))

export function OrderSelect({ id, orders, value, disabled = false, onChange, onValidityChange, onConfirm }: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState(false)
  const [filtering, setFiltering] = useState(false)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const selected = orders.find(order => order.id === value)
  const exactMatches = useMemo(() => query.trim() ? orders.filter(order => isExact(order, query)) : [], [orders, query])
  const options = useMemo(() => !filtering || !normalize(query) ? orders : orders.filter(order =>
    exactMatches.includes(order) || normalize(`${label(order)} 第 ${order.series_number} 彈`).includes(normalize(query)))
    .sort((a, b) => Number(exactMatches.includes(b)) - Number(exactMatches.includes(a))), [orders, query, filtering, exactMatches])
  const expanded = open && !disabled
  const validQuery = !editing || (exactMatches.length === 1 && exactMatches[0].id === value)
  const listId = `${id}-options`

  function choose(order: AdminOrder) {
    onChange(order.id); onValidityChange(true)
    setEditing(false); setFiltering(false)
    inputRef.current?.focus(); setOpen(false)
  }
  function restore() {
    setEditing(false); setFiltering(false); setOpen(false)
    onValidityChange(!!selected)
  }
  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (!expanded) {
        setFiltering(false); setOpen(true)
        setActive(event.key === 'ArrowUp' ? orders.length - 1 : Math.max(0, orders.findIndex(order => order.id === value)))
      } else setActive(index => options.length ? (index + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length : 0)
    } else if (event.key === 'Enter') {
      event.preventDefault()
      const order = expanded ? options[active] : validQuery ? selected : undefined
      if (order) { choose(order); onConfirm?.() }
      else { setOpen(true); setActive(0) }
    } else if (event.key === 'Escape') {
      event.preventDefault(); restore()
    }
  }

  return <div className="order-select" onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget)) restore()
  }}>
    <div className="order-select-control">
      <input ref={inputRef} id={id} className="adm-input" type="text" role="combobox" autoComplete="off" maxLength={200}
        value={editing ? query : selected ? label(selected) : ''} disabled={disabled}
        placeholder="選擇訂單，或輸入訂單編號／會員暱稱／批次名稱"
        aria-autocomplete="list" aria-expanded={expanded} aria-controls={listId}
        aria-activedescendant={expanded && options[active] ? `${listId}-${active}` : undefined}
        aria-describedby={`${id}-help`} aria-invalid={!validQuery || undefined}
        onFocus={event => {
          setOpen(true); setFiltering(false); setActive(Math.max(0, orders.findIndex(order => order.id === value)))
          event.currentTarget.select()
        }} onClick={() => setOpen(true)} onKeyDown={handleKeyDown}
        onChange={event => {
          const text = event.target.value
          const matches = text.trim() ? orders.filter(order => isExact(order, text)) : []
          setQuery(text); setEditing(true); setFiltering(true); setOpen(true); setActive(0)
          onValidityChange(matches.length === 1 && matches[0].id === value)
        }} />
      <button type="button" className="order-select-toggle" tabIndex={-1} disabled={disabled}
        aria-label={expanded ? '收合訂單選單' : '展開訂單選單'} aria-expanded={expanded} aria-controls={listId}
        onMouseDown={event => event.preventDefault()} onClick={() => {
          const wasOpen = expanded
          inputRef.current?.focus(); setFiltering(false)
          setActive(Math.max(0, orders.findIndex(order => order.id === value))); setOpen(!wasOpen)
        }}><span aria-hidden="true">▾</span></button>
      {expanded && <ul id={listId} className="order-select-options" role="listbox" aria-label="正式訂單選項">
        {options.length ? options.map((order, index) => <li key={order.id} role="presentation">
          <button id={`${listId}-${index}`} type="button" role="option" tabIndex={-1} aria-selected={value === order.id}
            className={active === index ? 'active' : ''} ref={element => {
              if (!element || active !== index) return
              const list = element.closest('ul')
              if (!list) return
              if (element.offsetTop < list.scrollTop) list.scrollTop = element.offsetTop
              else if (element.offsetTop + element.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = element.offsetTop + element.offsetHeight - list.clientHeight
            }} onMouseDown={event => event.preventDefault()} onPointerMove={() => setActive(index)} onClick={() => choose(order)}>
            <span>{label(order)}</span>
            <small>{ORDER_STATUS_LABEL[order.status]} · 剩餘可登錄 {Math.max(0, order.draw_count - order.recorded_count)} 抽</small>
          </button>
        </li>) : <li className="order-select-no-match" role="presentation">沒有符合的訂單，請檢查編號、會員暱稱或批次名稱。</li>}
      </ul>}
    </div>
    <small id={`${id}-help`} className={`order-select-help${validQuery ? '' : ' invalid'}`} role="status" aria-live="polite">
      {!validQuery ? options.length ? '請按 Enter 或從下拉選單選取訂單。' : '找不到符合的訂單，可按 Esc 回到原訂單。'
        : selected ? `已選取 ${selected.id}` : '可輸入訂單編號（O032 或 32）、會員暱稱或批次名稱，也可點箭頭選取。'}
    </small>
  </div>
}
