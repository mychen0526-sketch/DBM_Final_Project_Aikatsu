const KEY = 'yuto-notice-panel'

export function noticePanelEnabled() {
  return localStorage.getItem(KEY) !== '0'
}

export function setNoticePanelEnabled(enabled: boolean) {
  localStorage.setItem(KEY, enabled ? '1' : '0')
  window.dispatchEvent(new Event('yuto-notice-panel'))
}
