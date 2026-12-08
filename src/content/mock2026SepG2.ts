import type { Passage } from '../types'

/**
 * 2026년 9월 2일 시행 고2 전국연합학력평가(인천광역시교육청) 영어 영역 정제 지문
 * 범위: 18, 20, 21, 22, 23, 24, 26, 27, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41~42번
 * - 어법(29), 어휘(30, 42), 빈칸(31~34), 무관한 문장(35), 순서(36~37), 문장 삽입(38~39)은
 *   공식 정답·해설지를 기준으로 온전한 원래 문장으로 복원했습니다.
 */
export const mock2026SepG2Passages: Passage[] = [
  {
    id: 'mock-2026-09-18',
    source: '모의고사',
    collection: '2026년 9월 · 18번',
    label: '지문 01',
    title: 'School Promotional Brochure Printing Inquiry',
    topic: '학교 홍보 소책자 인쇄 비용 문의',
    readMinutes: 3,
    published: true,
    sentences: [
      {
        en: 'To whom it may concern,',
        ko: '관계자분께,',
        focus: [],
      },
      {
        en: 'I am a teacher at Pendington High School, and we are currently preparing a new school promotional brochure.',
        ko: '저는 Pendington 고등학교의 교사이며, 현재 저희는 새로운 학교 홍보 소책자를 준비하고 있습니다.',
        focus: [{ phrase: 'promotional brochure', meaning: '홍보 소책자', grade: 3, isKeyword: true }],
      },
      {
        en: 'As we wish to update the overall design of our brochure, we are considering working with a new printing company.',
        ko: '저희가 소책자의 전반적인 디자인을 업데이트할 것을 원해서, 새로운 인쇄 업체와 함께 일하는 것을 고려 중입니다.',
        focus: [{ phrase: 'overall', meaning: '전반적인', grade: 4 }],
      },
      {
        en: 'While reviewing several options, we felt that your design style and printing formats seemed to suit our needs well.',
        ko: '여러 선택지를 검토하던 중, 귀사의 디자인 스타일과 인쇄 형식이 저희의 요구사항에 잘 맞아 보인다고 느꼈습니다.',
        focus: [{ phrase: 'suit our needs', meaning: '우리의 요구사항에 맞다', grade: 4 }],
      },
      {
        en: 'We intend to make a four-paged brochure and print 500 copies in full color.',
        ko: '저희는 네 쪽의 소책자를 만들어 컬러로 500부 인쇄하려고 합니다.',
        focus: [{ phrase: 'intend to', meaning: '~할 의도이다, ~하려고 하다', grade: 5 }],
      },
      {
        en: 'Before proceeding, we would like to ask you how much it would cost.',
        ko: '일을 진행하기에 앞서, 인쇄 비용이 얼마나 들지 문의드리고 싶습니다.',
        focus: [{ phrase: 'proceeding', meaning: '진행하다 (proceed)', grade: 2 }],
      },
      {
        en: 'This will greatly help us in setting our budget and schedule more effectively.',
        ko: '이는 저희가 예산과 일정을 더 효과적으로 정하는 데 크게 도움이 될 것입니다.',
        focus: [{ phrase: 'budget', meaning: '예산', grade: 4, isKeyword: true }],
      },
      {
        en: 'Thank you very much for your time and assistance.',
        ko: '시간 내어 도움 주셔서 대단히 감사합니다.',
        focus: [{ phrase: 'assistance', meaning: '도움, 지원', grade: 4 }],
      },
      {
        en: 'I look forward to your response.',
        ko: '귀하의 답변을 기다리겠습니다.',
        focus: [{ phrase: 'look forward to', meaning: '~을 고대하다, 기다리다', grade: 5 }],
      },
      {
        en: 'Sincerely, Sarah Clayton',
        ko: 'Sarah Clayton 드림',
        focus: [],
      },
    ],
  },
  {
    id: 'mock-2026-09-20',
    source: '모의고사',
    collection: '2026년 9월 · 20번',
    label: '지문 02',
    title: 'Seeking Critical Feedback on Writing',
    topic: '글에 대한 피드백은 비판적 통찰을 줄 수 있는 사람에게 받아야 한다',
    readMinutes: 4,
    published: true,
    sentences: [
      {
        en: "Only when you're happy that you've done the best you can for your story should you show it to someone else.",
        ko: '여러분은 자신의 이야기에 대해 스스로 할 수 있는 최선을 다해서 만족할 때만 그것을 다른 사람에게 보여 주어야 한다.',
        focus: [],
      },
      {
        en: "You may well want to show it to your nearest and dearest, and that's fine, but in most cases you shouldn't look to their reading for any great benefit to your work.",
        ko: '여러분이 가장 가깝고 소중한 사람들에게 그것을 보여 주고 싶은 것이 당연하고, 그것은 괜찮지만, 대부분의 경우 여러분은 작품에 있어 어떤 큰 이득을 얻고자 그들의 견해에 기대서는 안된다.',
        focus: [
          { phrase: 'may well', meaning: '~하는 것이 당연하다', grade: 1 },
          { phrase: 'look to', meaning: '~에 기대다, 의존하다', grade: 2 },
        ],
      },
      {
        en: 'The most valuable feedback is likely to come from other sources: you should choose readers for their critical insight, not their closeness to you.',
        ko: '가장 가치 있는 피드백은 다른 곳에서 나올 가능성이 있다. 즉, 여러분은 그들의 여러분과의 친밀함이 아니라 그들의 비판적 통찰력을 보고 독자를 선택해야 한다.',
        focus: [
          { phrase: 'critical insight', meaning: '비판적 통찰력', grade: 3, isKeyword: true },
          { phrase: 'closeness', meaning: '친밀함', grade: 5, isKeyword: true },
        ],
      },
      {
        en: "Fellow writers are ideal, but don't imagine that any writer will do.",
        ko: '동료 작가들이 이상적이긴 하지만, 어느 작가나 도움이 될 것이라고 생각하지 마라.',
        focus: [{ phrase: 'will do', meaning: '충분하다, 괜찮다, 도움이 되다', grade: 2 }],
      },
      {
        en: "If you are part of a writers' circle or class, you'll know whose writing you admire, and if you've had feedback in the past you'll know whose opinions have been helpful — and whose have not.",
        ko: '만약 여러분이 작가 모임이나 수업의 일원이라면, 여러분이 누구의 글을 동경하는지 알 것이며, 그리고 과거에 피드백을 받아본 적이 있다면 누구의 의견이 도움이 되었고 누구의 의견이 그렇지 않았는지 알 것이다.',
        focus: [{ phrase: 'admire', meaning: '동경하다, 감탄하다', grade: 5 }],
      },
    ],
  },
  {
    id: 'mock-2026-09-21',
    source: '모의고사',
    collection: '2026년 9월 · 21번',
    label: '지문 03',
    title: 'Meetings in Flexible-Time Cultures',
    topic: '유연한 시간 문화에서 상록수처럼 변화에 적응하며 성장하는 회의',
    readMinutes: 5,
    published: true,
    sentences: [
      {
        en: 'A meeting in a flexible-time culture like those found in South America, parts of Europe, Africa, and the Middle East is more like an evergreen tree.',
        ko: '남미, 유럽의 일부 지역, 아프리카, 그리고 중동에서 발견되는 것들과 같은 유연한 시간 문화에서의 회의는 상록수와 더 비슷하다.',
        focus: [{ phrase: 'flexible-time culture', meaning: '유연한 시간 문화', grade: 3, isKeyword: true }],
      },
      {
        en: 'An agenda with a meeting start time and a topic will probably be circulated before the meeting.',
        ko: '회의 시작 시간과 주제가 있는 하나의 의제가 아마도 회의 전에 배부될 것이다.',
        focus: [
          { phrase: 'agenda', meaning: '의제, 안건', grade: 3, isKeyword: true },
          { phrase: 'circulated', meaning: '배부되다, 순환되다 (circulate)', grade: 2 },
        ],
      },
      {
        en: 'This will serve as the trunk of the tree.',
        ko: '이것은 나무의 줄기 역할을 하게 된다.',
        focus: [{ phrase: 'serve as', meaning: '~의 역할을 하다', grade: 4 }],
      },
      {
        en: "But there's no expectation that the meeting will progress in a linear manner.",
        ko: '하지만 회의가 선형적인 방식으로 진행될 것이라고 예상할 수 없다.',
        focus: [{ phrase: 'in a linear manner', meaning: '선형적인 방식으로', grade: 2, isKeyword: true }],
      },
      {
        en: 'What seemed like a priority last week when the agenda was crafted is not necessarily the priority right now — so discussion may branch off in a new direction.',
        ko: '의제가 작성되었던 지난주에 우선순위처럼 보였던 것이 지금 당장 반드시 우선순위는 아니다. 그래서 논의는 새로운 방향으로 가지를 뻗어 나갈 수 있다.',
        focus: [
          { phrase: 'priority', meaning: '우선순위', grade: 3, isKeyword: true },
          { phrase: 'branch off', meaning: '가지를 뻗어 나가다, 갈라지다', grade: 1 },
        ],
      },
      {
        en: 'Other branches may sprout as some members have urgent phone calls that take them in and out of the meeting.',
        ko: '일부 구성원이 회의를 들락날락하게 만드는 긴급한 전화를 받음에 따라 또 다른 가지들이 싹틀 수도 있다.',
        focus: [{ phrase: 'sprout', meaning: '싹트다, 생겨나다', grade: 1 }],
      },
      {
        en: 'Or sub-groups may form within the room to discuss timely subjects linked in some way to the main meeting trunk.',
        ko: '또는 회의실 내에서 소그룹이 형성되어 주요한 회의 줄기와 어떤 방식으로든 연결된 시의적절한 주제를 논의할 수도 있다.',
        focus: [
          { phrase: 'timely', meaning: '시의적절한', grade: 2, teacher: true },
        ],
        teacherFocus: [
          { phrase: 'sub-groups', meaning: '소그룹', grade: 4, teacher: true },
        ],
      },
      {
        en: 'In flexible-time cultures, it seems clear that the most productive meetings grow in unpredictable ways, and the effective manager is flexible and professional enough to capitalize on priorities and changing needs as they arise.',
        ko: '유연한 시간 문화에서, 가장 생산적인 회의는 예측 불가능한 방식으로 성장하며, 유능한 관리자는 우선순위와 변화하는 요구 사항이 발생할 때 이를 활용할 수 있을 만큼 충분히 유연하고 전문적이라는 것이 명확해 보인다.',
        focus: [
          { phrase: 'unpredictable', meaning: '예측 불가능한', grade: 3, isKeyword: true },
          { phrase: 'capitalize on', meaning: '~을 활용하다', grade: 1, teacher: true },
        ],
        teacherFocus: [
          { phrase: 'priorities', meaning: '우선순위', grade: 4, teacher: true },
          { phrase: 'changing', meaning: '변화하는', grade: 4, teacher: true },
          { phrase: 'needs', meaning: '요구, 필요', grade: 4, teacher: true },
        ],
      },
      {
        en: 'Interruptions, agenda changes, and frequent shifts in direction are seen as natural and necessary.',
        ko: '방해, 의제 변경과 빈번한 방향 전환은 자연스럽고 필수적인 것으로 간주된다.',
        focus: [
          { phrase: 'Interruptions', meaning: '방해, 중단', grade: 3, teacher: true },
        ],
        teacherFocus: [
          { phrase: 'agenda', meaning: '의제, 안건', grade: 4, teacher: true },
          { phrase: 'changes', meaning: '변화, 변경', grade: 4, teacher: true },
          { phrase: 'frequent', meaning: '빈번한', grade: 4, teacher: true },
          { phrase: 'shifts', meaning: '전환, 변화', grade: 4, teacher: true },
          { phrase: 'direction', meaning: '방향', grade: 4, teacher: true },
        ],
      },
    ],
  },
  {
    id: 'mock-2026-09-22',
    source: '모의고사',
    collection: '2026년 9월 · 22번',
    label: '지문 04',
    title: 'Focus on Eating Without Digital Multitasking',
    topic: '식사 중 온라인 활동을 삼가고 음식 섭취에 집중해야 한다',
    readMinutes: 4,
    published: true,
    sentences: [
      {
        en: "When we are 'always on' we are constantly ingesting content — reading alerts and texts, liking, checking emails, downloading, uploading, upgrading, updating, deleting, submitting responses, and posting.",
        ko: "우리가 '항상 접속되어' 있을 때 우리는 알림과 문자 읽기, '좋아요' 누르기, 이메일 확인하기, 다운로드하기, 업로드하기, 업그레이드하기, 업데이트하기, 삭제하기, 답변 제출하기, 그리고 게시물 올리기와 같이 끊임없이 콘텐츠를 섭취한다.",
        focus: [
          { phrase: 'ingesting', meaning: '섭취하다 (ingest)', grade: 1 },
        ],
        teacherFocus: [
          { phrase: 'always on', meaning: '항상 접속되어 있는', grade: 4, teacher: true },
          { phrase: 'content', meaning: '콘텐츠, 내용물', grade: 4, teacher: true },
          { phrase: 'alerts', meaning: '알림', grade: 4, teacher: true },
          { phrase: 'liking', meaning: '좋아요를 누르는 것', grade: 4, teacher: true },
          { phrase: 'submitting', meaning: '제출하는 (submit)', grade: 4, teacher: true },
          { phrase: 'responses', meaning: '답변, 반응', grade: 4, teacher: true },
          { phrase: 'posting', meaning: '게시물을 올리는 것', grade: 4, teacher: true },
        ],
      },
      {
        en: 'If we do it while we are eating, our multi-tasking is overloading us.',
        ko: '만약 우리가 음식을 먹는 동안 그것을 한다면, 우리의 멀티태스킹은 우리에게 과부하를 주고 있다.',
        focus: [
          { phrase: 'overloading', meaning: '과부하를 주는', grade: 3, isKeyword: true, teacher: true },
        ],
        teacherFocus: [],
      },
      {
        en: 'As our will attempts to digest the virtual content its forces are diverted from the physical content, our food.',
        ko: '우리의 의지가 가상 콘텐츠를 소화하려고 시도함에 따라, 그것의 힘은 물리적 내용물인 우리의 음식으로부터 분산된다.',
        focus: [
          { phrase: 'digest', meaning: '소화하다', grade: 3, isKeyword: true, teacher: true },
          { phrase: 'diverted', meaning: '분산되다, 다른 곳으로 돌려지다 (divert)', grade: 2, isKeyword: true },
        ],
        teacherFocus: [
          { phrase: 'virtual', meaning: '가상의', grade: 4, teacher: true },
          { phrase: 'content', meaning: '콘텐츠, 내용물', grade: 4, teacher: true },
          { phrase: 'physical', meaning: '물리적인, 신체의', grade: 4, teacher: true },
        ],
      },
      {
        en: "It's easy to eat a sandwich in a minute while talking on the phone.",
        ko: '전화 통화를 하는 동안 1분 내로 샌드위치를 먹는 것은 쉬운 일이다.',
        focus: [],
      },
      {
        en: 'Some people are skilled at doing both at the same time.',
        ko: '어떤 사람들은 동시에 두 가지를 하는 데 능숙하다.',
        focus: [
          { phrase: 'are skilled at', meaning: '~에 능숙하다', grade: 4, teacher: true },
        ],
        teacherFocus: [],
      },
      {
        en: 'Others write a half-hearted, shorthand text while they hurriedly eat their sandwich at the same time.',
        ko: '다른 사람들은 샌드위치를 급하게 먹는 동시에 성의 없고 짧게 줄인 문자를 쓴다.',
        focus: [
          { phrase: 'half-hearted', meaning: '성의 없는', grade: 2, teacher: true },
          { phrase: 'shorthand', meaning: '짧게 줄인, 속기의', grade: 1 },
        ],
        teacherFocus: [
          { phrase: 'hurriedly', meaning: '서둘러', grade: 4, teacher: true },
        ],
      },
      {
        en: 'The result can be a misunderstood text with the need for further clarifying texts and the beginnings of nervous indigestion.',
        ko: '그 결과는 더욱 명백히 설명하는 문자가 필요한 오해 섞인 메시지와 신경성 소화 불량의 시작일 수 있다.',
        focus: [
          { phrase: 'clarifying', meaning: '명확히 설명하는 (clarify)', grade: 2 },
          { phrase: 'indigestion', meaning: '소화불량', grade: 2, teacher: true },
        ],
        teacherFocus: [
          { phrase: 'misunderstood', meaning: '오해를 산', grade: 4, teacher: true },
          { phrase: 'further', meaning: '더 나아가, 더욱', grade: 4, teacher: true },
        ],
      },
      {
        en: 'Eat your sandwich. Taste it. Let it go down. Then text.',
        ko: '샌드위치를 먹어라. 맛을 느껴라. 그것을 내려가게 하라. 그러고 나서 문자를 보내라.',
        focus: [],
        teacherFocus: [
          { phrase: 'Let it go down', meaning: '그것을 삼켜라', grade: 4, teacher: true },
          { phrase: 'text', meaning: '문자를 보내다', grade: 4, teacher: true },
        ],
      },
    ],
  },
  {
    id: 'mock-2026-09-23',
    source: '모의고사',
    collection: '2026년 9월 · 23번',
    label: '지문 05',
    title: 'Roles of Tension in Musical Progression',
    topic: '음악의 전개 과정에서 긴장감이 하는 역할',
    readMinutes: 5,
    published: true,
    sentences: [
      {
        en: 'Music can bring us into a very comfortable rhythm, and it can be satisfying in and of itself.',
        ko: '음악은 우리를 매우 편안한 리듬 속으로 이끌 수 있으며, 그 자체로 만족감을 줄 수 있다.',
        focus: [
          { phrase: 'in and of itself', meaning: '그 자체로', grade: 1, teacher: true },
        ],
        teacherFocus: [
          { phrase: 'bring us into', meaning: '우리를 ~로 이끌다', grade: 4, teacher: true },
          { phrase: 'satisfying', meaning: '만족스러운', grade: 4, teacher: true },
        ],
      },
      {
        en: 'Most of the time, however, we want something more to happen.',
        ko: '하지만 대부분의 경우, 우리는 그 이상의 무언가가 일어나기를 원한다.',
        focus: [],
      },
      {
        en: 'There needs to be a process that creates tension and drives the movement towards something in particular.',
        ko: '긴장감을 조성하고 특정한 무언가를 향해 악장을 몰아가는 과정이 필요하다.',
        focus: [
          { phrase: 'tension', meaning: '긴장감', grade: 4, isKeyword: true },
          { phrase: 'movement', meaning: '악장, 움직임', grade: 2 },
        ],
        teacherFocus: [
          { phrase: 'process', meaning: '과정', grade: 4, teacher: true },
          { phrase: 'drives', meaning: '몰아가다', grade: 4, teacher: true },
          { phrase: 'in particular', meaning: '특정한, 특히', grade: 4, teacher: true },
        ],
      },
      {
        en: 'The excitement that arises in this process creates satisfaction and pleasure.',
        ko: '이 과정에서 발생하는 흥분은 만족감과 즐거움을 만들어 낸다.',
        focus: [
          { phrase: 'arises', meaning: '발생하다', grade: 3, teacher: true },
        ],
        teacherFocus: [
          { phrase: 'satisfaction', meaning: '만족', grade: 4, teacher: true },
          { phrase: 'pleasure', meaning: '즐거움', grade: 4, teacher: true },
        ],
      },
      {
        en: 'This is seen in the measureless prelude as well.',
        ko: '이것은 마디가 없는 전주곡에도 보인다.',
        focus: [
          { phrase: 'measureless', meaning: '마디가 없는', grade: 1, teacher: true },
          { phrase: 'prelude', meaning: '전주곡', grade: 2, teacher: true },
        ],
        teacherFocus: [
          { phrase: 'as well', meaning: '또한', grade: 4, teacher: true },
        ],
      },
      {
        en: 'But there the tension might be caused by the ambiguity of the rhythm.',
        ko: '하지만 그곳에서 긴장감은 리듬의 모호함에 의해 발생할 수 있다.',
        focus: [
          { phrase: 'ambiguity', meaning: '모호함', grade: 1, isKeyword: true, teacher: true },
        ],
        teacherFocus: [],
      },
      {
        en: 'Therefore, the fluid movement in the prelude usually creates a tension that can be released in the subsequent movement with a set rhythm.',
        ko: '따라서 전주곡에서의 유동적인 움직임은 보통 정해진 리듬이 있는 후속 악장에서 해소될 수 있는 긴장감을 형성한다.',
        focus: [
          { phrase: 'fluid', meaning: '유동적인', grade: 2, teacher: true },
          { phrase: 'subsequent', meaning: '후속의, 그다음의', grade: 1 },
        ],
        teacherFocus: [
          { phrase: 'released', meaning: '해소되다', grade: 4, teacher: true },
          { phrase: 'movement', meaning: '악장, 움직임', grade: 4, teacher: true },
          { phrase: 'set', meaning: '정해진, 고정된', grade: 4, teacher: true },
          { phrase: 'rhythm', meaning: '리듬', grade: 4, teacher: true },
        ],
      },
      {
        en: 'This, in turn, creates new and other types of tensions, where the rhythm is unambiguous and predictable, but where unexpected chords and modulations create drama and an experience of development in the piece.',
        ko: '이것은 다음에는 새롭고 다른 종류의 긴장감을 만들어 내는데, 그곳에서는 리듬이 모호하지 않고 예측 가능하지만, 예상치 못한 화음과 전조가 드라마를 형성하고 곡의 전개라는 경험을 만들어 낸다.',
        focus: [
          { phrase: 'in turn', meaning: '그 결과, 이어서', grade: 3, teacher: true },
          { phrase: 'unambiguous', meaning: '명확한', grade: 1, teacher: true },
          { phrase: 'modulations', meaning: '전조', grade: 1, teacher: true },
        ],
        teacherFocus: [
          { phrase: 'predictable', meaning: '예측 가능한', grade: 4, teacher: true },
          { phrase: 'unexpected', meaning: '예상치 못한', grade: 4, teacher: true },
          { phrase: 'chords', meaning: '화음 (chord)', grade: 4, teacher: true },
          { phrase: 'development', meaning: '전개', grade: 4, teacher: true },
        ],
      },
    ],
  },
  {
    id: 'mock-2026-09-24',
    source: '모의고사',
    collection: '2026년 9월 · 24번',
    label: '지문 06',
    title: 'Raising Media Awareness: Attention Literacy',
    topic: '의도된 조작을 알아차리는 주의력 문해력과 미디어 인식 교육',
    readMinutes: 5,
    published: true,
    sentences: [
      {
        en: 'Progressive educators and librarians are developing curricula to teach what we might call attention literacy.',
        ko: '진보적인 교육자들과 사서들은 우리가 주의력 문해력이라 부를 만한 것을 가르치기 위한 교육과정을 개발하고 있다.',
        focus: [
          { phrase: 'Progressive', meaning: '진보적인', grade: 2, teacher: true },
          { phrase: 'attention literacy', meaning: '주의력 문해력', grade: 3, isKeyword: true, teacher: true },
        ],
        teacherFocus: [
          { phrase: 'educators', meaning: '교육자', grade: 4, teacher: true },
          { phrase: 'librarians', meaning: '사서', grade: 4, teacher: true },
          { phrase: 'curricula', meaning: '교육과정', grade: 4, teacher: true },
        ],
      },
      {
        en: 'This means helping students recognize, for example, how the architecture of a social media feed or a news site is deliberately designed to distract or provoke them.',
        ko: '예를 들어, 이것은 소셜 미디어 피드나 뉴스 사이트의 구조가 학생들을 산만하게 하거나 자극하도록 어떻게 의도적으로 설계되었는지 그들이 인식하도록 돕는 것을 의미한다.',
        focus: [
          { phrase: 'deliberately', meaning: '의도적으로', grade: 2, isKeyword: true, teacher: true },
          { phrase: 'provoke', meaning: '자극하다', grade: 1, teacher: true },
        ],
        teacherFocus: [
          { phrase: 'recognize', meaning: '인식하다', grade: 4, teacher: true },
          { phrase: 'architecture', meaning: '구조', grade: 4, teacher: true },
          { phrase: 'distract', meaning: '산만하게 하다', grade: 4, teacher: true },
        ],
      },
      {
        en: "Classes in media literacy traditionally cover how to evaluate the credibility of sources — now they also include recognizing clickbait, understanding the role of algorithms in what content is served up, and observing one's own patterns of distraction.",
        ko: '미디어 문해력 수업은 전통적으로 어떻게 정보원의 신뢰성을 평가하는지 다루었지만, 이제는 클릭베이트(특정 링크를 클릭하도록 유도하는 수법)를 인식하고, 어떤 콘텐츠가 제공되는 것에 있어 알고리즘의 역할을 이해하며, 자신만의 주의산만 패턴을 관찰하는 것도 포함한다.',
        focus: [
          { phrase: 'credibility', meaning: '신뢰성', grade: 2 },
          { phrase: 'distraction', meaning: '산만함', grade: 3, isKeyword: true, teacher: true },
        ],
        teacherFocus: [
          { phrase: 'media literacy', meaning: '미디어 문해력', grade: 4, teacher: true },
          { phrase: 'evaluate', meaning: '평가하다', grade: 4, teacher: true },
          { phrase: 'sources', meaning: '정보원, 출처', grade: 4, teacher: true },
          { phrase: 'clickbait', meaning: '클릭을 유도하는 낚시성 콘텐츠', grade: 4, teacher: true },
          { phrase: 'algorithms', meaning: '알고리즘', grade: 4, teacher: true },
        ],
      },
      {
        en: 'A student might be tasked with tracking how many times they switch tasks or check their phone in an hour of homework, to raise self-awareness about fragmentation.',
        ko: '학생은 프래그멘테이션(정보를 의도적으로 흩어놓거나 단계를 복잡하게 쪼개는 수법)에 대한 자기 인식을 높이기 위해, 숙제하는 한 시간에 얼마나 여러 번 작업을 전환하거나 전화기를 확인하는지 추적하는 과제를 받을 수도 있다.',
        focus: [
          { phrase: 'be tasked with', meaning: '~의 과제를 맡다', grade: 2 },
          { phrase: 'fragmentation', meaning: '파편화', grade: 2, isKeyword: true, teacher: true },
        ],
        teacherFocus: [
          { phrase: 'switch', meaning: '전환하다', grade: 4, teacher: true },
          { phrase: 'tasks', meaning: '작업, 과제', grade: 4, teacher: true },
          { phrase: 'raise', meaning: '높이다', grade: 4, teacher: true },
          { phrase: 'self-awareness', meaning: '자기 인식', grade: 4, teacher: true },
        ],
      },
      {
        en: 'Another lesson might involve unpacking the design of popular apps:',
        ko: '또 다른 수업은 인기 앱들의 설계를 분석하는 것을 포함할 수 있다.',
        focus: [
          { phrase: 'unpacking', meaning: '분석하는 것', grade: 1, teacher: true },
        ],
        teacherFocus: [],
      },
      {
        en: 'Why does an app use infinite scrolling instead of pages?',
        ko: '왜 앱은 페이지 대신 무한 스크롤을 사용할까?',
        focus: [
          { phrase: 'infinite', meaning: '무한한', grade: 3 },
        ],
        teacherFocus: [
          { phrase: 'infinite scrolling', meaning: '무한 스크롤', grade: 4, teacher: true },
        ],
      },
      {
        en: 'Why do notifications appear with specific colors and sounds?',
        ko: '왜 알림은 특정한 색상과 소리로 나타날까?',
        focus: [
          { phrase: 'notifications', meaning: '알림', grade: 5, teacher: true },
        ],
        teacherFocus: [],
      },
      {
        en: 'By treating these as deliberate design choices (often rooted in psychology and profit motives), young people become more critical users rather than passive consumers.',
        ko: '이러한 것들을 (흔히 심리학과 이윤 동기에 뿌리를 둔) 의도적인 디자인 선택으로 취급함으로써, 젊은이들은 수동적인 소비자가 아니라 더 비판적인 사용자가 된다.',
        focus: [
          { phrase: 'rooted in', meaning: '~에 뿌리를 둔', grade: 3, teacher: true },
          { phrase: 'passive', meaning: '수동적인', grade: 4, isKeyword: true },
        ],
        teacherFocus: [
          { phrase: 'deliberate', meaning: '의도적인', grade: 4, teacher: true },
          { phrase: 'design', meaning: '설계', grade: 4, teacher: true },
          { phrase: 'choices', meaning: '선택', grade: 4, teacher: true },
          { phrase: 'profit', meaning: '이윤, 이익', grade: 4, teacher: true },
          { phrase: 'motives', meaning: '동기 (motive)', grade: 4, teacher: true },
          { phrase: 'consumers', meaning: '소비자', grade: 4, teacher: true },
        ],
      },
    ],
  },
  {
    id: 'mock-2026-09-26',
    source: '모의고사',
    collection: '2026년 9월 · 26번',
    label: '지문 07',
    title: 'Frederick Law Olmsted',
    topic: '미국 조경 건축의 아버지 Frederick Law Olmsted의 생애',
    readMinutes: 4,
    published: true,
    sentences: [
      {
        en: 'Frederick Law Olmsted, known as the father of American landscape architecture, was born in 1822.',
        ko: '미국 조경 건축의 아버지로 알려진 Frederick Law Olmsted는 1822년에 태어났다.',
        focus: [
          { phrase: 'landscape architecture', meaning: '조경 건축', grade: 3, isKeyword: true },
        ],
        teacherFocus: [
          { phrase: 'known as', meaning: '~로 알려진', grade: 4, teacher: true },
        ],
      },
      {
        en: 'When Olmsted was young, he often went on trips to the countryside with his father, who loved scenery.',
        ko: 'Olmsted가 어렸을 때, 그는 경치를 사랑했던 그의 아버지와 자주 시골로 여행을 다녔다.',
        focus: [{ phrase: 'scenery', meaning: '경치, 풍경', grade: 5 }],
      },
      {
        en: 'At age 14, he was preparing himself to study at Yale College, but he could not enter due to a severe sumac poisoning that damaged his eyesight.',
        ko: '14세에 그는 Yale College에서 공부하기 위해 준비하고 있었지만, 그의 시력에 손상을 준 심각한 옻나무 중독 때문에 입학할 수 없었다.',
        focus: [
          { phrase: 'severe', meaning: '심각한', grade: 4 },
          { phrase: 'sumac poisoning', meaning: '옻나무 중독', grade: 1 },
        ],
        teacherFocus: [
          { phrase: 'poisoning', meaning: '중독', grade: 4, teacher: true },
          { phrase: 'eyesight', meaning: '시력', grade: 4, teacher: true },
        ],
      },
      {
        en: 'Instead of attending a college, he gained experience working as a clerk, a sailor, and a farmer.',
        ko: '대학에 다니는 대신에, 그는 점원, 선원, 그리고 농부로 일하며 경험을 쌓았다.',
        focus: [
          { phrase: 'clerk', meaning: '점원, 사무원', grade: 5 },
        ],
        teacherFocus: [
          { phrase: 'Instead of', meaning: '~하는 대신에', grade: 4, teacher: true },
        ],
      },
      {
        en: 'In 1858, he worked with Calvert Vaux and won the design competition for New York City\'s Central Park with the "Greensward Plan."',
        ko: "1858년에 그는 Calvert Vaux와 함께 일하며, 'Greensward Plan'으로 뉴욕시의 Central Park 설계 공모전에서 당선되었다.",
        focus: [{ phrase: 'design competition', meaning: '설계 공모전', grade: 5, isKeyword: true }],
      },
      {
        en: 'During the Civil War, Olmsted served as General Secretary of the United States Sanitary Commission.',
        ko: 'Civil War 기간 동안, Olmsted는 미국 Sanitary Commission의 General Secretary로 일했다.',
        focus: [
          { phrase: 'served as', meaning: '~로 근무하다, 일하다', grade: 4 },
        ],
        teacherFocus: [
          { phrase: 'Civil War', meaning: '남북 전쟁', grade: 4, teacher: true },
        ],
      },
      {
        en: 'Although he passed away in 1903, his sons and successors continued his design philosophy.',
        ko: '비록 그는 1903년에 사망했지만, 그의 아들들과 후계자들이 그의 디자인 철학을 계승했다.',
        focus: [
          { phrase: 'successors', meaning: '후계자들', grade: 2, teacher: true },
        ],
        teacherFocus: [
          { phrase: 'passed away', meaning: '사망했다', grade: 4, teacher: true },
        ],
      },
      {
        en: 'In 1979, the National Park Service designated his home and office in Brookline, Massachusetts, as a National Historic Site to honor his legacy.',
        ko: '1979년, National Park Service는 그의 유산을 기리기 위해 Massachusetts주 Brookline에 있는 그의 집과 사무실을 National Historic Site로 지정했다.',
        focus: [
          { phrase: 'designated', meaning: '지정했다', grade: 2, teacher: true },
          { phrase: 'legacy', meaning: '유산', grade: 2, isKeyword: true, teacher: true },
        ],
        teacherFocus: [],
      },
    ],
  },
  {
    id: 'mock-2026-09-27',
    source: '모의고사',
    collection: '2026년 9월 · 27번',
    label: '지문 08',
    title: 'Ashwood Dunes Reforestation Event',
    topic: 'Ashwood Dunes 재조림 자원봉사 행사 안내문',
    readMinutes: 3,
    published: true,
    sentences: [
      {
        en: 'Ashwood Dunes Reforestation Event',
        ko: 'Ashwood Dunes Reforestation Event',
        focus: [{ phrase: 'Reforestation', meaning: '재조림, 숲 복원', grade: 2, isKeyword: true }],
      },
      {
        en: 'Join us for a meaningful morning at the annual Ashwood Dunes Reforestation.',
        ko: '매년 개최되는 Ashwood Dunes Reforestation에서 뜻깊은 오전 시간을 함께해 주세요.',
        focus: [{ phrase: 'annual', meaning: '매년 개최되는, 연례의', grade: 4 }],
      },
      {
        en: 'Volunteers will plant native tree seedlings to help restore the local environment.',
        ko: '지원자들은 지역 환경을 복원하는 것을 돕기 위해 토착 나무 묘목을 심게 됩니다.',
        focus: [
          { phrase: 'seedlings', meaning: '묘목 (seedling)', grade: 1 },
          { phrase: 'restore', meaning: '복원하다', grade: 3, isKeyword: true },
        ],
      },
      {
        en: 'No special skills required, feel free to join us.',
        ko: '특별한 기술은 요구되지 않으니 마음껏 함께해 주세요.',
        focus: [],
      },
      {
        en: 'When and Where: September 5th, 2026, 8 a.m.-11 a.m., Ashwood Dunes Wilderness',
        ko: '일시 및 장소: 2026년 9월 5일, 오전 8시 - 11시, Ashwood Dunes Wilderness',
        focus: [{ phrase: 'Wilderness', meaning: '황야, 자연 보호 구역', grade: 3 }],
      },
      {
        en: 'Participation Fee: Free',
        ko: '참가비: 무료',
        focus: [],
      },
      {
        en: 'Rewards: All participants will get a commemorative badge.',
        ko: '보상: 모든 참가자는 기념 배지를 받을 것입니다.',
        focus: [{ phrase: 'commemorative', meaning: '기념의', grade: 1 }],
      },
      {
        en: 'Plant 5 trees: Receive a reusable water bottle. Plant 10 or more trees: Receive a T-shirt.',
        ko: '5그루 심는 경우: 재사용 가능한 물병을 받으세요. 10그루 이상 심는 경우: 티셔츠를 받으세요.',
        focus: [{ phrase: 'reusable', meaning: '재사용 가능한', grade: 5 }],
      },
      {
        en: 'Registration: Online registration is encouraged, but on-site sign-ups will be available on the day of the event.',
        ko: '등록: 온라인 등록을 권장하나, 행사 당일에 현장 등록도 가능합니다.',
        focus: [{ phrase: 'on-site sign-ups', meaning: '현장 등록', grade: 3 }],
      },
      {
        en: 'Event Guidelines: Bring a hat and gloves; shovels and water will be prepared.',
        ko: '행사 가이드라인: 모자와 장갑을 가져오세요. 삽과 물은 준비될 것입니다.',
        focus: [{ phrase: 'shovels', meaning: '삽 (shovel)', grade: 5 }],
      },
      {
        en: 'Follow instructions from the event staff.',
        ko: '행사 직원의 안내를 잘 따라주세요.',
        focus: [],
      },
      {
        en: 'For more information, please visit www.ashwooddunes.com.',
        ko: '더 많은 정보를 원하시면, www.ashwooddunes.com을 방문하세요.',
        focus: [],
      },
    ],
  },
  {
    id: 'mock-2026-09-29',
    source: '모의고사',
    collection: '2026년 9월 · 29번',
    label: '지문 09',
    title: 'Capitalism and Cheap Frontiers',
    topic: '자본주의 유지 과정에서 값싼 자원을 확보하는 미개척 영역의 역할',
    readMinutes: 5,
    published: true,
    sentences: [
      {
        en: 'Capitalism is not a system where cash is everywhere but rather one in which islands of cash exchange exist within oceans of cheap — or potentially cheap — natures.',
        ko: '자본주의는 현금이 어디에나 존재하는 시스템이라기보다는, 값싼 혹은 잠재적으로 값싼 만물의 바다 안에 현금 교환이라는 섬들이 존재하는 시스템이다.',
        focus: [
          { phrase: 'Capitalism', meaning: '자본주의', grade: 3, isKeyword: true },
        ],
        teacherFocus: [
          { phrase: 'cash', meaning: '현금', grade: 4, teacher: true },
          { phrase: 'exchange', meaning: '교환', grade: 4, teacher: true },
          { phrase: 'potentially', meaning: '잠재적으로', grade: 4, teacher: true },
        ],
      },
      {
        en: 'Reproducing life within the cash nexus is expensive, and it grows more expensive over time.',
        ko: '현금 거래 관계 내에서 삶을 재생산하는 것은 비싸고, 시간이 흐를수록 그것은 더 비싸진다.',
        focus: [
          { phrase: 'Reproducing', meaning: '재생산하는', grade: 2, teacher: true },
          { phrase: 'cash nexus', meaning: '현금 거래 관계', grade: 1, teacher: true },
        ],
        teacherFocus: [],
      },
      {
        en: "Workers' wages can be frozen, even rolled back, but in the end inequality leads to crises of the kind we've recently seen bring about populist protests in the United States and the United Kingdom.",
        ko: '노동자의 임금은 동결되거나 심지어 삭감될 수 있지만, 결국 불평등은 우리가 최근 미국과 영국에서 포퓰리스트 시위를 발생시켰다고 목격한 것과 같은 종류의 위기를 초래한다.',
        focus: [
          { phrase: 'rolled back', meaning: '삭감된', grade: 2, teacher: true },
          { phrase: 'bring about', meaning: '초래하다', grade: 3, teacher: true },
        ],
        teacherFocus: [
          { phrase: 'wages', meaning: '임금', grade: 4, teacher: true },
          { phrase: 'frozen', meaning: '동결된', grade: 4, teacher: true },
          { phrase: 'inequality', meaning: '불평등', grade: 4, teacher: true },
          { phrase: 'leads to', meaning: '~을 초래하다', grade: 4, teacher: true },
          { phrase: 'crises', meaning: '위기', grade: 4, teacher: true },
          { phrase: 'protests', meaning: '시위', grade: 4, teacher: true },
        ],
      },
      {
        en: 'Workers demand dignity, and their labor becomes expensive.',
        ko: '노동자들은 존엄성을 요구하고, 그들의 노동력은 비싸진다.',
        focus: [
          { phrase: 'dignity', meaning: '존엄성', grade: 2, teacher: true },
        ],
        teacherFocus: [],
      },
      {
        en: 'Production processes burn through an island, and energy is no longer cheap.',
        ko: '생산 과정은 섬(현금 교환의 섬)을 고갈시키며, 에너지는 더 이상 값싸지 않게 된다.',
        focus: [
          { phrase: 'burn through', meaning: '고갈시키다', grade: 1, teacher: true },
        ],
        teacherFocus: [
          { phrase: 'no longer', meaning: '더 이상 ~하지 않는', grade: 4, teacher: true },
        ],
      },
      {
        en: 'The climate changes, and crops can no longer grow as abundantly as they once did.',
        ko: '기후가 변화하고, 작물은 한때 그랬던 것처럼 더 이상 풍부하게 자라지 않는다.',
        focus: [
          { phrase: 'abundantly', meaning: '풍부하게', grade: 2, teacher: true },
        ],
        teacherFocus: [
          { phrase: 'crops', meaning: '작물', grade: 4, teacher: true },
        ],
      },
      {
        en: 'Frontiers are so important in these processes because they offer places where the new cheap things can be seized — and the cheap work of humans and other natures can be forcefully taken.',
        ko: '이러한 과정에서 미개척 영역이 중요한데, 왜냐하면 그것이 새로운 값싼 것들이 확보될 수 있는 장소를 제공하기 때문이다. 즉, 값싼 인간의 노동력과 다른 만물이 강제로 취해질 수 있다는 것이다.',
        focus: [
          { phrase: 'Frontiers', meaning: '미개척 영역', grade: 2, isKeyword: true, teacher: true },
          { phrase: 'seized', meaning: '확보되는', grade: 1, teacher: true },
        ],
        teacherFocus: [
          { phrase: 'offer', meaning: '제공하다', grade: 4, teacher: true },
          { phrase: 'forcefully', meaning: '강제로', grade: 4, teacher: true },
        ],
      },
    ],
  },
  {
    id: 'mock-2026-09-30',
    source: '모의고사',
    collection: '2026년 9월 · 30번',
    label: '지문 10',
    title: 'Moral Licensing and Eco-Guilt',
    topic: '도덕적 허가와 환경에 대한 죄책감이 친환경 행동에 미치는 영향',
    readMinutes: 5,
    published: true,
    sentences: [
      {
        en: 'Some people are more likely to cheat and steal after purchasing "eco-friendly" products, probably because they feel licensed to do so since they morally account the "eco-friendly" choice as a "good" deed.',
        ko: "어떤 사람들은 '친환경' 제품을 구매한 후에 속이거나 훔칠 가능성이 더 높은데, 아마도 그들은 '친환경적' 선택을 '착한' 행위라고 도덕적으로 간주하여 그렇게 할 자격이 있다고 느끼기 때문일 것이다.",
        focus: [
          { phrase: 'feel licensed to', meaning: '~할 자격이 있다고 느끼다', grade: 1 },
          { phrase: 'account', meaning: '간주하다, 여기다', grade: 2 },
        ],
        teacherFocus: [
          { phrase: 'more likely to', meaning: '~할 가능성이 더 높다', grade: 4, teacher: true },
          { phrase: 'cheat', meaning: '속이다', grade: 4, teacher: true },
          { phrase: 'steal', meaning: '훔치다', grade: 4, teacher: true },
          { phrase: 'purchasing', meaning: '구매하는 것', grade: 4, teacher: true },
          { phrase: 'eco-friendly', meaning: '친환경적인', grade: 4, teacher: true },
          { phrase: 'licensed', meaning: '자격이 있다고 여기는', grade: 4, teacher: true },
          { phrase: 'morally', meaning: '도덕적으로', grade: 4, teacher: true },
          { phrase: 'deed', meaning: '행위', grade: 4, teacher: true },
        ],
      },
      {
        en: 'Moral licensing has also been observed in the context of cooperation for the good of the environment.',
        ko: '도덕적 허가는 환경의 이익을 위한 협조의 맥락 안에서도 관찰되어 왔다.',
        focus: [
          { phrase: 'Moral licensing', meaning: '도덕적 허가', grade: 2, isKeyword: true },
        ],
        teacherFocus: [
          { phrase: 'observed', meaning: '관찰되었다', grade: 4, teacher: true },
          { phrase: 'in the context of', meaning: '~의 맥락에서', grade: 4, teacher: true },
          { phrase: 'cooperation', meaning: '협조', grade: 4, teacher: true },
        ],
      },
      {
        en: 'When people are reminded of deeds they have done that they know were harmful to the environment, they might be left with a feeling of "eco-guilt."',
        ko: "사람들이 자신이 해왔던 환경에 해롭다고 알고 있는 행동들을 떠올릴 때, 그들에게는 '환경에 대한 죄책감(eco-guilt)'이라는 감정이 남을 수 있다.",
        focus: [
          { phrase: 'are reminded of', meaning: '~을 상기하다', grade: 4, teacher: true },
        ],
        teacherFocus: [
          { phrase: 'harmful', meaning: '해로운', grade: 4, teacher: true },
          { phrase: 'eco-guilt', meaning: '환경에 대한 죄책감', grade: 4, teacher: true },
        ],
      },
      {
        en: 'People who experience eco-guilt seek pro-environmental actions to compensate for this guilt and restore balance.',
        ko: '환경에 대한 죄책감을 경험하는 사람들은 이 죄책감을 보상하고 균형을 회복하기 위한 친환경적인 행동을 추구한다.',
        focus: [
          { phrase: 'compensate for', meaning: '~을 보상하다', grade: 2, isKeyword: true, teacher: true },
          { phrase: 'restore balance', meaning: '균형을 회복하다', grade: 3, isKeyword: true, teacher: true },
        ],
        teacherFocus: [
          { phrase: 'pro-environmental', meaning: '친환경적인', grade: 4, teacher: true },
          { phrase: 'actions', meaning: '행동', grade: 4, teacher: true },
        ],
      },
      {
        en: 'In their search for such a balance, people are inclined to believe in "quick-fixes," because they want to re-establish the moral balance and escape the guilt as quickly and easily as possible.',
        ko: "이러한 균형을 찾는 과정에서 사람들은 '임시방편'을 믿으려 하는 경향이 있는데, 이는 그들이 도덕적 균형을 재정립하고 가능한 한 빠르고 쉽게 죄책감을 벗어나고 싶어 하기 때문이다.",
        focus: [
          { phrase: 'are inclined to', meaning: '~하는 경향이 있다 (be inclined to)', grade: 1 },
          { phrase: 'quick-fixes', meaning: '임시방편', grade: 2, teacher: true },
        ],
        teacherFocus: [
          { phrase: 're-establish', meaning: '재확립하다', grade: 4, teacher: true },
          { phrase: 'escape', meaning: '벗어나다', grade: 4, teacher: true },
          { phrase: 'guilt', meaning: '죄책감', grade: 4, teacher: true },
        ],
      },
      {
        en: 'In the same way that people may change their attitudes to reduce inconsistencies between attitudes and behavior, people may also change their evaluation of past environmentally burdening behaviors and future environmentally friendly behaviors.',
        ko: '사람들이 태도와 행동 사이의 불일치를 줄이기 위해 태도를 바꿀 수 있는 것과 같은 방식으로, 사람들은 과거의 환경에 부담을 주는 행동과 미래의 친환경적 행동에 대한 평가를 바꿀 수도 있다.',
        focus: [
          { phrase: 'inconsistencies', meaning: '불일치', grade: 2, teacher: true },
          { phrase: 'evaluation', meaning: '평가', grade: 3, teacher: true },
        ],
        teacherFocus: [],
      },
      {
        en: 'For instance, people are more likely to sign a petition addressing environmental damage after viewing evidence of human-caused environmental damage.',
        ko: '예를 들어, 사람들은 인간이 유발한 환경 훼손의 증거를 본 후에 환경 훼손을 다루는 청원서에 서명할 가능성이 더 높다.',
        focus: [
          { phrase: 'petition', meaning: '청원서', grade: 2, teacher: true },
          { phrase: 'addressing', meaning: '다루는', grade: 2, teacher: true },
        ],
        teacherFocus: [],
      },
    ],
  },
  {
    id: 'mock-2026-09-31',
    source: '모의고사',
    collection: '2026년 9월 · 31번',
    label: '지문 11',
    title: 'Quantum People in a Mobile World',
    topic: '끊임없이 이동하는 현대 사회와 영구 정착의 어려움',
    readMinutes: 4,
    published: true,
    sentences: [
      {
        en: 'Human geography is becoming unclear.',
        ko: '인문 지리학은 모호해지고 있다.',
        focus: [
          { phrase: 'Human geography', meaning: '인문지리학', grade: 3, isKeyword: true, teacher: true },
        ],
        teacherFocus: [],
      },
      {
        en: 'As people find themselves regularly on the move, we are experiencing a phase shift like when matter transitions from solid to liquid to gas: molecules heat up and loosen from one another, vibrating more rapidly.',
        ko: '사람들이 정기적으로 이동하는 상황에 놓이게 됨에 따라, 우리는 물질이 고체에서 액체로, 액체에서 기체로 변할 때와 같은 상태 변화를 경험하고 있다. 즉, 분자들이 가열되어 서로에게서 느슨해져, 더 빠르게 진동하는 것이다.',
        focus: [
          { phrase: 'phase shift', meaning: '상태 변화', grade: 1, teacher: true },
          { phrase: 'molecules', meaning: '분자', grade: 3, teacher: true },
        ],
        teacherFocus: [
          { phrase: 'on the move', meaning: '이동 중인', grade: 4, teacher: true },
          { phrase: 'matter', meaning: '물질', grade: 4, teacher: true },
          { phrase: 'transitions', meaning: '변화하다', grade: 4, teacher: true },
          { phrase: 'solid', meaning: '고체', grade: 4, teacher: true },
          { phrase: 'liquid', meaning: '액체', grade: 4, teacher: true },
          { phrase: 'heat up', meaning: '가열되다', grade: 4, teacher: true },
          { phrase: 'loosen', meaning: '느슨해지다', grade: 4, teacher: true },
          { phrase: 'vibrating', meaning: '진동하는', grade: 4, teacher: true },
        ],
      },
      {
        en: 'One might even say that humans are becoming like particles in quantum physics, their velocity and location always in flux.',
        ko: '혹자는 심지어 인간이 양자 물리학의 입자처럼 되고 있다고 말하는데, 즉 그들의 속도와 위치가 늘 끊임없는 변화 속에 있다는 것이다.',
        focus: [
          { phrase: 'velocity', meaning: '속도', grade: 2, teacher: true },
          { phrase: 'in flux', meaning: '끊임없이 변하는', grade: 1, isKeyword: true, teacher: true },
        ],
        teacherFocus: [
          { phrase: 'particles', meaning: '입자', grade: 4, teacher: true },
        ],
      },
      {
        en: "It would be nice to return to some form of stability, but that's not how things work in a quantum world.",
        ko: '어느 정도 안정된 모습으로 돌아가는 것이 좋겠지만, 양자 세계에서 상황은 그렇게 돌아가지 않는다.',
        focus: [
          { phrase: 'stability', meaning: '안정성', grade: 3, isKeyword: true, teacher: true },
        ],
        teacherFocus: [],
      },
      {
        en: "Instead, the complexity of today's world makes it increasingly difficult to settle permanently anywhere.",
        ko: '대신에, 오늘날 세계의 복잡성은 어느 곳에든 영구적으로 정착하는 것을 점점 어렵게 만든다.',
        focus: [
          { phrase: 'settle permanently', meaning: '영구적으로 정착하다', grade: 3, isKeyword: true },
        ],
        teacherFocus: [
          { phrase: 'complexity', meaning: '복잡성', grade: 4, teacher: true },
          { phrase: 'settle', meaning: '정착하다', grade: 4, teacher: true },
          { phrase: 'permanently', meaning: '영구적으로', grade: 4, teacher: true },
        ],
      },
      {
        en: 'Highly paid digital nomads and billionaires with multiple passports as well as migratory workers are all part of the diverse and growing global demographic of quantum people.',
        ko: '이주 노동자뿐만 아니라 고액 연봉의 디지털 유목민들과 여러 개의 여권을 가진 억만장자들도 모두 다양하고 증가하는 양자 인류라는 글로벌 인구 집단의 일부이다.',
        focus: [
          { phrase: 'migratory', meaning: '이주하는', grade: 1 },
          { phrase: 'demographic', meaning: '인구 집단', grade: 1, teacher: true },
        ],
        teacherFocus: [
          { phrase: 'digital nomads', meaning: '디지털 유목민', grade: 4, teacher: true },
          { phrase: 'billionaires', meaning: '억만장자들', grade: 4, teacher: true },
          { phrase: 'workers', meaning: '노동자', grade: 4, teacher: true },
        ],
      },
    ],
  },
  {
    id: 'mock-2026-09-32',
    source: '모의고사',
    collection: '2026년 9월 · 32번',
    label: '지문 12',
    title: 'Shared Social Meaning and Uncertainty',
    topic: '불확실성 속에서 타인과 공유되는 사회적 의미와 안정적 집단 소속감의 중요성',
    readMinutes: 5,
    published: true,
    sentences: [
      {
        en: 'Of the cognitive motivations, the most fundamental one encourages people to understand their environment to predict what is going to happen in case of uncertainties.',
        ko: '인지적 동기 중에서, 가장 근본적인 것은 사람들이 불확실성의 경우에서 무엇이 일어날지 예측하기 위해 자신의 환경을 이해하게 한다.',
        focus: [
          { phrase: 'cognitive motivations', meaning: '인지적 동기', grade: 2, teacher: true },
          { phrase: 'fundamental', meaning: '근본적인', grade: 3, teacher: true },
        ],
        teacherFocus: [
          { phrase: 'encourages', meaning: '장려하다', grade: 4, teacher: true },
          { phrase: 'predict', meaning: '예측하다', grade: 4, teacher: true },
          { phrase: 'in case of', meaning: '~의 경우에', grade: 4, teacher: true },
          { phrase: 'uncertainties', meaning: '불확실성', grade: 4, teacher: true },
        ],
      },
      {
        en: 'Most important, people prefer to develop meanings that are shared with other people.',
        ko: '가장 중요한 점은, 사람들이 다른 사람들과 공유되는 의미를 발전시키는 것을 선호한다는 것이다.',
        focus: [{ phrase: 'shared with', meaning: '~와 공유되는', grade: 5, isKeyword: true }],
      },
      {
        en: 'For example, if in a given year more people accept offers of admission than a college expects, quite a few students end up living in dorm lounges or campus hotels.',
        ko: '예를 들어, 어떤 해에 대학이 예상한 것보다 더 많은 사람이 입학 허가를 받아들이면, 꽤 다수의 학생이 결국 기숙사 라운지나 캠퍼스 호텔에서 살게 된다.',
        focus: [
          { phrase: 'offers of admission', meaning: '입학 허가', grade: 2, teacher: true },
          { phrase: 'end up', meaning: '결국 ~하게 되다', grade: 4 },
        ],
        teacherFocus: [
          { phrase: 'dorm', meaning: '기숙사', grade: 4, teacher: true },
          { phrase: 'lounges', meaning: '라운지, 휴게실', grade: 4, teacher: true },
        ],
      },
      {
        en: 'It is easy to understand why living in the lounge is problematic (no closet, for one thing).',
        ko: '라운지에서 사는 것이 왜 문제가 되는지 이해하기는 쉽다(우선 옷장이 없다).',
        focus: [
          { phrase: 'for one thing', meaning: '우선, 한 가지 예를 들면', grade: 2 },
        ],
        teacherFocus: [
          { phrase: 'problematic', meaning: '문제가 되는', grade: 4, teacher: true },
        ],
      },
      {
        en: 'But what is wrong with a room at campus hotels?',
        ko: '하지만 캠퍼스 호텔의 방은 무엇이 문제일까?',
        focus: [],
      },
      {
        en: 'After all, students in a hotel get private bathrooms, their own TV, and larger rooms.',
        ko: '결국, 호텔에 있는 학생들은 개인 욕실, 전용 TV, 그리고 더 넓은 방을 갖게 된다.',
        focus: [
          { phrase: 'After all', meaning: '결국', grade: 4, teacher: true },
        ],
        teacherFocus: [],
      },
      {
        en: 'In fact, living in those hotels is problematic because the student residents are not a part of a stable group with people who will be their neighbors for the year; they must wait in uncertainty before finding their social niche.',
        ko: '사실, 이런 호텔에서 사는 것이 문제가 되는데 왜냐하면 그 학생 거주자들이 그해 동안 이웃이 될 사람들과 함께하는 안정적인 집단의 일원이 아니기 때문이다. 그래서 그들은 자신의 사회적 적소를 찾기 전까지 불확실한 상태에서 기다려야만 한다.',
        focus: [
          { phrase: 'residents', meaning: '거주자들', grade: 3, teacher: true },
          { phrase: 'social niche', meaning: '사회적 적소', grade: 1, isKeyword: true, teacher: true },
        ],
        teacherFocus: [
          { phrase: 'stable', meaning: '안정적인', grade: 4, teacher: true },
          { phrase: 'group', meaning: '집단', grade: 4, teacher: true },
        ],
      },
      {
        en: 'The uncertainty itself is the problem.',
        ko: '불확실성 그 자체가 문제인 것이다.',
        focus: [
          { phrase: 'uncertainty', meaning: '불확실성', grade: 4, isKeyword: true, teacher: true },
        ],
        teacherFocus: [],
      },
      {
        en: 'People lack a shared social understanding, normally developed from membership in a stable group.',
        ko: '사람들은 안정적인 집단의 구성원 자격으로부터 보통 발전되는 공유된 사회적 이해가 결여되어 있다.',
        focus: [
          { phrase: 'lack', meaning: '~이 부족하다', grade: 3, isKeyword: true, teacher: true },
        ],
        teacherFocus: [
          { phrase: 'shared', meaning: '공유된', grade: 4, teacher: true },
          { phrase: 'social', meaning: '사회적인', grade: 4, teacher: true },
          { phrase: 'understanding', meaning: '이해', grade: 4, teacher: true },
          { phrase: 'membership', meaning: '구성원 자격', grade: 4, teacher: true },
        ],
      },
    ],
  },
  {
    id: 'mock-2026-09-33',
    source: '모의고사',
    collection: '2026년 9월 · 33번',
    label: '지문 13',
    title: 'The Role of Grief Work',
    topic: '상실을 애도하는 과정이 슬픔과 행동 동기를 함께 부여하는 심리적 역할',
    readMinutes: 5,
    published: true,
    sentences: [
      {
        en: 'Psychological theories across the field agree on the importance of grieving our losses, from the highly personal through to the broadly collective.',
        ko: '심리학 분야 전반에서 심리학 이론들은 매우 개인적인 것부터 명백히 집단적인 것에 이르기까지, 우리의 상실을 애도하는 것의 중요성에 동의한다.',
        focus: [
          { phrase: 'grieving', meaning: '애도하는 것', grade: 2, isKeyword: true, teacher: true },
          { phrase: 'collective', meaning: '집단적인', grade: 3 },
        ],
        teacherFocus: [],
      },
      {
        en: 'Grief is a dynamic emotional process essential to consciousness.',
        ko: '애도는 의식에 필수적인 역동적인 정서적 과정이다.',
        focus: [
          { phrase: 'consciousness', meaning: '의식', grade: 3, teacher: true },
        ],
        teacherFocus: [
          { phrase: 'Grief', meaning: '애도', grade: 4, teacher: true },
          { phrase: 'dynamic', meaning: '역동적인', grade: 4, teacher: true },
          { phrase: 'essential to', meaning: '~에 필수적인', grade: 4, teacher: true },
        ],
      },
      {
        en: "At a psychological level, it supports us to both face into our own and others' vulnerability, transience and mortality, and to repair life energy after significant loss.",
        ko: '심리적 수준에서, 그것은 우리 자신과 타인의 연약함, 덧없음, 그리고 죽음을 직시하는 것도, 중대한 상실 이후의 삶의 에너지를 회복하는 것도 지원한다.',
        focus: [
          { phrase: 'vulnerability', meaning: '연약함', grade: 1, teacher: true },
          { phrase: 'transience', meaning: '덧없음', grade: 1, teacher: true },
          { phrase: 'mortality', meaning: '죽음을 피할 수 없음', grade: 1, teacher: true },
        ],
        teacherFocus: [
          { phrase: 'repair', meaning: '회복하다', grade: 4, teacher: true },
          { phrase: 'significant', meaning: '중대한, 상당한', grade: 4, teacher: true },
          { phrase: 'loss', meaning: '상실', grade: 4, teacher: true },
        ],
      },
      {
        en: 'Grief work honours the loss, the sadness and the experience of diminishment or absence, while also setting up the ground for self-transformation and the continuation of life.',
        ko: '애도 작업(Grief work)은 상실, 슬픔, 그리고 위축이나 부재의 경험을 존중하고, 한편으로는 자기 변신과 삶의 지속을 위한 기반을 마련하기도 한다.',
        focus: [
          { phrase: 'diminishment', meaning: '위축', grade: 1, teacher: true },
          { phrase: 'self-transformation', meaning: '자기 변신', grade: 2, isKeyword: true, teacher: true },
        ],
        teacherFocus: [
          { phrase: 'honours', meaning: '존중하다', grade: 4, teacher: true },
          { phrase: 'absence', meaning: '부재', grade: 4, teacher: true },
          { phrase: 'setting up the ground', meaning: '기반을 마련하는', grade: 4, teacher: true },
        ],
      },
      {
        en: 'Psychotherapist Fran Weller describes grief work is "an act of devotion, rooted in love and compassion" that requires "an ongoing practice of deepening, attending and listening."',
        ko: "심리치료사 Fran Weller는 애도 작업을 '심화, 주의 기울이기와 경청의 지속적인 실천'을 요구하는 '사랑과 연민에 뿌리를 둔 헌신적인 행위'라고 묘사한다.",
        focus: [
          { phrase: 'devotion', meaning: '헌신', grade: 2, teacher: true },
          { phrase: 'compassion', meaning: '연민', grade: 2, teacher: true },
        ],
        teacherFocus: [
          { phrase: 'rooted in', meaning: '~에 뿌리를 둔', grade: 4, teacher: true },
          { phrase: 'ongoing', meaning: '지속적인, 진행 중인', grade: 4, teacher: true },
          { phrase: 'practice', meaning: '실천, 관행', grade: 4, teacher: true },
        ],
      },
      {
        en: 'When we grieve for what is lost, it clears the way towards a strengthening of love and commitment for what remains.',
        ko: '우리가 잃어버린 것에 대해 애도할 때, 그것은 남아 있는 것에 대한 사랑과 헌신을 강화하는 길을 열어 준다.',
        focus: [
          { phrase: 'clears the way', meaning: '길을 열다', grade: 2, teacher: true },
          { phrase: 'commitment', meaning: '헌신, 전념', grade: 3 },
        ],
        teacherFocus: [
          { phrase: 'lost', meaning: '잃어버린', grade: 4, teacher: true },
          { phrase: 'remains', meaning: '남아 있다 (remain)', grade: 4, teacher: true },
        ],
      },
      {
        en: 'In time this may build a desire to make good from the loss by repairing as many damages as we can and/or compensating for them.',
        ko: '시간이 지나면 이것은 우리가 할 수 있는 한 많은 피해들을 고치고/고치거나 그것들을 보상함으로써 상실로부터 이로움을 만들어내려는 욕구를 형성할 수도 있다.',
        focus: [
          { phrase: 'compensating for', meaning: '~을 보상하다 (compensate for)', grade: 2 },
        ],
        teacherFocus: [
          { phrase: 'make good from the loss', meaning: '상실로부터 이로움을 만들어 내다', grade: 4, teacher: true },
          { phrase: 'compensating', meaning: '보상하는', grade: 4, teacher: true },
        ],
      },
      {
        en: 'Grief can make us both very sad and very motivated to act.',
        ko: '애도는 우리를 매우 슬프게 만드는 동시에 행동하도록 강하게 동기를 부여할 수 있다.',
        focus: [{ phrase: 'motivated to', meaning: '~하도록 동기가 부여된', grade: 4, isKeyword: true }],
      },
    ],
  },
  {
    id: 'mock-2026-09-34',
    source: '모의고사',
    collection: '2026년 9월 · 34번',
    label: '지문 14',
    title: 'Subtle Long-Term Effects of Technology',
    topic: '새 매체와 기술의 분명한 편리함 뒤에 가려진 장기적이고 미묘한 변화',
    readMinutes: 5,
    published: true,
    sentences: [
      {
        en: 'When we focus on the obvious aspects of media, we miss the changes that accumulate over time but are not apparent day to day.',
        ko: '우리가 매체의 분명한 측면에 집중할 때, 우리는 시간이 흐름에 따라 축적되지만 하루 하루 뚜렷하게 보이지 않는 변화를 놓친다.',
        focus: [
          { phrase: 'accumulate', meaning: '축적되다, 쌓이다', grade: 2 },
          { phrase: 'apparent', meaning: '뚜렷한, 분명한', grade: 3 },
        ],
        teacherFocus: [
          { phrase: 'obvious', meaning: '분명한, 명백한', grade: 4, teacher: true },
          { phrase: 'aspects', meaning: '측면 (aspect)', grade: 4, teacher: true },
          { phrase: 'over time', meaning: '시간이 흐르면서', grade: 4, teacher: true },
        ],
      },
      {
        en: 'Most of us notice the obvious aspects of a new medium or technology while missing the more subtle aspects.',
        ko: '우리들 대부분은 더 미묘한 측면들을 놓치는 동안 새로운 매체나 기술의 분명한 측면은 알아차린다.',
        focus: [
          { phrase: 'subtle', meaning: '미묘한', grade: 2, isKeyword: true },
        ],
        teacherFocus: [
          { phrase: 'aspects', meaning: '측면 (aspect)', grade: 4, teacher: true },
        ],
      },
      {
        en: 'Take, for example, the microwave oven.',
        ko: '예를 들어, 전자레인지를 보라.',
        focus: [],
        teacherFocus: [
          { phrase: 'microwave oven', meaning: '전자레인지', grade: 4, teacher: true },
        ],
      },
      {
        en: 'It was introduced in the early 1980s and revolutionized food preparation.',
        ko: '그것은 1980년대 초반에 도입되었고 음식 준비 과정에 혁명을 일으켰다.',
        focus: [
          { phrase: 'revolutionized', meaning: '혁명을 일으켰다', grade: 3, teacher: true },
        ],
        teacherFocus: [
          { phrase: 'introduced', meaning: '도입된, 소개된 (introduce)', grade: 4, teacher: true },
          { phrase: 'preparation', meaning: '준비', grade: 4, teacher: true },
        ],
      },
      {
        en: 'Traditionally, one person spent the better part of an afternoon fixing an evening meal for a family.',
        ko: '전통적으로, 한 사람이 가족을 위한 저녁 식사를 준비하느라 오후의 대부분을 보냈다.',
        focus: [
          { phrase: 'the better part of', meaning: '~의 대부분', grade: 1, teacher: true },
        ],
        teacherFocus: [
          { phrase: 'fixing', meaning: '준비하는', grade: 4, teacher: true },
        ],
      },
      {
        en: 'Now, it was possible to prepare foods very quickly, and this shortening of preparation time was liberating for the cooks in the family, most of whom tended to be women.',
        ko: '이제 음식을 매우 빠르게 준비하는 것이 가능해졌고, 이러한 준비 시간의 단축은 대부분 여성인 경향이 있었던 가족 내 요리사들을 해방시켰다.',
        focus: [
          { phrase: 'liberating', meaning: '해방감을 주는', grade: 2, teacher: true },
        ],
        teacherFocus: [
          { phrase: 'shortening', meaning: '단축', grade: 4, teacher: true },
          { phrase: 'tended to be', meaning: '~하는 경향이 있었다', grade: 4, teacher: true },
        ],
      },
      {
        en: 'But the short-term, obvious implications of greater convenience made it easy to overlook the long-term implications of no longer having one person fix food for the family to eat together at an evening meal.',
        ko: '하지만 더 큰 편리함이라는 단기적이고 분명한 영향은 더 이상 한 사람이 가족이 저녁 식사에서 함께 먹기 위해 음식을 준비하지 않게 되는 것의 장기적인 영향을 간과하기 쉽게 만들었다.',
        focus: [
          { phrase: 'implications', meaning: '영향', grade: 2, isKeyword: true, teacher: true },
          { phrase: 'overlook', meaning: '간과하다', grade: 3, isKeyword: true, teacher: true },
        ],
        teacherFocus: [
          { phrase: 'short-term', meaning: '단기적인', grade: 4, teacher: true },
          { phrase: 'long-term', meaning: '장기적인', grade: 4, teacher: true },
        ],
      },
      {
        en: 'As time went on, fewer and fewer families sat down together to eat dinner.',
        ko: '시간이 흐르면서, 점점 더 적은 수의 가족들이 저녁을 먹기 위해 함께 둘러앉았다.',
        focus: [],
        teacherFocus: [
          { phrase: 'As time went on', meaning: '시간이 흐르면서', grade: 4, teacher: true },
        ],
      },
      {
        en: 'Meals that took a long time to prepare became a luxury of the past, except perhaps for special occasions.',
        ko: '아마도 특별한 경우를 제외하고는, 준비하는 데 오랜 시간이 걸리는 식사는 과거의 사치품이 되었다.',
        focus: [
          { phrase: 'luxury', meaning: '사치품', grade: 4, teacher: true },
        ],
        teacherFocus: [],
      },
      {
        en: 'The effects of the microwave oven on family life were not anticipated and would have been difficult to foresee.',
        ko: '전자레인지가 가정 생활에 미친 영향은 예상되지 못했으며, 예견하기도 어려웠을 것이다.',
        focus: [
          { phrase: 'anticipated', meaning: '예상된', grade: 2, teacher: true },
          { phrase: 'foresee', meaning: '예견하다', grade: 2, teacher: true },
        ],
        teacherFocus: [],
      },
    ],
  },
  {
    id: 'mock-2026-09-35',
    source: '모의고사',
    collection: '2026년 9월 · 35번',
    label: '지문 15',
    title: 'Real-Time Digital Twins',
    topic: '실시간 데이터를 활용해 물리적 자산을 정밀 구현하는 디지털 트윈',
    readMinutes: 4,
    published: true,
    sentences: [
      {
        en: 'Digital twins are digital replicas of assets or activities using modeling and sensors to create digital representations.',
        ko: '디지털 트윈은 디지털 표현을 만들기 위해 모델링과 센서를 사용하는 자산이나 활동의 디지털 복제본이다.',
        focus: [
          { phrase: 'replicas', meaning: '복제본', grade: 1, isKeyword: true, teacher: true },
          { phrase: 'assets', meaning: '자산', grade: 3, isKeyword: true, teacher: true },
        ],
        teacherFocus: [
          { phrase: 'Digital twins', meaning: '디지털 트윈', grade: 4, teacher: true },
        ],
      },
      {
        en: 'Digital twins are not new; engineering teams in various industries have used 3D renderings of computer-aided design models, asset models, and process simulations for years.',
        ko: '디지털 트윈은 새로운 것이 아니다. 가령 다양한 산업의 엔지니어링 팀은 수년 동안 컴퓨터 지원 설계(CAD) 모델의 3D 렌더링, 자산 모델 및 공정 시뮬레이션을 사용해 왔다.',
        focus: [
          { phrase: 'renderings', meaning: '렌더링, 표현물 (rendering)', grade: 2 },
        ],
        teacherFocus: [
          { phrase: 'computer-aided design', meaning: '컴퓨터 지원 설계', grade: 4, teacher: true },
          { phrase: 'process', meaning: '공정, 과정', grade: 4, teacher: true },
          { phrase: 'simulations', meaning: '시뮬레이션, 모의실험', grade: 4, teacher: true },
        ],
      },
      {
        en: 'However, faster wireless networks and the resulting availability of real-time data enable much more detailed and dynamic digital representations.',
        ko: '그러나 더 빠른 무선 네트워크와 그로 인한 실시간 데이터의 가용성은 훨씬 더 상세하고 역동적인 디지털 표현을 가능하게 한다.',
        focus: [
          { phrase: 'availability', meaning: '가용성', grade: 3, teacher: true },
          { phrase: 'representations', meaning: '표현', grade: 2, isKeyword: true, teacher: true },
        ],
        teacherFocus: [
          { phrase: 'wireless', meaning: '무선의', grade: 4, teacher: true },
          { phrase: 'networks', meaning: '네트워크, 망', grade: 4, teacher: true },
          { phrase: 'real-time', meaning: '실시간의', grade: 4, teacher: true },
          { phrase: 'data', meaning: '데이터, 자료', grade: 4, teacher: true },
          { phrase: 'dynamic', meaning: '역동적인', grade: 4, teacher: true },
        ],
      },
      {
        en: 'When sensors collect data from a connected device, the sensor data can be used to continuously update the digital twin.',
        ko: '연결된 기기로부터 센서가 데이터를 수집할 때, 그 센서 데이터는 디지털 트윈을 지속적으로 업데이트하는 데 사용될 수 있다.',
        focus: [
          { phrase: 'continuously', meaning: '지속적으로', grade: 4, teacher: true },
        ],
        teacherFocus: [
          { phrase: 'connected', meaning: '연결된', grade: 4, teacher: true },
          { phrase: 'device', meaning: '기기, 장치', grade: 4, teacher: true },
        ],
      },
      {
        en: "The digital twin becomes a real-time accurate copy of a physical object's properties and states.",
        ko: '디지털 트윈은 물리적 객체의 속성과 상태에 대한 정확한 실시간 복사본이 된다.',
        focus: [
          { phrase: 'properties', meaning: '속성', grade: 2, teacher: true },
        ],
        teacherFocus: [],
      },
      {
        en: 'For instance, digital twins of physical assets such as power-generation turbines, jet engines, and train engines are becoming common when the assets are very valuable and when downtime would be very costly.',
        ko: '예를 들어, 발전 터빈, 제트 엔진, 기차 엔진과 같은 물리적 자산의 디지털 트윈은 자산이 매우 가치 있고 가동 중단 비용이 매우 클 때 일반화되고 있다.',
        focus: [
          { phrase: 'downtime', meaning: '비가동 시간', grade: 1, teacher: true },
          { phrase: 'costly', meaning: '비용이 많이 드는', grade: 3, teacher: true },
        ],
        teacherFocus: [
          { phrase: 'power-generation', meaning: '발전용의', grade: 4, teacher: true },
          { phrase: 'turbines', meaning: '터빈 (turbine)', grade: 4, teacher: true },
          { phrase: 'common', meaning: '흔한, 일반적인', grade: 4, teacher: true },
        ],
      },
    ],
  },
  {
    id: 'mock-2026-09-36',
    source: '모의고사',
    collection: '2026년 9월 · 36번',
    label: '지문 16',
    title: 'Animals Anticipating Future Habitat Needs',
    topic: '현재의 필요뿐 아니라 미래의 양육 필요까지 예측해 서식지를 선택하는 동물',
    readMinutes: 4,
    published: true,
    sentences: [
      {
        en: 'The ability to select a set of surroundings suitable for foraging, shelter from predators, and the availability of mates is one of the most important determinants of biological success — measured as survival to reproductive age and the production of offspring.',
        ko: '먹이 찾아다니기, 천적으로부터의 은신처 그리고 짝을 만날 가능성에 적합한 일련의 환경을 선택하는 능력은 번식 연령까지의 생존과 새끼를 낳는 것으로 측정되는 생물학적 성공의 가장 중요한 결정 요소 중 하나이다.',
        focus: [
          { phrase: 'foraging', meaning: '먹이를 찾아다니는 것', grade: 1, teacher: true },
          { phrase: 'determinants', meaning: '결정 요소', grade: 1, teacher: true },
          { phrase: 'offspring', meaning: '새끼', grade: 2, teacher: true },
        ],
        teacherFocus: [
          { phrase: 'surroundings', meaning: '환경', grade: 4, teacher: true },
          { phrase: 'shelter', meaning: '은신처', grade: 4, teacher: true },
          { phrase: 'predators', meaning: '포식자, 천적', grade: 4, teacher: true },
          { phrase: 'availability', meaning: '이용 가능성', grade: 4, teacher: true },
          { phrase: 'mates', meaning: '짝', grade: 4, teacher: true },
          { phrase: 'biological', meaning: '생물학적인', grade: 4, teacher: true },
          { phrase: 'success', meaning: '성공', grade: 4, teacher: true },
          { phrase: 'reproductive', meaning: '번식의, 생식의', grade: 4, teacher: true },
          { phrase: 'age', meaning: '연령, 나이', grade: 4, teacher: true },
        ],
      },
      {
        en: 'Many studies have shown that not only do animals have a remarkable ability to seek out the best available locations for the necessities of life, but that they are able to anticipate how a setting will serve their future needs.',
        ko: '많은 연구는 동물이 삶의 필수 요소들을 찾기 위해 이용 가능한 최적의 장소를 찾아내는 놀라운 능력을 갖추고 있을 뿐만 아니라, 환경이 자신들의 미래의 필요를 어떻게 충족시킬지 예측할 수 있다는 것을 보여 주어 왔다.',
        focus: [
          { phrase: 'necessities', meaning: '필수 요소, 필수품 (necessity)', grade: 3 },
          { phrase: 'anticipate', meaning: '예측하다', grade: 2, isKeyword: true, teacher: true },
        ],
        teacherFocus: [
          { phrase: 'seek out', meaning: '찾아내다', grade: 4, teacher: true },
        ],
      },
      {
        en: 'For example, the black-throated green warbler, a small songbird that nests in spruce forests of eastern North America, establishes territories preferentially among the red spruce trees early in the summer months, even though these trees offer less food than the neighboring white spruce trees.',
        ko: '예를 들어, 북미 동부의 가문비나무 숲에 둥지를 트는 작은 명금류인 검은가슴푸른솔새는 붉은 가문비나무들이 인접한 흰 가문비나무보다 먹이를 적게 제공함에도, 이른 여름 몇 달 동안에 우선적으로 붉은 가문비나무 사이에 활동 영역을 형성한다.',
        focus: [
          { phrase: 'territories', meaning: '영역, 활동 영역 (territory)', grade: 3, isKeyword: true },
          { phrase: 'preferentially', meaning: '우선적으로', grade: 1, teacher: true },
        ],
        teacherFocus: [],
      },
      {
        en: 'Later, though, when nests are built and hungry baby birds need nourishment, it is the red spruce forest that offers the easier pickings.',
        ko: '그러나 나중에 둥지가 지어지고 배고픈 어린 새들이 먹이가 필요할 때, 더 쉽게 채집물을 제공하는 곳은 바로 붉은 가문비나무 숲이다.',
        focus: [
          { phrase: 'nourishment', meaning: '영양분', grade: 2, teacher: true },
          { phrase: 'pickings', meaning: '채집물, 얻을 것', grade: 1 },
        ],
        teacherFocus: [],
      },
      {
        en: 'Somehow, the warbler has been guided to settle in locations that will suit its future parenting needs better than its present ones.',
        ko: '어떻게든, 그 솔새는 현재의 필요보다 미래의 양육 필요에 더 적합할 장소에 자리를 잡도록 유도되었다.',
        focus: [
          { phrase: 'suit', meaning: '~에 적합하다', grade: 4, isKeyword: true },
        ],
        teacherFocus: [
          { phrase: 'settle', meaning: '자리를 잡다', grade: 4, teacher: true },
          { phrase: 'parenting', meaning: '양육', grade: 4, teacher: true },
          { phrase: 'needs', meaning: '필요, 요구', grade: 4, teacher: true },
        ],
      },
    ],
  },
  {
    id: 'mock-2026-09-37',
    source: '모의고사',
    collection: '2026년 9월 · 37번',
    label: '지문 17',
    title: 'Language as a Manifestation of Culture',
    topic: '개인주의와 집단주의 문화에 따라 달라지는 언어와 의사소통 양식',
    readMinutes: 5,
    published: true,
    sentences: [
      {
        en: 'Language is a manifestation of culture.',
        ko: '언어는 문화의 발현이다.',
        focus: [
          { phrase: 'manifestation', meaning: '발현', grade: 1, isKeyword: true, teacher: true },
        ],
        teacherFocus: [],
      },
      {
        en: 'At different language acquisition stages, children do not learn language per se; rather they learn the various patterns and styles of language interaction that enable them to function as competent communicators in different situational contexts.',
        ko: '언어 습득의 여러 단계에서 아이들은 언어 그 자체만을 배우지 않는다. 그보다는 다양한 상황적 맥락 속에서 유능한 소통가로서 제 역할을 할 수 있게 해주는 언어적 상호작용의 다양한 패턴과 양식을 배운다.',
        focus: [
          { phrase: 'language acquisition', meaning: '언어 습득', grade: 2, teacher: true },
          { phrase: 'per se', meaning: '그 자체로', grade: 1, teacher: true },
          { phrase: 'competent', meaning: '유능한', grade: 2 },
        ],
        teacherFocus: [
          { phrase: 'interaction', meaning: '상호작용', grade: 4, teacher: true },
          { phrase: 'function as', meaning: '~의 역할을 하다', grade: 4, teacher: true },
          { phrase: 'communicators', meaning: '소통자 (communicator)', grade: 4, teacher: true },
          { phrase: 'situational', meaning: '상황적인', grade: 4, teacher: true },
          { phrase: 'contexts', meaning: '맥락 (context)', grade: 4, teacher: true },
        ],
      },
      {
        en: 'They develop a culture-specific communication style that is, for example, direct and explicit in individualistic cultures or indirect and implicit in collectivistic cultures.',
        ko: '그들은 문화 특유의 의사소통 양식을 발달시키는데, 예를 들어 개인주의 문화에서는 직접적이고 명시적이나, 집단주의 문화에서는 간접적이고 암시적이다.',
        focus: [
          { phrase: 'explicit', meaning: '명시적인', grade: 2, isKeyword: true },
          { phrase: 'implicit', meaning: '암시적인', grade: 2, isKeyword: true },
        ],
        teacherFocus: [
          { phrase: 'culture-specific', meaning: '문화 특유의', grade: 4, teacher: true },
          { phrase: 'direct', meaning: '직접적인', grade: 4, teacher: true },
          { phrase: 'indirect', meaning: '간접적인', grade: 4, teacher: true },
          { phrase: 'individualistic', meaning: '개인주의적인', grade: 4, teacher: true },
          { phrase: 'collectivistic', meaning: '집단주의적인', grade: 4, teacher: true },
        ],
      },
      {
        en: 'Examples of words linked with the direct style are categorical words like absolutely, certainly, or positively.',
        ko: "직접적인 양식과 연결된 단어의 사례로는 '전적으로(absolutely)', '확실히(certainly)', 또는 '분명히(positively)'와 같은 단정적인 단어들이 있다.",
        focus: [
          { phrase: 'categorical', meaning: '단정적인', grade: 1, teacher: true },
        ],
        teacherFocus: [],
      },
      {
        en: 'By contrast, the cultural assumptions of interdependence and harmony require that collectivists limit themselves to implicit and even ambiguous use of words, using terms like maybe, perhaps, or probably.',
        ko: "대조적으로, 상호 의존과 화합이라는 문화적 전제는 집단주의자들이 '어쩌면(maybe)', '아마도(perhaps)', 혹은 '그럴지도(probably)'와 같은 표현을 쓰면서 암시적이고 심지어 모호한 어휘 사용으로 스스로를 제한하도록 요구한다.",
        focus: [
          { phrase: 'interdependence', meaning: '상호 의존', grade: 2, teacher: true },
          { phrase: 'ambiguous', meaning: '모호한', grade: 2, teacher: true },
        ],
        teacherFocus: [
          { phrase: 'By contrast', meaning: '대조적으로', grade: 4, teacher: true },
          { phrase: 'harmony', meaning: '화합', grade: 4, teacher: true },
        ],
      },
      {
        en: 'The English language is the only language in the world that spells I with a capital letter.',
        ko: "영어는 전 세계에서 'I'를 대문자로 표기하는 유일한 언어이다.",
        focus: [
          { phrase: 'capital letter', meaning: '대문자', grade: 5, isKeyword: true, teacher: true },
        ],
        teacherFocus: [],
      },
      {
        en: 'This phenomenon may reflect the fact that the roots of individualism are in England.',
        ko: '이러한 현상은 개인주의의 뿌리가 잉글랜드에 있다는 사실을 반영하는 것일 수도 있다.',
        focus: [{ phrase: 'phenomenon', meaning: '현상', grade: 3 }],
      },
      {
        en: 'There is no Japanese equivalent for the English I.',
        ko: "영어의 'I'에 상응하는 일본어 표현은 존재하지 않는다.",
        focus: [
          { phrase: 'equivalent', meaning: '상응하는 표현', grade: 2, teacher: true },
        ],
        teacherFocus: [],
      },
      {
        en: "Different words are used to refer to the self, depending on the social situation, the speaker's gender, age, and the other social attributes relative to the listener.",
        ko: '사회적 상황, 화자의 성별과 나이, 그리고 청자에 대한 여타의 사회적 속성들에 따라 각기 다른 단어들이 자신을 지칭하는 데 사용된다.',
        focus: [
          { phrase: 'refer to', meaning: '~을 지칭하다', grade: 4 },
          { phrase: 'attributes', meaning: '속성, 특성 (attribute)', grade: 2 },
        ],
        teacherFocus: [
          { phrase: 'social', meaning: '사회적인', grade: 4, teacher: true },
        ],
      },
    ],
  },
  {
    id: 'mock-2026-09-38',
    source: '모의고사',
    collection: '2026년 9월 · 38번',
    label: '지문 18',
    title: 'Density, Crowding, and Intensified Moods',
    topic: '밀도와 혼잡성의 구분 및 혼잡성이 기분과 행동을 강화하는 방식',
    readMinutes: 5,
    published: true,
    sentences: [
      {
        en: 'Environmental psychologists make a distinction between the physical measurement of density (how many people are in a particular space) and crowding (the psychological feeling of not having enough space).',
        ko: '환경심리학자들은 밀도(특정 장소에 얼마나 많은 사람들이 있는가)의 물리적 측정과 혼잡성(공간이 충분치 않다는 심리적 감정)을 구분한다.',
        focus: [
          { phrase: 'make a distinction between', meaning: '~을 구분하다', grade: 3 },
          { phrase: 'density', meaning: '밀도', grade: 3, isKeyword: true, teacher: true },
        ],
        teacherFocus: [
          { phrase: 'crowding', meaning: '혼잡성', grade: 4, teacher: true },
        ],
      },
      {
        en: 'Usually, high density is needed for the phenomenon of crowding, which makes people experience sensory overload, a lack of control, and rising stress and anxiety.',
        ko: '대개 높은 밀도는 혼잡 현상이 요구되고, 이는 사람들이 감각적 과부하, 통제 결여와 증가하는 스트레스와 불안을 경험하게 한다.',
        focus: [
          { phrase: 'sensory overload', meaning: '감각 과부하', grade: 2, teacher: true },
        ],
        teacherFocus: [
          { phrase: 'lack', meaning: '부족, 결핍', grade: 4, teacher: true },
          { phrase: 'control', meaning: '통제력', grade: 4, teacher: true },
        ],
      },
      {
        en: "However, some psychologists see crowding as neutral rather than invariably negative, and believe that people's moods and behaviors intensify as density increases.",
        ko: '하지만 몇몇 심리학자들은 혼잡성을 변함없이 부정적인 것으로 보기보다 중립적으로 보고, 밀도가 올라감에 따라 사람들의 기분과 행동도 강화된다는 것을 믿는다.',
        focus: [
          { phrase: 'invariably', meaning: '변함없이', grade: 1, teacher: true },
          { phrase: 'intensify', meaning: '강화되다', grade: 2, isKeyword: true, teacher: true },
        ],
        teacherFocus: [
          { phrase: 'neutral', meaning: '중립적인', grade: 4, teacher: true },
        ],
      },
      {
        en: 'So if an individual is looking forward to a concert, say, the feeling of crowding enhances their enjoyment of the performance.',
        ko: '그래서, 예를 들어, 한 개인이 콘서트를 기대하고 있다면, 혼잡성의 느낌은 공연의 즐거움을 높인다.',
        focus: [
          { phrase: 'enhances', meaning: '높이다', grade: 3, teacher: true },
        ],
        teacherFocus: [
          { phrase: 'looking forward to', meaning: '기대하는', grade: 4, teacher: true },
        ],
      },
      {
        en: "But if they are dreading an event, crowding will make the person's experience of it even worse.",
        ko: '그러나 만약 그들이 행사를 두려워하고 있다면, 혼잡성은 개인의 그것을 겪는 경험을 훨씬 더 나쁘게 만들 것이다.',
        focus: [
          { phrase: 'dreading', meaning: '두려워하다 (dread)', grade: 2 },
        ],
        teacherFocus: [],
      },
      {
        en: 'Put into a community setting, crowding may accentuate the dominant behavior — an aggressive group may turn violent as density rises.',
        ko: '공동체 환경에 넣어보면, 혼잡성은 지배적 행동을 두드러지게 하는데, 공격적인 집단이 밀도가 올라감에 따라 폭력적으로 될 수 있다.',
        focus: [
          { phrase: 'accentuate', meaning: '두드러지게 하다', grade: 1, teacher: true },
          { phrase: 'dominant', meaning: '지배적인', grade: 3 },
        ],
        teacherFocus: [
          { phrase: 'behavior', meaning: '행동', grade: 4, teacher: true },
          { phrase: 'violent', meaning: '폭력적인', grade: 4, teacher: true },
        ],
      },
      {
        en: 'Conversely, creating positive social spaces such as parks and pedestrian areas in high-density urban environments may help to lift the general mood and defuse tension.',
        ko: '반대로 높은 밀도의 도시 환경에 있는 공원이나 보행 구역과 같은 긍정적인 사회적 공간은 전체적인 기분을 올리고 긴장감을 완화하는 것을 도울 수 있다.',
        focus: [
          { phrase: 'Conversely', meaning: '반대로', grade: 2, teacher: true },
          { phrase: 'defuse', meaning: '완화하다, 진정시키다', grade: 1 },
        ],
        teacherFocus: [
          { phrase: 'pedestrian', meaning: '보행자의, 보행', grade: 4, teacher: true },
          { phrase: 'areas', meaning: '구역, 지역', grade: 4, teacher: true },
          { phrase: 'lift the general mood', meaning: '전반적인 기분을 북돋우다', grade: 4, teacher: true },
          { phrase: 'tension', meaning: '긴장', grade: 4, teacher: true },
        ],
      },
    ],
  },
  {
    id: 'mock-2026-09-39',
    source: '모의고사',
    collection: '2026년 9월 · 39번',
    label: '지문 19',
    title: 'Organizational Exclusion and Precautions',
    topic: '조직 배제의 악순환과 업무 성과를 위한 예방 조치의 필요성',
    readMinutes: 4,
    published: true,
    sentences: [
      {
        en: 'Exclusion is a state that is ignored by the organization psychologists.',
        ko: '배제는 조직 심리학자들에 의해 간과되는 상태이다.',
        focus: [
          { phrase: 'Exclusion', meaning: '배제', grade: 3, isKeyword: true, teacher: true },
        ],
        teacherFocus: [],
      },
      {
        en: 'Therefore, it is possible that precautions regarding organizational exclusion are not taken.',
        ko: '따라서 조직 배제에 관한 예방 조치가 취해지지 않을 가능성이 있다.',
        focus: [
          { phrase: 'precautions', meaning: '예방 조치', grade: 2, isKeyword: true, teacher: true },
          { phrase: 'regarding', meaning: '~에 관한', grade: 3 },
        ],
        teacherFocus: [
          { phrase: 'organizational', meaning: '조직의', grade: 4, teacher: true },
          { phrase: 'exclusion', meaning: '배제', grade: 4, teacher: true },
        ],
      },
      {
        en: 'Individuals react to organizational exclusion by trying to strengthen their basic needs, which are threatened.',
        ko: '개인들은 위협 받는 그들의 기본적인 욕구를 강화하려고 노력함으로써 조직 배제에 반응한다.',
        focus: [
          { phrase: 'strengthen', meaning: '강화하다', grade: 4, teacher: true },
        ],
        teacherFocus: [],
      },
      {
        en: 'Positive social behaviors develop belonging and self-respect.',
        ko: '긍정적인 사회적 행동은 소속감과 자기 존중을 발달시킨다.',
        focus: [
          { phrase: 'belonging', meaning: '소속감', grade: 3, teacher: true },
        ],
        teacherFocus: [
          { phrase: 'self-respect', meaning: '자기 존중', grade: 4, teacher: true },
        ],
      },
      {
        en: 'The likelihood that individuals who try to adapt to positive social behaviors will experience organizational exclusion decreases.',
        ko: '긍정적인 사회적 행동에 적응하려고 노력하는 개인들이 조직 배제를 경험할 가능성은 낮아진다.',
        focus: [
          { phrase: 'likelihood', meaning: '가능성', grade: 2, teacher: true },
          { phrase: 'adapt to', meaning: '~에 적응하다', grade: 4, teacher: true },
        ],
        teacherFocus: [],
      },
      {
        en: 'However, individuals may be faced with more exclusion when they cannot adapt to a group.',
        ko: '그러나, 개인들이 집단에 적응하지 못할 때 그들은 더 많은 배제를 직면하게 될 수도 있다.',
        focus: [
          { phrase: 'be faced with', meaning: '~에 직면하다', grade: 3, teacher: true },
        ],
        teacherFocus: [],
      },
      {
        en: 'When excluded individuals grow away from communication and social activities, their contribution to the organization they are in may decrease.',
        ko: '배제된 개인들이 의사소통 및 사회 활동과 멀어질 때, 그들이 속한 조직에 대한 기여도는 감소할 수도 있다.',
        focus: [
          { phrase: 'contribution', meaning: '기여도, 공헌', grade: 3 },
        ],
        teacherFocus: [],
      },
      {
        en: 'When this situation is not avoided, exclusion increases even more and strongly affects the performance of the employee in a negative way.',
        ko: '이러한 상황을 피하지 못할 경우, 배제는 훨씬 더 늘어나고 직원 성과에 부정적인 방식으로 강하게 영향을 미친다.',
        focus: [
          { phrase: 'performance', meaning: '성과', grade: 3, isKeyword: true, teacher: true },
        ],
        teacherFocus: [],
      },
      {
        en: 'Precautions need to be taken regarding organizational exclusion, which is very important for business.',
        ko: '조직 배제에 관한 예방 조치는 취해져야 할 필요가 있는데, 이는 업무에서 매우 중요하다.',
        focus: [],
      },
    ],
  },
  {
    id: 'mock-2026-09-40',
    source: '모의고사',
    collection: '2026년 9월 · 40번',
    label: '지문 20',
    title: 'Pure Good Deeds vs. Concern About Appearances',
    topic: '겉모습보다 선행 그 자체에 집중할 때 커지는 미래의 선행 동기',
    readMinutes: 5,
    published: true,
    sentences: [
      {
        en: 'Our adult brains retain a preference for perpetuating good, fair behavior.',
        ko: '우리의 성인 뇌는 선하고 공정한 행동을 영속시키는 것에 대한 선호를 유지한다.',
        focus: [
          { phrase: 'retain', meaning: '유지하다, 보유하다', grade: 2 },
          { phrase: 'perpetuating', meaning: '영속시키는 것', grade: 1, isKeyword: true, teacher: true },
        ],
        teacherFocus: [
          { phrase: 'preference', meaning: '선호', grade: 4, teacher: true },
        ],
      },
      {
        en: 'Simply perceiving ourselves as people who do good deeds and behaving accordingly motivates us to do greater good in the future.',
        ko: '단순히 우리 자신을 좋은 행위를 하는 사람으로 인식하고 그에 맞춰 행동하는 것만으로도 우리가 미래에 더 큰 선을 행하도록 동기를 부여한다.',
        focus: [
          { phrase: 'perceiving', meaning: '인식하는 것', grade: 3, teacher: true },
          { phrase: 'accordingly', meaning: '그에 맞춰, 그에 따라', grade: 2 },
        ],
        teacherFocus: [
          { phrase: 'behaving', meaning: '행동하는 (behave)', grade: 4, teacher: true },
          { phrase: 'motivates', meaning: '동기를 부여하다', grade: 4, teacher: true },
        ],
      },
      {
        en: "In one paid study of one hundred college students, subjects who wrote down a list of past good deeds and were then asked to donate money to a charity gave, on average, over half the earnings they'd made from the study — almost twice as much as those who had been instructed to recall previous bad deeds.",
        ko: '100명의 대학생을 대상으로 한 보수가 지급되는 한 연구에서, 과거 좋은 행위의 목록을 작성한 후 자선 단체에 기부할 것을 요청받은 피실험자들은 평균적으로 연구를 통해 번 수익의 절반 이상을 기부했다. 이는 이전의 나쁜 행위를 회상하도록 지시받았던 사람들보다 거의 두 배였다.',
        focus: [
          { phrase: 'subjects', meaning: '피실험자들', grade: 2, teacher: true },
          { phrase: 'charity', meaning: '자선 단체', grade: 5, teacher: true },
          { phrase: 'recall', meaning: '회상하다', grade: 3, teacher: true },
        ],
        teacherFocus: [
          { phrase: 'wrote down', meaning: '적었다', grade: 4, teacher: true },
          { phrase: 'donate', meaning: '기부하다', grade: 4, teacher: true },
          { phrase: 'on average', meaning: '평균적으로', grade: 4, teacher: true },
          { phrase: 'earnings', meaning: '수익', grade: 4, teacher: true },
        ],
      },
      {
        en: "In addition, subjects who'd taken pains to describe not only how they'd been nice to others but how people responded were likely to donate significantly less than those who focused purely on the actions themselves.",
        ko: '게다가, 자신이 타인에게 얼마나 친절했는지뿐만 아니라 사람들이 어떻게 반응했는지까지 공들여 묘사했던 피실험자들은, 순수하게 행위 그 자체에만 초점을 둔 사람들보다 훨씬 적게 기부하는 경향이 있었다.',
        focus: [
          { phrase: 'taken pains to', meaning: '~하는 데 공을 들인', grade: 1, teacher: true },
        ],
        teacherFocus: [
          { phrase: 'purely', meaning: '순수하게, 오로지', grade: 4, teacher: true },
        ],
      },
      {
        en: 'In other words, people who seemed concerned about appearances (e.g., the impact of their good deed, as much as the deed itself) were less generous than those who cared more about doing good for its own sake.',
        ko: '다시 말해서, 겉모습(예를 들어, 좋은 행위 그 자체만큼이나 자신의 좋은 행위가 미칠 영향력)에 신경을 쓰는 것처럼 보이는 사람들은, 선을 그 자체를 위해 행하는 것에 더 마음을 쓰는 사람들보다 덜 관대했다.',
        focus: [
          { phrase: 'appearances', meaning: '겉모습', grade: 3, isKeyword: true, teacher: true },
          { phrase: 'generous', meaning: '관대한', grade: 4, isKeyword: true, teacher: true },
          { phrase: 'for its own sake', meaning: '그 자체를 위해', grade: 1, isKeyword: true, teacher: true },
        ],
        teacherFocus: [],
      },
    ],
  },
  {
    id: 'mock-2026-09-41-42',
    source: '모의고사',
    collection: '2026년 9월 · 41~42번',
    label: '지문 21',
    title: 'Fostering Human Agency in Designed Digital Spaces',
    topic: '알고리즘이 설계한 디지털 환경에서 인간의 주체성을 기르고 보호하기',
    readMinutes: 6,
    published: true,
    sentences: [
      {
        en: 'The concept of "choice architecture," popularized in behavioral economics, highlights how the design of the environment in which choices are made can significantly influence the decisions people make.',
        ko: "행동 경제학에서 대중화된 '선택 구조'라는 개념은 선택이 이루어지는 환경의 설계가 사람들이 내리는 결정에 어떻게 큰 영향을 미칠 수 있는지를 강조한다.",
        focus: [
          { phrase: 'behavioral economics', meaning: '행동 경제학', grade: 2, teacher: true },
          { phrase: 'highlights', meaning: '강조하다', grade: 3, teacher: true },
        ],
        teacherFocus: [
          { phrase: 'choice architecture', meaning: '선택 구조', grade: 4, teacher: true },
        ],
      },
      {
        en: 'Algorithms are, in essence, sophisticated architects of our digital environments.',
        ko: '알고리즘은 본질적으로 우리 디지털 환경의 정교한 설계자이다.',
        focus: [
          { phrase: 'in essence', meaning: '본질적으로', grade: 2 },
          { phrase: 'sophisticated', meaning: '정교한', grade: 2, teacher: true },
        ],
        teacherFocus: [],
      },
      {
        en: 'By curating what we see, what we are recommended, and what options are presented to us, they subtly, and sometimes not so subtly, nudge us towards particular paths.',
        ko: '우리가 무엇을 보고, 무엇을 추천받으며, 어떤 옵션이 우리에게 제시되는지를 선별함으로써, 그것들은 미묘하게, 때로는 그렇게 미묘하지 않게 우리를 특정 경로로 향하도록 가볍게 자극한다.',
        focus: [
          { phrase: 'curating', meaning: '선별하는 것', grade: 2, teacher: true },
          { phrase: 'subtly', meaning: '미묘하게', grade: 2, teacher: true },
          { phrase: 'nudge', meaning: '가볍게 유도하다', grade: 1, isKeyword: true, teacher: true },
        ],
        teacherFocus: [],
      },
      {
        en: 'While nudges can be used for beneficial purposes, such as encouraging healthier habits, they also carry the potential for manipulation, particularly when the underlying objectives of the architects are not aligned with the well-being or autonomy of the individual.',
        ko: '넛지(가벼운 자극)는 더 건강한 습관을 권장하는 것과 같이 유익한 목적으로 사용될 수 있지만, 특히 설계자의 잠재적인 목표가 개인의 복지나 자율성과 일치하지 않을 때 그것들은 조작의 가능성 또한 내포하고 있다.',
        focus: [
          { phrase: 'manipulation', meaning: '조작', grade: 2, isKeyword: true, teacher: true },
          { phrase: 'aligned with', meaning: '~와 일치하는', grade: 1, teacher: true },
          { phrase: 'autonomy', meaning: '자율성', grade: 1, isKeyword: true, teacher: true },
        ],
        teacherFocus: [
          { phrase: 'beneficial', meaning: '유익한', grade: 4, teacher: true },
          { phrase: 'purposes', meaning: '목적 (purpose)', grade: 4, teacher: true },
          { phrase: 'underlying', meaning: '이면에 깔린, 근본적인', grade: 4, teacher: true },
          { phrase: 'objectives', meaning: '목표 (objective)', grade: 4, teacher: true },
        ],
      },
      {
        en: 'The question then becomes: how can we cultivate and protect our human agency in an increasingly algorithmic world?',
        ko: '그러면 질문은 다음과 같다. 점점 더 알고리즘화되는 세상에서 우리는 어떻게 인간의 주체성을 기르고 보호할 수 있을까?',
        focus: [
          { phrase: 'cultivate', meaning: '기르다, 함양하다', grade: 2 },
          { phrase: 'human agency', meaning: '인간의 주체성', grade: 1, isKeyword: true, teacher: true },
        ],
        teacherFocus: [],
      },
      {
        en: 'It requires a conscious effort to maintain critical engagement with the technologies we use.',
        ko: '그것은 우리가 사용하는 기술과 비판적인 관계를 유지하려는 의식적인 노력을 필요로 한다.',
        focus: [
          { phrase: 'critical engagement', meaning: '비판적인 관계, 비판적 참여', grade: 2 },
        ],
        teacherFocus: [
          { phrase: 'conscious', meaning: '의식적인', grade: 4, teacher: true },
          { phrase: 'effort', meaning: '노력', grade: 4, teacher: true },
        ],
      },
      {
        en: 'It means actively seeking out diverse perspectives, challenging algorithmic recommendations, and making deliberate choices that go against the predicted grain.',
        ko: '이는 적극적으로 다양한 관점을 찾고, 알고리즘의 추천에 도전하며, 예측된 흐름에 반하는 의도적인 선택을 하는 것을 의미한다.',
        focus: [
          { phrase: 'deliberate', meaning: '의도적인, 신중한', grade: 2 },
          { phrase: 'go against the predicted grain', meaning: '예측된 흐름을 거스르다', grade: 1, teacher: true },
        ],
        teacherFocus: [
          { phrase: 'seeking out', meaning: '찾아 나서는', grade: 4, teacher: true },
          { phrase: 'diverse', meaning: '다양한', grade: 4, teacher: true },
          { phrase: 'perspectives', meaning: '관점 (perspective)', grade: 4, teacher: true },
          { phrase: 'challenging', meaning: '도전하는', grade: 4, teacher: true },
          { phrase: 'choices', meaning: '선택', grade: 4, teacher: true },
        ],
      },
      {
        en: 'It involves cultivating a healthy skepticism towards the seemingly objective outputs of algorithms and remembering that these systems are designed by humans with specific goals, and that their data is a reflection of past realities, not necessarily a prescription for future flourishing.',
        ko: '그것은 알고리즘의 겉보기에 객관적인 결과물에 대해 건전한 회의론을 기르고, 이러한 시스템이 특정 목표를 가진 인간에 의해 설계되었으며, 그 데이터는 과거 현실의 반영일 뿐 반드시 미래의 번영을 위한 처방은 아니라는 점을 기억하는 것을 포함한다.',
        focus: [
          { phrase: 'skepticism', meaning: '회의론', grade: 1, isKeyword: true, teacher: true },
          { phrase: 'prescription', meaning: '처방', grade: 2, teacher: true },
          { phrase: 'flourishing', meaning: '번영', grade: 1, teacher: true },
        ],
        teacherFocus: [
          { phrase: 'seemingly', meaning: '겉보기에는', grade: 4, teacher: true },
          { phrase: 'objective', meaning: '객관적인', grade: 4, teacher: true },
          { phrase: 'reflection', meaning: '반영', grade: 4, teacher: true },
        ],
      },
    ],
  },
]
