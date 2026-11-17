import { Link } from 'react-router-dom'
import { useDemoAuth } from '../../app/DemoAuthContext'

/**
 * 右上角帳號區。
 * 「進入管理員後台」只在目前身分為 Admin 時顯示，不與側欄功能選單混在一起。
 * 正式登入後：一般會員看不到此切換；管理員可從前台進入後台。
 */
export function AccountBar() {
  const { member, account, setAccount, loading } = useDemoAuth()
  const canEnterAdmin = member?.role === 'Admin'

  return (
    <div className="account-bar">
      {/* Phase 1：尚無登入頁，用此切換示範身分。之後改 LINE Login 後可移除此控制。 */}
      <label>
        示範帳號{' '}
        <select className="demo-role-toggle" value={account}
          onChange={(event) => setAccount(event.target.value as typeof account)}>
          <option value="sakura">小櫻（會員甲）</option>
          <option value="aoi">小葵（會員乙）</option>
          <option value="admin">管理員</option>
        </select>
      </label>

      {canEnterAdmin ? (
        <Link to="/admin" className="admin-switch-btn">
          🛠️ 管理員後台
        </Link>
      ) : null}

      <div className="account">
        <div className="avatar">{member?.avatar_emoji ?? '👤'}</div>
        <span className="text" aria-live="polite">
          {loading ? '載入中…' : member ? `${member.nickname} · ID ${member.id}` : '會員資料載入失敗'}
        </span>
      </div>
    </div>
  )
}
