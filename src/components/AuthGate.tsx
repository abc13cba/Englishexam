import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'

type GateState = 'loading' | 'signed-out' | 'pending' | 'active'

function AuthForm({ onAuthenticated }: { onAuthenticated: () => void }) {
  const [mode, setMode] = useState<'sign-in' | 'sign-up'>('sign-in')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [message, setMessage] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!supabase) return
    setSubmitting(true)
    setMessage('')
    const result = mode === 'sign-in'
      ? await supabase.auth.signInWithPassword({ email, password })
      : await supabase.auth.signUp({ email, password, options: { data: { name } } })
    setSubmitting(false)

    if (result.error) {
      setMessage(result.error.message)
      return
    }
    if (mode === 'sign-up') {
      setMessage('가입 확인 메일을 보냈습니다. 메일 인증 후 로그인해 주세요.')
      return
    }
    onAuthenticated()
  }

  return (
    <main className="auth-screen">
      <section className="auth-card">
        <div className="auth-brand"><strong>read:on</strong><span>내신 영어의 흐름을 켜다</span></div>
        <h1>{mode === 'sign-in' ? '학습을 이어갈게요.' : '학습 계정을 만들어요.'}</h1>
        <p>{mode === 'sign-in' ? '로그인 후 승인된 학습 자료를 이용할 수 있어요.' : '가입 후 입금 정보를 제출하면 운영자가 수동으로 승인합니다.'}</p>
        <form onSubmit={submit}>
          {mode === 'sign-up' && <label>학생 이름<input value={name} onChange={(event) => setName(event.target.value)} required autoComplete="name" /></label>}
          <label>이메일<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required autoComplete="email" /></label>
          <label>비밀번호<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} required minLength={6} autoComplete={mode === 'sign-in' ? 'current-password' : 'new-password'} /></label>
          {message && <p className="auth-message">{message}</p>}
          <button className="primary-button" disabled={submitting}>{submitting ? '처리 중…' : mode === 'sign-in' ? '로그인' : '회원가입'}</button>
        </form>
        <button className="auth-mode" onClick={() => { setMode((current) => current === 'sign-in' ? 'sign-up' : 'sign-in'); setMessage('') }}>{mode === 'sign-in' ? '처음이신가요? 회원가입' : '이미 계정이 있나요? 로그인'}</button>
      </section>
    </main>
  )
}

function PendingApproval({ session, onSignOut, onApproved }: { session: Session; onSignOut: () => void; onApproved: () => void }) {
  const [depositorName, setDepositorName] = useState('')
  const [message, setMessage] = useState('')
  const accountNotice = import.meta.env.VITE_PAYMENT_ACCOUNT_NOTICE || '입금 계좌는 운영자에게 문의해 주세요.'

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!supabase || !depositorName.trim()) return
    const { error } = await supabase.from('profiles').update({ depositor_name: depositorName.trim() }).eq('id', session.user.id)
    setMessage(error ? '입금자명 저장에 실패했습니다. 잠시 후 다시 시도해 주세요.' : '입금자명을 전달했습니다. 운영자 승인 후 바로 학습할 수 있어요.')
  }

  return (
    <main className="auth-screen">
      <section className="auth-card approval-card">
        <div className="auth-brand"><strong>read:on</strong><span>가입 승인 대기</span></div>
        <h1>학습 이용을 확인하고 있어요.</h1>
        <p>입금 후 입금자명을 남겨 주세요. 운영자가 확인하면 계정이 활성화됩니다.</p>
        <div className="account-notice"><strong>입금 안내</strong><p>{accountNotice}</p></div>
        <form onSubmit={submit}>
          <label>입금자명<input value={depositorName} onChange={(event) => setDepositorName(event.target.value)} required /></label>
          {message && <p className="auth-message">{message}</p>}
          <button className="primary-button">입금자명 제출</button>
        </form>
        <button className="auth-mode" onClick={onApproved}>승인 상태 다시 확인</button>
        <button className="auth-mode" onClick={onSignOut}>다른 계정으로 로그인</button>
      </section>
    </main>
  )
}

export function AuthGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<GateState>(supabase ? 'loading' : 'active')
  const [session, setSession] = useState<Session | null>(null)
  const isLocalDemo = import.meta.env.DEV && !supabase

  const readMembership = async (nextSession: Session | null) => {
    if (!supabase || !nextSession) {
      setSession(null)
      setState('signed-out')
      return
    }
    setSession(nextSession)
    const { data } = await supabase.from('profiles').select('status').eq('id', nextSession.user.id).maybeSingle()
    setState(data?.status === 'active' ? 'active' : 'pending')
  }

  useEffect(() => {
    if (!supabase) return
    void supabase.auth.getSession().then(({ data }) => { void readMembership(data.session) })
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => { void readMembership(nextSession) })
    return () => listener.subscription.unsubscribe()
  }, [])

  if (isLocalDemo) return <>{children}</>
  if (!supabase) return <main className="auth-screen"><section className="auth-card"><div className="auth-brand"><strong>read:on</strong><span>서비스 설정 중</span></div><h1>연결 정보를 기다리고 있어요.</h1><p>Supabase URL과 Publishable key를 환경 변수에 넣으면 회원가입과 승인 기능이 활성화됩니다.</p></section></main>
  if (state === 'loading') return <main className="auth-screen"><p className="auth-loading">계정을 확인하고 있어요.</p></main>
  if (state === 'signed-out') return <AuthForm onAuthenticated={() => setState('loading')} />
  if (state === 'pending' && session) return <PendingApproval session={session} onApproved={() => { setState('loading'); void readMembership(session) }} onSignOut={() => { void supabase?.auth.signOut() }} />
  return <>{children}</>
}
