import { useEffect, useMemo, useState } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  Menu,
  Pause,
  Play,
  X,
} from 'lucide-react'
import { orderSentences, passages as seedPassages, titleChoices, weeklyStudy } from './data'
import { AuthGate } from './components/AuthGate'
import { fetchPublishedPassages } from './lib/contentRepository'
import { applyFsrsRating, createAnkiProgress, isFsrsCardDue, readAnkiProgress, schedulePreview, writeAnkiProgress, type AnkiProgress, type RatingLabel } from './lib/fsrsScheduler'
import { fetchStudyProgress, flushStudyProgress, queueStudyProgress } from './lib/studyProgress'
import { supabase } from './lib/supabase'
import type { LayoutMode, Passage, ReviewLevel, TranslationMode, View } from './types'

const navItems: { id: View; label: string; caption: string }[] = [
  { id: 'home', label: '홈', caption: '오늘의 학습' },
  { id: 'passages', label: '정제 지문', caption: '온전한 원문 읽기' },
  { id: 'review', label: '내용 체화', caption: '표현·문장 회독' },
  { id: 'target', label: '유형 회독', caption: '시험 유형 훈련' },
  { id: 'audio', label: '음성 학습', caption: '이동하며 듣기' },
]

const contentStorageKey = 'readon-passages'

const layoutLabels: { id: LayoutMode; label: string; mini: string }[] = [
  { id: 'en-ko', label: '영어 · 한글', mini: '좌우' },
  { id: 'ko-en', label: '한글 · 영어', mini: '우좌' },
  { id: 'en-top', label: '영어 위 · 한글 아래', mini: '상하' },
  { id: 'ko-top', label: '한글 위 · 영어 아래', mini: '하상' },
]

const reviewLevels: ReviewLevel[] = ['최상', '상', '중', '하']

function isIncludedAtLevel(unitLevel: ReviewLevel | undefined, selectedLevel: string) {
  const selectedIndex = reviewLevels.indexOf(selectedLevel as ReviewLevel)
  const unitIndex = reviewLevels.indexOf(unitLevel ?? '중')
  return unitIndex <= (selectedIndex < 0 ? reviewLevels.indexOf('중') : selectedIndex)
}

function isAnkiProgress(value: unknown): value is AnkiProgress {
  if (!value || typeof value !== 'object') return false
  const candidate = value as Partial<AnkiProgress>
  return candidate.algorithmVersion === 'fsrs-v6-default' && !!candidate.cards && typeof candidate.cards === 'object'
}

function contentCardId(passageId: string, sentence: Passage['sentences'][number], phrase?: string) {
  if (phrase) {
    const focus = sentence.focus.find((item) => item.phrase === phrase)
    if (focus?.id) return focus.id
  }
  if (!phrase && sentence.id) return `sentence:${sentence.id}`
  const value = `${passageId}|${sentence.en}|${phrase ?? 'sentence'}`.toLowerCase()
  let hash = 5381
  for (let index = 0; index < value.length; index += 1) hash = (hash * 33) ^ value.charCodeAt(index)
  return `local:${(hash >>> 0).toString(36)}`
}

function scheduleLabel(due: Date, now = new Date()) {
  const difference = due.getTime() - now.getTime()
  if (difference <= 0) return '지금'
  const minutes = Math.round(difference / 60_000)
  if (minutes < 60) return `${Math.max(1, minutes)}분 뒤`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours}시간 뒤`
  const days = Math.round(hours / 24)
  return `${days}일 뒤`
}

function readNumber(key: string, fallback: number) {
  const stored = localStorage.getItem(key)
  if (stored === null) return fallback
  const value = Number(stored)
  return Number.isFinite(value) && value >= 0 ? value : fallback
}

function readInitialView(): View {
  const candidate = window.location.hash.replace('#', '')
  return navItems.some((item) => item.id === candidate) ? candidate as View : 'home'
}

function cloneSeedPassages() {
  return structuredClone(seedPassages)
}

function readStoredPassages(): Passage[] {
  try {
    const stored = localStorage.getItem(contentStorageKey)
    if (!stored) return cloneSeedPassages()
    const parsed: unknown = JSON.parse(stored)
    if (!Array.isArray(parsed) || !parsed.length) return cloneSeedPassages()

    const validPassages = parsed.filter((item): item is Passage => {
      if (typeof item !== 'object' || item === null) return false
      const candidate = item as Partial<Passage>
      return typeof candidate.id === 'string'
        && (candidate.source === '교과서' || candidate.source === '모의고사')
        && typeof candidate.collection === 'string'
        && typeof candidate.label === 'string'
        && typeof candidate.title === 'string'
        && typeof candidate.topic === 'string'
        && typeof candidate.readMinutes === 'number'
        && Array.isArray(candidate.sentences)
    }).map((item) => ({ ...item, published: item.published !== false }))
    return validPassages.length ? validPassages : cloneSeedPassages()
  } catch {
    return cloneSeedPassages()
  }
}

function createEmptyPassage(): Passage {
  return {
    id: `passage-${Date.now()}`,
    source: '교과서',
    collection: '',
    label: '',
    title: '',
    topic: '',
    readMinutes: 5,
    published: true,
    sentences: [{ en: '', ko: '', focus: [] }],
  }
}

function LearningApp() {
  const [activeView, setActiveView] = useState<View>(readInitialView)
  const [contentPassages, setContentPassages] = useState<Passage[]>(seedPassages)
  const [selectedPassageId, setSelectedPassageId] = useState(seedPassages[0].id)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [dailyDone, setDailyDone] = useState(() => readNumber('readon-daily-done', 3))
  const [level, setLevel] = useState(() => localStorage.getItem('readon-level') ?? '')
  const [showLevelTest, setShowLevelTest] = useState(false)
  const [toast, setToast] = useState('')

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(''), 2400)
    return () => window.clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    let active = true
    void fetchPublishedPassages().then((passages) => {
      if (!active || passages === null) return
      setContentPassages(passages)
      setSelectedPassageId(passages[0]?.id ?? '')
    })
    return () => { active = false }
  }, [])

  useEffect(() => {
    const flush = () => { void flushStudyProgress() }
    window.addEventListener('pagehide', flush)
    return () => window.removeEventListener('pagehide', flush)
  }, [])

  const syncProgress = (passageId: string, moduleType: 'anki' | 'arrange' | 'title' | 'vocab', stateData: Record<string, unknown>) => {
    if (!supabase) return
    void supabase.auth.getSession().then(({ data }) => {
      if (data.session?.user) queueStudyProgress({ userId: data.session.user.id, passageId, moduleType, stateData })
    })
  }

  const navigate = (view: View) => {
    setActiveView(view)
    window.history.replaceState(null, '', `#${view}`)
    setMobileMenuOpen(false)
    if (view === 'review' && !level) setShowLevelTest(true)
  }

  const finishReview = () => {
    setDailyDone((current) => {
      const next = Math.min(5, current + 1)
      localStorage.setItem('readon-daily-done', String(next))
      return next
    })
  }

  const chooseLevel = (nextLevel: string) => {
    setLevel(nextLevel)
    localStorage.setItem('readon-level', nextLevel)
    setShowLevelTest(false)
    setToast(`${nextLevel} 난이도로 표현을 골랐어요.`)
  }

  const publishedPassages = contentPassages.filter((item) => item.published)
  const selectedPassage = publishedPassages.find((item) => item.id === selectedPassageId) ?? publishedPassages[0] ?? contentPassages[0] ?? seedPassages[0]
  const pageTitle = navItems.find((item) => item.id === activeView)?.label ?? '홈'

  const savePassage = (passage: Passage) => {
    setContentPassages((current) => {
      const exists = current.some((item) => item.id === passage.id)
      return exists ? current.map((item) => item.id === passage.id ? passage : item) : [...current, passage]
    })
    setSelectedPassageId(passage.id)
    setToast('자료를 저장했습니다.')
  }

  const deletePassage = (id: string) => {
    setContentPassages((current) => current.filter((item) => item.id !== id))
    setToast('자료를 삭제했습니다.')
  }

  const resetPassages = () => {
    const next = cloneSeedPassages()
    setContentPassages(next)
    setSelectedPassageId(next[0].id)
    setToast('예시 자료로 되돌렸습니다.')
  }

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileMenuOpen ? 'is-open' : ''}`}>
        <div className="brand-block">
          <button className="brand" onClick={() => navigate('home')} aria-label="리드온 홈">
            <span className="brand-copy"><strong>read:on</strong><small>내신 영어의 흐름을 켜다</small></span>
          </button>
          <button className="mobile-close" onClick={() => setMobileMenuOpen(false)} aria-label="메뉴 닫기"><X size={20} /></button>
        </div>

        <nav className="main-nav" aria-label="주 메뉴">
          <p className="nav-kicker">LEARN</p>
          {navItems.map((item) => {
            return (
              <button
                key={item.id}
                className={`nav-item ${activeView === item.id ? 'active' : ''}`}
                onClick={() => navigate(item.id)}
                aria-current={activeView === item.id ? 'page' : undefined}
              >
                <span><strong>{item.label}</strong><small>{item.caption}</small></span>
                {activeView === item.id && <span className="nav-dot" />}
              </button>
            )
          })}
        </nav>

        <div className="sidebar-card">
          <div>
            <strong>오늘도 흐름 좋음!</strong>
            <p>12일 연속 학습 중이에요.</p>
          </div>
          <div className="mini-streak" aria-label="이번 주 6일 학습">
            {[1, 2, 3, 4, 5, 6, 7].map((day) => <span key={day} className={day < 7 ? 'done' : ''} />)}
          </div>
        </div>

        <div className="profile-block">
          <div><strong>김리드</strong><small>고등학교 2학년</small></div>
        </div>
      </aside>

      {mobileMenuOpen && <button className="sidebar-scrim" onClick={() => setMobileMenuOpen(false)} aria-label="메뉴 닫기" />}

      <main className={`main-column ${activeView === 'passages' ? 'passages-view' : ''}`}>
        <header className="topbar">
          <div className="topbar-left">
            <button className="menu-button" onClick={() => setMobileMenuOpen(true)} aria-label="메뉴 열기"><Menu size={21} /></button>
            <div className="mobile-title">{pageTitle}</div>
          </div>
        </header>

        <div className="page-area">
          {activeView === 'home' && <HomePage navigate={navigate} dailyDone={dailyDone} />}
          {activeView === 'passages' && (
            <PassagesPage
              passages={contentPassages}
              selectedId={selectedPassageId}
              onSelect={setSelectedPassageId}
              onStartReview={() => navigate('review')}
            />
          )}
          {activeView === 'review' && (
            <ReviewPage
              passage={selectedPassage}
              passages={publishedPassages}
              selectedPassageId={selectedPassageId}
              onSelectPassage={setSelectedPassageId}
              level={level || '중'}
              onRetest={() => setShowLevelTest(true)}
              onComplete={finishReview}
              onProgress={syncProgress}
              notify={setToast}
            />
          )}
          {activeView === 'target' && <TargetPage />}
          {activeView === 'audio' && <AudioPage passages={publishedPassages} />}
        </div>
      </main>

      <nav className="mobile-bottom-nav" aria-label="모바일 주 메뉴">
        {navItems.map((item) => {
          return <button key={item.id} className={activeView === item.id ? 'active' : ''} onClick={() => navigate(item.id)}><span>{item.label}</span></button>
        })}
      </nav>

      {showLevelTest && <LevelTest onChoose={chooseLevel} onClose={() => setShowLevelTest(false)} />}
      {toast && <div className="toast">{toast}</div>}
    </div>
  )
}

function PageHeading({ title, description, action }: { title: string; description: string; action?: React.ReactNode }) {
  return (
    <div className="page-heading">
      <div><h1>{title}</h1><p>{description}</p></div>
      {action}
    </div>
  )
}

function HomePage({ navigate, dailyDone }: { navigate: (view: View) => void; dailyDone: number }) {
  const percent = dailyDone * 20
  const maxStudy = Math.max(...weeklyStudy.map((item) => item.minutes))
  return (
    <div className="home-page">
      <PageHeading
        title="좋은 오후예요, 리드님"
        description="시험까지 32일, 오늘의 작은 회독이 점수를 만듭니다."
        action={<button className="secondary-button">학습 리포트</button>}
      />

      <section className="hero-grid">
        <article className="continue-card">
          <div className="continue-copy">
            <span className="soft-badge">이어서 학습</span>
            <p className="continue-meta">영어Ⅱ · Lesson 3 · 본문 01</p>
            <h2>A Home Where<br />Generations Meet</h2>
            <p>표현과 문장을 한 흐름으로 익히고 있어요.</p>
            <button onClick={() => navigate('review')} className="primary-light-button">이어하기</button>
          </div>
        </article>

        <article className="today-card">
          <div className="card-title-row"><div><span className="card-kicker">TODAY</span><h3>오늘의 학습</h3></div><span className="goal-chip">목표 5개</span></div>
          <div className="today-content">
            <div className="progress-ring" style={{ '--value': `${percent * 3.6}deg` } as React.CSSProperties}><div><strong>{dailyDone}</strong><span>/ 5</span><small>완료</small></div></div>
            <div className="task-list">
              {[
                ['정제 지문', '1회 읽기', true],
                ['내용 체화', '12개 표현', dailyDone >= 2],
                ['유형 회독', '제목 1세트', dailyDone >= 3],
                ['음성 학습', '10분 듣기', dailyDone >= 4],
              ].map(([name, detail, done]) => (
                <div key={String(name)} className={done ? 'done' : ''}><span>{done ? '완료' : ''}</span><p><strong>{name}</strong><small>{detail}</small></p></div>
              ))}
            </div>
          </div>
        </article>
      </section>

      <section className="quick-section">
        <div className="section-title"><div><p className="eyebrow">QUICK START</p><h2>바로 시작하기</h2></div><p>학습은 서로 연결되고, 기억은 하나로 쌓여요.</p></div>
        <div className="quick-grid">
          {[
            { view: 'passages' as View, title: '정제 지문', text: '번호·번역 배치를 바꿔 원문을 깨끗하게 읽어요.', count: '지문 24개' },
            { view: 'review' as View, title: '내용 체화', text: '헷갈리는 표현과 문장을 문맥 속에서 함께 익혀요.', count: '오늘 12개' },
            { view: 'target' as View, title: '유형 회독', text: '배열·제목·어휘 유형을 변형 문제로 반복해요.', count: '3개 유형' },
            { view: 'audio' as View, title: '음성 학습', text: '교과서와 모의고사를 문장 단위로 들어요.', count: '48개 트랙' },
          ].map((item) => {
            return (
              <button className="quick-card" key={item.view} onClick={() => navigate(item.view)}>
                <span className="quick-count">{item.count}</span>
                <h3>{item.title}</h3><p>{item.text}</p><span className="quick-link">시작하기</span>
              </button>
            )
          })}
        </div>
      </section>

      <section className="insight-grid">
        <article className="stat-card weekly-card">
          <div className="card-title-row"><div><span className="card-kicker">THIS WEEK</span><h3>학습 시간</h3></div><strong className="big-stat">4<small>시간</small> 44<small>분</small></strong></div>
          <div className="weekly-chart">
            {weeklyStudy.map((item, index) => <div key={item.day}><span className={index === 6 ? 'today' : ''} style={{ height: `${(item.minutes / maxStudy) * 100}%` }}><i>{item.minutes}</i></span><small>{item.day}</small></div>)}
          </div>
        </article>
        <article className="stat-card memory-card">
          <div><span className="card-kicker">MEMORY SCORE</span><h3>이번 주 기억 점수</h3><strong>86<small>점</small></strong><p><span>+8점</span> 지난주보다 좋아졌어요</p></div>
        </article>
      </section>
    </div>
  )
}

function FlowSentence({ text, number, showNumber }: { text: string; number: number; showNumber: boolean }) {
  if (!showNumber) return <>{text}</>
  const firstSpace = text.search(/\s/)
  const lead = firstSpace < 0 ? text : text.slice(0, firstSpace)
  const rest = firstSpace < 0 ? '' : text.slice(firstSpace)

  return <><span className="sentence-lead"><span className="sentence-number" aria-hidden="true">{String(number).padStart(2, '0')}</span>{lead}</span>{rest}</>
}

function PassagesPage({ passages, selectedId, onSelect, onStartReview }: { passages: Passage[]; selectedId: string; onSelect: (id: string) => void; onStartReview: () => void }) {
  const [source, setSource] = useState<'교과서' | '모의고사'>('교과서')
  const [layout, setLayout] = useState<LayoutMode>('en-ko')
  const [translationMode, setTranslationMode] = useState<TranslationMode>('paired')
  const [showSentenceNumbers, setShowSentenceNumbers] = useState(true)
  const filtered = passages.filter((item) => item.source === source && item.published)
  const selected = filtered.find((item) => item.id === selectedId) ?? filtered[0]
  useEffect(() => {
    const availableSource = passages.find((item) => item.published)?.source
    if (!filtered.length && availableSource && availableSource !== source) setSource(availableSource)
  }, [filtered.length, passages, source])

  if (!selected) {
    return (
      <div>
        <PageHeading title="정제 지문" description="빈칸과 변형을 걷어낸 온전한 문장을 원하는 방식으로 읽어보세요." />
        <div className="empty-content"><h2>{source} 지문이 아직 없습니다.</h2><p>운영자가 자료를 등록하고 공개하면 여기에 표시됩니다.</p></div>
      </div>
    )
  }
  const [selectedExamDate, selectedExamQuestion] = selected.collection.split(' · ')
  const readerTitle = selected.source === '모의고사' ? selectedExamQuestion || selected.title : selected.title
  const readerMeta = selected.source === '모의고사' ? selectedExamDate || selected.collection : `${selected.collection} · 약 ${selected.readMinutes}분`
  const languageOrder: Array<'en' | 'ko'> = layout === 'en-ko' || layout === 'en-top' ? ['en', 'ko'] : ['ko', 'en']
  const isHorizontal = layout === 'en-ko' || layout === 'ko-en'

  return (
    <div>
      <PageHeading
        title="정제 지문"
        description="빈칸과 변형을 걷어낸 온전한 문장을 원하는 방식으로 읽어보세요."
      />
      <div className="passage-workspace">
        <aside className="passage-library">
          <div className="segmented source-tabs review-mode-tabs">
            {(['교과서', '모의고사'] as const).map((item) => <button key={item} className={source === item ? 'active' : ''} onClick={() => setSource(item)}>{item}</button>)}
          </div>
          <div className="library-label"><span>지문 목록</span><strong>{filtered.length}</strong></div>
          <div className="passage-list">
            {filtered.map((item) => {
              const [examDate, examQuestion] = item.collection.split(' · ')
              const isMock = item.source === '모의고사'
              return (
                <button key={item.id} className={selected.id === item.id ? 'active' : ''} onClick={() => onSelect(item.id)}>
                  <span className={`source-dot ${isMock ? 'mock' : 'textbook'}`} />
                  <span><small>{isMock ? item.label : item.collection}</small><strong>{isMock ? examQuestion : item.title}</strong><em>{isMock ? examDate : item.topic}</em></span>
                </button>
              )
            })}
          </div>
        </aside>

        <section className="reader-panel">
          <div className="reader-toolbar">
            <div className="reader-title"><span>{selected.label}</span><h2>{readerTitle}</h2><p>{readerMeta}</p></div>
            <div className="reader-controls">
              <div className="layout-dropdown">
                <select value={layout} onChange={(event) => setLayout(event.target.value as LayoutMode)} aria-label="번역 배치">
                  {layoutLabels.map((item) => <option key={item.id} value={item.id}>{item.label} · {item.mini}</option>)}
                </select>
              </div>
              <div className="segmented translation-mode" role="group" aria-label="문장 표시 방식">
                <button className={translationMode === 'paired' ? 'active' : ''} aria-pressed={translationMode === 'paired'} onClick={() => setTranslationMode('paired')}>하나씩</button>
                <button className={translationMode === 'separate' ? 'active' : ''} aria-pressed={translationMode === 'separate'} onClick={() => setTranslationMode('separate')}>따로</button>
              </div>
              <button className={`number-toggle ${showSentenceNumbers ? 'active' : ''}`} onClick={() => setShowSentenceNumbers((current) => !current)} aria-pressed={showSentenceNumbers} title="문장 번호 표시">
                번호
              </button>
            </div>
          </div>
          <article className={`passage-paper layout-${layout} translation-${translationMode}`}>
            <div className="paper-topic"><span>TOPIC</span><p>{selected.topic}</p></div>
            <div className={`passage-body ${isHorizontal ? 'horizontal' : 'vertical'}`}>
              {translationMode === 'separate' ? (
                <div className={`separated-passages reading-block ${isHorizontal ? 'horizontal' : 'vertical'}`}>
                  {languageOrder.map((language) => (
                    <section className={`language-flow reading-cell ${language}`} key={language} lang={language} aria-label={language === 'en' ? '영어 지문' : '한글 해석'}>
                      <p>{selected.sentences.map((sentence, index) => (
                        <span className="flow-sentence" key={`${selected.id}-${language}-${sentence.id ?? index}`}>
                          {index > 0 && ' '}
                          <FlowSentence text={sentence[language].trim()} number={index + 1} showNumber={showSentenceNumbers} />
                        </span>
                      ))}</p>
                    </section>
                  ))}
                </div>
              ) : selected.sentences.map((sentence, index) => (
                <div className={`passage-pair reading-block ${isHorizontal ? 'horizontal' : 'vertical'}`} key={`${selected.id}-${sentence.id ?? index}`}>
                  {showSentenceNumbers && <span className="sentence-number" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>}
                  {languageOrder.map((language) => (
                    <div className={`passage-language reading-cell ${language}`} key={language} lang={language}><p>{sentence[language]}</p></div>
                  ))}
                </div>
              ))}
            </div>
          </article>
          <div className="reader-footer"><div><span>정제 검수 완료</span><small>2026.09.08</small></div><button className="primary-button" onClick={onStartReview}>이 지문 체화하기</button></div>
        </section>
      </div>
    </div>
  )
}

function ReviewPage({ passage, passages, selectedPassageId, onSelectPassage, level, onRetest, onComplete, onProgress, notify }: { passage: Passage; passages: Passage[]; selectedPassageId: string; onSelectPassage: (id: string) => void; level: string; onRetest: () => void; onComplete: () => void; onProgress: (passageId: string, moduleType: 'anki', stateData: Record<string, unknown>) => void; notify: (message: string) => void }) {
  const difficultyOptions: Array<{ key: string; label: string; rating: RatingLabel; tone: string }> = [
    { key: '1', label: '다시', rating: '다시', tone: 'again' },
    { key: '2', label: '어려움', rating: '어려움', tone: 'hard' },
    { key: '3', label: '괜찮음', rating: '보통', tone: 'good' },
    { key: '4', label: '쉬움', rating: '쉬움', tone: 'easy' },
  ]
  const expressionStorageKey = `readon-review-expressions:${passage.id}`
  const [expressionEdits, setExpressionEdits] = useState<Record<string, Partial<{ phrase: string; meaning: string }>>>(() => {
    try { return JSON.parse(localStorage.getItem(`${expressionStorageKey}:edits`) ?? '{}') as Record<string, Partial<{ phrase: string; meaning: string }>> } catch { return {} }
  })
  const [deletedExpressionIds, setDeletedExpressionIds] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem(`${expressionStorageKey}:deleted`) ?? '[]') as string[] } catch { return [] }
  })
  const [expressionListOpen, setExpressionListOpen] = useState(false)
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null)
  useEffect(() => {
    try {
      setExpressionEdits(JSON.parse(localStorage.getItem(`${expressionStorageKey}:edits`) ?? '{}') as Record<string, Partial<{ phrase: string; meaning: string }>>)
      setDeletedExpressionIds(JSON.parse(localStorage.getItem(`${expressionStorageKey}:deleted`) ?? '[]') as string[])
    } catch {
      setExpressionEdits({})
      setDeletedExpressionIds([])
    }
  }, [expressionStorageKey])
  useEffect(() => { localStorage.setItem(`${expressionStorageKey}:edits`, JSON.stringify(expressionEdits)) }, [expressionStorageKey, expressionEdits])
  useEffect(() => { localStorage.setItem(`${expressionStorageKey}:deleted`, JSON.stringify(deletedExpressionIds)) }, [expressionStorageKey, deletedExpressionIds])
  const [reviewSource, setReviewSource] = useState<'교과서' | '모의고사'>(passage.source)
  const [reviewScopeId, setReviewScopeId] = useState<string>('all')
  const scopedPassages = useMemo(() => reviewScopeId === 'all' ? passages : passages.filter((item) => item.id === reviewScopeId), [passages, reviewScopeId])
  const sourcePassages = useMemo(() => passages.filter((item) => item.source === reviewSource), [passages, reviewSource])
  const cards = useMemo(() => scopedPassages.flatMap((cardPassage) => cardPassage.sentences.flatMap((sentence, sentenceIndex) => {
    if (!sentence.focus.length) return [{ passage: cardPassage, sentenceIndex, focusIndex: -1, id: contentCardId(cardPassage.id, sentence) }]
    return sentence.focus.flatMap((focus, focusIndex) => {
      const id = focus.id ?? contentCardId(cardPassage.id, sentence, focus.phrase)
      const deletedInSelectedPassage = cardPassage.id === passage.id && deletedExpressionIds.includes(id)
      return isIncludedAtLevel(focus.level, level) && !deletedInSelectedPassage ? [{ passage: cardPassage, sentenceIndex, focusIndex, id }] : []
    })
  })), [scopedPassages, level, passage.id, deletedExpressionIds])
  const [ownerId, setOwnerId] = useState('demo')
  const [progressByPassage, setProgressByPassage] = useState<Record<string, AnkiProgress>>({})
  const [activeCardId, setActiveCardId] = useState<string | null>(null)
  const [revealed, setRevealed] = useState(false)
  const [customUnit, setCustomUnit] = useState('')
  const now = new Date()
  const dueCards = useMemo(() => cards.filter((card) => isFsrsCardDue(progressByPassage[card.passage.id]?.cards[card.id], now)).sort((left, right) => {
    const leftDue = progressByPassage[left.passage.id]?.cards[left.id]?.due
    const rightDue = progressByPassage[right.passage.id]?.cards[right.id]?.due
    return (leftDue ? Date.parse(leftDue) : 0) - (rightDue ? Date.parse(rightDue) : 0)
  }), [cards, progressByPassage, now])
  const activeCard = dueCards.find((card) => `${card.passage.id}:${card.id}` === activeCardId) ?? dueCards[0]
  const activeSentence = activeCard ? activeCard.passage.sentences[activeCard.sentenceIndex] : null
  const displayPassage = activeCard?.passage ?? passage
  const activeFocus = activeCard && activeCard.focusIndex >= 0 && activeSentence ? {
    ...activeSentence.focus[activeCard.focusIndex],
    ...(expressionEdits[activeCard.id] ?? {}),
  } : null
  const expressionItems = useMemo(() => passage.sentences.flatMap((sentence, sentenceIndex) => sentence.focus.flatMap((focus, focusIndex) => {
    const id = focus.id ?? contentCardId(passage.id, sentence, focus.phrase)
    if (!isIncludedAtLevel(focus.level, level) || deletedExpressionIds.includes(id)) return []
    return [{ id, sentenceIndex, focusIndex, phrase: expressionEdits[id]?.phrase ?? focus.phrase, meaning: expressionEdits[id]?.meaning ?? focus.meaning, sentence: sentence.en }]
  })), [passage, level, deletedExpressionIds, expressionEdits])
  const preview = activeCard ? schedulePreview(progressByPassage[activeCard.passage.id]?.cards[activeCard.id], now) : null
  const completedCount = cards.length - dueCards.length

  useEffect(() => {
    let mounted = true
    const loadProgress = async () => {
      const initialOwner = 'demo'
      const buildLocalProgress = (userId: string) => Object.fromEntries(passages.map((item) => [item.id, readAnkiProgress(userId, item.id)])) as Record<string, AnkiProgress>
      if (!supabase) {
        if (mounted) {
          setOwnerId(initialOwner)
          setProgressByPassage(buildLocalProgress(initialOwner))
        }
        return
      }

      const { data } = await supabase.auth.getSession()
      const userId = data.session?.user.id
      if (!userId) return
      const nextByPassage = buildLocalProgress(userId)
      await Promise.all(passages.map(async (item) => {
        const remote = await fetchStudyProgress(userId, item.id, 'anki')
        if (remote && isAnkiProgress(remote.stateData)) {
          const serverProgress = { ...remote.stateData, updatedAt: remote.updatedAt }
          if (Date.parse(serverProgress.updatedAt) > Date.parse(nextByPassage[item.id].updatedAt)) {
            nextByPassage[item.id] = serverProgress
            writeAnkiProgress(userId, item.id, serverProgress)
          }
        }
      }))
      if (mounted) {
        setOwnerId(userId)
        setProgressByPassage(nextByPassage)
      }
    }
    void loadProgress()
    return () => { mounted = false }
  }, [passages])

  useEffect(() => {
    setActiveCardId(null)
    setRevealed(false)
  }, [reviewScopeId, level, ownerId])

  useEffect(() => {
    if (!sourcePassages.length) {
      const available = passages[0]?.source
      if (available) setReviewSource(available)
    }
  }, [sourcePassages.length, passages])

  const renderSentence = (text: string, phrase?: string) => {
    if (!phrase) return text
    const index = text.toLowerCase().indexOf(phrase.toLowerCase())
    if (index < 0) return text
    return <>{text.slice(0, index)}<mark>{text.slice(index, index + phrase.length)}</mark>{text.slice(index + phrase.length)}</>
  }

  const rate = (label: RatingLabel) => {
    if (!revealed || !activeCard) {
      setRevealed(true)
      return
    }
    const reviewedAt = new Date()
    const activePassageId = activeCard.passage.id
    const currentProgress = progressByPassage[activePassageId] ?? createAnkiProgress(reviewedAt)
    const nextCard = applyFsrsRating(currentProgress.cards[activeCard.id], label, reviewedAt)
    const nextProgress: AnkiProgress = {
      ...currentProgress,
      updatedAt: reviewedAt.toISOString(),
      cards: { ...currentProgress.cards, [activeCard.id]: nextCard },
    }
    writeAnkiProgress(ownerId, activePassageId, nextProgress)
    setProgressByPassage((current) => ({ ...current, [activePassageId]: nextProgress }))
    onProgress(activePassageId, 'anki', nextProgress)
    setActiveCardId(null)
    setRevealed(false)
    if (dueCards.length === 1) {
      onComplete()
      notify(`오늘 예정된 회독을 마쳤어요. ‘${label}’ 평가에 맞춰 다음 복습일을 정했어요.`)
    }
  }

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!revealed || !activeCard || event.repeat || event.ctrlKey || event.altKey || event.metaKey) return
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return
      const option = difficultyOptions.find((item) => item.key === event.key)
      if (!option) return
      event.preventDefault()
      rate(option.rating)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [revealed, activeCard, rate])

  const handleSelection = () => {
    const text = window.getSelection()?.toString().trim() ?? ''
    if (text.length > 1 && text.length < 70) setCustomUnit(text)
  }

  useEffect(() => {
    if (!customUnit) return
    const dismissSelectionPopover = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null
      if (!target?.closest('.selection-popover')) setCustomUnit('')
    }
    document.addEventListener('mousedown', dismissSelectionPopover)
    return () => document.removeEventListener('mousedown', dismissSelectionPopover)
  }, [customUnit])

  return (
    <div>
      <PageHeading
        title="내용 체화"
        description="표현만 떼어 외우지 않고, 전체 맥락 안에서 문장과 함께 기억해요."
      />
      <div className="review-layout">
        <aside className="review-side">
          <div className="review-passage-selector">
            <div className="segmented review-mode-tabs">
              <button className={reviewScopeId === 'all' ? 'active' : ''} onClick={() => setReviewScopeId('all')}>전체 통합 학습</button>
              <button className={reviewScopeId !== 'all' ? 'active' : ''} onClick={() => { setReviewSource(passage.source); setReviewScopeId(selectedPassageId) }}>지문내 집중 학습</button>
            </div>
            <p className="review-scope-copy">{reviewScopeId === 'all' ? '전체 표현 우선순위 학습' : '지문내 표현 우선순위 학습'}</p>
            {reviewScopeId !== 'all' && <>
              <div className="segmented source-tabs review-source-tabs">
                {(['교과서', '모의고사'] as const).map((item) => <button key={item} className={reviewSource === item ? 'active' : ''} onClick={() => { const firstPassage = passages.find((current) => current.source === item); setReviewSource(item); if (firstPassage) { onSelectPassage(firstPassage.id); setReviewScopeId(firstPassage.id) } }}>{item}</button>)}
              </div>
              <div className="library-label"><span>지문 선택</span><strong>{sourcePassages.length}</strong></div>
              <div className="passage-list">
                {sourcePassages.map((item) => {
                  const [examDate, examQuestion] = item.collection.split(' · ')
                  const isMock = item.source === '모의고사'
                  return <button key={item.id} className={reviewScopeId === item.id ? 'active' : ''} onClick={() => { onSelectPassage(item.id); setReviewScopeId(item.id) }}>
                    <span className={`source-dot ${isMock ? 'mock' : 'textbook'}`} />
                    <span><small>{isMock ? item.label : item.collection}</small><strong>{isMock ? examQuestion : item.title}</strong><em>{isMock ? examDate : item.topic}</em></span>
                  </button>
                })}
              </div>
            </>}
          </div>
          <div className="review-side-bottom">
            <div className="review-level-row review-level-row-recommend"><div className="level-pill"><span>추천 난이도 <strong>{level}</strong></span><button onClick={onRetest}>다시 진단</button></div></div>
            <div className="review-level-row"><button className="level-pill expression-list-trigger" onClick={() => setExpressionListOpen(true)}><span>전체 표현 목록 <strong>{expressionItems.length}개</strong></span><span>열기</span></button></div>
            <div className="review-guide"><h4>한 카드의 학습 기준</h4><p>강조된 표현과 문장 전체가 모두 이해되면 한 번 회독한 거예요.</p></div>
            <p className="review-side-note">문장을 드래그하면 나만의 학습 단위를 추가할 수 있어요.</p>
          </div>
        </aside>

        <section className="review-stage">
          <div className="context-paper" onMouseUp={handleSelection}>
            {displayPassage.sentences.map((sentence, index) => (
              <p key={sentence.id ?? index} className={index === activeCard?.sentenceIndex ? 'active' : activeCard && index < activeCard.sentenceIndex ? 'passed' : ''}>
                <span>{String(index + 1).padStart(2, '0')}</span>
                {renderSentence(sentence.en, index === activeCard?.sentenceIndex ? activeFocus?.phrase : undefined)}
              </p>
            ))}
            {customUnit && <div className="selection-popover" onMouseDown={(event) => event.stopPropagation()} onMouseUp={(event) => event.stopPropagation()}><span>“{customUnit}”</span><button onClick={() => { window.getSelection()?.removeAllRanges(); notify('나만의 표현으로 추가했어요.'); setCustomUnit('') }}>학습 단위 추가</button></div>}
          </div>
          <div className={`focus-card ${revealed ? 'revealed' : ''}`}>
            <div className="focus-label"><span>{activeCard ? `FOCUS ${String(completedCount + 1).padStart(2, '0')}` : 'TODAY COMPLETE'}</span></div>
            <div className="focus-main">
              <div><h2>{activeCard ? activeFocus?.phrase ?? '문장 전체 이해하기' : '오늘 예정된 카드가 없어요.'}</h2>{activeCard && <p className={`focus-meaning ${revealed ? '' : 'is-reserved'}`}>{activeFocus?.meaning ?? activeSentence?.ko}</p>}</div>
            </div>
          </div>
          <div className="rating-area">
            {activeCard && <div className={`rating-options ${revealed ? 'is-rated' : 'is-awaiting-reveal'}`}>
              {revealed ? difficultyOptions.map((option) => (
                <button key={option.key} className={option.tone} onClick={() => rate(option.rating)}>
                  <span className="rating-copy"><strong>{option.label}</strong><small>{scheduleLabel(preview![option.rating], now)}</small></span>
                  <kbd>{option.key}</kbd>
                </button>
              )) : <button className="reveal-wide-button" onClick={() => setRevealed(true)}>뜻 보기</button>}
            </div>}
          </div>
        </section>
      </div>
      {expressionListOpen && <div className="expression-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setExpressionListOpen(false) }}>
        <section className="expression-modal" role="dialog" aria-modal="true" aria-labelledby="expression-list-title">
          <div className="expression-modal-header">
            <div><p className="eyebrow">EXPRESSION LIST</p><h2 id="expression-list-title">전체 표현 목록</h2><p>현재 추천 난이도에 포함된 표현을 수정하거나 삭제할 수 있어요.</p></div>
            <button className="modal-close" onClick={() => setExpressionListOpen(false)} aria-label="닫기"><X size={19} /></button>
          </div>
          <div className="expression-list">
            {expressionItems.length ? expressionItems.map((item, index) => <div className="expression-list-item" key={item.id}>
              <span className="expression-number">{String(index + 1).padStart(2, '0')}</span>
              <div className="expression-fields">
                <input aria-label={`${index + 1}번 표현`} value={item.phrase} onChange={(event) => setExpressionEdits((current) => ({ ...current, [item.id]: { ...current[item.id], phrase: event.target.value } }))} />
                <input aria-label={`${index + 1}번 뜻`} value={item.meaning} onChange={(event) => setExpressionEdits((current) => ({ ...current, [item.id]: { ...current[item.id], meaning: event.target.value } }))} />
                <small>{item.sentence}</small>
              </div>
              <button className="expression-delete" onClick={() => setDeleteConfirmId(item.id)}>삭제</button>
            </div>) : <p className="expression-empty">현재 표시할 표현이 없어요.</p>}
          </div>
          <div className="expression-modal-footer"><span>수정 내용은 이 학습 화면에 바로 반영됩니다.</span><button className="primary-button" onClick={() => setExpressionListOpen(false)}>완료</button></div>
        </section>
      </div>}
      {deleteConfirmId && <div className="delete-confirm-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setDeleteConfirmId(null) }}>
        <section className="delete-confirm-modal" role="dialog" aria-modal="true" aria-labelledby="delete-confirm-title">
          <p className="eyebrow">DELETE EXPRESSION</p>
          <h2 id="delete-confirm-title">표현을 삭제할까요?</h2>
          <p>삭제한 표현은 현재 추천 난이도의 학습 목록에서도 제외됩니다.</p>
          <div className="delete-confirm-actions">
            <button className="secondary-button" onClick={() => setDeleteConfirmId(null)}>취소</button>
            <button className="delete-confirm-button" onClick={() => { const id = deleteConfirmId; setDeletedExpressionIds((current) => [...current, id]); if (activeCard?.id === id) { setActiveCardId(null); setRevealed(false) } setDeleteConfirmId(null); notify('표현을 목록에서 삭제했어요.') }}>삭제</button>
          </div>
        </section>
      </div>}
    </div>
  )
}

function TargetPage() {
  const [tab, setTab] = useState<'order' | 'title' | 'vocab'>('order')
  return (
    <div>
      <PageHeading title="유형 회독" description="같은 내용을 다른 모습으로 인출하며 시험 유형에 과적합되지 않도록 훈련해요." />
      <div className="target-summary">
        <div><p><small>이번 주 유형 회독</small><strong>18<em>세트</em></strong></p></div>
        <div><p><small>정답률</small><strong>84<em>%</em></strong></p><span className="trend up">+6%</span></div>
        <div><p><small>복습 대기</small><strong>7<em>개</em></strong></p><span className="trend">오늘</span></div>
        <div className="target-next"><span>추천 학습</span><strong>무작위 배열 · 2세트</strong><button onClick={() => setTab('order')}>바로 시작</button></div>
      </div>
      <div className="target-tabs" role="tablist">
        <button className={tab === 'order' ? 'active' : ''} onClick={() => setTab('order')}><span><strong>무작위 배열</strong><small>순서 · 삽입</small></span></button>
        <button className={tab === 'title' ? 'active' : ''} onClick={() => setTab('title')}><span><strong>제목 판단</strong><small>주제 · 요지</small></span></button>
        <button className={tab === 'vocab' ? 'active' : ''} onClick={() => setTab('vocab')}><span><strong>어휘 변형</strong><small>유의어 · 반의어 · 꼬인어</small></span></button>
      </div>
      <section className="practice-shell">
        {tab === 'order' && <OrderPractice />}
        {tab === 'title' && <TitlePractice />}
        {tab === 'vocab' && <VocabularyPractice />}
      </section>
    </div>
  )
}

function PracticeHeader({ label, title, step }: { label: string; title: string; step: string }) {
  return <div className="practice-header"><div><span>{label}</span><h2>{title}</h2></div><div className="practice-step"><span>{step}</span><i><em /></i></div></div>
}

function OrderPractice() {
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [result, setResult] = useState<'idle' | 'correct' | 'wrong'>('idle')
  const toggleSentence = (id: string) => {
    setSelectedIds((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id])
    setResult('idle')
  }
  const check = () => {
    const expected = [...orderSentences].sort((left, right) => left.order - right.order).map((item) => item.id)
    setResult(selectedIds.length === expected.length && selectedIds.every((value, index) => value === expected[index]) ? 'correct' : 'wrong')
  }
  return (
    <>
      <PracticeHeader label="ORDER 01" title="글의 흐름에 맞게 문장을 배열하세요." step="1 / 4" />
      <div className="practice-context"><span>주어진 글</span><p>Humanitas needed a new way to maintain meaningful support for its elderly residents.</p></div>
      <div className="order-list">
        {orderSentences.map((item, index) => (
          <button key={item.id} type="button" className={`order-sentence ${selectedIds.includes(item.id) ? 'selected' : ''}`} onClick={() => toggleSentence(item.id)}>
            <span className="order-index">{index + 1}</span><p>{item.text}</p><small>{selectedIds.includes(item.id) ? `${selectedIds.indexOf(item.id) + 1}번` : '선택'}</small>
          </button>
        ))}
      </div>
      <div className="order-answer"><span>배열한 지문</span><div className="order-selected-list">{selectedIds.length ? selectedIds.map((id) => { const sentenceNumber = orderSentences.findIndex((sentence) => sentence.id === id) + 1; return <button key={id} type="button" onClick={() => toggleSentence(id)} aria-label={`${sentenceNumber}번 문장 제거`}><b>{sentenceNumber}</b></button> }) : <small>위 문장을 순서대로 눌러 배열하세요.</small>}</div></div>
      {result !== 'idle' && <div className={`answer-feedback ${result}`}><p><strong>{result === 'correct' ? '정확한 흐름이에요!' : '인과관계를 한 번 더 살펴보세요.'}</strong><small>{result === 'correct' ? '예산 삭감 → 해결책 탐색 → 학생 입주 → 상호 이익 순서예요.' : '예산 삭감으로 문제가 생긴 뒤 해결책을 찾는 흐름입니다.'}</small></p></div>}
      <div className="practice-actions"><button className="primary-button" onClick={check} disabled={selectedIds.length !== orderSentences.length}>순서 확인하기</button></div>
    </>
  )
}

function TitlePractice() {
  const [selected, setSelected] = useState<number[]>([])
  const [submitted, setSubmitted] = useState(false)
  const toggle = (id: number) => { setSelected((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]); setSubmitted(false) }
  const correctIds = titleChoices.filter((item) => item.correct).map((item) => item.id)
  const isPerfect = submitted && selected.length === correctIds.length && correctIds.every((id) => selected.includes(id))
  return (
    <>
      <PracticeHeader label="TITLE 03" title="지문에 어울리는 제목을 모두 고르세요." step="3 / 10" />
      <div className="practice-context compact"><span>핵심 내용</span><p>Elderly residents and university students share a home, solving social and financial needs together.</p></div>
      <div className="title-choice-grid">
        {titleChoices.map((choice) => {
          const active = selected.includes(choice.id)
          const state = submitted ? (choice.correct ? 'correct' : active ? 'wrong' : '') : ''
          return <button key={choice.id} className={`${active ? 'selected' : ''} ${state}`} onClick={() => toggle(choice.id)}><span>{choice.id}</span><p>{choice.text}</p></button>
        })}
      </div>
      {submitted && <div className={`answer-feedback ${isPerfect ? 'correct' : 'wrong'}`}><p><strong>{isPerfect ? '핵심을 정확히 잡았어요.' : '정답과 선택을 비교해 보세요.'}</strong><small>맞는 제목: 1, 3, 5 · 틀렸거나 모른 문장은 다음 세트에서 더 자주 나와요.</small></p></div>}
      <div className="practice-actions"><button className="secondary-button" onClick={() => { setSelected([]); setSubmitted(true) }}>잘 모르겠어요</button><button className="primary-button" onClick={() => setSubmitted(true)} disabled={!selected.length}>선택 확인하기</button></div>
    </>
  )
}

function VocabularyPractice() {
  const options = [
    { id: 1, before: 'supportive', after: 'helpful', wrong: false },
    { id: 2, before: 'available', after: 'unavailable', wrong: true },
    { id: 3, before: 'affordable', after: 'reasonably priced', wrong: false },
  ]
  const [selected, setSelected] = useState<number | null>(null)
  const [submitted, setSubmitted] = useState(false)
  return (
    <>
      <PracticeHeader label="VOCAB 02" title="문맥상 적절하지 않은 어휘 변형을 고르세요." step="2 / 10" />
      <div className="vocab-passage">
        <p>Humanitas needed to seek an <button className={selected === 3 ? 'active' : ''} onClick={() => { setSelected(3); setSubmitted(false) }}>affordable <small>→ reasonably priced</small></button> solution to fill the gap.</p>
        <p>Since the building had numerous empty rooms <button className={selected === 2 ? 'active' : ''} onClick={() => { setSelected(2); setSubmitted(false) }}>available <small>→ unavailable</small></button>, the director offered them to students.</p>
        <p>The program created a <button className={selected === 1 ? 'active' : ''} onClick={() => { setSelected(1); setSubmitted(false) }}>supportive <small>→ helpful</small></button> environment for both generations.</p>
      </div>
      <div className="vocab-options">
        {options.map((option) => <button key={option.id} className={selected === option.id ? 'selected' : ''} onClick={() => { setSelected(option.id); setSubmitted(false) }}><span>{option.id}</span><strong>{option.before}</strong><i>→</i><em>{option.after}</em></button>)}
      </div>
      {submitted && selected && <div className={`answer-feedback ${options.find((option) => option.id === selected)?.wrong ? 'correct' : 'wrong'}`}><p><strong>{options.find((option) => option.id === selected)?.wrong ? '정답이에요. 문맥을 잘 읽었어요.' : '이 변형은 문맥에 자연스러워요.'}</strong><small>방이 비어 있어야 학생에게 제공할 수 있으므로 unavailable은 흐름과 반대예요.</small></p></div>}
      <div className="practice-actions"><button className="secondary-button" onClick={() => { setSelected(2); setSubmitted(true) }}>잘 모르겠어요</button><button className="primary-button" disabled={!selected} onClick={() => setSubmitted(true)}>정답 확인하기</button></div>
    </>
  )
}

function ContentManagerPage({ passages, onSave, onDelete, onReset }: { passages: Passage[]; onSave: (passage: Passage) => void; onDelete: (id: string) => void; onReset: () => void }) {
  const [draft, setDraft] = useState<Passage>(createEmptyPassage)
  const [isNew, setIsNew] = useState(true)
  const [error, setError] = useState('')

  const startNew = () => {
    setDraft(createEmptyPassage())
    setIsNew(true)
    setError('')
  }

  const startEdit = (passage: Passage) => {
    setDraft(structuredClone(passage))
    setIsNew(false)
    setError('')
  }

  const updateSentence = (sentenceIndex: number, field: 'en' | 'ko', value: string) => {
    setDraft((current) => ({
      ...current,
      sentences: current.sentences.map((sentence, index) => index === sentenceIndex ? { ...sentence, [field]: value } : sentence),
    }))
  }

  const updateFocus = (sentenceIndex: number, focusIndex: number, field: 'phrase' | 'meaning', value: string) => {
    setDraft((current) => ({
      ...current,
      sentences: current.sentences.map((sentence, index) => index === sentenceIndex ? {
        ...sentence,
        focus: sentence.focus.map((focus, currentFocusIndex) => currentFocusIndex === focusIndex ? { ...focus, [field]: value } : focus),
      } : sentence),
    }))
  }

  const save = (event: React.FormEvent) => {
    event.preventDefault()
    const sentences = draft.sentences.map((sentence) => ({
      ...sentence,
      en: sentence.en.trim(),
      ko: sentence.ko.trim(),
      focus: sentence.focus.map((focus) => ({ phrase: focus.phrase.trim(), meaning: focus.meaning.trim() })).filter((focus) => focus.phrase || focus.meaning),
    })).filter((sentence) => sentence.en && sentence.ko)
    const saved = { ...draft, collection: draft.collection.trim(), label: draft.label.trim(), title: draft.title.trim(), topic: draft.topic.trim(), sentences }

    if (!saved.collection || !saved.label || !saved.title || !saved.topic || !saved.sentences.length) {
      setError('분류 정보와 제목·주제, 영어·한글 문장을 각각 한 개 이상 입력해 주세요.')
      return
    }

    onSave(saved)
    setDraft(saved)
    setIsNew(false)
    setError('')
  }

  return (
    <div className="content-manager">
      <PageHeading
        title="자료 관리"
        description="지문을 등록하고 공개 상태를 관리하세요. 저장한 자료는 이 브라우저의 학습 화면에 바로 반영됩니다."
        action={<button className="secondary-button" onClick={() => { if (window.confirm('등록한 자료를 지우고 예시 자료로 되돌릴까요?')) { onReset(); startNew() } }}>예시 자료로 되돌리기</button>}
      />
      <div className="manager-layout">
        <aside className="manager-library">
          <div className="manager-library-head"><div><strong>등록 자료</strong><small>{passages.length}개</small></div><button className="primary-button" onClick={startNew}>새 지문</button></div>
          <div className="manager-passage-list">
            {passages.map((passage) => (
              <button key={passage.id} className={!isNew && draft.id === passage.id ? 'active' : ''} onClick={() => startEdit(passage)}>
                <span><small>{passage.source} · {passage.label}</small><strong>{passage.title}</strong><em>{passage.published ? '공개' : '비공개'}</em></span>
              </button>
            ))}
          </div>
        </aside>

        <form className="manager-editor" onSubmit={save}>
          <div className="manager-editor-head"><div><span>{isNew ? '새 지문 등록' : '지문 수정'}</span><h2>{draft.title || '제목을 입력해 주세요.'}</h2></div>{!isNew && <button type="button" className="delete-button" onClick={() => { if (window.confirm('이 지문을 삭제할까요?')) { onDelete(draft.id); startNew() } }}>삭제</button>}</div>
          <div className="manager-form-grid">
            <label>자료 구분<select value={draft.source} onChange={(event) => setDraft((current) => ({ ...current, source: event.target.value as Passage['source'] }))}><option value="교과서">교과서</option><option value="모의고사">모의고사</option></select></label>
            <label>{draft.source === '모의고사' ? '시험 시기 · 문항 번호' : '교과서 · 단원'}<input value={draft.collection} onChange={(event) => setDraft((current) => ({ ...current, collection: event.target.value }))} placeholder={draft.source === '모의고사' ? '예: 2025년 6월 · 31번' : '예: 영어Ⅱ · Lesson 3'} /></label>
            <label>지문 표시<span className="field-hint">예: 지문 04 / 본문 01</span><input value={draft.label} onChange={(event) => setDraft((current) => ({ ...current, label: event.target.value }))} /></label>
            <label>읽기 시간(분)<input type="number" min="1" max="99" value={draft.readMinutes} onChange={(event) => setDraft((current) => ({ ...current, readMinutes: Number(event.target.value) || 1 }))} /></label>
            <label className="form-span-2">지문 제목<input value={draft.title} onChange={(event) => setDraft((current) => ({ ...current, title: event.target.value }))} placeholder="영문 또는 지문 제목" /></label>
            <label className="form-span-2">주제<input value={draft.topic} onChange={(event) => setDraft((current) => ({ ...current, topic: event.target.value }))} placeholder="학습자가 볼 핵심 주제" /></label>
          </div>
          <label className="publish-control"><input type="checkbox" checked={draft.published} onChange={(event) => setDraft((current) => ({ ...current, published: event.target.checked }))} /><span>학습자에게 공개</span><small>비공개 자료는 자료 관리에서만 보입니다.</small></label>

          <div className="sentence-editor-head"><div><h3>문장과 해석</h3><p>영어 문장과 한글 해석을 한 쌍으로 입력하세요.</p></div><button type="button" className="secondary-button" onClick={() => setDraft((current) => ({ ...current, sentences: [...current.sentences, { en: '', ko: '', focus: [] }] }))}>문장 추가</button></div>
          <div className="sentence-editor-list">
            {draft.sentences.map((sentence, sentenceIndex) => (
              <fieldset key={sentenceIndex} className="sentence-editor-item">
                <legend>문장 {String(sentenceIndex + 1).padStart(2, '0')}</legend>
                <button type="button" className="remove-sentence" disabled={draft.sentences.length === 1} onClick={() => setDraft((current) => ({ ...current, sentences: current.sentences.filter((_, index) => index !== sentenceIndex) }))}>문장 삭제</button>
                <label>영어<textarea value={sentence.en} onChange={(event) => updateSentence(sentenceIndex, 'en', event.target.value)} /></label>
                <label>한글 해석<textarea value={sentence.ko} onChange={(event) => updateSentence(sentenceIndex, 'ko', event.target.value)} /></label>
                <div className="focus-units">
                  {sentence.focus.map((focus, focusIndex) => <div key={focusIndex} className="focus-unit"><input value={focus.phrase} onChange={(event) => updateFocus(sentenceIndex, focusIndex, 'phrase', event.target.value)} placeholder="핵심 표현" /><input value={focus.meaning} onChange={(event) => updateFocus(sentenceIndex, focusIndex, 'meaning', event.target.value)} placeholder="뜻" /><button type="button" onClick={() => setDraft((current) => ({ ...current, sentences: current.sentences.map((currentSentence, index) => index === sentenceIndex ? { ...currentSentence, focus: currentSentence.focus.filter((_, index) => index !== focusIndex) } : currentSentence) }))}>삭제</button></div>)}
                  <button type="button" className="add-focus" onClick={() => setDraft((current) => ({ ...current, sentences: current.sentences.map((currentSentence, index) => index === sentenceIndex ? { ...currentSentence, focus: [...currentSentence.focus, { phrase: '', meaning: '' }] } : currentSentence) }))}>핵심 표현 추가</button>
                </div>
              </fieldset>
            ))}
          </div>
          {error && <p className="form-error">{error}</p>}
          <div className="manager-actions"><button type="button" className="secondary-button" onClick={startNew}>새로 작성</button><button type="submit" className="primary-button">{isNew ? '지문 등록하기' : '변경사항 저장하기'}</button></div>
        </form>
      </div>
    </div>
  )
}

function AudioPage({ passages }: { passages: Passage[] }) {
  const tracks = passages.map((passage, index) => ({ ...passage, duration: [154, 128, 176][index] ?? 150 }))
  const [trackIndex, setTrackIndex] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [elapsed, setElapsed] = useState(38)
  const track = tracks[trackIndex] ?? tracks[0]

  useEffect(() => {
    if (!playing) return
    if (!track) return
    const timer = window.setInterval(() => setElapsed((value) => value >= track.duration ? 0 : value + 1), 1000)
    return () => window.clearInterval(timer)
  }, [playing, track?.duration])

  useEffect(() => { setElapsed(0); setPlaying(false) }, [trackIndex])
  const time = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
  if (!track) {
    return <div><PageHeading title="음성 학습" description="교과서와 모의고사를 문장 단위로 듣고, 이동 중에도 흐름을 이어가세요." /><div className="empty-content"><h2>공개된 지문이 아직 없습니다.</h2><p>운영자가 지문을 공개하면 음성 학습에도 바로 반영됩니다.</p></div></div>
  }
  const previous = () => { if (elapsed > 8) setElapsed(Math.max(0, elapsed - 12)); else setTrackIndex((value) => (value - 1 + tracks.length) % tracks.length) }
  const next = () => setTrackIndex((value) => (value + 1) % tracks.length)

  return (
    <div>
      <PageHeading title="음성 학습" description="교과서와 모의고사를 문장 단위로 듣고, 이동 중에도 흐름을 이어가세요." action={<button className="secondary-button">최근 재생</button>} />
      <div className="audio-layout">
        <section className="audio-library">
          <div className="audio-library-head"><div><h2>내 오디오</h2><p>전체 48개 트랙</p></div></div>
          <div className="audio-folders">
            <button className="active"><p><strong>교과서</strong><small>4개 단원 · 22개 트랙</small></p></button>
            <button><p><strong>모의고사</strong><small>3개 시험 · 26개 트랙</small></p></button>
          </div>
          <div className="track-heading"><span>최근 들은 지문</span><button>전체 보기</button></div>
          <div className="track-list">
            {tracks.map((item, index) => (
              <button key={item.id} className={trackIndex === index ? 'active' : ''} onClick={() => setTrackIndex(index)}>
                <span className="track-number">{trackIndex === index && playing ? '재생' : String(index + 1).padStart(2, '0')}</span>
                <p><strong>{item.title}</strong><small>{item.collection}</small></p><em>{time(item.duration)}</em>
              </button>
            ))}
          </div>
        </section>

        <section className="player-card">
          <div className="player-top"><span>NOW PLAYING</span></div>
          <div className="album-art"><span>01</span><p>listen in context</p></div>
          <div className="now-playing"><small>{track.collection}</small><h2>{track.title}</h2><p>{track.topic}</p></div>
          <div className="sentence-caption"><span>{String(Math.min(track.sentences.length, Math.floor((elapsed / track.duration) * track.sentences.length) + 1)).padStart(2, '0')}</span><p>{track.sentences[Math.min(track.sentences.length - 1, Math.floor((elapsed / track.duration) * track.sentences.length))].en}</p></div>
          <div className="audio-progress"><input type="range" min="0" max={track.duration} value={elapsed} onChange={(event) => setElapsed(Number(event.target.value))} aria-label="재생 위치" style={{ '--audio-progress': `${(elapsed / track.duration) * 100}%` } as React.CSSProperties} /><div><span>{time(elapsed)}</span><span>-{time(track.duration - elapsed)}</span></div></div>
          <div className="player-controls"><button onClick={previous} aria-label="이전 문장"><ChevronLeft size={23} /><small>문장</small></button><button onClick={() => setElapsed(Math.max(0, elapsed - 10))} className="skip" aria-label="10초 뒤로">10</button><button className="play-button" onClick={() => setPlaying((value) => !value)} aria-label={playing ? '일시 정지' : '재생'}>{playing ? <Pause size={25} fill="currentColor" /> : <Play size={25} fill="currentColor" />}</button><button onClick={() => setElapsed(Math.min(track.duration, elapsed + 10))} className="skip" aria-label="10초 앞으로">10</button><button onClick={next} aria-label="다음 문장"><ChevronRight size={23} /><small>문장</small></button></div>
          <div className="player-footer"><button>1.0×</button><button>문장 목록</button></div>
        </section>
      </div>
    </div>
  )
}

function LevelTest({ onChoose, onClose }: { onChoose: (level: string) => void; onClose: () => void }) {
  return (
    <div className="modal-backdrop" role="presentation">
      <section className="level-modal" role="dialog" aria-modal="true" aria-labelledby="level-title">
        <button className="modal-close" onClick={onClose} aria-label="닫기"><X size={19} /></button>
        <p className="eyebrow">QUICK CHECK</p><h2 id="level-title">내게 맞는 표현부터 골라볼게요.</h2><p>단계를 낮출수록 상위 단계 표현은 유지하고, 기초 표현만 더해 보여드려요. 다시 진단해도 공통 표현의 학습 기록은 그대로 남습니다.</p>
        <div className="level-options">
          {[['최상', '낯선 어휘가 거의 없어요'], ['상', '고난도 어휘만 골라 보고 싶어요'], ['중', '모의고사 핵심 어휘가 가끔 헷갈려요'], ['하', '기초 표현부터 차근차근 보고 싶어요']].map(([name, copy]) => <button key={name} onClick={() => onChoose(name)}><span>{name}</span><p>{copy}</p></button>)}
        </div>
        <small>선택은 언제든 다시 바꿀 수 있어요.</small>
      </section>
    </div>
  )
}

function App() {
  return <AuthGate><LearningApp /></AuthGate>
}

export default App
