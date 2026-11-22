import type { ReactNode } from 'react'

interface PageHeaderProps {
  eyebrow: string
  title: string
  subtitle: string
  account?: ReactNode
  menu?: ReactNode
}

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  account,
  menu,
}: PageHeaderProps) {
  return (
    <header className="top">
      {menu}
      <div className="top-copy">
        <h1>{title}</h1>
        <div className="eyebrow">{eyebrow}</div>
        <div className="sub">{subtitle}</div>
      </div>
      {account}
    </header>
  )
}
