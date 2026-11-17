import { Link } from 'react-router-dom'
import { useMemberRecords } from '../../app/useMemberRecords'
import { EXCHANGE_REQUEST_STATUS_LABEL } from '../../mocks/exchange-requests'
import './exchange.css'
import './exchange-requests.css'

export function ExchangeRequestsPage() {
  const { exchangeRequests } = useMemberRecords()
  return <section className="page-shell">
    <Link className="guide-jump" to="/help#exchange-flow">
      <div className="guide-jump-text"><strong>🪄 不確定怎麼交換？</strong><span>查看交換申請與雙方確認流程。</span></div>
      <span className="guide-jump-cta">看說明 →</span>
    </Link>
    <div className="sectiontop"><div><h2>我的交換申請</h2><p>查看你發起或收到的交換申請。</p></div>
      <Link className="btn soft" to="/exchange">去交換廣場 ↗</Link>
    </div>
    <div className="info">交換申請功能尚未開放，目前不會建立申請或鎖定卡片。</div>
    <div className="sectiontop"><h2>📨 我的交換申請紀錄</h2></div>
    <div className="requests">
      {exchangeRequests.length === 0 ? <div className="empty">目前還沒有交換申請 ♡</div> : exchangeRequests.map((request) =>
        <article className="request" key={request.id}>
          <div><small>交換申請 {request.id} · 對象：{request.counterpart_nickname}</small><strong>{request.description}</strong></div>
          <span className="rstatus wait">{EXCHANGE_REQUEST_STATUS_LABEL[request.status]}</span>
        </article>)}
    </div>
  </section>
}
