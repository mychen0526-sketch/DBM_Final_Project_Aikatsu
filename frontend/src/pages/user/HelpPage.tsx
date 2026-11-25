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
          可以看到還有幾筆申請在等、訂單抽到哪裡、手上有幾張卡，以及最近的訂單。再往下是現在可以下單的批次。最下面有下單、看訂單、翻卡片或查圖鑑的捷徑。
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
          選擇要申請的批次，決定要下單幾抽。金額會先算出來給你看。請照頁面上的帳戶自己匯款，再填後五碼、金額和匯款時間送出。送出只是申請，不會從這裡扣款；我們對過帳之後，才會變成正式訂單。
        </p>
        <ul>
          <li>只能申請現在有開放的批次</li>
          <li>請先匯款再下單，否則訂單將不會成立</li>
          <li>請匯款到指定帳戶，匯款資訊在頁面上看得到</li>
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
          這裡可以查看訂單申請有沒有通過、訂單抽到哪裡，以及公布的結果。如果我們請你再補一筆匯款，填新的就好，之前那幾筆會留著。通過之後才算正式訂單，你會看到還在等抽、正在抽，或是已經抽完。結果公布後，可以從這裡去「我的卡片」看拿到哪些卡。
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
          這裡可以看你手上的卡。預設只會看到還沒寄出的，可以用彈數、屬性、品牌、角色、稀有度和服裝來找。想要看包含已經寄出的卡可以點選狀態欄中的「所有卡片」。
        </p>
        <ul>
          <li>
            <b>全部未出貨卡片</b>：全部還沒寄出的卡
          </li>
          <li>
            <b>可交換</b>：自己抽到的、還沒寄出、也沒有在跟別人換
          </li>
          <li>
            <b>交換申請中(鎖卡)</b>：正在跟別人換，暫時不能再拿去換
          </li>
          <li>
            <b>已交換</b>：交換到的、還沒寄出，不能再拿去換
          </li>
          <li>
            <b>已出貨</b>：只看已經寄出的卡
          </li>
          <li>
            <b>全部卡片</b>：包含已出貨和未出貨的全部卡片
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
          這個頁面是官方卡面目錄，可以查詢每張卡的詳細資訊。可以用彈數、屬性、品牌、角色、稀有度和服裝找，也看得到官方卡號。你實際擁有的卡，請到「我的卡片」。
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
          把想出的、想收的寫成貼文，或是看別人發的貼文。可以用標題、角色、卡號、暱稱找，也可以只看某一彈，或只看自己發的。內文可以自由發揮，選卡只是讓別人知道你有什麼、想要什麼，不選也可以，寫在內文就好。聯絡方式可以貼連結、請對方留言，或請對方直接用交換申請功能換。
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
          換卡建議雙方先私訊協商好再提出申請，沒有限制要1換1，可以數量不等的交換。按下申請後，系統會要球雙方都同意，再由管理員看過。可以從交換廣場的貼文發起，也可以到「交換申請」用暱稱找人。
        </p>

        <div className="help-flow">
          <div className="help-flow-item">
            <div className="help-flow-circle">1</div>
            <b>先選擇你要提供的卡並發起申請</b>
            <small>你拿出的卡會先被鎖住，防止同時用同一張卡跟多個人交換。在對方回覆前，可以自己取消申請，卡會恢復可交換的狀態。</small>
          </div>
          <div className="help-flow-item">
            <div className="help-flow-circle">2</div>
            <b>等對方回覆</b>
            <small>對方選好他要交換的卡後，會再送回來讓你確認交換內容。</small>
          </div>
          <div className="help-flow-item">
            <div className="help-flow-circle">3</div>
            <b>你再確認</b>
            <small>沒問題就送管理員審核；想重談可以請對方重選</small>
          </div>
          <div className="help-flow-item">
            <div className="help-flow-circle">4</div>
            <b>管理員審核</b>
            <small>通過後，卡片就完成交換</small>
          </div>
        </div>

        <div className="info">
          <b>貼文還不是正式交換：</b>
          貼文只是說你想換，不會鎖卡。真正送出申請、選了手上的卡，卡才會先被鎖住。
          <br />
          <br />
          <b>想取消的話：</b>
          對方還沒回覆前，你可以自己取消，卡會恢復可換。對方回覆之後，或已經在等管理員審核，就要請管理員協助。
          <br />
          <br />
          <b>時間過了、或卡已經不能換：</b>
          某一批的交換時間過了，就不能再新開那一批的申請，但已經在進行的還可以繼續。已經被安排出貨、正在別的交換裡，或是換來的卡，都不能再拿去換。等管理員審核的時候，不會因為逾時而取消。
        </div>
        <p className="help-alert">回覆和確認有時間限制，過了就會自動取消申請。建議雙方談妥再來申請，並請留意時間。</p>
      </article>

      <article id="shipments" className="help-section">
        <div className="help-section-head">
          <h3><img src={icon8} alt="" />出貨紀錄</h3>
          <Link className="btn soft" to="/shipments">
            前往 ↗
          </Link>
        </div>
        <p>
          這裡可以看你的包裹寄到哪了、國際運費多少、裡面有哪些卡。可以依還沒寄出、已經寄出、已取消來找。被排進出貨的卡，不能再拿去交換。已經寄出的訂單，也不能再取消。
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
          可以依照個人喜好自由切換網站風格，有 Cute、Cool、Sexy 或 Pop 四種配色。
        </p>
      </article>

      <div className="info help-footnote">
        <b>換卡前先記得：</b>
        貼文、留言和聯絡方式只是找人，不會鎖卡，也不會把卡換過去。要等你選了手上的卡送出申請，卡才會被鎖住；管理員通過之後，卡才會換到對方手上。
      </div>
      <p className="help-alert">一張卡只能交換一次，且交換回覆是有48小時的時間限制的，建議雙方談妥再來申請，並請留意時間。</p>
    </section>
  )
}
