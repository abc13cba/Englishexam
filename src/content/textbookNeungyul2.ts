import type { Passage } from '../types'

/**
 * 영어Ⅱ 능률(오선영) 2과 & 4과 본문 전문 (소제목 포함)
 */
export const textbookNeungyul2Passages: Passage[] = [
  {
    id: 'tb-neungyul-2-l2',
    source: '교과서',
    collection: '영어Ⅱ · 2과',
    label: '2과',
    title: 'The World of Scientific Discovery',
    topic: '과학적 발견의 세계: 모두를 위한 시민 과학',
    readMinutes: 10,
    published: true,
    distractorTitles: [
      {
        en: 'Why Only Trained Experts Should Conduct Astronomy Research',
        ko: '왜 훈련된 전문가만이 천문학 연구를 수행해야 하는가',
      },
      {
        en: 'How Telescopes Replaced Human Eyes in Modern Space Exploration',
        ko: '현대 우주 탐사에서 망원경이 인간의 눈을 대체한 방법',
      },
      {
        en: 'The History of NASA Budgets and Government Space Funding',
        ko: 'NASA 예산과 정부 우주 연구 기금의 역사',
      },
      {
        en: 'Protecting Dark Skies from Urban Light Pollution',
        ko: '도시 빛 공해로부터 밤하늘 보호하기',
      },
    ],
    sentences: [
      {
        subheading: 'Science Is for Everyone',
        subheadingKo: '과학은 모두를 위한 것',
        en: 'When we think about science, we might consider it as a domain reserved exclusively for scientists in long, white lab coats who spend their days conducting experiments and analyzing data.',
        ko: '과학에 대해서 생각할 때, 우리는 그것을 실험을 하고 데이터를 분석하는데 나날을 보내는 길고 흰 실험실 가운을 입은 과학자들에게 독점적으로 지정된 영역이라고 생각할 수 있다.',
        focus: [
          { phrase: 'domain', meaning: '영역, 분야', grade: 2 },
          { phrase: 'exclusively', meaning: '독점적으로, 오로지', grade: 1 },
        ],
      },
      {
        en: 'They seem to have very little in common with ordinary people like us.',
        ko: '그들은 우리와 같은 평범한 사람들과 공통점이 거의 없는 것 같이 보인다.',
        focus: [{ phrase: 'ordinary', meaning: '평범한, 보통의', grade: 5, isKeyword: true }],
      },
      {
        en: 'However, this perception is far from the truth.',
        ko: '그러나 이러한 인식은 사실과 거리가 멀다.',
        focus: [{ phrase: 'perception', meaning: '인식, 지각', grade: 2 }],
      },
      {
        en: 'In reality, science belongs to everyone, and we all have the ability to play a role in the advancement of science.',
        ko: '사실은, 과학은 모두의 것이며, 우리는 모두 과학의 발전에 일조할 수 있는 능력이 있다.',
        focus: [{ phrase: 'advancement', meaning: '발전, 진보', grade: 3 }],
      },
      {
        en: 'There have been numerous citizen science projects in which ordinary people have made contributions to remarkable scientific accomplishments.',
        ko: '평범한 사람들이 놀라운 과학적 업적에 기여한 수많은 시민 과학 프로젝트들이 있었다.',
        focus: [
          { phrase: 'numerous', meaning: '수많은', grade: 3 },
          { phrase: 'accomplishments', meaning: '성취, 업적', grade: 2 },
        ],
      },
      {
        en: "Let's take a look at two of them.",
        ko: '그중 두 가지를 살펴보자.',
        focus: [],
      },
      // === Subheading 1: Classifying Galaxies ===
      {
        subheading: 'Classifying Galaxies',
        subheadingKo: '은하 분류하기',
        en: 'Kevin Schawinski was a young astronomy researcher studying black holes and the evolution of galaxies at the University of Oxford.',
        ko: 'Kevin Schawinski는 옥스퍼드 대학에서 블랙홀과 은하의 진화를 연구하는 젊은 천문학 연구원이었다.',
        focus: [{ phrase: 'evolution', meaning: '진화, 발전', grade: 3 }],
      },
      {
        en: 'This might sound exciting, but his job there was dull and time-consuming.',
        ko: '이것이 흥미롭게 들릴지도 모르지만, 그곳에서 그의 일은 따분하고 시간이 많이 걸리는 일이었다.',
        focus: [{ phrase: 'time-consuming', meaning: '시간이 많이 걸리는', grade: 3 }],
      },
      {
        en: 'He had to classify around one million images of galaxies according to their shape.',
        ko: '그는 약 백만 장의 은하 이미지를 모양에 따라 분류해야 했다.',
        focus: [{ phrase: 'classify', meaning: '분류하다', grade: 3, isKeyword: true }],
      },
      {
        en: 'Since they all looked similar but were actually shaped slightly differently, the best way to do this was to sort them while looking at each one individually.',
        ko: '그것들은 모두 비슷해 보이지만 사실 모양이 조금씩 달랐기 때문에, 그것을 해내는 가장 좋은 방법은 하나하나를 개별적으로 보면서 분류하는 것이었다.',
        focus: [{ phrase: 'individually', meaning: '개별적으로', grade: 4 }],
      },
      {
        en: 'Of course, this would require a tremendous amount of time.',
        ko: '물론, 이것은 엄청난 시간이 필요할 것이었다.',
        focus: [{ phrase: 'tremendous', meaning: '엄청난, 대단한', grade: 2 }],
      },
      {
        en: 'It took Schawinski a whole week to classify just 50,000 galaxies.',
        ko: 'Schawinski가 고작 5만 개의 은하를 분류하는 데 꼬박 일주일이 걸렸다.',
        focus: [],
      },
      {
        en: 'He thought, "But what about the remaining 950,000?"',
        ko: "그는 '하지만 남아 있는 95만 개는 어쩌지?'라고 생각했다.",
        focus: [{ phrase: 'remaining', meaning: '남아 있는', grade: 4 }],
      },
      {
        en: 'One evening after work, Schawinski met a friend named Chris Lintott and complained about the situation.',
        ko: '어느 날 퇴근 후 저녁, Schawinski는 Chris Lintott이라는 이름의 친구를 만나서 그 상황에 대해 불평했다.',
        focus: [{ phrase: 'complained', meaning: '불평하다 (complain)', grade: 5 }],
      },
      {
        en: 'Lintott suggested that he turn to the Internet to ask other people for help.',
        ko: 'Lintott은 다른 사람들에게 도움을 요청하기 위해 인터넷에 의지할 것을 제안했다.',
        focus: [{ phrase: 'turn to', meaning: '~에 의지하다, 도움을 구하다', grade: 3 }],
      },
      {
        en: 'Eventually, the two men ended up launching a crowdsourced online project known as Galaxy Zoo.',
        ko: '결국, 그 두 남자는 Galaxy Zoo라고 알려진 대중을 참여시키는(= 크라우드소싱) 온라인 프로젝트를 시작하게 되었다.',
        focus: [{ phrase: 'launching', meaning: '시작하다, 출범시키다 (launch)', grade: 3 }],
      },
      {
        en: 'The website was kept as simple as possible, with a very basic design and an easy-to-use interface.',
        ko: '그 웹사이트는 매우 기본적인 디자인과 사용하기 쉬운 인터페이스로 최대한 단순하게 유지되었다.',
        focus: [{ phrase: 'interface', meaning: '인터페이스, 접속 화면', grade: 4 }],
      },
      {
        en: 'This allowed those who wanted to participate to get started quickly.',
        ko: '이것은 참여하기를 원하는 사람들이 빠르게 시작할 수 있게 했다.',
        focus: [{ phrase: 'participate', meaning: '참여하다', grade: 5, isKeyword: true }],
      },
      {
        en: 'New visitors were greeted with a brief tutorial that explained the project.',
        ko: '신규 방문자들은 프로젝트에 대해 설명하는 간단한 사용 지침과 함께 환영받았다.',
        focus: [{ phrase: 'brief', meaning: '간단한, 짧은', grade: 4 }],
      },
      {
        en: 'Then they were shown an image of a galaxy and asked to click buttons that described its features.',
        ko: '그런 다음 그들에게 은하 이미지가 보여졌고, 그것의 특징을 설명하는 버튼을 클릭하도록 요청받았다.',
        focus: [{ phrase: 'features', meaning: '특징 (feature)', grade: 4 }],
      },
      {
        en: 'Is the galaxy smooth and rounded?',
        ko: '은하가 매끄럽고 둥근가?',
        focus: [],
      },
      {
        en: 'Is its shape an oval or a spiral?',
        ko: '그것의 모양은 타원형인가 아니면 나선형인가?',
        focus: [{ phrase: 'spiral', meaning: '나선형', grade: 3 }],
      },
      {
        en: 'After completion of the tutorial and a little bit of practice, the participants were able to classify galaxies effectively.',
        ko: '사용 지침의 완료와 약간의 연습 후에, 참가자들은 효과적으로 은하를 분류할 수 있었다.',
        focus: [{ phrase: 'effectively', meaning: '효과적으로', grade: 4 }],
      },
      {
        en: 'It was online media that helped spread the word about Galaxy Zoo, bringing more and more participants to the website.',
        ko: 'Galaxy Zoo에 대한 소문을 퍼뜨리는 데 도움을 준 것은 바로 온라인 미디어였고, 그 웹사이트에 점점 더 많은 참여자를 불러 모았다.',
        focus: [{ phrase: 'spread the word', meaning: '소식을 퍼뜨리다', grade: 4 }],
      },
      {
        en: 'Shortly after the website was launched, nearly 70,000 classifications were being made per hour.',
        ko: '웹사이트가 개설된 지 얼마 지나지 않아, 시간당 약 7만 건의 분류가 이루어지고 있었다.',
        focus: [{ phrase: 'classifications', meaning: '분류 (classification)', grade: 3, isKeyword: true }],
      },
      {
        en: 'In a year and a half, more than 80,000 individuals participated, and they made more than 75 million classifications.',
        ko: '일 년 반 만에, 8만 명 이상의 개인이 참여하였고, 그들은 7천5백만 건 이상의 분류를 해냈다.',
        focus: [],
      },
      {
        en: "If it had not been for those participants, Schawinski couldn't have classified that many images.",
        ko: '그 참여자들이 없었다면, Schawinski는 그렇게 많은 이미지를 분류할 수 없었을 것이다.',
        focus: [],
      },
      {
        en: 'In fact, it would have taken him decades on his own.',
        ko: '사실, 그 혼자서는 수십 년이 걸렸을 것이다.',
        focus: [{ phrase: 'decades', meaning: '수십 년 (decade)', grade: 4 }],
      },
      {
        en: 'More than 15 years have passed since the project first began in 2007.',
        ko: '그 프로젝트가 2007년에 처음 시작된 이래로 15년 이상이 지났다.',
        focus: [],
      },
      {
        en: 'Galaxy Zoo has now grown into Zooniverse, which is one of the most popular platforms on the Internet for ordinary people who want to participate in science projects.',
        ko: 'Galaxy Zoo는 이제 Zooniverse로 성장했는데, 이것은 과학 프로젝트에 참여하고 싶어 하는 일반인들을 위한 인터넷에서 가장 인기 있는 플랫폼 중 하나이다.',
        focus: [{ phrase: 'platforms', meaning: '플랫폼, 기반 (platform)', grade: 4 }],
      },
      {
        en: 'It is more active than ever before, with about 2 million registered users worldwide.',
        ko: '전 세계적으로 약 2백만 명의 등록된 사용자가 있는 그것은 그 어느 때보다 더 왕성하다.',
        focus: [{ phrase: 'registered', meaning: '등록된', grade: 4 }],
      },
      {
        en: 'It now offers a wide range of projects in astronomy, biology, physics, and more.',
        ko: '현재 그것은 천문학, 생물학, 물리학 등에서 광범위한 프로젝트들을 제공하고 있다.',
        focus: [{ phrase: 'a wide range of', meaning: '광범위한, 다양한', grade: 4 }],
      },
      {
        en: 'If you want to get involved, you should definitely check it out!',
        ko: '만약 당신이 참여하고 싶다면, 반드시 확인해 보아라!',
        focus: [{ phrase: 'get involved', meaning: '참여하다, 관여하다', grade: 4 }],
      },
      // === Subheading 2: Chasing Steve ===
      {
        subheading: 'Chasing Steve',
        subheadingKo: 'Steve 추적하기',
        en: 'In Alberta, Canada, there were some "aurora chasers" who formed an informal group online.',
        ko: "캐나다 앨버타주에는 온라인상에서 비공식 단체를 결성한 '오로라 추적자들'이 있었다.",
        focus: [{ phrase: 'informal', meaning: '비공식적인', grade: 3 }],
      },
      {
        en: 'They would leave their homes at night and try to get exceptional photographs of auroras.',
        ko: '그들은 밤에 집을 나서 특별한 오로라 사진을 찍으려고 하곤 했다.',
        focus: [{ phrase: 'exceptional', meaning: '뛰어난, 예외적인', grade: 2 }],
      },
      {
        en: 'Then they would share them with the rest of the group.',
        ko: '그런 다음 그들은 단체의 나머지 사람들과 그것들을 공유하곤 했다.',
        focus: [],
      },
      {
        en: 'In the summer of 2014, the group members began to notice something strange appearing in the night sky.',
        ko: '2014년 여름, 그 단체 구성원들은 밤하늘에 이상한 무언가가 나타나는 것을 알아채기 시작했다.',
        focus: [{ phrase: 'notice', meaning: '알아차리다', grade: 5 }],
      },
      {
        en: 'There were unusual ribbons of green and purple light, some of which seemed to stretch for thousands of kilometers.',
        ko: '녹색과 보라색의 특이한 빛의 띠가 있었는데, 그중 일부는 수천 킬로미터에 걸쳐 뻗어 있는 것처럼 보였다.',
        focus: [{ phrase: 'stretch', meaning: '뻗다, 펼쳐지다', grade: 4 }],
      },
      {
        en: 'Sometimes they lasted for just a few minutes, while other times they remained in the sky for a whole hour.',
        ko: '그것들은 어떤 때에는 단 몇 분간 지속되었지만, 다른 때에는 한 시간 내내 하늘에 머무르기도 했다.',
        focus: [{ phrase: 'remained', meaning: '남아 있다 (remain)', grade: 5 }],
      },
      {
        en: 'They were similar in appearance to auroras, yet they possessed some notably different features.',
        ko: '그것들은 오로라와 생김새가 비슷했지만, 몇 가지 현저하게 다른 특징들을 지니고 있었다.',
        focus: [
          { phrase: 'possessed', meaning: '지니다, 소유하다 (possess)', grade: 2 },
          { phrase: 'notably', meaning: '눈에 띄게, 현저히', grade: 1 },
        ],
      },
      {
        en: 'Unsure of what they were, the group decided to name the phenomenon "Steve," based on a scene from an animated movie where some characters give that name to an unfamiliar object.',
        ko: "그것들이 무엇인지 확신하지 못한 그 단체는 등장인물들이 낯선 물체에 Steve라는 이름을 붙이는 한 애니메이션 영화의 장면을 바탕으로 이 현상을 'Steve'라고 이름 짓기로 결정했다.",
        focus: [{ phrase: 'unfamiliar', meaning: '낯선, 익숙하지 않은', grade: 4 }],
      },
      {
        en: 'After photographing Steve for several years and discussing what it might be, the group members decided to get help from experts.',
        ko: '몇 년 동안 Steve의 사진을 찍고 그것이 무엇일지에 대해 논의한 후에, 그 단체 구성원들은 전문가들로부터 도움을 받기로 결정했다.',
        focus: [],
      },
      {
        en: 'They showed their photos of Steve to a professor of astronomy at a local university and a scientist at NASA.',
        ko: '그들은 Steve의 사진들을 지역 대학의 천문학 교수와 NASA의 과학자에게 보여주었다.',
        focus: [],
      },
      {
        en: 'Surprisingly, neither of them had any idea what Steve was.',
        ko: '놀랍게도, 둘 중 누구도 Steve가 무엇인지 전혀 알지 못했다.',
        focus: [],
      },
      {
        en: 'They confirmed that it was not an aurora, but it did not resemble anything they had seen before.',
        ko: '그들은 그것이 오로라가 아니라는 것은 확인했지만, 그것은 그들이 이전에 보았던 어느 것과도 비슷하지 않았다.',
        focus: [
          { phrase: 'confirmed', meaning: '확인하다 (confirm)', grade: 3 },
          { phrase: 'resemble', meaning: '닮다, 비슷하다', grade: 2 },
        ],
      },
      {
        en: 'They realized that the group had discovered a new type of phenomenon that had never been properly studied.',
        ko: '그들은 그 단체가 제대로 연구된 적이 없는 새로운 유형의 현상을 발견했다는 것을 깨달았다.',
        focus: [{ phrase: 'properly', meaning: '제대로, 적절히', grade: 4 }],
      },
      {
        en: 'In order to learn more about it, NASA funded a citizen science project involving the public.',
        ko: '이에 대해 더 자세히 알아보기 위해, NASA는 대중이 참여하는 시민 과학 프로젝트에 자금을 제공했다.',
        focus: [{ phrase: 'funded', meaning: '자금을 지원하다 (fund)', grade: 3 }],
      },
      {
        en: 'The project asked ordinary people to gather photos of Steve and send them to NASA.',
        ko: '그 프로젝트는 일반인들에게 Steve의 사진을 모아서 NASA에 보내달라고 요청했다.',
        focus: [{ phrase: 'gather', meaning: '모으다, 수집하다', grade: 5 }],
      },
      {
        en: 'It is still in progress today.',
        ko: '그것은 오늘날에도 여전히 진행 중이다.',
        focus: [{ phrase: 'in progress', meaning: '진행 중인', grade: 4 }],
      },
      {
        en: 'In honor of the aurora chasers who first discovered the phenomenon, the name "Steve" has been kept.',
        ko: "이 현상을 처음 발견한 오로라 추적자들에게 경의를 표하여 'Steve'라는 이름은 유지되었다.",
        focus: [{ phrase: 'In honor of', meaning: '~을 기리기 위해', grade: 2 }],
      },
      {
        en: 'However, it is now written in all capital letters and stands for "Strong Thermal Emission Velocity Enhancement."',
        ko: "그러나, 그것은 이제 모두 대문자로 쓰이며, '속도 증가에 따른 강한 열 방출(Strong Thermal Emission Velocity Enhancement)'을 의미한다.",
        focus: [{ phrase: 'stands for', meaning: '~을 뜻하다, 대표하다', grade: 4 }],
      },
      {
        en: 'Experts have acknowledged that it is the dedicated members of the aurora chasers group that deserve the credit for discovering STEVE.',
        ko: '전문가들은 STEVE를 발견한 공로를 인정받아야 할 사람들은 바로 오로라 추적자 단체의 헌신적인 구성원들임을 인정했다.',
        focus: [
          { phrase: 'acknowledged', meaning: '인정하다 (acknowledge)', grade: 1 },
          { phrase: 'dedicated', meaning: '헌신적인', grade: 2 },
          { phrase: 'deserve the credit', meaning: '공로를 인정받을 자격이 있다', grade: 2 },
        ],
      },
      {
        en: 'If it had not been for them, it might have remained unnoticed forever.',
        ko: '만약 그들이 아니었다면, 그것은 영원히 알려지지 못한 상태로 남았을지도 모른다.',
        focus: [{ phrase: 'unnoticed', meaning: '눈에 띄지 않은, 주목받지 못한', grade: 2 }],
      },
      {
        en: 'There are many interesting theories about STEVE, but none of them have been proven for certain.',
        ko: 'STEVE에 대한 흥미로운 이론들은 많지만, 그들 중 어느 것도 확실하게 증명된 것은 없다.',
        focus: [{ phrase: 'proven', meaning: '입증된 (prove)', grade: 4 }],
      },
      {
        en: 'Scientists and citizens continue to collaborate to solve this mystery, and they are learning more and more about STEVE every day.',
        ko: '과학자들과 시민들은 이 수수께끼를 풀기 위해 계속 협력하며, 매일 STEVE에 대해 점점 더 많은 것을 알아가고 있다.',
        focus: [{ phrase: 'collaborate', meaning: '협력하다', grade: 2, isKeyword: true }],
      },
      {
        en: 'Most of the individuals involved in these two projects are not professional scientists.',
        ko: '이 두 프로젝트에 참여한 대부분의 개인들은 전문 과학자가 아니다.',
        focus: [],
      },
      {
        en: 'Instead, they are citizen scientists—ordinary people who desire to help advance science in areas that they are interested in.',
        ko: '대신, 그들은 시민 과학자들인데, 그들은 자신이 관심 있는 분야에서 과학의 발전을 돕고자 하는 평범한 사람들이다.',
        focus: [{ phrase: 'advance', meaning: '발전시키다, 진전시키다', grade: 3 }],
      },
      {
        en: 'Even though citizen scientists may not have science degrees or long, white lab coats, they are still capable of making valuable contributions to science.',
        ko: '시민 과학자들에게 과학 학위나 길고 흰 가운은 없을 수 있지만, 그들은 여전히 과학에 귀중한 기여를 할 수 있다.',
        focus: [{ phrase: 'capable of', meaning: '~할 수 있는', grade: 3 }],
      },
      {
        en: 'You can become one as well if you have curiosity and an interest in taking part in scientific research.',
        ko: '과학 연구에 참여하는 것에 대한 호기심과 관심이 있다면 당신도 시민 과학자가 될 수 있다.',
        focus: [{ phrase: 'curiosity', meaning: '호기심', grade: 5 }],
      },
      {
        en: 'The next great scientific achievement could be made by citizen scientists volunteering their time for the purpose of better understanding the world.',
        ko: '다음 위대한 과학적 업적은 세상을 더 잘 이해하기 위한 목적으로 자신의 시간을 자발적으로 제공하는 시민 과학자들에 의해 이루어질 수도 있다.',
        focus: [{ phrase: 'volunteering', meaning: '자발적으로 바치다, 자원봉사하다 (volunteer)', grade: 3 }],
      },
    ],
  },
  {
    id: 'tb-neungyul-2-l4',
    source: '교과서',
    collection: '영어Ⅱ · 4과',
    label: '4과',
    title: 'Create a Greener Tomorrow',
    topic: '더 푸른 내일 만들기: 전자 폐기물 문제의 해결책',
    readMinutes: 11,
    published: true,
    distractorTitles: [
      {
        en: 'Why Upgrading to Newer Electronics Boosts Economic Growth',
        ko: '최신 전자제품으로 교체하는 것이 경제 성장을 촉진하는 이유',
      },
      {
        en: 'Inside the Design of Modern Smartphones and Batteries',
        ko: '현대 스마트폰과 배터리 설계의 내부 구조',
      },
      {
        en: 'How Cloud Computing Eliminates the Need for Personal Laptops',
        ko: '클라우드 컴퓨팅이 개인용 노트북의 필요성을 없애는 방식',
      },
      {
        en: 'A History of European Recycling Taxes on Plastic Packaging',
        ko: '유럽 플라스틱 포장재 재활용 세금의 역사',
      },
    ],
    sentences: [
      {
        subheading: 'Breaking the Cycle: Solutions to E-waste',
        subheadingKo: '악순환 끊기: 전자 폐기물 문제의 해결책',
        en: 'On her way to a study group meeting, Liz accidentally dropped her laptop on the street, seriously damaging it.',
        ko: '스터디 모임에 가는 길에, Liz는 실수로 길에 노트북을 떨어뜨려 심각하게 손상시켰다.',
        focus: [{ phrase: 'accidentally', meaning: '우연히, 실수로', grade: 4 }],
      },
      {
        en: 'Although it still turns on, the screen is cracked, and some keys are not working.',
        ko: '여전히 전원은 켜지지만, 화면에 금이 갔고 몇몇 키가 작동하지 않는다.',
        focus: [{ phrase: 'cracked', meaning: '금이 간', grade: 4 }],
      },
      {
        en: 'She can have it repaired, but she is hesitating to do so.',
        ko: '그녀는 그것을 수리할 수 있지만, 그렇게 하기를 망설이고 있다.',
        focus: [{ phrase: 'hesitating', meaning: '망설이다 (hesitate)', grade: 3 }],
      },
      {
        en: 'Sometimes repairs are expensive, and they often take a long time.',
        ko: '때때로 수리는 비용이 많이 들고, 종종 오랜 시간이 걸린다.',
        focus: [],
      },
      {
        en: 'Besides, the laptop is about five years old.',
        ko: '게다가 그 노트북은 약 5년이나 되었다.',
        focus: [],
      },
      {
        en: 'In this case, getting rid of the old one and purchasing a new one might seem like a more reasonable option.',
        ko: '이런 경우, 낡은 것을 버리고 새것을 구매하는 것이 더 합리적인 선택처럼 보일지도 모른다.',
        focus: [{ phrase: 'reasonable', meaning: '합리적인, 타당한', grade: 3 }],
      },
      {
        en: 'In reality, however, it may not be the best thing to do.',
        ko: '하지만 실제로 그것은 최선의 행동이 아닐 수도 있다.',
        focus: [],
      },
      {
        en: 'If Liz throws her laptop in the trash, she will be contributing to a serious problem: e-waste.',
        ko: '만약 Liz가 노트북을 쓰레기통에 버린다면, 그녀는 심각한 문제인 전자 폐기물에 일조하게 될 것이다.',
        focus: [{ phrase: 'contributing to', meaning: '~에 기여하다, 원인이 되다', grade: 3 }],
      },
      {
        en: 'What exactly is e-waste?',
        ko: '전자 폐기물이란 정확히 무엇일까?',
        focus: [],
      },
      {
        en: 'The term refers to discarded electronic devices and electrical appliances.',
        ko: '그 용어는 버려진 전자 기기와 전기 가전제품을 가리킨다.',
        focus: [
          { phrase: 'discarded', meaning: '버려진, 폐기된', grade: 2, isKeyword: true },
          { phrase: 'appliances', meaning: '가전제품 (appliance)', grade: 3 },
        ],
      },
      {
        en: 'Due to toxic materials contained in these products, such as lead, e-waste is a serious health and environmental hazard.',
        ko: '납과 같이 이러한 제품에 포함된 독성 물질 때문에, 전자 폐기물은 심각한 건강 및 환경적 위험 요소이다.',
        focus: [
          { phrase: 'toxic', meaning: '독성의', grade: 2 },
          { phrase: 'hazard', meaning: '위험, 유해 요소', grade: 1 },
        ],
      },
      {
        en: 'To make matters worse, the amount of e-waste produced each year is increasing at an alarming rate.',
        ko: '설상가상으로, 매년 배출되는 전자 폐기물의 양이 놀라운 속도로 증가하고 있다.',
        focus: [{ phrase: 'alarming', meaning: '우려스러운, 놀라운', grade: 2 }],
      },
      {
        en: 'In 2021, a total of 57.4 million metric tons of e-waste was generated worldwide, which was a 37% increase from 2014, the year when data about e-waste was first collected.',
        ko: '2021년에 전 세계적으로 총 5,740만 미터톤의 전자 폐기물이 발생했는데, 이는 전자 폐기물에 관한 데이터가 처음 수집된 해인 2014년보다 37% 증가한 수치였다.',
        focus: [{ phrase: 'generated', meaning: '발생되다, 생성되다 (generate)', grade: 3 }],
      },
      {
        en: 'Experts predict that by 2030, the amount of e-waste generated annually will have doubled in just 16 years.',
        ko: '전문가들은 2030년 무렵에는 매년 발생하는 전자 폐기물의 양이 불과 16년 만에 두 배가 될 것이라고 예측한다.',
        focus: [{ phrase: 'annually', meaning: '매년', grade: 4 }],
      },
      {
        en: 'For this reason, efforts are being made to address this problem, most of which are focused on making products easier to repair.',
        ko: '이러한 이유로 이 문제를 해결하기 위한 노력이 이루어지고 있으며, 그중 대부분은 제품을 더 수리하기 쉽게 만드는 데 초점을 맞추고 있다.',
        focus: [{ phrase: 'address', meaning: '다루다, 해결하려 하다', grade: 2 }],
      },
      {
        en: "Let's take a look at some practical approaches from around the world.",
        ko: '전 세계의 몇 가지 실질적인 접근 방식을 살펴보자.',
        focus: [{ phrase: 'practical', meaning: '실질적인, 실용적인', grade: 4 }],
      },
      // === Subheading 1: Right-to-Repair Movement: Empowering Consumers ===
      {
        subheading: 'Right-to-Repair Movement: Empowering Consumers',
        subheadingKo: '수리할 권리 운동: 소비자에게 힘 실어 주기',
        en: 'One reason many people dispose of their damaged devices is that they are too difficult to repair.',
        ko: '많은 사람들이 손상된 기기를 처분하는 한 가지 이유는 그것들이 수리하기에 너무 어렵기 때문이다.',
        focus: [{ phrase: 'dispose of', meaning: '~을 처분하다, 버리다', grade: 2 }],
      },
      {
        en: 'For example, a device may be difficult to disassemble, or its manufacturer may require that it be brought to an official service center to be fixed.',
        ko: '예를 들어, 기기를 분해하기 어렵거나, 제조사가 수리를 위해 공식 서비스 센터로 가져오도록 요구할 수 있다.',
        focus: [{ phrase: 'disassemble', meaning: '분해하다', grade: 1 }],
      },
      {
        en: 'Many companies do not allow their customers to take their damaged items to third-party repair shops.',
        ko: '많은 기업들은 고객이 손상된 물건을 제3자 사설 수리점에 맡기는 것을 허용하지 않는다.',
        focus: [{ phrase: 'third-party', meaning: '제3자의, 사설의', grade: 3 }],
      },
      {
        en: 'What is more, some products are intentionally designed to be difficult to repair.',
        ko: '게다가, 일부 제품은 수리하기 어렵도록 의도적으로 설계된다.',
        focus: [{ phrase: 'intentionally', meaning: '의도적으로', grade: 3 }],
      },
      {
        en: 'It is common for consumers to be unable to acquire the instructions for how to fix their items or the parts needed to complete repairs.',
        ko: '소비자들이 물건을 고치는 방법에 대한 설명서나 수리를 완료하는 데 필요한 부품을 구할 수 없는 경우가 흔하다.',
        focus: [{ phrase: 'acquire', meaning: '얻다, 습득하다', grade: 2 }],
      },
      {
        en: 'The right-to-repair movement is trying to solve these problems by promoting legislation that states the following: If you own a product, you have the right to fix it yourself or bring it to a technician of your choice.',
        ko: '수리할 권리 운동은 다음과 같이 명시하는 법률 제정을 추진함으로써 이러한 문제를 해결하려 하고 있다: 당신이 제품을 소유하고 있다면, 직접 고치거나 자신이 선택한 기술자에게 가져갈 권리가 있다.',
        focus: [{ phrase: 'legislation', meaning: '법률, 입법', grade: 1 }],
      },
      {
        en: 'To protect the rights of consumers, the right-to-repair movement demands four things.',
        ko: '소비자의 권리를 보호하기 위해, 수리할 권리 운동은 네 가지를 요구한다.',
        focus: [{ phrase: 'demands', meaning: '요구하다 (demand)', grade: 4 }],
      },
      {
        en: 'First, companies must make information about their products available to everyone.',
        ko: '첫째, 기업은 자사 제품에 관한 정보를 모든 사람이 이용할 수 있게 해야 한다.',
        focus: [{ phrase: 'available', meaning: '이용 가능한', grade: 5, isKeyword: true }],
      },
      {
        en: 'Second, third parties, including individuals, should be able to obtain the parts and tools required to make repairs.',
        ko: '둘째, 개인을 포함한 제3자가 수리에 필요한 부품과 도구를 구할 수 있어야 한다.',
        focus: [{ phrase: 'obtain', meaning: '얻다, 입수하다', grade: 3 }],
      },
      {
        en: 'Third, the practice of preventing consumers from installing custom software on their own devices should be prohibited by law.',
        ko: '셋째, 소비자가 자신의 기기에 맞춤형 소프트웨어를 설치하는 것을 막는 관행은 법으로 금지되어야 한다.',
        focus: [{ phrase: 'prohibited', meaning: '금지되다 (prohibit)', grade: 2 }],
      },
      {
        en: 'Finally, it demands that manufacturers design devices in a way that makes repairs as easy as possible.',
        ko: '마지막으로, 그것은 제조사들이 수리를 가능한 한 쉽게 만드는 방식으로 기기를 설계할 것을 요구한다.',
        focus: [],
      },
      {
        en: 'Advocates of the movement say that if all these goals are accomplished, far less e-waste will be generated.',
        ko: '이 운동의 지지자들은 이러한 목표가 모두 달성되면 훨씬 더 적은 전자 폐기물이 발생할 것이라고 말한다.',
        focus: [
          { phrase: 'Advocates', meaning: '지지자, 옹호자 (advocate)', grade: 1 },
          { phrase: 'accomplished', meaning: '달성되다 (accomplish)', grade: 3 },
        ],
      },
      {
        en: 'Thanks to their efforts, more than 40 states in the U.S. have begun working on right-to-repair legislation.',
        ko: '그들의 노력 덕분에, 미국의 40개 이상의 주가 수리할 권리 법안 마련에 착수했다.',
        focus: [],
      },
      {
        en: 'This movement is gaining a growing influence in Europe as well, with more and more countries joining the cause.',
        ko: '점점 더 많은 나라들이 이 대의에 동참하면서, 이 운동은 유럽에서도 점점 더 큰 영향력을 얻고 있다.',
        focus: [{ phrase: 'the cause', meaning: '대의, 운동의 목표', grade: 2 }],
      },
      // === Subheading 2: Repairability Index: Information at a Glance ===
      {
        subheading: 'Repairability Index: Information at a Glance',
        subheadingKo: '수리 가능성 지수: 한눈에 보는 정보',
        en: 'In January 2021, the French government passed a bill that requires that every manufacturer include a "repairability index" on five categories of electronic devices and electrical appliances: smartphones, laptops, washing machines, televisions, and lawn mowers.',
        ko: '2021년 1월, 프랑스 정부는 모든 제조사가 스마트폰, 노트북, 세탁기, 텔레비전, 잔디 깎는 기계 등 다섯 범주의 전자 기기와 전기 가전제품에 "수리 가능성 지수"를 포함하도록 의무화하는 법안을 통과시켰다.',
        focus: [{ phrase: 'passed a bill', meaning: '법안을 통과시키다', grade: 3 }],
      },
      {
        en: 'Using a score ranging from 0 to 10, as well as a color-coded system, the index lets consumers see how easily the product can be repaired before they purchase it.',
        ko: '색상 구분 체계와 함께 0에서 10까지의 점수를 사용하여, 이 지수는 소비자가 제품을 구매하기 전에 얼마나 쉽게 수리할 수 있는지 알 수 있게 해 준다.',
        focus: [{ phrase: 'ranging from', meaning: '~의 범위에 이르는', grade: 4 }],
      },
      {
        en: 'The index takes into account several elements, including the availability of repair information, the ease of disassembly, and the price of spare parts.',
        ko: '이 지수는 수리 정보의 가용성, 분해의 용이성, 예비 부품의 가격을 포함한 여러 요소를 고려한다.',
        focus: [
          { phrase: 'takes into account', meaning: '~을 고려하다', grade: 2 },
          { phrase: 'spare parts', meaning: '예비 부품', grade: 4 },
        ],
      },
      {
        en: 'A low number on a bright red label means that repairing the product will be difficult, whereas a high number on a green label indicates that the product is easy to repair.',
        ko: '밝은 빨간색 라벨의 낮은 숫자는 제품 수리가 어려울 것임을 의미하는 반면, 초록색 라벨의 높은 숫자는 제품이 수리하기 쉽다는 것을 나타낸다.',
        focus: [{ phrase: 'indicates', meaning: '나타내다, 가리키다 (indicate)', grade: 3 }],
      },
      {
        en: 'The index was designed to have two positive effects.',
        ko: '이 지수는 두 가지 긍정적인 효과를 내도록 설계되었다.',
        focus: [],
      },
      {
        en: 'Firstly, it allows consumers to make informed decisions when purchasing new devices and appliances.',
        ko: '첫째, 그것은 소비자가 새 기기와 가전제품을 구매할 때 충분한 정보에 근거한 결정을 내릴 수 있게 해 준다.',
        focus: [{ phrase: 'informed', meaning: '정보에 근거한, 잘 알고 있는', grade: 2 }],
      },
      {
        en: 'Secondly, it encourages manufacturers to make their products easier to repair.',
        ko: '둘째, 그것은 제조사들이 자사 제품을 더 수리하기 쉽게 만들도록 장려한다.',
        focus: [{ phrase: 'encourages', meaning: '장려하다, 격려하다 (encourage)', grade: 5, isKeyword: true }],
      },
      {
        en: 'As a result, with fewer electronic and electrical items ending up in its landfills, France can expect to make a transition to a more sustainable society in the near future.',
        ko: '그 결과, 매립지에 버려지는 전자 및 전기 제품이 줄어들면서 프랑스는 가까운 미래에 더 지속 가능한 사회로의 전환을 기대할 수 있다.',
        focus: [
          { phrase: 'landfills', meaning: '쓰레기 매립지 (landfill)', grade: 2 },
          { phrase: 'transition', meaning: '전환, 이행', grade: 2 },
          { phrase: 'sustainable', meaning: '지속 가능한', grade: 3, isKeyword: true },
        ],
      },
      {
        en: 'The impact of the index, however, is likely to spread far beyond France.',
        ko: '하지만 이 지수의 영향은 프랑스를 훨씬 넘어 확산될 가능성이 크다.',
        focus: [],
      },
      {
        en: 'We live in a global economy, and any company that wants to sell its appliances on the French market will need to label its products according to the repairability index.',
        ko: '우리는 세계화된 경제에 살고 있으며, 프랑스 시장에서 가전제품을 판매하려는 어떤 기업이든 수리 가능성 지수에 따라 제품에 라벨을 붙여야 할 것이다.',
        focus: [{ phrase: 'label', meaning: '라벨을 붙이다, 표시하다', grade: 4 }],
      },
      {
        en: "If the index is successful, we can anticipate seeing more countries around the world following France's innovative lead.",
        ko: '만약 이 지수가 성공적이라면, 우리는 전 세계의 더 많은 국가들이 프랑스의 혁신적인 선례를 따르는 모습을 기대할 수 있다.',
        focus: [
          { phrase: 'anticipate', meaning: '예상하다, 기대하다', grade: 2 },
          { phrase: 'innovative', meaning: '혁신적인', grade: 3 },
        ],
      },
      // === Subheading 3: Repair Cafés: It takes a Community ===
      {
        subheading: 'Repair Cafés: It takes a Community',
        subheadingKo: '수리 카페: 공동체의 힘',
        en: 'When consumers are given the right tools and materials, along with some helpful advice, they can repair much of the damage that occurs to electronic products by themselves.',
        ko: '소비자들에게 도움이 되는 조언과 함께 적절한 도구와 재료가 주어지면, 그들은 전자 제품에 발생하는 손상의 상당 부분을 스스로 수리할 수 있다.',
        focus: [{ phrase: 'occurs', meaning: '발생하다 (occur)', grade: 4 }],
      },
      {
        en: 'That is why Repair Cafés were started.',
        ko: '그것이 바로 수리 카페가 시작된 이유이다.',
        focus: [],
      },
      {
        en: 'They are free meeting places where people can gather together and fix their broken devices.',
        ko: '그곳은 사람들이 함께 모여 고장 난 기기를 고칠 수 있는 무료 모임 장소이다.',
        focus: [],
      },
      {
        en: 'The cafés are staffed by volunteer experts who can give technical advice and teach people how to fix things.',
        ko: '그 카페들은 기술적인 조언을 주고 사람들에게 물건 고치는 법을 가르쳐 줄 수 있는 자원봉사 전문가들이 운영한다.',
        focus: [{ phrase: 'staffed by', meaning: '~이 직원으로 일하는, ~이 운영하는', grade: 1 }],
      },
      {
        en: 'The first Repair Café was opened in the Netherlands in the city of Amsterdam in 2009.',
        ko: '최초의 수리 카페는 2009년 네덜란드 암스테르담시에 문을 열었다.',
        focus: [],
      },
      {
        en: 'It was such a success that the idea soon spread to neighboring countries.',
        ko: '그것은 너무나 큰 성공을 거두어서 그 아이디어는 곧 이웃 나라들로 퍼져 나갔다.',
        focus: [{ phrase: 'neighboring', meaning: '이웃의, 인접한', grade: 4 }],
      },
      {
        en: 'Before long, there were Repair Cafés in over 30 countries around the world.',
        ko: '머지않아 전 세계 30개국 이상에 수리 카페가 생겨났다.',
        focus: [{ phrase: 'Before long', meaning: '머지않아, 곧', grade: 4 }],
      },
      {
        en: 'Along with preventing damaged items from becoming e-waste, these cafés also encourage people to share their invaluable skills and knowledge about the repair and maintenance of electronics.',
        ko: '손상된 물건이 전자 폐기물이 되는 것을 막는 것과 더불어, 이 카페들은 사람들이 전자 제품 수리와 유지 보수에 관한 매우 귀중한 기술과 지식을 공유하도록 장려한다.',
        focus: [
          { phrase: 'invaluable', meaning: '매우 귀중한, 값을 매길 수 없는', grade: 1 },
          { phrase: 'maintenance', meaning: '유지 보수, 관리', grade: 2 },
        ],
      },
      {
        en: 'They continue to grow in popularity, with more and more people signing up to volunteer.',
        ko: '점점 더 많은 사람들이 자원봉사에 신청하면서, 그것들은 계속해서 인기를 얻고 있다.',
        focus: [{ phrase: 'signing up', meaning: '신청하다, 등록하다 (sign up)', grade: 5 }],
      },
      {
        en: 'By providing spaces where people can learn, Repair Cafés enable individuals to maintain their devices and extend their life spans.',
        ko: '사람들이 배울 수 있는 공간을 제공함으로써, 수리 카페는 개인들이 기기를 관리하고 수명을 연장할 수 있게 해 준다.',
        focus: [
          { phrase: 'extend', meaning: '연장하다', grade: 3 },
          { phrase: 'life spans', meaning: '수명 (life span)', grade: 3 },
        ],
      },
      {
        en: 'Furthermore, they foster a sustainable perspective that can have a huge positive impact on our future.',
        ko: '더 나아가, 그것들은 우리의 미래에 엄청난 긍정적 영향을 미칠 수 있는 지속 가능한 관점을 길러 준다.',
        focus: [
          { phrase: 'foster', meaning: '기르다, 조성하다', grade: 1 },
          { phrase: 'perspective', meaning: '관점, 시각', grade: 3 },
        ],
      },
      {
        en: 'Do you remember Liz, the girl who dropped her laptop?',
        ko: '노트북을 떨어뜨렸던 소녀 Liz를 기억하는가?',
        focus: [],
      },
      {
        en: 'Imagine she lived in a world where repairing damaged devices and appliances was simply part of everyday life.',
        ko: '그녀가 손상된 기기와 가전제품을 수리하는 것이 그저 일상의 일부인 세상에 살고 있다고 상상해 보라.',
        focus: [],
      },
      {
        en: "If that were the case, her options wouldn't be limited to paying for expensive repairs or throwing away her laptop and buying a new one.",
        ko: '만약 그렇다면, 그녀의 선택지는 비싼 수리비를 내거나 노트북을 버리고 새것을 사는 것에 국한되지 않을 것이다.',
        focus: [{ phrase: 'limited to', meaning: '~에 국한된, 제한된', grade: 4 }],
      },
      {
        en: 'She would be able to order the necessary parts online and replace them herself.',
        ko: '그녀는 온라인으로 필요한 부품을 주문해 직접 교체할 수 있을 것이다.',
        focus: [{ phrase: 'replace', meaning: '교체하다, 대신하다', grade: 5, isKeyword: true }],
      },
      {
        en: 'Alternatively, she could bring her damaged device to the nearest Repair Café to get advice on how to fix it.',
        ko: '또는, 그녀는 손상된 기기를 가장 가까운 수리 카페로 가져가서 고치는 방법에 대한 조언을 얻을 수도 있다.',
        focus: [{ phrase: 'Alternatively', meaning: '그 대신에, 대안으로', grade: 2 }],
      },
      {
        en: "Repairing it probably wouldn't be very hard, as she likely would have purchased a laptop with a high repairability score.",
        ko: '그녀가 높은 수리 가능성 점수를 가진 노트북을 구매했을 가능성이 크므로, 그것을 수리하는 것은 아마 그리 어렵지 않을 것이다.',
        focus: [],
      },
      {
        en: 'In fact, this sustainable world is a future we can all enjoy if we work toward it together.',
        ko: '사실, 이 지속 가능한 세상은 우리가 함께 노력한다면 모두가 누릴 수 있는 미래이다.',
        focus: [],
      },
      {
        en: 'Even more importantly, it is a future in which people will generate far less e-waste, making our planet a cleaner, healthier place for everyone.',
        ko: '더욱 중요한 것은, 그것이 사람들이 훨씬 더 적은 전자 폐기물을 배출하여 우리 지구를 모두에게 더 깨끗하고 건강한 곳으로 만드는 미래라는 점이다.',
        focus: [{ phrase: 'generate', meaning: '발생시키다, 만들어 내다', grade: 3, isKeyword: true }],
      },
    ],
  },
]
