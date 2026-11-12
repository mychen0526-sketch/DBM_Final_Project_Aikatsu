import type { ReactNode } from 'react'

interface PageHeaderProps {
  eyebrow: string
  title: string
  subtitle: string
  account?: ReactNode
}

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  account,
}: PageHeaderProps) {
  return (
    <header className="top">
      <div>
        <div className="eyebrow">{eyebrow}</div>
        <h1>{title}</h1>
        <div className="sub">{subtitle}</div>
      </div>
      {account}
    </header>
  )
}
