import type { TitleQuestion } from './types'

export const titleBankTextbook: TitleQuestion[] = [
  // =========================================================================
  // Lesson 2: tb-neungyul-2-l2 (Science Is for Everyone / Classifying Galaxies / Chasing Steve)
  // =========================================================================
  {
    id: 'tb-neungyul-2-l2:en:1',
    passageId: 'tb-neungyul-2-l2',
    lang: 'en',
    style: 'title',
    options: [
      {
        text: 'How Volunteers Classified Millions of Galaxies Through Galaxy Zoo',
        isCorrect: false,
        trapType: 'too-narrow',
        reason: '지엽적 함정: 2과 전체가 아니라 두 번째 소제목인 Galaxy Zoo 은하 분류 사례에만 초점을 맞춘 선지입니다.',
      },
      {
        text: 'Why Scientific Breakthroughs Depend Strictly on Academic Degrees',
        isCorrect: false,
        trapType: 'polarity-flip',
        reason: '논지 반전 함정: 전문 학위가 없어도 시민 과학자들이 위대한 발견에 기여할 수 있다는 글의 핵심 주장을 정반대로 뒤집었습니다.',
      },
      {
        text: 'Citizen Scientists: How Ordinary People Advance Scientific Discovery',
        isCorrect: true,
        reason: '정답: 과학은 전문가만의 영역이 아니며 Galaxy Zoo와 STEVE 사례처럼 평범한 시민도 과학 발전에 기여한다는 2과 전체의 주제를 정확히 포괄합니다.',
      },
      {
        text: 'A Century of Major Discoveries in Modern Astrophysics and Space Physics',
        isCorrect: false,
        trapType: 'too-broad',
        reason: '과도한 일반화 함정: 천체물리학 전반의 100년 역사를 다루는 것이 아니라 시민 과학자의 참여와 협력에 초점을 맞춘 글입니다.',
      },
      {
        text: 'Best Camera Settings and Travel Routes for Photographing Northern Lights',
        isCorrect: false,
        trapType: 'topic-drift',
        reason: '주제 이탈 함정: 오로라 사진 촬영이라는 핵심어를 차용했지만 여행·촬영 기법 안내로 주제가 벗어났습니다.',
      },
    ],
  },
  {
    id: 'tb-neungyul-2-l2:en:2',
    passageId: 'tb-neungyul-2-l2',
    lang: 'en',
    style: 'gist',
    options: [
      {
        text: 'Curious non-experts can collaborate with researchers to achieve remarkable scientific progress.',
        isCorrect: true,
        reason: '정답: 호기심 있는 비전문가들이 전문가와 협력해 은하 분류와 대기 현상 발견 같은 뛰어난 과학적 진전을 이룬다는 2과 전체의 요지를 정확히 담고 있습니다.',
      },
      {
        text: 'Canadian aurora chasers photographed a mysterious purple ribbon and named it STEVE.',
        isCorrect: false,
        trapType: 'too-narrow',
        reason: '지엽적 함정: 세 번째 소제목인 STEVE 발견 일화만 요약해 과 전체의 시민 과학 주제를 포괄하지 못합니다.',
      },
      {
        text: 'Internet crowdsourcing is reshaping global journalism, business, and public fundraising.',
        isCorrect: false,
        trapType: 'too-broad',
        reason: '과도한 일반화 함정: 크라우드소싱을 언론·경영·모금 전반으로 과도하게 확장해 과학 연구 협력이라는 본문 범위를 넘어섰습니다.',
      },
      {
        text: 'Amateur participation slows down astronomical research and lowers data reliability.',
        isCorrect: false,
        trapType: 'polarity-flip',
        reason: '논지 반전 함정: 시민 참여가 오히려 수년이 걸릴 분류를 단기간에 해내고 새로운 발견을 이끌었다는 본문 내용과 정반대입니다.',
      },
      {
        text: 'Artificial intelligence is rapidly replacing human volunteers in classifying space images.',
        isCorrect: false,
        trapType: 'topic-drift',
        reason: '주제 이탈 함정: 은하 이미지 분류와 자원봉사자라는 어휘를 섞었지만 본문에 없는 AI 대체 논의를 주장하고 있습니다.',
      },
    ],
  },
  {
    id: 'tb-neungyul-2-l2:ko:1',
    passageId: 'tb-neungyul-2-l2',
    lang: 'ko',
    style: 'title',
    options: [
      {
        text: '은하 분류 웹사이트 Galaxy Zoo의 클릭 인터페이스 설계 원리',
        isCorrect: false,
        trapType: 'too-narrow',
        reason: '지엽적 함정: 두 번째 소제목의 웹사이트 튜토리얼·클릭 방식이라는 세부 사항만 다뤄 2과 전체를 대표하지 못합니다.',
      },
      {
        text: '현대 우주 과학이 인류 문명 전반의 기술 혁신에 미친 역사적 영향',
        isCorrect: false,
        trapType: 'too-broad',
        reason: '과도한 일반화 함정: 인류 문명 전반의 우주 기술사라는 지나치게 광범위한 주제를 제시했습니다.',
      },
      {
        text: '캐나다 앨버타주에서 오로라를 선명하게 촬영하기 위한 최적의 계절과 장비',
        isCorrect: false,
        trapType: 'topic-drift',
        reason: '주제 이탈 함정: 본문의 오로라와 캐나다 앨버타라는 소재를 빌려왔지만 사진 촬영 가이드로 주제가 이탈했습니다.',
      },
      {
        text: '모두에게 열린 과학: 평범한 시민 과학자들이 일궈 낸 놀라운 발견',
        isCorrect: true,
        reason: '정답: 과학의 문턱을 낮추고 시민 과학자들이 은하 분류와 STEVE 현상 규명 등 실질적 과학 성과를 거둔다는 2과 전체의 주제를 포괄합니다.',
      },
      {
        text: '비전문가의 온라인 참여가 천문학 연구의 신뢰성을 훼손하는 이유',
        isCorrect: false,
        trapType: 'polarity-flip',
        reason: '논지 반전 함정: 시민 과학자들의 참여가 전문가들로부터 공로를 인정받고 연구를 진전시켰다는 논지를 정반대로 뒤집었습니다.',
      },
    ],
  },
  {
    id: 'tb-neungyul-2-l2:ko:2',
    passageId: 'tb-neungyul-2-l2',
    lang: 'ko',
    style: 'claim',
    options: [
      {
        text: 'NASA는 새로운 대기 현상에 공식 약칭을 붙이는 절차를 더욱 단순화해야 한다.',
        isCorrect: false,
        trapType: 'too-narrow',
        reason: '지엽적 함정: STEVE의 약칭 부여 과정이라는 한 대목에만 매몰되어 과 전체의 주장을 놓쳤습니다.',
      },
      {
        text: '과학은 전문가만의 전유물이 아니므로 평범한 시민도 호기심을 바탕으로 연구에 적극 참여할 수 있다.',
        isCorrect: true,
        reason: '정답: Galaxy Zoo와 STEVE 사례를 근거로 누구든 관심과 호기심만 있으면 시민 과학자로서 과학 발전에 동참할 수 있다는 2과 전체의 주장을 정확히 담았습니다.',
      },
      {
        text: '정부는 전문 과학자 양성을 위해 대학 이공계 학위 과정을 전면 개편해야 한다.',
        isCorrect: false,
        trapType: 'too-broad',
        reason: '과도한 일반화 함정: 본문은 대학 제도 개편이 아니라 일상 속 시민 과학 참여를 강조하고 있습니다.',
      },
      {
        text: '전문 연구 기관은 자료의 정확성을 지키기 위해 아마추어 관찰자의 제보를 배제해야 한다.',
        isCorrect: false,
        trapType: 'polarity-flip',
        reason: '논지 반전 함정: 전문가들이 시민들의 관찰과 분류를 적극 환영하고 협력했다는 본문과 정반대 주장입니다.',
      },
      {
        text: '청소년의 과학 흥미를 높이려면 애니메이션 영화보다 과학 다큐멘터리 시청을 권장해야 한다.',
        isCorrect: false,
        trapType: 'topic-drift',
        reason: '주제 이탈 함정: STEVE 이름의 유래로 언급된 애니메이션 영화를 차용해 본문과 무관한 매체 교육 주장을 만들었습니다.',
      },
    ],
  },

  // =========================================================================
  // Lesson 4: tb-neungyul-2-l4 (Breaking the Cycle / Right-to-Repair / Repairability Index / Repair Cafés)
  // =========================================================================
  {
    id: 'tb-neungyul-2-l4:en:1',
    passageId: 'tb-neungyul-2-l4',
    lang: 'en',
    style: 'title',
    options: [
      {
        text: 'How France Evaluates Smartphones Using a Color-Coded Repair Score',
        isCorrect: false,
        trapType: 'too-narrow',
        reason: '지엽적 함정: 4과의 네 소제목 중 프랑스의 수리 가능성 지수 한 부분만 다뤄 전체 해결책을 포괄하지 못합니다.',
      },
      {
        text: 'Why Replacing Old Electronics Is More Sustainable Than Fixing Them',
        isCorrect: false,
        trapType: 'polarity-flip',
        reason: '논지 반전 함정: 전자제품을 쉽게 버리고 교체하는 악순환을 끊고 수리해 오래 쓰자는 글의 핵심 논지와 정반대입니다.',
      },
      {
        text: 'Chemical Techniques for Extracting Precious Metals from Old Circuit Boards',
        isCorrect: false,
        trapType: 'topic-drift',
        reason: '주제 이탈 함정: 전자 폐기물과 재활용이라는 핵심어를 차용했지만 본문에 없는 금속 추출 화학 공정으로 벗어났습니다.',
      },
      {
        text: 'Global Policies to Eliminate Household Trash, Air Pollution, and Ocean Plastics',
        isCorrect: false,
        trapType: 'too-broad',
        reason: '과도한 일반화 함정: 대기오염과 해양 플라스틱까지 포함한 환경 문제 전반이 아니라 전자 폐기물과 수리 해법에 집중한 글입니다.',
      },
      {
        text: 'Ending the E-Waste Cycle: Making Electronics Easier to Repair Together',
        isCorrect: true,
        reason: '정답: 전자 폐기물 문제의 심각성과 함께 수리할 권리 운동, 수리 가능성 지수, 수리 카페 등 수리를 통한 해결책을 제시하는 4과 전체의 제목으로 알맞습니다.',
      },
    ],
  },
  {
    id: 'tb-neungyul-2-l4:en:2',
    passageId: 'tb-neungyul-2-l4',
    lang: 'en',
    style: 'claim',
    options: [
      {
        text: 'Volunteer-run Repair Cafés in Amsterdam should expand their weekend operating hours.',
        isCorrect: false,
        trapType: 'too-narrow',
        reason: '지엽적 함정: 마지막 소제목의 암스테르담 수리 카페 사례에만 국한된 지엽적 주장입니다.',
      },
      {
        text: 'To curb toxic e-waste, we must empower repairs through laws, transparent labels, and community action.',
        isCorrect: true,
        reason: '정답: 독성 전자 폐기물을 줄이기 위해 법제화(수리할 권리), 투명한 표시제(수리 가능성 지수), 공동체 실천(수리 카페)이 필요하다는 4과 전체의 주장을 완벽히 요약했습니다.',
      },
      {
        text: 'Manufacturers should restrict spare parts and manuals to official centers to protect device quality.',
        isCorrect: false,
        trapType: 'polarity-flip',
        reason: '논지 반전 함정: 제조사가 부품과 설명서를 소비자와 사설 수리점에 개방해야 한다는 본문의 주장을 정반대로 뒤집었습니다.',
      },
      {
        text: 'National governments must regulate corporate monopolies across all international consumer industries.',
        isCorrect: false,
        trapType: 'too-broad',
        reason: '과도한 일반화 함정: 전 산업 분야의 기업 독점 규제라는 지나치게 넓은 범위를 다루고 있습니다.',
      },
      {
        text: 'Consumers should erase personal data carefully before reselling or donating used laptops online.',
        isCorrect: false,
        trapType: 'topic-drift',
        reason: '주제 이탈 함정: 오래된 노트북 처리라는 소재를 활용했지만 개인정보 보안이라는 본문 밖 주제로 이탈했습니다.',
      },
    ],
  },
  {
    id: 'tb-neungyul-2-l4:ko:1',
    passageId: 'tb-neungyul-2-l4',
    lang: 'ko',
    style: 'title',
    options: [
      {
        text: '전자 폐기물 악순환을 끊는 길: 법·제도·공동체가 함께 여는 수리 문화',
        isCorrect: true,
        reason: '정답: 전자 폐기물 위기를 극복하기 위해 수리할 권리 법제화, 수리 가능성 지수, 수리 카페를 아우르는 4과 전체의 핵심 주제를 정확히 표현했습니다.',
      },
      {
        text: '5년 된 노트북 액정이 깨졌을 때 수리비와 교체비를 비교하는 방법',
        isCorrect: false,
        trapType: 'too-narrow',
        reason: '지엽적 함정: 도입부에 등장한 Liz의 노트북 고민이라는 단편적 일화만 제목으로 삼았습니다.',
      },
      {
        text: '전 세계 전자제품 제조 산업의 경제적 성장과 공급망 변천사',
        isCorrect: false,
        trapType: 'too-broad',
        reason: '과도한 일반화 함정: 전자산업 전반의 경제사·공급망을 다루는 것이 아니라 전자 폐기물 감축을 위한 수리 해법을 다룹니다.',
      },
      {
        text: '일회용 전자기기 설계 확대 덕분에 전 세계 전자 폐기물이 꾸준히 감소한 배경',
        isCorrect: false,
        trapType: 'polarity-flip',
        reason: '논지 반전 함정: 전자 폐기물이 2014년 이후 급증하고 있으며 수리하기 어려운 설계가 문제라는 본문과 정반대입니다.',
      },
      {
        text: '주요 스마트폰 브랜드별 배터리 수명과 무상 보증 기간 비교 분석',
        isCorrect: false,
        trapType: 'topic-drift',
        reason: '주제 이탈 함정: 스마트폰과 수명이라는 단어를 차용했지만 브랜드별 제품 비교라는 전혀 다른 주제로 벗어났습니다.',
      },
    ],
  },
  {
    id: 'tb-neungyul-2-l4:ko:2',
    passageId: 'tb-neungyul-2-l4',
    lang: 'ko',
    style: 'gist',
    options: [
      {
        text: '미국의 수리할 권리 운동은 주로 맞춤형 소프트웨어 접근 권한 확보만을 목표로 삼고 있다.',
        isCorrect: false,
        trapType: 'too-narrow',
        reason: '지엽적 함정: 수리할 권리 운동의 네 가지 요구 중 하나에만 국한해 과 전체의 요지를 놓쳤습니다.',
      },
      {
        text: '지속 가능한 미래를 위해서는 모든 생활 쓰레기의 매립과 소각을 즉각 전면 금지해야 한다.',
        isCorrect: false,
        trapType: 'too-broad',
        reason: '과도한 일반화 함정: 모든 생활 쓰레기 매립 금지라는 과도한 범위로 본문의 전자 폐기물 수리 대책을 왜곡했습니다.',
      },
      {
        text: '급증하는 전자 폐기물 문제를 해결하려면 수리할 권리 보장, 수리 정보 공개, 지역 공동체 수리 활동 등 다각적 노력이 필요하다.',
        isCorrect: true,
        reason: '정답: 4과의 네 소제목(전자 폐기물 위기, 수리할 권리 운동, 수리 가능성 지수, 수리 카페)을 모두 포괄하는 정확한 요지입니다.',
      },
      {
        text: '전자제품의 수명을 연장하려는 시도는 신제품 소비를 위축시켜 친환경 전환을 오히려 늦춘다.',
        isCorrect: false,
        trapType: 'polarity-flip',
        reason: '논지 반전 함정: 제품 수명 연장과 수리 활성화가 더 푸르고 지속 가능한 미래로 가는 길이라는 글의 요지를 정반대로 뒤집었습니다.',
      },
      {
        text: '중고 전자기기 거래 플랫폼을 활성화하면 소비자의 디지털 기기 구매 비용을 크게 줄일 수 있다.',
        isCorrect: false,
        trapType: 'topic-drift',
        reason: '주제 이탈 함정: 중고 전자기기와 소비자 비용이라는 연관 어휘를 섞었지만 본문이 다루지 않는 중고 거래 플랫폼 활성화로 주제가 이탈했습니다.',
      },
    ],
  },
]
