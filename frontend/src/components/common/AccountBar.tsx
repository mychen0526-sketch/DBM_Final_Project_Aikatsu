import { Link } from 'react-router-dom'
import { useDemoAuth } from '../../app/DemoAuthContext'

/**
 * 右上角帳號區。
 * 「進入管理員後台」只在目前身分為 Admin 時顯示，不與側欄功能選單混在一起。
 * 正式登入後：一般會員看不到此切換；管理員可從前台進入後台。
 */
export function AccountBar() {
  const { member, role, setRole } = useDemoAuth()
  const canEnterAdmin = member.role === 'Admin'

  return (
    <div className="account-bar">
      {/* Phase 1：尚無登入頁，用此切換示範身分。之後改 LINE Login 後可移除此控制。 */}
      <button
        type="button"
        className="demo-role-toggle"
        onClick={() => setRole(role === 'user' ? 'admin' : 'user')}
        title="開發期示範：切換會員／管理員身分"
      >
        示範：{role === 'admin' ? '管理員' : '一般會員'}
      </button>

      {canEnterAdmin ? (
        <Link to="/admin" className="admin-switch-btn">
          🛠️ 管理員後台
        </Link>
      ) : null}

      <div className="account">
        <div className="avatar">{member.avatar_emoji}</div>
        <span className="text">{member.nickname}</span>
      </div>
    </div>
  )
}
