import {useId,useMemo,useRef,useState,type KeyboardEvent} from 'react'
import type {CatalogCard} from '@yuto-aikatsu/shared'

const normalize=(value:string)=>value.normalize('NFKC').trim().toUpperCase().replace(/[\s_]/g,'').replace(/^C0+(?=\d)/,'C')
const label=(card:CatalogCard)=>`${card.card_code??card.catalog_id} · ${card.character_name}・${card.outfit_name} ${card.part}`

export function ExchangeCardSelect({cards,value,onChange,disabled=false,label:accessibleLabel,counts}:{
 cards:CatalogCard[];value:string;onChange:(value:string)=>void;disabled?:boolean;label:string;counts?:Map<string,number>
}){
 const id=useId(),input=useRef<HTMLInputElement>(null)
 const [query,setQuery]=useState(''),[editing,setEditing]=useState(false),[open,setOpen]=useState(false),[active,setActive]=useState(0)
 const selected=cards.find(card=>card.catalog_id===value)
 const options=useMemo(()=>{
  const term=normalize(query)
  if(!editing||!term)return cards
  const exact=(card:CatalogCard)=>normalize(card.catalog_id)===term||normalize(card.card_code??'')===term
  return cards.filter(card=>normalize(`${card.catalog_id} ${label(card)}`).includes(term)).sort((a,b)=>Number(exact(b))-Number(exact(a)))
 },[cards,editing,query])
 const expanded=open&&!disabled
 function choose(card:CatalogCard){onChange(card.catalog_id);setEditing(false);setOpen(false);setQuery('');input.current?.focus()}
 function keyDown(event:KeyboardEvent<HTMLInputElement>){
  if(event.nativeEvent.isComposing||event.keyCode===229)return
  if(event.key==='Escape'&&expanded){event.preventDefault();event.stopPropagation();setOpen(false)}
  if(event.key==='ArrowDown'||event.key==='ArrowUp'){
   event.preventDefault()
   if(!expanded){setOpen(true);setActive(event.key==='ArrowUp'?Math.max(0,options.length-1):0)}
   else setActive(n=>options.length?(n+(event.key==='ArrowDown'?1:-1)+options.length)%options.length:0)
  }
  if(event.key==='Enter'){
   event.preventDefault()
   if(expanded&&options[active])choose(options[active]);else{setOpen(true);setActive(0)}
  }
 }
 return <div className="exchange-card-select" onBlur={event=>{
  if(!event.currentTarget.contains(event.relatedTarget)){setOpen(false);setEditing(false);setQuery('')}
 }}>
  <div className="exchange-card-select-control">
   <input ref={input} className="field" role="combobox" aria-label={accessibleLabel} required autoComplete="off" maxLength={150}
    value={editing?query:selected?label(selected):''} disabled={disabled}
    placeholder={counts?'搜尋或選擇持有卡片':'搜尋或選擇圖鑑卡面'}
    aria-expanded={expanded} aria-controls={`${id}-options`} aria-autocomplete="list"
    aria-activedescendant={expanded&&options[active]?`${id}-${active}`:undefined} aria-describedby={`${id}-help`}
    onFocus={event=>{setEditing(false);setOpen(true);setActive(0);event.currentTarget.select()}}
    onClick={()=>setOpen(true)} onKeyDown={keyDown}
    onChange={event=>{
     const text=event.target.value;setQuery(text);setEditing(true);setOpen(true);setActive(0)
     const matches=cards.filter(card=>normalize(card.catalog_id)===normalize(text)||(card.card_code&&normalize(card.card_code)===normalize(text)))
     onChange(matches.length===1?matches[0].catalog_id:'')
    }}/>
   <button type="button" className="exchange-card-select-toggle" disabled={disabled} tabIndex={-1}
    aria-label={`展開${accessibleLabel}選單`} aria-expanded={expanded} aria-controls={`${id}-options`}
    onMouseDown={event=>event.preventDefault()} onClick={()=>{input.current?.focus();setEditing(false);setQuery('');setActive(0);setOpen(!expanded)}}>▾</button>
   {expanded&&<ul id={`${id}-options`} className="exchange-card-select-options" role="listbox" aria-label={`${accessibleLabel}選項`}>
    {options.map((card,index)=><li key={card.catalog_id} role="presentation"><button type="button" role="option" tabIndex={-1} id={`${id}-${index}`}
     aria-selected={value===card.catalog_id} className={active===index?'active':''}
     ref={element=>{if(element&&active===index){const list=element.closest('ul');if(list){const bottom=element.offsetTop+element.offsetHeight;if(element.offsetTop<list.scrollTop)list.scrollTop=element.offsetTop;else if(bottom>list.scrollTop+list.clientHeight)list.scrollTop=bottom-list.clientHeight}}}}
     onMouseDown={event=>event.preventDefault()} onPointerMove={()=>setActive(index)} onClick={()=>choose(card)}>
     <span>{label(card)}</span><small>第 {card.series_number} 彈 · {card.rarity}{counts?` · 可提供 ${counts.get(card.catalog_id)??0} 張`:''}</small>
    </button></li>)}
    {!options.length&&<li className="exchange-card-select-empty" role="presentation">{counts?'沒有符合的持有卡片':'沒有符合的圖鑑卡面'}，請換個關鍵字。</li>}
   </ul>}
  </div>
  <small className="exchange-card-select-hint" id={`${id}-help`}>
   {selected?`已選取 ${selected.card_code??selected.catalog_id}${counts?` · 可提供 ${counts.get(selected.catalog_id)} 張`:''}`:value?'原卡片已無可提供數量，請重新選擇':'可直接輸入卡號、角色或服裝名稱，再選取卡片。'}
  </small>
 </div>
}
