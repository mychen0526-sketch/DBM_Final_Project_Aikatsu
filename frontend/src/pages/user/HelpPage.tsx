import { useEffect } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { BannerArt } from '../../components/common/BannerArt'
import icon1 from '../../assets/nav-icons/1.png'
import icon2 from '../../assets/nav-icons/2.png'
import icon3 from '../../assets/nav-icons/3.png'
import icon4 from '../../assets/nav-icons/4.png'
import icon5 from '../../assets/nav-icons/5.png'
import icon6 from '../../assets/nav-icons/6.png'
import icon7 from '../../assets/nav-icons/7.png'
import icon8 from '../../assets/nav-icons/8.png'
import icon10 from '../../assets/nav-icons/10.png'
import './help.css'

const TOC = [
  { id: 'home', label: '首頁' },
  { id: 'order', label: '代抽下單' },
  { id: 'orders', label: '我的訂單' },
  { id: 'cards', label: '我的卡片' },
  { id: 'catalog', label: '卡面圖鑑' },
  { id: 'exchange', label: '交換廣場' },
  { id: 'exchange-flow', label: '交換流程' },
  { id: 'shipments', label: '出貨紀錄' },
  { id: 'settings', label: '設定' },
] as const

export function HelpPage() {
  const location = useLocation()

  useEffect(() => {
    const hash = location.hash.replace('#', '')
    if (!hash) {
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }
    const el = document.getElementById(hash)
    if (el) {
      // 等版面就緒後再捲動，避免首次進入錨點偏移
      requestAnimationFrame(() => {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' })
      })
    }
  }, [location.hash, location.pathname])

  return (
    <section className="page-shell help-page">
      <div className="sectiontop">
        <div>
          <h2 className="page-banner-title"><BannerArt index={2} />網站功能說明</h2>
          <p>一次看懂各頁用途與交換生命週期，方便自己操作或向老師展示。</p>
        </div>
      </div>

      <nav className="help-toc" aria-label="功能目錄">
        {TOC.map((item) => (
          <Link
            key={item.id}
            className="help-toc-link"
            to={`/help#${item.id}`}
          >
            {item.label}
          </Link>
        ))}
      </nav>

      <article id="home" className="help-section">
        <div className="help-section-head">
          <h3><img src={icon1} alt="" />首頁</h3>
          <Link className="btn soft" to="/">
            前往 ↗
          </Link>
        </div>
        <p>
          總覽目前開放的代抽批次、API 連線狀態，以及常用功能入口。適合當作進入系統後的起點。
        </p>
      </article>

      <article id="order" className="help-section">
        <div className="help-section-head">
          <h3><img src={icon2} alt="" />代抽下單</h3>
          <Link className="btn soft" to="/order">
            前往 ↗
          </Link>
        </div>
        <p>
          選擇開放中的代抽批次與抽數，確認應付金額後填寫匯款資訊提交申請。正式環境需管理員審核匯款後才會成立訂單。
        </p>
        <ul>
          <li>僅開放中的批次可下單</li>
          <li>金額依「單價 × 抽數」計算</li>
          <li>匯款帳號以後台系統設定為準，下單時會顯示</li>
        </ul>
      </article>

      <article id="orders" className="help-section">
        <div className="help-section-head">
          <h3><img src={icon3} alt="" />我的訂單</h3>
          <Link className="btn soft" to="/orders">
            前往 ↗
          </Link>
        </div>
        <p>
          追蹤代抽申請與正式訂單進度：待審核、已成立、抽卡中、已完成等狀態都會顯示在此。抽卡結果公布後也可由此前往「我的卡片」查看結果。
        </p>
      </article>

      <article id="cards" className="help-section">
        <div className="help-section-head">
          <h3><img src={icon4} alt="" />我的卡片</h3>
          <Link className="btn soft" to="/cards">
            前往 ↗
          </Link>
        </div>
        <p>
          瀏覽自己擁有的<strong>實體卡片</strong>（每張有獨立 ID）。可依彈數、交換狀態篩選。
        </p>
        <ul>
          <li>
            <b>可交換</b>：尚未出貨、未被鎖定，可拿去發起或回應交換
          </li>
          <li>
            <b>已鎖定</b>：正在進行中的交換申請內，暫時不可再換
          </li>
          <li>
            <b>已交換</b>：完成交換後標記，不可再次交換
          </li>
        </ul>
      </article>

      <article id="catalog" className="help-section">
        <div className="help-section-head">
          <h3><img src={icon5} alt="" />卡面圖鑑</h3>
          <Link className="btn soft" to="/catalog">
            前往 ↗
          </Link>
        </div>
        <p>
          按系列瀏覽<strong>卡面款式</strong>（不是實體卡）。用來查稀有度、屬性與卡名；實際可交換的實體卡請看「我的卡片」。
        </p>
      </article>

      <article id="exchange" className="help-section">
        <div className="help-section-head">
          <h3><img src={icon6} alt="" />交換廣場</h3>
          <Link className="btn soft" to="/exchange">
            前往 ↗
          </Link>
        </div>
        <p>
          刊登或搜尋交換貼文。選卡只是說明你有什麼、想要什麼，可以不選，把條件寫在內文，也可以私訊討論。貼文<strong>不會立刻鎖卡</strong>。有意正式交換時，再選定實體卡發起申請。
        </p>
      </article>

      <article id="exchange-flow" className="help-section help-section-focus">
        <div className="help-section-head">
          <h3><img src={icon7} alt="" />交換流程</h3>
          <Link className="btn soft" to="/exchange/requests">
            去交換申請 ↗
          </Link>
        </div>
        <p>
          正式交換需雙方確認與管理員審核。可從交換廣場貼文發起，或在「交換申請」頁直接搜尋會員暱稱發起。
        </p>

        <div className="help-flow">
          <div className="help-flow-item">
            <div className="help-flow-circle">1</div>
            <b>發起人選卡</b>
            <small>立即鎖定發起人提供的實體卡</small>
          </div>
          <div className="help-flow-item">
            <div className="help-flow-circle">2</div>
            <b>對方選卡／回覆</b>
            <small>可接受、拒絕或提出協商</small>
          </div>
          <div className="help-flow-item">
            <div className="help-flow-circle">3</div>
            <b>發起人最後確認</b>
            <small>內容確定後送審</small>
          </div>
          <div className="help-flow-item">
            <div className="help-flow-circle">4</div>
            <b>管理員審核</b>
            <small>一次更新所有權並解除鎖定</small>
          </div>
        </div>

        <div className="info">
          <b>公開貼文 ≠ 正式交換：</b>
          貼文只表達意願；發起正式交換時才選定實體卡並開始鎖定。
          <br />
          <br />
          <b>鎖定與取消：</b>
          發起時先鎖發起人的卡。對方未回覆前，發起人可取消並解鎖；對方已回覆或進入審核後，須請管理員協助。
          <br />
          <br />
          <b>逾期與出貨限制：</b>
          交換窗口截止後不得再新增該批次新申請，但既有有效申請可繼續處理。已出貨或已被其他申請鎖定的卡不可再提出交換。每次會員回覆與發起人確認的時限以後台系統設定為準，逾期會解除鎖定。等待管理員審核時，不因管理員延遲而逾期取消。
        </div>
      </article>

      <article id="shipments" className="help-section">
        <div className="help-section-head">
          <h3><img src={icon8} alt="" />出貨紀錄</h3>
          <Link className="btn soft" to="/shipments">
            前往 ↗
          </Link>
        </div>
        <p>
          查閱自己的出貨單、國際運費與卡片明細，並依待出貨／已出貨／已取消篩選。出貨單由管理員建立；建立後明細不可改，要改只能取消再建。已出貨的卡通常不可再參與交換。
        </p>
      </article>

      <article id="settings" className="help-section">
        <div className="help-section-head">
          <h3><img src={icon10} alt="" />設定</h3>
          <Link className="btn soft" to="/settings">
            前往 ↗
          </Link>
        </div>
        <p>
          切換網站風格（Cute／Cool／Sexy／Pop）與語言偏好。風格會套用全站色調，方便依個人喜好調整介面。
        </p>
      </article>

      <div className="info help-footnote">
        <b>展示小提醒：</b>
        建議依序操作「交換廣場 → 發起交換 → 我的卡片 → 交換申請」，說明卡面需求如何變成實體卡交換，以及系統如何避免重複交換。交換申請、鎖卡與所有權移轉已由後端 Transaction 處理。
      </div>
    </section>
  )
}
