import { useMemo, useRef, useState, type KeyboardEvent } from 'react'
import type { CatalogCard } from '@yuto-aikatsu/shared'
import './catalog-card-select.css'

interface Props {
  id: string
  cards: CatalogCard[]
  value: string
  disabled?: boolean
  onChange: (id: string) => void
  onConfirm?: () => void
}

const label = (card: CatalogCard) => `${card.card_code ?? card.catalog_id} · ${card.character_name}・${card.outfit_name}${card.part}`
const normalize = (text: string) => text.normalize('NFKC').trim().toUpperCase().replace(/\s|_/g, '').replace(/^C0+(?=\d)/, 'C')

export function CatalogCardSelect({ id, cards, value, disabled = false, onChange, onConfirm }: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState(false)
  const [filtering, setFiltering] = useState(false)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const selected = cards.find(card => card.catalog_id === value)
  const exactMatches = useMemo(() => {
    const number = normalize(query)
    if (!number) return []
    return cards.filter(card => normalize(card.catalog_id) === number || normalize(label(card)) === number ||
      (card.card_code && (normalize(card.card_code) === number || normalize(card.card_code.split('_')[0]) === number)))
  }, [cards, query])
  const options = useMemo(() => {
    const term = normalize(query)
    if (!filtering || !term) return cards
    return cards.filter(card => exactMatches.includes(card) || normalize(label(card)).includes(term) || normalize(card.catalog_id).includes(term))
      .sort((a, b) => Number(exactMatches.includes(b)) - Number(exactMatches.includes(a)))
  }, [cards, query, filtering, exactMatches])
  const expanded = open && !disabled
  const invalid = editing && query.trim() !== '' && !selected
  const listId = `${id}-options`

  function choose(card: CatalogCard) {
    onChange(card.catalog_id)
    setEditing(false)
    setFiltering(false)
    inputRef.current?.focus()
    setOpen(false)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (!expanded) {
        setFiltering(false)
        setOpen(true)
        setActive(event.key === 'ArrowUp' ? cards.length - 1 : Math.max(0, cards.findIndex(card => card.catalog_id === value)))
      } else {
        setActive(index => options.length ? (index + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length : 0)
      }
    } else if (event.key === 'Enter') {
      event.preventDefault()
      const card = expanded ? options[active] : selected
      if (card) { choose(card); onConfirm?.() }
      else { setOpen(true); setActive(0) }
    } else if (event.key === 'Escape') {
      event.preventDefault()
      setOpen(false)
    }
  }

  return <div className="catalog-card-combobox" onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget)) {
      setOpen(false)
      if (selected) setEditing(false)
    }
  }}>
    <div className="catalog-card-control">
      <input ref={inputRef} id={id} className="adm-input" type="text" role="combobox" autoComplete="off" maxLength={150}
        value={editing ? query : selected ? label(selected) : ''} disabled={disabled}
        placeholder="選擇卡面，或輸入卡號／角色／服裝名稱"
        aria-autocomplete="list" aria-expanded={expanded} aria-controls={listId}
        aria-activedescendant={expanded && options[active] ? `${listId}-${active}` : undefined}
        aria-describedby={`${id}-help`} aria-invalid={invalid || undefined}
        onFocus={event => {
          setOpen(true); setFiltering(false); setActive(Math.max(0, cards.findIndex(card => card.catalog_id === value)))
          event.currentTarget.select()
        }}
        onClick={() => setOpen(true)} onKeyDown={handleKeyDown}
        onChange={event => {
          const text = event.target.value
          const number = normalize(text)
          const matches = cards.filter(card => normalize(card.catalog_id) === number || normalize(label(card)) === number ||
            (card.card_code && (normalize(card.card_code) === number || normalize(card.card_code.split('_')[0]) === number)))
          setQuery(text); setEditing(true); setFiltering(true); setOpen(true); setActive(0)
          onChange(matches.length === 1 ? matches[0].catalog_id : '')
        }} />
      <button type="button" className="catalog-card-toggle" tabIndex={-1} disabled={disabled}
        aria-label={expanded ? '收合卡面選單' : '展開卡面選單'} aria-expanded={expanded} aria-controls={listId}
        onMouseDown={event => event.preventDefault()}
        onClick={() => {
          const wasOpen = expanded
          inputRef.current?.focus()
          setFiltering(false); setActive(Math.max(0, cards.findIndex(card => card.catalog_id === value)))
          setOpen(!wasOpen)
        }}><span aria-hidden="true">▾</span></button>
      {expanded && <ul id={listId} className="catalog-card-options" role="listbox" aria-label="卡面選項">
        {options.length ? options.map((card, index) => <li key={card.catalog_id} role="presentation">
          <button id={`${listId}-${index}`} type="button" role="option" tabIndex={-1}
            aria-selected={value === card.catalog_id} className={active === index ? 'active' : ''}
            ref={element => {
              if (!element || active !== index) return
              const list = element.closest('ul')
              if (!list) return
              const bottom = element.offsetTop + element.offsetHeight
              if (element.offsetTop < list.scrollTop) list.scrollTop = element.offsetTop
              else if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight
            }}
            onMouseDown={event => event.preventDefault()} onPointerMove={() => setActive(index)} onClick={() => choose(card)}>
            <span>{label(card)}</span><small>{card.catalog_id}</small>
          </button>
        </li>) : <li className="catalog-card-no-match" role="presentation">沒有符合的卡面，請檢查卡號或點箭頭查看全部。</li>}
      </ul>}
    </div>
    <small id={`${id}-help`} className={invalid ? 'catalog-card-help invalid' : 'catalog-card-help'} role="status" aria-live="polite">
      {selected ? `已選取 ${selected.card_code ?? selected.catalog_id}（${selected.catalog_id}）` :
        editing && query.trim() ? exactMatches.length > 1 ? '有多張卡面符合，請從選單選取完整卡面。' : options.length ? '請從下拉選單選取卡面，或輸入完整卡號。' : '找不到本訂單系列的卡面。' :
          '可直接輸入官方卡號（E1-01_PR）或卡面編號（C005），也可點箭頭選取。'}
    </small>
  </div>
}
