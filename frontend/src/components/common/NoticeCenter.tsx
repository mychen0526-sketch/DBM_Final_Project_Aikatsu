import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { AppNotification, NotificationListResponse, NotificationMenu } from '@yuto-aikatsu/shared'
import { fetchNotifications, markNotificationsRead } from '../../services/api/notifications'
import { noticePanelEnabled } from './notice-prefs'
import './notices.css'

export function menuForPath(pathname: string): NotificationMenu | null {
  if (pathname.startsWith('/admin/approvals')) return 'admin-approvals'
  if (pathname.startsWith('/exchange/requests')) return 'exchange-requests'
  if (pathname === '/exchange' || pathname.startsWith('/exchange/')) return 'exchange'
  if (pathname.startsWith('/orders')) return 'orders'
  if (pathname === '/order' || pathname.startsWith('/order/')) return 'order'
  if (pathname.startsWith('/shipments')) return 'shipments'
  return null
}

export function useNotices(memberId: string | undefined) {
  const [data, setData] = useState<NotificationListResponse>({ notifications: [], dots: {} })
  const [panelOn, setPanelOn] = useState(() => noticePanelEnabled())
  const memberRef = useRef(memberId)
  memberRef.current = memberId

  const apply = useCallback((next: NotificationListResponse) => {
    if (memberRef.current) setData(next)
  }, [])

  const reload = useCallback(async () => {
    if (!memberRef.current) return
    try { apply(await fetchNotifications()) } catch { /* 通知失敗不擋住頁面 */ }
  }, [apply])

  useEffect(() => {
    if (!memberId) {
      setData({ notifications: [], dots: {} })
      return
    }
    void reload()
  }, [memberId, reload])

  useEffect(() => {
    const onFocus = () => { void reload() }
    const onPref = () => setPanelOn(noticePanelEnabled())
    window.addEventListener('focus', onFocus)
    window.addEventListener('yuto-notice-panel', onPref)
    return () => {
      window.removeEventListener('focus', onFocus)
      window.removeEventListener('yuto-notice-panel', onPref)
    }
  }, [reload])

  const markMenu = useCallback(async (menu: NotificationMenu) => {
    if (!memberRef.current) return
    try { apply(await markNotificationsRead({ menu })) } catch { /* 下次進入再清 */ }
  }, [apply])

  const openNotice = useCallback(async (notice: AppNotification) => {
    if (!notice.read) {
      try { apply(await markNotificationsRead({ ids: [notice.id] })) } catch { /* 仍前往該頁 */ }
    }
  }, [apply])

  return { ...data, panelOn, reload, markMenu, openNotice }
}

export type NoticeState = ReturnType<typeof useNotices>

export function NoticeBell({
  notices,
  panelOn,
  onOpen,
}: {
  notices: AppNotification[]
  panelOn: boolean
  onOpen: (notice: AppNotification) => Promise<void>
}) {
  const navigate = useNavigate()
  const buttonRef = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [place, setPlace] = useState({ top: 0, right: 12, width: 340, maxHeight: 420 })
  const unread = notices.filter((notice) => !notice.read).length

  useEffect(() => {
    if (!open) return
    const placePanel = () => {
      const rect = buttonRef.current?.getBoundingClientRect()
      if (!rect) return
      const margin = 12
      const width = Math.min(340, window.innerWidth - margin * 2)
      const top = Math.min(rect.bottom + 8, window.innerHeight - 160)
      let right = Math.max(margin, window.innerWidth - rect.right)
      if (window.innerWidth - right - width < margin) right = margin
      setPlace({ top, right, width, maxHeight: window.innerHeight - top - margin })
    }
    placePanel()
    window.addEventListener('resize', placePanel)
    const close = (event: MouseEvent) => {
      const target = event.target
      if (!(target instanceof Node)) return
      if (buttonRef.current?.contains(target)) return
      if (document.getElementById('notice-panel')?.contains(target)) return
      setOpen(false)
    }
    document.addEventListener('mousedown', close)
    return () => {
      document.removeEventListener('mousedown', close)
      window.removeEventListener('resize', placePanel)
    }
  }, [open])

  if (!panelOn) return null

  function toggle() {
    const rect = buttonRef.current?.getBoundingClientRect()
    if (rect) {
      const margin = 12
      const width = Math.min(340, window.innerWidth - margin * 2)
      const top = Math.min(rect.bottom + 8, window.innerHeight - 160)
      let right = Math.max(margin, window.innerWidth - rect.right)
      if (window.innerWidth - right - width < margin) right = margin
      setPlace({ top, right, width, maxHeight: window.innerHeight - top - margin })
    }
    setOpen((value) => !value)
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className="notice-bell"
        aria-expanded={open}
        aria-controls="notice-panel"
        onClick={toggle}
      >
        通知
        {unread > 0 && <span className="notice-bell-count">{unread > 9 ? '9+' : unread}</span>}
      </button>
      {open && (
        <div id="notice-panel" className="notice-panel" style={{ top: place.top, right: place.right, width: place.width, maxHeight: place.maxHeight }}>
          <h2>通知</h2>
          {!notices.length ? <p className="notice-empty">目前沒有通知</p> : notices.map((notice) => (
            <button
              key={notice.id}
              type="button"
              className={notice.read ? 'notice-item' : 'notice-item unread'}
              onClick={() => {
                setOpen(false)
                void onOpen(notice).finally(() => navigate(notice.href))
              }}
            >
              <strong>{notice.title}</strong>
              <span>{notice.body}</span>
            </button>
          ))}
        </div>
      )}
    </>
  )
}
