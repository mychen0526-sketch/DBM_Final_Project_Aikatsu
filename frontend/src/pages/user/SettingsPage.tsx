import { useMemo, useState } from 'react'
import {
  ATTRIBUTE_META,
  CORE_ATTRIBUTES,
  LOCALE_OPTIONS,
  applySiteTheme,
  getPaletteForAttribute,
  loadSiteTheme,
  saveSiteTheme,
  type LocaleCode,
  type ThemeAttribute,
} from '../../styles/siteTheme'
import { BannerArt } from '../../components/common/BannerArt'
import { noticePanelEnabled, setNoticePanelEnabled } from '../../components/common/notice-prefs'
import '../../components/common/notices.css'
import './settings.css'

export function SettingsPage() {
  const initial = useMemo(() => loadSiteTheme(), [])
  const [attribute, setAttribute] = useState<ThemeAttribute>(initial.attribute)
  const [locale, setLocale] = useState<LocaleCode>(initial.locale)
  const [noticesOn, setNoticesOn] = useState(() => noticePanelEnabled())

  function selectAttribute(nextAttr: ThemeAttribute) {
    const palette = getPaletteForAttribute(nextAttr)
    const next = {
      attribute: nextAttr,
      paletteId: palette.id,
      locale,
    }
    setAttribute(nextAttr)
    saveSiteTheme(next)
    applySiteTheme(next)
  }

  function selectLocale(code: LocaleCode) {
    const next = {
      attribute,
      paletteId: getPaletteForAttribute(attribute).id,
      locale: code,
    }
    setLocale(code)
    saveSiteTheme(next)
    applySiteTheme(next)
  }

  return (
    <section className="page-shell settings-page">
      <div className="sectiontop">
        <div>
          <h2 className="page-banner-title"><BannerArt index={3} />設定</h2>
          <p>調整網站風格；之後也可在此切換語言。</p>
        </div>
      </div>

      <div className="settings-block">
        <h3>網站風格</h3>

        <div className="attr-grid">
          {CORE_ATTRIBUTES.map((id) => {
            const meta = ATTRIBUTE_META[id]
            const preview = getPaletteForAttribute(id)
            return (
              <button
                key={id}
                type="button"
                className={`attr-card ${attribute === id ? 'selected' : ''}`}
                onClick={() => selectAttribute(id)}
                style={{
                  borderColor:
                    attribute === id
                      ? preview.tokens['--pink']
                      : preview.tokens['--border'],
                  background: preview.tokens['--pale'],
                }}
              >
                <strong style={{ color: preview.tokens['--ink'] }}>
                  {meta.label}
                </strong>
                <small style={{ color: preview.tokens['--muted'] }}>
                  {meta.description}
                </small>
                <span
                  className="attr-swatch"
                  style={{
                    background: `linear-gradient(130deg, ${preview.tokens['--pink']}, ${preview.tokens['--pink2']})`,
                  }}
                />
              </button>
            )
          })}
        </div>
      </div>

      <div className="settings-block">
        <h3>通知</h3>
        <label className="notice-switch">
          <input
            type="checkbox"
            checked={noticesOn}
            onChange={(event) => {
              setNoticesOn(event.target.checked)
              setNoticePanelEnabled(event.target.checked)
            }}
          />
          顯示通知區
        </label>
        <p>關掉之後，右上角的通知列表會收起來。需要處理的事仍會在選單顯示紅點。</p>
      </div>

      <div className="settings-block">
        <h3>語言</h3>
        <p className="sub">目前僅開放繁體中文。</p>
        <div className="locale-row">
          {LOCALE_OPTIONS.map((opt) => (
            <button
              key={opt.code}
              type="button"
              className={`locale-chip ${locale === opt.code ? 'selected' : ''}`}
              disabled={!opt.enabled}
              onClick={() => opt.enabled && selectLocale(opt.code)}
            >
              {opt.label}
            </button>
          ))}
          <button type="button" className="locale-chip" disabled>
            日本語（即將支援）
          </button>
          <button type="button" className="locale-chip" disabled>
            English（即將支援）
          </button>
        </div>
      </div>
    </section>
  )
}
