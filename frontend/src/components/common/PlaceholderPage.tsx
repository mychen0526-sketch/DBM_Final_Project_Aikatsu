interface PlaceholderPageProps {
  title: string
  description: string
  ownerHint?: string
}

export function PlaceholderPage({
  title,
  description,
  ownerHint,
}: PlaceholderPageProps) {
  return (
    <section className="page-shell">
      <div className="sectiontop">
        <div>
          <h2>{title}</h2>
          <p>{description}</p>
        </div>
        <span className="tag">Phase 1 占位</span>
      </div>
      <div className="info">
        此頁面路由與 Layout 已就緒，業務內容將於後續 Phase 由對應組員實作。
        {ownerHint ? (
          <>
            <br />
            <span className="note">建議負責：{ownerHint}</span>
          </>
        ) : null}
      </div>
    </section>
  )
}
