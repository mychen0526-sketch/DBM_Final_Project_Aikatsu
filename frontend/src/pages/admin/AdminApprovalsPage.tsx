import {MemberRegistrationReview} from '../../components/admin/MemberRegistrationReview'
import {OrderApplicationReview} from '../../components/admin/OrderApplicationReview'
import {ExchangeRequestPanel} from '../../components/exchange/ExchangeRequestPanel'
import '../user/exchange.css'
import '../user/exchange-requests.css'
import './admin.css'
export function AdminApprovalsPage(){
 return <section className="page-shell exchange-page">
  <div className="admin-head"><div><h2>審核中心</h2><p>統一處理會員加入、匯款申報和雙方確認的交換提案。</p></div></div>
  <MemberRegistrationReview/><OrderApplicationReview/><ExchangeRequestPanel admin/>
 </section>
}
