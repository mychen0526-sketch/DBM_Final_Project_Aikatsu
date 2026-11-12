/** 網站風格（正式設定頁使用） */

export const SITE_THEME_STORAGE_KEY = 'yuto-site-theme'

/** 偶像學園四屬性 */
export type ThemeAttribute = 'cute' | 'cool' | 'sexy' | 'pop'

export type PaletteId = 'milk' | 'lilac' | 'sky' | 'butter'

export type LocaleCode = 'zh-Hant'

export interface ThemePalette {
  id: PaletteId
  name: string
  vibe: string
  tokens: Record<string, string>
}

export interface SiteThemeState {
  attribute: ThemeAttribute
  paletteId: PaletteId
  locale: LocaleCode
}

const SWATCH_KEYS = [
  '--pink',
  '--pink2',
  '--pale',
  '--ink',
  '--muted',
  '--border',
  '--page-bg',
  '--accent-sparkle',
] as const

function p(
  id: PaletteId,
  name: string,
  vibe: string,
  tokens: Record<string, string>,
): ThemePalette {
  return { id, name, vibe, tokens }
}

export const THEME_PALETTES: Record<ThemeAttribute, ThemePalette> = {
  cute: p('milk', '草莓牛奶', '淡奶粉感，可愛輕盈', {
    '--pink': '#e6a0b8',
    '--pink2': '#f3c9d8',
    '--pale': '#fff8fb',
    '--ink': '#4c4148',
    '--muted': '#94848c',
    '--border': '#f0e0e7',
    '--page-bg': '#fffcfd',
    '--accent-sparkle': '#ffe3ef',
  }),
  cool: p('sky', '晴空藍', '清爽天空藍', {
    '--pink': '#7eb0dc',
    '--pink2': '#a9cff0',
    '--pale': '#f4f9fe',
    '--ink': '#3a4558',
    '--muted': '#7a8698',
    '--border': '#d5e4f3',
    '--page-bg': '#f7fbff',
    '--accent-sparkle': '#c4e2ff',
  }),
  sexy: p('lilac', '薄藤紫', '粉紫學園感，柔和神秘', {
    '--pink': '#c99bc8',
    '--pink2': '#e0c0e2',
    '--pale': '#fbf7fc',
    '--ink': '#463f52',
    '--muted': '#8a8296',
    '--border': '#e9e0ef',
    '--page-bg': '#fcfafd',
    '--accent-sparkle': '#ddd0ff',
  }),
  pop: p('butter', '奶油黃', '暖金奶油黃，略亮但不刺眼', {
    '--pink': '#f0b83a',
    '--pink2': '#ffd56a',
    '--pale': '#fff8e8',
    '--ink': '#4b3f26',
    '--muted': '#917c52',
    '--border': '#f0d89a',
    '--page-bg': '#fffcf1',
    '--accent-sparkle': '#ffe08c',
  }),
}

export const ATTRIBUTE_META: Record<
  ThemeAttribute,
  { label: string; labelEn: string; description: string }
> = {
  cute: {
    label: 'Cute 可愛',
    labelEn: 'CUTE',
    description: '草莓牛奶粉調，柔和甜蜜',
  },
  cool: {
    label: 'Cool 帥氣',
    labelEn: 'COOL',
    description: '晴空藍調，清爽冷靜',
  },
  sexy: {
    label: 'Sexy 性感',
    labelEn: 'SEXY',
    description: '薄藤紫調，柔和神秘',
  },
  pop: {
    label: 'Pop 活潑',
    labelEn: 'POP',
    description: '奶油黃調，明亮活潑',
  },
}

export const CORE_ATTRIBUTES: ThemeAttribute[] = [
  'cute',
  'cool',
  'sexy',
  'pop',
]

export const ROUNDED_TITLE_FONT = `"Zen Maru Gothic", "Noto Sans TC", "Microsoft JhengHei", sans-serif`
export const BODY_FONT = `"Noto Sans TC", "Microsoft JhengHei", system-ui, sans-serif`

export const DEFAULT_THEME: SiteThemeState = {
  attribute: 'cute',
  paletteId: 'milk',
  locale: 'zh-Hant',
}

export const LOCALE_OPTIONS: {
  code: LocaleCode
  label: string
  enabled: boolean
}[] = [{ code: 'zh-Hant', label: '繁體中文', enabled: true }]

export function getPaletteForAttribute(attribute: ThemeAttribute): ThemePalette {
  return THEME_PALETTES[attribute]
}

export function applyPaletteTokens(palette: ThemePalette) {
  const root = document.documentElement
  for (const key of SWATCH_KEYS) {
    const value = palette.tokens[key]
    if (value) root.style.setProperty(key, value)
  }
  root.removeAttribute('data-theme')
  root.style.setProperty('--font-title', ROUNDED_TITLE_FONT)
  root.style.setProperty('--font-body', BODY_FONT)
  root.style.setProperty('--radius-lg', '22px')
  root.style.setProperty('--radius-md', '14px')
  root.style.setProperty(
    '--shadow',
    '0 15px 38px color-mix(in srgb, var(--pink) 14%, transparent)',
  )
}

export function loadSiteTheme(): SiteThemeState {
  try {
    const raw = localStorage.getItem(SITE_THEME_STORAGE_KEY)
    if (!raw) return { ...DEFAULT_THEME }
    const parsed = JSON.parse(raw) as Partial<SiteThemeState>
    // 舊版實驗 encore 併回 cute
    const rawAttr =
      (parsed.attribute as string | undefined) === 'encore'
        ? 'cute'
        : parsed.attribute
    const attribute = (
      ['cute', 'cool', 'sexy', 'pop'] as ThemeAttribute[]
    ).includes(rawAttr as ThemeAttribute)
      ? (rawAttr as ThemeAttribute)
      : DEFAULT_THEME.attribute
    const palette = getPaletteForAttribute(attribute)
    return {
      attribute,
      paletteId: palette.id,
      locale: 'zh-Hant',
    }
  } catch {
    return { ...DEFAULT_THEME }
  }
}

export function saveSiteTheme(state: SiteThemeState) {
  const palette = getPaletteForAttribute(state.attribute)
  localStorage.setItem(
    SITE_THEME_STORAGE_KEY,
    JSON.stringify({
      attribute: state.attribute,
      paletteId: palette.id,
      locale: state.locale,
    }),
  )
}

export function applySiteTheme(state: SiteThemeState) {
  applyPaletteTokens(getPaletteForAttribute(state.attribute))
}

/** App 啟動時套用已儲存風格；並相容舊版 key */
export function applySavedSiteTheme() {
  const existing = localStorage.getItem(SITE_THEME_STORAGE_KEY)
  if (existing) {
    const state = loadSiteTheme()
    // 若曾選 encore，寫回 cute 以免下次再讀到舊值
    saveSiteTheme(state)
    applySiteTheme(state)
    return
  }

  try {
    const legacy = localStorage.getItem('yuto-design-lab')
    if (legacy) {
      const parsed = JSON.parse(legacy) as { paletteId?: string }
      const map: Partial<Record<string, ThemeAttribute>> = {
        milk: 'cute',
        lilac: 'sexy',
        sky: 'cool',
        butter: 'pop',
        lemonade: 'pop',
        encore: 'cute',
      }
      const attribute = parsed.paletteId ? map[parsed.paletteId] : undefined
      if (attribute) {
        const state: SiteThemeState = {
          attribute,
          paletteId: getPaletteForAttribute(attribute).id,
          locale: 'zh-Hant',
        }
        saveSiteTheme(state)
        applySiteTheme(state)
        return
      }
    }
  } catch {
    // ignore
  }

  applySiteTheme(DEFAULT_THEME)
}
