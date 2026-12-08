import { useEffect, useState } from 'react'
import { apiClient } from '../lib/apiClient'
import type { ReviewButtonVariant, UsageCount, UsageEvent } from '../lib/usage'

type UsageScope = 'nonAdmin' | 'all'

export function UsageStats() {
  const [allRows, setAllRows] = useState<UsageCount[] | null>(null)
  const [nonAdminRows, setNonAdminRows] = useState<UsageCount[] | null>(null)
  const [scope, setScope] = useState<UsageScope>('nonAdmin')
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let active = true
    void apiClient.adminUsage()
      .then((response) => {
        if (!active) return
        setAllRows(response.rows)
        setNonAdminRows(response.nonAdminRows ?? response.rows)
      })
      .catch(() => { if (active) setFailed(true) })
    return () => { active = false }
  }, [])

  if (failed) return <p role="alert">이용 현황을 불러오지 못했어요.</p>
  if (!allRows || !nonAdminRows) return <p role="status">이용 현황을 불러오는 중이에요.</p>

  const rows = scope === 'nonAdmin' ? nonAdminRows : allRows
  const count = (event: UsageEvent, variant?: ReviewButtonVariant, theme?: 'light' | 'dark') =>
    rows.filter((r) => r.event === event && (!variant || r.variant === variant) && (!theme || r.theme === theme))
      .reduce((sum, r) => sum + r.total, 0)

  return (
    <section className="sheet-section usage-stats" aria-label="최근 14일 이용 현황">
      <h4>최근 14일 이용 현황</h4>
      <div className="usage-scope-bar" role="group" aria-label="이용 현황 범위">
        <button
          type="button"
          className={`mitem-btn${scope === 'nonAdmin' ? ' primary' : ''}`}
          aria-pressed={scope === 'nonAdmin'}
          onClick={() => setScope('nonAdmin')}
        >
          관리자 제외
        </button>
        <button
          type="button"
          className={`mitem-btn${scope === 'all' ? ' primary' : ''}`}
          aria-pressed={scope === 'all'}
          onClick={() => setScope('all')}
        >
          전체 (관리자 포함)
        </button>
      </div>
      <p className="grade-note">
        {scope === 'nonAdmin'
          ? '관리자 계정으로 로그인된 기기의 행동을 제외한 집계예요. (분리 적용 이후 기록부터 제외됩니다.)'
          : '브라우저 탭에서 같은 테마의 첫 행동만 집계해요. 실제 이용자 수와는 다를 수 있어요.'}
      </p>
      <table>
        <caption>복습 버튼 A/B</caption>
        <thead><tr><th scope="col">버튼</th><th scope="col">홈 노출</th><th scope="col">복습 시작</th></tr></thead>
        <tbody>
          <tr><th scope="row">A · 채움</th><td>{count('home_view', 'solid')}</td><td>{count('review_start', 'solid')}</td></tr>
          <tr><th scope="row">B · 테두리</th><td>{count('home_view', 'outline')}</td><td>{count('review_start', 'outline')}</td></tr>
        </tbody>
      </table>
      <table>
        <caption>테마별 홈 노출과 기능 사용</caption>
        <thead><tr><th scope="col">테마</th><th scope="col">홈 노출</th><th scope="col">테마 전환</th><th scope="col">뜻 선택</th></tr></thead>
        <tbody>
          <tr><th scope="row">라이트</th><td>{count('home_view', undefined, 'light')}</td><td>{count('theme_switch', undefined, 'light')}</td><td>{count('meaning_use', undefined, 'light')}</td></tr>
          <tr><th scope="row">다크</th><td>{count('home_view', undefined, 'dark')}</td><td>{count('theme_switch', undefined, 'dark')}</td><td>{count('meaning_use', undefined, 'dark')}</td></tr>
        </tbody>
      </table>
    </section>
  )
}
