import './home.css'

export function HomeUnavailablePage({ onRetry }: { onRetry: () => void }) {
  return (
    <main className="home-unavailable" aria-labelledby="home-unavailable-title">
      <section className="page-shell">
        <header>
          <h1 id="home-unavailable-title">首頁</h1>
          <p>暫時無法連線確認登入狀態，重新載入後會再次確認。</p>
        </header>
        <section className="home-personal" aria-labelledby="home-personal-title">
          <div className="sectiontop"><h2 id="home-personal-title">我的訂單與卡片</h2></div>
          <div className="info home-error" role="alert">
            <p>暫時無法載入你的訂單與卡片。</p>
            <button type="button" className="btn soft" onClick={onRetry}>重新載入摘要</button>
          </div>
        </section>
        <section className="home-batches" aria-labelledby="home-batches-title">
          <div className="sectiontop"><h2 id="home-batches-title">目前開放的代抽批次</h2></div>
          <div className="info home-error" role="alert">
            <p>暫時無法載入代抽批次。</p>
            <button type="button" className="btn soft" onClick={onRetry}>重新載入批次</button>
          </div>
        </section>
      </section>
    </main>
  )
}
