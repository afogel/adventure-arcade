/** Shikattacku! in Japanese, Korean and Hebrew (see engine/i18n.ts). */
import { gameTranslator } from '../engine/i18n';

export const t = gameTranslator({
  ja: {
    // the page
    'Shikattacku!': 'シカタック！',
    'Nara deer cracker strategy game': '奈良の鹿せんべい作戦ゲーム',
    'Nara. A stack of shika senbei, and every deer can smell it.':
      '奈良。手には鹿せんべいの束。鹿はみんな、そのにおいに気づいている。',
    goal: '<span class="y">目標</span> 奈良駅から<br /><span class="r">東大寺</span>まで歩き<br />途中でせんべいを配りきる',
    rules:
      '毎ターン、1歩<span class="g">移動</span>するか、となりの鹿の相手をする。<br /><span class="y">わたす</span> 1枚を1頭に。<span class="y">なげる</span> 2枚：腹ぺこの鹿が公園へ追いかける。<span class="y">ばらまく</span> 3枚：となりの鹿がみんな食べるが、においでもっと集まる。<span class="p">追い払う</span>（ワン！）はタダ。雄鹿は怒る。<br />せんべいをもらえない鹿は<span class="r">服</span>をかじる。<span class="b">車道</span>ではランナーに押しもどされる。',
    '8 senbei': 'せんべい8枚',
    '10 senbei': 'せんべい10枚',
    '12 senbei': 'せんべい12枚',
    FAWN: '子鹿',
    DOE: '雌鹿',
    BUCK: '雄鹿',
    // the buttons
    HAND: 'わたす',
    THROW: 'なげる',
    SCATTER: 'ばらまく',
    SHOO: '追い払う',
    BACK: 'もどる',
    UP: '上へ',
    DOWN: '下へ',
    STEP: '歩く',
    '-1 to one deer': '-1 鹿1頭に',
    '-{n}, lures {d}': '-{n} {d}頭よぶ',
    '-{n}, feeds {d}': '-{n} {d}頭に',
    'free; bucks get mad': 'タダ 雄鹿は怒る',
    'one step': '1歩',
    'road, runners in {n}': '車道 ランナーまで{n}',
    'to the park': '公園へ',
    'to the sidewalk': '歩道へ',
    'into Todaiji!': '東大寺に到着!',
    'to Todaiji': '東大寺へ',
    'no senbei left': 'せんべいなし',
    'no deer next to you': 'となりに鹿なし',
    'no hungry deer near': '腹ぺこ鹿なし',
    'arm resting: {n}': '腕やすめ あと{n}',
    "that's the station": 'そこは駅',
    'already in the park': 'もう公園',
    'already on the road': 'もう車道',
    "a deer's there": '鹿がいる',
    // on the canvas
    'NARA STATION': '奈良駅',
    NANDAIMON: '南大門',
    TODAIJI: '東大寺',
    PARK: '公園',
    SIDEWALK: '歩道',
    ROAD: '車道',
    SENBEI: 'せんべい',
    '-{n} SENBEI': 'せんべい -{n}',
    'NO SENBEI LEFT': 'せんべいなし',
    'WOOF!': 'ワン！',
    'BUMPED!': 'ドン!',
    'SNAP!': 'パシャ！',
    'RUNNERS IN 1!': 'ランナー あと1!',
    'RUNNERS IN {n}': 'ランナー あと{n}',
    'CHG!': '突進!',
    CHG: '突進',
    LOCK: '角',
    MAD: '怒',
    NOM: 'ガブ',
    HAT: '帽子',
    SCARF: 'マフラー',
    JACKET: '上着',
    SWEATER: 'セーター',
    SHOE: 'くつ',
    SOCK: 'くつ下',
    // what the deer say
    arigato: 'ありがと',
    'senbei!': 'せんべい!',
    'senbei?!': 'せんべい?!',
    'senbei?': 'せんべい?',
    'eek!': 'ひゃっ!',
    nom: 'もぐ',
    hmph: 'ふん',
    'attacku!': 'アタック!',
    'fuckin shite give me my crackersu': 'くそったれ せんべい よこせや',
    // the coach
    '{n} turn': '{n}ターン',
    '{n} turns': '{n}ターン',
    '{n} step': '{n}歩',
    '{n} steps': '{n}歩',
    '{n} deer': '{n}頭の鹿',
    ', or ': '、または',
    '<b class="r">RUNNERS</b> bumped you back {n}: you were on the road.':
      '<b class="r">ランナー</b>にぶつかって{n}マスもどされた：車道にいたから。',
    '<b class="r">{n} DEER NIBBLED</b> you: hungry next to you, and unfed.':
      '<b class="r">{n}頭の鹿にかじられた</b>：となりの腹ぺこの鹿にせんべいをあげなかったから。',
    '<b class="r">THE {type} ATE</b> your {piece}: hungry next to you, and unfed.':
      '<b class="r">{type}が{piece}を食べた</b>：となりの腹ぺこの鹿にせんべいをあげなかったから。',
    '<b class="r">THE BUCK CHARGED</b> (-{n} clothes): feed angry bucks before they charge.':
      '<b class="r">雄鹿が突進してきた</b>（服 -{n}）：怒った雄鹿には突進される前にせんべいを。',
    '<b class="y">HAND</b> it one': '1枚<b class="y">わたす</b>',
    '<b class="y">SCATTER</b>': '<b class="y">ばらまく</b>',
    '<b class="y">THROW</b>': '<b class="y">なげる</b>',
    '<b class="p">SHOO</b> it (woof!)': '<b class="p">追い払う</b>（ワン！）',
    'step away (<b class="g">{move}</b>)': 'はなれる（<b class="g">{move}</b>）',
    'nothing stops it now. Brace!': 'もう止められない。ふんばれ',
    'Walk to <b class="r">TODAIJI</b>, {steps} steps. Deer smell your {n} <b class="y">SENBEI</b>, further the more you hold: hand, throw or scatter them to deer, fast.':
      '<b class="r">東大寺</b>まで{steps}歩。鹿は{n}枚の<b class="y">せんべい</b>のにおいに気づく。多く持つほど遠くまで届く。わたす、なげる、ばらまくで、早く鹿に配ろう。',
    '<b class="r">THE BUCK CHARGES</b> this turn (-{n} clothes)! ':
      'このターン<b class="r">雄鹿が突進してくる</b>（服 -{n}）！ ',
    'A <b class="r">BUCK IS ANGRY</b> and charges from {n} tiles: feed it before it gets that close, or keep away.':
      '<b class="r">雄鹿が怒っている</b>。{n}マス以内に来ると突進する。近づかれる前にせんべいをあげるか、はなれよう。',
    '<b class="r">RUNNERS IN 1</b>: get off the road (<b class="g">UP</b>) or they bump you back {n}.':
      '<b class="r">ランナーまであと1</b>：車道を出よう（<b class="g">上へ</b>）。出ないと{n}マスもどされる。',
    '<b class="r">{n} DEER NIBBLE</b> your clothes this turn. ':
      'このターン<b class="r">{n}頭の鹿が服をかじる</b>。 ',
    '<b class="y">SCATTER</b> feeds them all.': '<b class="y">ばらまく</b>で全員に配れる。',
    'No senbei left for them: step away, or <b class="p">SHOO</b> the does and fawns.':
      'あげるせんべいがない：はなれるか、雌鹿と子鹿を<b class="p">追い払おう</b>。',
    ' Or <b class="p">SHOO</b> them (woof!).': ' <b class="p">追い払う</b>（ワン！）のもあり。',
    'The <b class="r">BUCK</b> next to you gets angry this turn: ':
      'となりの<b class="r">雄鹿</b>がこのターンに怒る：',
    'The {type} next to you <b class="r">NIBBLES</b> this turn: ':
      'となりの{type}がこのターンに<b class="r">かじる</b>：',
    ' Shooing a buck makes it charge.': ' 雄鹿を追い払うと突進してくる。',
    'A {type} is next to you: it nibbles in {n}. Feed it now: you want rid of the senbei anyway.':
      'となりに{type}：あと{n}でかじる。今あげよう。どうせせんべいは配りきりたい。',
    'A {type} next to you wants senbei you no longer have: step away or SHOO it.':
      'となりの{type}がせんべいをほしがっているが、もうない：はなれるか、追い払おう。',
    'No senbei left: new deer leave you alone. Walk on to <b class="r">TODAIJI</b>, {n}.':
      'せんべいなし：新しい鹿はもう寄ってこない。<b class="r">東大寺</b>まであと{n}。',
    ' A deer is in the way: go round it.': ' 鹿が道をふさいでいる：よけて進もう。',
    'A deer smells your senbei and is coming (the number: turns to reach you). ':
      '鹿が1頭、せんべいのにおいに気づいて向かってくる（数字は来るまでのターン数）。 ',
    '{n} smell your senbei and are coming (the number: turns to reach you). ':
      '{n}がせんべいのにおいに気づいて向かってくる（数字は来るまでのターン数）。 ',
    '<b class="y">THROW</b> to lure them into the park, or let them come and feed them.':
      '<b class="y">なげる</b>で公園へさそうか、来るのを待ってあげよう。',
    'Let them come and feed them, or keep walking.': '来るのを待ってあげるか、そのまま歩こう。',
    'A deer is in the way: go round it (<b class="g">UP</b>/<b class="g">DOWN</b>), or wait and feed it.':
      '鹿が道をふさいでいる：よける（<b class="g">上へ</b>/<b class="g">下へ</b>）か、待ってせんべいをあげよう。',
    'No deer on the road, but <b class="r">RUNNERS IN {n}</b>.':
      '車道に鹿はいないが、<b class="r">ランナーまであと{n}</b>。',
    '{n} senbei left: deer smell them {r} tiles away. <b class="g">STEP</b> on and feed the deer that come.':
      'せんべい残り{n}枚：{r}マス先の鹿までにおいが届く。<b class="g">歩く</b>で進み、来た鹿にあげよう。',
    // the end
    'TODAIJI {n}': '東大寺 {n}',
    'PURIFIED AT<br>TODAIJI!': '東大寺で<br>お清め完了！',
    'MUNCHED!': 'むしゃむしゃ！',
    'TODAIJI +5000<br>CLOTHES +{clothes} &middot; QUICK HANDS +{quick}<br>PACE +{pace} &middot; DEER FED +{fed}':
      '東大寺 +5000<br>服 +{clothes} &middot; 早配り +{quick}<br>ペース +{pace} &middot; あげた鹿 +{fed}',
    ' &middot; SENBEI LEFT -{n}': ' &middot; 残りせんべい -{n}',
    'GOT {n} OF {of} STEPS TO TODAIJI': '東大寺まで{of}歩のうち{n}歩',
    'STILL HOLDING SENBEI': 'せんべい持ったまま',
    'DEER WHISPERER': '鹿と話せる人',
    'GRACIOUS GUEST': 'やさしいお客さん',
    'BRUISED PILGRIM': 'あざだらけの参拝客',
    'SO CLOSE': 'おしい！',
    'DEER CHOW': '鹿のおやつ',
    'MUNCHED BY THE STATION': '駅前でむしゃむしゃ',
    'SENBEI: {n} IN THE STACK': 'せんべい：最初は{n}枚',
    '{handed} HANDED &middot; {thrown} THROWN &middot; {scattered} SCATTERED &middot; {charged} LOST IN CHARGES &middot; {left} LEFT':
      'わたした {handed} &middot; なげた {thrown} &middot; ばらまいた {scattered} &middot; 突進で落とした {charged} &middot; 残り {left}',
    'EATEN OFF YOU:<br>': '食べられた服：<br>',
    '{piece}: A {type} CHARGE AT STEP {at}': '{piece}：{at}歩目、{type}の突進',
    '{piece}: A {type} AT STEP {at}': '{piece}：{at}歩目、{type}',
    'NOT A THREAD LOST': '糸一本とられず',
    'THE RUNNERS BUMPED YOU {n} TIMES': 'ランナーにぶつかった：{n}回',
    'THE RUNNERS BUMPED YOU ONCE': 'ランナーにぶつかった：1回',
    'AT TODAIJI: HER PHOTO, AND A DEER OMAMORI FOR HER CHARMS.':
      '東大寺で：彼女の写真を1枚、お守りコレクションに鹿のお守り。',
    'TURNS {turns} &middot; HOLDING SENBEI {holding} &middot; BEST {best}':
      'ターン {turns} &middot; せんべい所持 {holding} &middot; ベスト {best}',
    // the cutscenes
    'Ariel and Arielle in Nara': '奈良のアリエルとアリエール',
    'Ariel and Arielle at Todaiji': '東大寺のアリエルとアリエール',
    'Ariel and Arielle at the roadside': '道ばたのアリエルとアリエール',
    'NARA MARATHON': '奈良マラソン',
    "THEY'VE BEEN GETTING SPICY LATELY.": '最近 あいつら 気が荒くてね。',
    'TWO RACES': '2つのレース',
    'Out of Nara Station, two races are on. On one side, the Nara Marathon. On the other, a sprint between tourists holding senbei and the deer chasing them, very, very excited.':
      '奈良駅を出ると、レースが2つ。片方は奈良マラソン。もう片方は、せんべいを持った観光客と、大こうふんで追いかける鹿たちの短距離走。',
    NARA: '奈良',
    "ARIEL'S APPROACH": 'アリエルのやり方',
    "Ariel's opinion of deer remains unchanged. He has taken the approach of Clouseau, his family's little Havanese: deer are to be barked at, not engaged with.":
      'アリエルの鹿への考えは変わらない。実家の小さなハバニーズ、クルーゾーのやり方にならうことにした。鹿は相手にするものではなく、ほえるもの。',
    'THE SENBEI STALL': 'せんべい売り場',
    'THE VENDOR': 'せんべい屋さん',
    "The senbei vendor sweeps two bucks apart with his broom. 'They've been getting spicy lately,' he says, and sells us a stack of senbei anyway. Get rid of them fast, and get to Todaiji.":
      'せんべい屋さんが、ほうきで雄鹿2頭を引きはなす。「最近あいつら気が荒くてね」と言いつつ、それでも鹿せんべいをひと束売ってくれた。早く配りきって、東大寺へ。',
    PURIFIED: 'お清め',
    'We made it to the Daibutsuden. At the great incense burner we waft the smoke over ourselves and come out purified, and the deer have nothing left to want from us.':
      '大仏殿に到着。大きな香炉の煙を体にあびて、すっかり清められた。鹿たちも、もうわたしたちに用はない。',
    'THE ROADSIDE': '道ばた',
    MUNCHED: 'むしゃむしゃ',
    'We were found at the side of the road, with the deer eating our clothes.':
      'わたしたちは道ばたで発見された。服は鹿に食べられている最中だった。',
  },
  ko: {
    // the page
    'Shikattacku!': '시카택쿠!',
    'Nara deer cracker strategy game': '나라 사슴 센베이 전략 게임',
    'Nara. A stack of shika senbei, and every deer can smell it.':
      '나라. 손에는 사슴 센베이 한 묶음. 사슴들은 전부 그 냄새를 맡았다.',
    goal: '<span class="y">목표</span> 나라역에서<br /><span class="r">도다이지</span>까지 걸으며<br />가는 길에 센베이를 다 털기',
    rules:
      '턴마다 한 걸음 <span class="g">이동</span>하거나, 옆에 있는 사슴을 상대한다.<br /><span class="y">주기</span> 한 마리에게 1장. <span class="y">던지기</span> 2장: 배고픈 사슴이 공원으로 쫓아간다. <span class="y">뿌리기</span> 3장: 옆의 사슴이 모두 먹지만, 냄새에 더 몰려온다. <span class="p">쫓기</span>(멍!)는 공짜. 수사슴은 화낸다.<br />센베이를 못 받은 사슴은 <span class="r">옷</span>을 뜯어 먹는다. <span class="b">도로</span>에서는 러너에게 밀려난다.',
    '8 senbei': '센베이 8장',
    '10 senbei': '센베이 10장',
    '12 senbei': '센베이 12장',
    FAWN: '새끼 사슴',
    DOE: '암사슴',
    BUCK: '수사슴',
    // the buttons
    HAND: '주기',
    THROW: '던지기',
    SCATTER: '뿌리기',
    SHOO: '쫓기',
    BACK: '뒤로',
    UP: '위로',
    DOWN: '아래로',
    STEP: '걷기',
    '-1 to one deer': '-1 한 마리에게',
    '-{n}, lures {d}': '-{n} {d}마리 유인',
    '-{n}, feeds {d}': '-{n} {d}마리 먹임',
    'free; bucks get mad': '공짜 수사슴은 화냄',
    'one step': '한 걸음',
    'road, runners in {n}': '도로 러너 {n}턴 뒤',
    'to the park': '공원으로',
    'to the sidewalk': '인도로',
    'into Todaiji!': '도다이지 도착!',
    'to Todaiji': '도다이지 쪽',
    'no senbei left': '센베이 없음',
    'no deer next to you': '옆에 사슴 없음',
    'no hungry deer near': '배고픈 사슴 없음',
    'arm resting: {n}': '팔 쉬는 중 {n}턴',
    "that's the station": '거긴 역',
    'already in the park': '이미 공원',
    'already on the road': '이미 도로',
    "a deer's there": '사슴이 있음',
    // on the canvas
    'NARA STATION': '나라역',
    NANDAIMON: '난다이몬',
    TODAIJI: '도다이지',
    PARK: '공원',
    SIDEWALK: '인도',
    ROAD: '도로',
    SENBEI: '센베이',
    '-{n} SENBEI': '센베이 -{n}',
    'NO SENBEI LEFT': '센베이 없음',
    'WOOF!': '멍!',
    'BUMPED!': '쿵!',
    'SNAP!': '찰칵!',
    'RUNNERS IN 1!': '러너 1턴 뒤!',
    'RUNNERS IN {n}': '러너 {n}턴 뒤',
    'CHG!': '돌진!',
    CHG: '돌진',
    LOCK: '뿔',
    MAD: '화',
    NOM: '냠',
    HAT: '모자',
    SCARF: '목도리',
    JACKET: '재킷',
    SWEATER: '스웨터',
    SHOE: '신발',
    SOCK: '양말',
    // what the deer say
    arigato: '고마워',
    'senbei!': '센베이!',
    'senbei?!': '센베이?!',
    'senbei?': '센베이?',
    'eek!': '꺅!',
    nom: '냠',
    hmph: '흥',
    'attacku!': '어택!',
    'fuckin shite give me my crackersu': '아 진짜 내 센베이 내놔라',
    // the coach
    '{n} turn': '{n}턴',
    '{n} turns': '{n}턴',
    '{n} step': '{n}걸음',
    '{n} steps': '{n}걸음',
    '{n} deer': '사슴 {n}마리',
    ', or ': ', 또는 ',
    '<b class="r">RUNNERS</b> bumped you back {n}: you were on the road.':
      '<b class="r">러너</b>에게 부딪혀 {n}칸 밀렸다: 도로에 있었기 때문.',
    '<b class="r">{n} DEER NIBBLED</b> you: hungry next to you, and unfed.':
      '<b class="r">사슴 {n}마리에게 뜯겼다</b>: 옆의 배고픈 사슴에게 센베이를 안 줬기 때문.',
    '<b class="r">THE {type} ATE</b> your {piece}: hungry next to you, and unfed.':
      '<b class="r">{type}에게 뜯겼다</b>({piece}): 옆의 배고픈 사슴에게 센베이를 안 줬기 때문.',
    '<b class="r">THE BUCK CHARGED</b> (-{n} clothes): feed angry bucks before they charge.':
      '<b class="r">수사슴이 돌진했다</b>(옷 -{n}): 화난 수사슴은 돌진하기 전에 먹이자.',
    '<b class="y">HAND</b> it one': '한 장 <b class="y">주기</b>',
    '<b class="y">SCATTER</b>': '<b class="y">뿌리기</b>',
    '<b class="y">THROW</b>': '<b class="y">던지기</b>',
    '<b class="p">SHOO</b> it (woof!)': '<b class="p">쫓기</b>(멍!)',
    'step away (<b class="g">{move}</b>)': '물러나기(<b class="g">{move}</b>)',
    'nothing stops it now. Brace!': '이젠 못 막는다. 버텨라',
    'Walk to <b class="r">TODAIJI</b>, {steps} steps. Deer smell your {n} <b class="y">SENBEI</b>, further the more you hold: hand, throw or scatter them to deer, fast.':
      '<b class="r">도다이지</b>까지 {steps}걸음. 사슴은 <b class="y">센베이</b> {n}장의 냄새를 맡고, 많이 들수록 더 멀리서 맡는다. 주고, 던지고, 뿌려서 빨리 사슴에게 털자.',
    '<b class="r">THE BUCK CHARGES</b> this turn (-{n} clothes)! ':
      '이번 턴에 <b class="r">수사슴이 돌진한다</b>(옷 -{n})! ',
    'A <b class="r">BUCK IS ANGRY</b> and charges from {n} tiles: feed it before it gets that close, or keep away.':
      '<b class="r">수사슴이 화났다</b>. {n}칸 안에 오면 돌진한다. 그만큼 가까워지기 전에 먹이거나 멀리 떨어지자.',
    '<b class="r">RUNNERS IN 1</b>: get off the road (<b class="g">UP</b>) or they bump you back {n}.':
      '<b class="r">러너 1턴 뒤</b>: 도로에서 나가자(<b class="g">위로</b>). 안 그러면 {n}칸 밀린다.',
    '<b class="r">{n} DEER NIBBLE</b> your clothes this turn. ':
      '이번 턴에 <b class="r">사슴 {n}마리가 옷을 뜯는다</b>. ',
    '<b class="y">SCATTER</b> feeds them all.': '<b class="y">뿌리기</b>로 모두 먹일 수 있다.',
    'No senbei left for them: step away, or <b class="p">SHOO</b> the does and fawns.':
      '줄 센베이가 없다: 물러나거나, 암사슴과 새끼 사슴은 <b class="p">쫓자</b>.',
    ' Or <b class="p">SHOO</b> them (woof!).': ' <b class="p">쫓기</b>(멍!)도 된다.',
    'The <b class="r">BUCK</b> next to you gets angry this turn: ':
      '옆의 <b class="r">수사슴</b>이 이번 턴에 화낸다: ',
    'The {type} next to you <b class="r">NIBBLES</b> this turn: ':
      '옆의 {type}이 이번 턴에 <b class="r">옷을 뜯는다</b>: ',
    ' Shooing a buck makes it charge.': ' 수사슴은 쫓으면 돌진한다.',
    'A {type} is next to you: it nibbles in {n}. Feed it now: you want rid of the senbei anyway.':
      '옆에 {type}: {n} 뒤에 옷을 뜯는다. 지금 먹이자. 어차피 센베이는 털어야 한다.',
    'A {type} next to you wants senbei you no longer have: step away or SHOO it.':
      '옆의 {type}이 센베이를 원하지만 이제 없다: 물러나거나 쫓자.',
    'No senbei left: new deer leave you alone. Walk on to <b class="r">TODAIJI</b>, {n}.':
      '센베이 없음: 새 사슴은 더 안 다가온다. <b class="r">도다이지</b>까지 {n}.',
    ' A deer is in the way: go round it.': ' 사슴이 길을 막고 있다: 돌아서 가자.',
    'A deer smells your senbei and is coming (the number: turns to reach you). ':
      '사슴 한 마리가 센베이 냄새를 맡고 오고 있다(숫자: 도착까지 남은 턴). ',
    '{n} smell your senbei and are coming (the number: turns to reach you). ':
      '{n}가 센베이 냄새를 맡고 오고 있다(숫자: 도착까지 남은 턴). ',
    '<b class="y">THROW</b> to lure them into the park, or let them come and feed them.':
      '<b class="y">던지기</b>로 공원으로 유인하거나, 오게 두고 먹이자.',
    'Let them come and feed them, or keep walking.': '오게 두고 먹이거나, 계속 걷자.',
    'A deer is in the way: go round it (<b class="g">UP</b>/<b class="g">DOWN</b>), or wait and feed it.':
      '사슴이 길을 막고 있다: 돌아서 가거나(<b class="g">위로</b>/<b class="g">아래로</b>), 기다렸다가 먹이자.',
    'No deer on the road, but <b class="r">RUNNERS IN {n}</b>.':
      '도로에 사슴은 없지만, <b class="r">러너 {n}턴 뒤</b>.',
    '{n} senbei left: deer smell them {r} tiles away. <b class="g">STEP</b> on and feed the deer that come.':
      '센베이 {n}장 남음: {r}칸 떨어진 사슴까지 냄새를 맡는다. <b class="g">걷기</b>로 나아가며 오는 사슴을 먹이자.',
    // the end
    'TODAIJI {n}': '도다이지 {n}',
    'PURIFIED AT<br>TODAIJI!': '도다이지에서<br>정화 완료!',
    'MUNCHED!': '뜯어 먹혔다!',
    'TODAIJI +5000<br>CLOTHES +{clothes} &middot; QUICK HANDS +{quick}<br>PACE +{pace} &middot; DEER FED +{fed}':
      '도다이지 +5000<br>옷 +{clothes} &middot; 빠른 손 +{quick}<br>페이스 +{pace} &middot; 먹인 사슴 +{fed}',
    ' &middot; SENBEI LEFT -{n}': ' &middot; 남은 센베이 -{n}',
    'GOT {n} OF {of} STEPS TO TODAIJI': '도다이지까지 {of}걸음 중 {n}걸음',
    'STILL HOLDING SENBEI': '센베이를 아직 든 채',
    'DEER WHISPERER': '사슴과 말하는 사람',
    'GRACIOUS GUEST': '친절한 손님',
    'BRUISED PILGRIM': '멍투성이 참배객',
    'SO CLOSE': '아깝다!',
    'DEER CHOW': '사슴 간식',
    'MUNCHED BY THE STATION': '역 앞에서 뜯어 먹힘',
    'SENBEI: {n} IN THE STACK': '센베이: 처음에 {n}장',
    '{handed} HANDED &middot; {thrown} THROWN &middot; {scattered} SCATTERED &middot; {charged} LOST IN CHARGES &middot; {left} LEFT':
      '준 것 {handed} &middot; 던진 것 {thrown} &middot; 뿌린 것 {scattered} &middot; 돌진에 잃은 것 {charged} &middot; 남은 것 {left}',
    'EATEN OFF YOU:<br>': '뜯어 먹힌 옷:<br>',
    '{piece}: A {type} CHARGE AT STEP {at}': '{piece}: {at}걸음째, {type}의 돌진',
    '{piece}: A {type} AT STEP {at}': '{piece}: {at}걸음째, {type}',
    'NOT A THREAD LOST': '실오라기 하나 안 뺏김',
    'THE RUNNERS BUMPED YOU {n} TIMES': '러너에게 부딪힘: {n}번',
    'THE RUNNERS BUMPED YOU ONCE': '러너에게 부딪힘: 1번',
    'AT TODAIJI: HER PHOTO, AND A DEER OMAMORI FOR HER CHARMS.':
      '도다이지에서: 그녀의 사진 한 장, 그리고 부적 컬렉션에 더할 사슴 오마모리.',
    'TURNS {turns} &middot; HOLDING SENBEI {holding} &middot; BEST {best}':
      '턴 {turns} &middot; 센베이 든 턴 {holding} &middot; 최고 {best}',
    // the cutscenes
    'Ariel and Arielle in Nara': '나라의 아리엘과 아리엘르',
    'Ariel and Arielle at Todaiji': '도다이지의 아리엘과 아리엘르',
    'Ariel and Arielle at the roadside': '길가의 아리엘과 아리엘르',
    'NARA MARATHON': '나라 마라톤',
    "THEY'VE BEEN GETTING SPICY LATELY.": '요즘 녀석들이 좀 사나워졌어.',
    'TWO RACES': '두 개의 레이스',
    'Out of Nara Station, two races are on. On one side, the Nara Marathon. On the other, a sprint between tourists holding senbei and the deer chasing them, very, very excited.':
      '나라역을 나서자 레이스가 두 개 펼쳐진다. 한쪽은 나라 마라톤. 다른 쪽은 센베이를 든 관광객과, 잔뜩 신나서 쫓아가는 사슴들의 단거리 경주.',
    NARA: '나라',
    "ARIEL'S APPROACH": '아리엘의 방식',
    "Ariel's opinion of deer remains unchanged. He has taken the approach of Clouseau, his family's little Havanese: deer are to be barked at, not engaged with.":
      '사슴에 대한 아리엘의 생각은 변함없다. 그는 본가의 작은 하바니즈 클루조의 방식을 따르기로 했다. 사슴은 상대하는 게 아니라 짖어 주는 것.',
    'THE SENBEI STALL': '센베이 가판대',
    'THE VENDOR': '센베이 장수',
    "The senbei vendor sweeps two bucks apart with his broom. 'They've been getting spicy lately,' he says, and sells us a stack of senbei anyway. Get rid of them fast, and get to Todaiji.":
      "센베이 장수가 빗자루로 수사슴 두 마리를 떼어 놓는다. '요즘 녀석들이 좀 사나워졌어'라면서도 사슴 센베이 한 묶음을 팔아 준다. 빨리 털어 버리고 도다이지로 가자.",
    PURIFIED: '정화',
    'We made it to the Daibutsuden. At the great incense burner we waft the smoke over ourselves and come out purified, and the deer have nothing left to want from us.':
      '대불전에 도착했다. 커다란 향로의 연기를 몸에 쐬고 나니 말끔히 정화되었다. 사슴들도 이제 우리에게 바랄 게 없다.',
    'THE ROADSIDE': '길가',
    MUNCHED: '뜯어 먹힘',
    'We were found at the side of the road, with the deer eating our clothes.':
      '우리는 길가에서 발견되었다. 사슴들이 우리 옷을 먹고 있었다.',
  },
  he: {
    'Shikattacku!': 'שיקאטאקו!',
    'Nara deer cracker strategy game': 'משחק אסטרטגיה עם קרקרים ואיילים בנארה',
    'Nara. A stack of shika senbei, and every deer can smell it.':
      'נארה. ערימה של שיקה סנביי, וכל אייל מריח אותה.',
    goal: '<span class="y">המטרה</span> ללכת מתחנת נארה<br />עד <span class="r">טודאיג\'י</span><br />ולהיפטר מכל הסנביי בדרך',
    rules:
      'בכל תור אתם <span class="g">זזים</span> צעד אחד, או מטפלים באייל שלידכם.<br /><span class="y">לתת</span> סנביי 1 לאייל אחד. <span class="y">לזרוק</span> 2: איילים רעבים רודפים אחריהם אל הפארק. <span class="y">לפזר</span> 3: כל האיילים שלידכם אוכלים, אבל הריח מושך עוד. <span class="p">לגרש</span> (הב!) זה בחינם. הזכרים מתעצבנים.<br />אייל שלא קיבל סנביי אוכל לכם את <span class="r">הבגדים</span>. על <span class="b">הכביש</span> הרצים הודפים אתכם אחורה.',
    '8 senbei': '8 סנביי',
    '10 senbei': '10 סנביי',
    '12 senbei': '12 סנביי',
    FAWN: 'עופר',
    DOE: 'איילה',
    BUCK: 'זכר',
    HAND: 'לתת',
    THROW: 'לזרוק',
    SCATTER: 'לפזר',
    SHOO: 'לגרש',
    BACK: 'אחורה',
    UP: 'למעלה',
    DOWN: 'למטה',
    STEP: 'צעד',
    '-1 to one deer': '-1 לאייל אחד',
    '-{n}, lures {d}': '-{n}, מושך {d}',
    '-{n}, feeds {d}': '-{n}, מאכיל {d}',
    'free; bucks get mad': 'חינם; זכרים מתעצבנים',
    'one step': 'צעד אחד',
    'road, runners in {n}': 'כביש, רצים בעוד {n}',
    'to the park': 'אל הפארק',
    'to the sidewalk': 'אל המדרכה',
    'into Todaiji!': "אל תוך טודאיג'י!",
    'to Todaiji': "אל טודאיג'י",
    'no senbei left': 'לא נשאר סנביי',
    'no deer next to you': 'אין אייל לידכם',
    'no hungry deer near': 'אין אייל רעב בסביבה',
    'arm resting: {n}': 'היד נחה: {n}',
    "that's the station": 'זאת התחנה',
    'already in the park': 'כבר בפארק',
    'already on the road': 'כבר על הכביש',
    "a deer's there": 'יש שם אייל',
    'NARA STATION': 'תחנת נארה',
    NANDAIMON: 'ננדאימון',
    TODAIJI: "טודאיג'י",
    PARK: 'פארק',
    SIDEWALK: 'מדרכה',
    ROAD: 'כביש',
    SENBEI: 'סנביי',
    '-{n} SENBEI': '-{n} סנביי',
    'NO SENBEI LEFT': 'לא נשאר סנביי',
    'WOOF!': 'הב!',
    'BUMPED!': 'נהדפתם!',
    'SNAP!': 'חטף!',
    'RUNNERS IN 1!': 'רצים בעוד 1!',
    'RUNNERS IN {n}': 'רצים בעוד {n}',
    'CHG!': 'מסתער!',
    CHG: 'הסתערות',
    LOCK: 'ננעל',
    MAD: 'עצבני',
    NOM: 'נום',
    HAT: 'כובע',
    SCARF: 'צעיף',
    JACKET: "ז'קט",
    SWEATER: 'סוודר',
    SHOE: 'נעל',
    SOCK: 'גרב',
    arigato: 'אריגטו',
    'senbei!': 'סנביי!',
    'senbei?!': 'סנביי?!',
    'senbei?': 'סנביי?',
    'eek!': 'איק!',
    nom: 'נום',
    hmph: 'המפף',
    'attacku!': 'אטאקו!',
    'fuckin shite give me my crackersu': "פאקינג שיט תביאו ת'קרקרים שלי",
    '{n} turn': 'תור אחד',
    '{n} turns': '{n} תורות',
    '{n} step': 'צעד אחד',
    '{n} steps': '{n} צעדים',
    '{n} deer': '{n} איילים',
    ', or ': ', או ',
    '<b class="r">RUNNERS</b> bumped you back {n}: you were on the road.':
      '<b class="r">הרצים</b> הדפו אתכם {n} אחורה: הייתם על הכביש.',
    '<b class="r">{n} DEER NIBBLED</b> you: hungry next to you, and unfed.':
      '<b class="r">{n} איילים נשנשו</b> אתכם: רעבים לידכם, ולא האכלתם אותם.',
    '<b class="r">THE {type} ATE</b> your {piece}: hungry next to you, and unfed.':
      '<b class="r">ביס של ה{type}</b> ב{piece} שלכם: רעב לידכם, ולא האכלתם.',
    '<b class="r">THE BUCK CHARGED</b> (-{n} clothes): feed angry bucks before they charge.':
      '<b class="r">הזכר הסתער</b> (-{n} בגדים): האכילו זכרים עצבניים לפני שהם מסתערים.',
    '<b class="y">HAND</b> it one': '<b class="y">לתת</b> לו אחד',
    '<b class="y">SCATTER</b>': '<b class="y">לפזר</b>',
    '<b class="y">THROW</b>': '<b class="y">לזרוק</b>',
    '<b class="p">SHOO</b> it (woof!)': '<b class="p">לגרש</b> אותו (הב!)',
    'step away (<b class="g">{move}</b>)': 'להתרחק (<b class="g">{move}</b>)',
    'nothing stops it now. Brace!': 'כבר אי אפשר לעצור אותו. היכונו!',
    'Walk to <b class="r">TODAIJI</b>, {steps} steps. Deer smell your {n} <b class="y">SENBEI</b>, further the more you hold: hand, throw or scatter them to deer, fast.':
      'לכו אל <b class="r">טודאיג\'י</b>, {steps} צעדים. האיילים מריחים את {n} <b class="y">הסנביי</b> שלכם, ומרחוק יותר ככל שיש לכם יותר: תנו, זרקו או פזרו אותם לאיילים, מהר.',
    '<b class="r">THE BUCK CHARGES</b> this turn (-{n} clothes)! ':
      '<b class="r">הזכר מסתער</b> בתור הזה (-{n} בגדים)! ',
    'A <b class="r">BUCK IS ANGRY</b> and charges from {n} tiles: feed it before it gets that close, or keep away.':
      '<b class="r">זכר עצבני</b> מסתער ממרחק {n} משבצות: האכילו אותו לפני שיתקרב עד כדי כך, או שמרו מרחק.',
    '<b class="r">RUNNERS IN 1</b>: get off the road (<b class="g">UP</b>) or they bump you back {n}.':
      '<b class="r">רצים בעוד 1</b>: רדו מהכביש (<b class="g">למעלה</b>) או שיהדפו אתכם {n} אחורה.',
    '<b class="r">{n} DEER NIBBLE</b> your clothes this turn. ':
      '<b class="r">{n} איילים מנשנשים</b> את הבגדים שלכם בתור הזה. ',
    '<b class="y">SCATTER</b> feeds them all.': '<b class="y">לפזר</b> מאכיל את כולם.',
    'No senbei left for them: step away, or <b class="p">SHOO</b> the does and fawns.':
      'לא נשאר להם סנביי: התרחקו, או <b class="p">גרשו</b> את האיילות והעופרים.',
    ' Or <b class="p">SHOO</b> them (woof!).': ' או <b class="p">גרשו</b> אותם (הב!).',
    'The <b class="r">BUCK</b> next to you gets angry this turn: ':
      '<b class="r">הזכר</b> שלידכם מתעצבן בתור הזה: ',
    'The {type} next to you <b class="r">NIBBLES</b> this turn: ':
      'ה{type} שלידכם <b class="r">בדרך לנשנש</b> אתכם בתור הזה: ',
    ' Shooing a buck makes it charge.': ' גירוש של זכר גורם לו להסתער.',
    'A {type} is next to you: it nibbles in {n}. Feed it now: you want rid of the senbei anyway.':
      '{type} לידכם: נשנוש בעוד {n}. האכילו עכשיו: ממילא אתם רוצים להיפטר מהסנביי.',
    'A {type} next to you wants senbei you no longer have: step away or SHOO it.':
      '{type} לידכם רוצה סנביי שכבר אין לכם: התרחקו או גרשו.',
    'No senbei left: new deer leave you alone. Walk on to <b class="r">TODAIJI</b>, {n}.':
      'לא נשאר סנביי: איילים חדשים יעזבו אתכם בשקט. המשיכו אל <b class="r">טודאיג\'י</b>, {n}.',
    ' A deer is in the way: go round it.': ' אייל חוסם את הדרך: עקפו אותו.',
    'A deer smells your senbei and is coming (the number: turns to reach you). ':
      'אייל מריח את הסנביי שלכם ומתקרב (המספר: תורות עד שיגיע). ',
    '{n} smell your senbei and are coming (the number: turns to reach you). ':
      '{n} מריחים את הסנביי שלכם ומתקרבים (המספר: תורות עד שיגיעו). ',
    '<b class="y">THROW</b> to lure them into the park, or let them come and feed them.':
      '<b class="y">זרקו</b> כדי למשוך אותם לפארק, או תנו להם להגיע והאכילו אותם.',
    'Let them come and feed them, or keep walking.': 'תנו להם להגיע והאכילו אותם, או המשיכו ללכת.',
    'A deer is in the way: go round it (<b class="g">UP</b>/<b class="g">DOWN</b>), or wait and feed it.':
      'אייל חוסם את הדרך: עקפו אותו (<b class="g">למעלה</b>/<b class="g">למטה</b>), או חכו והאכילו אותו.',
    'No deer on the road, but <b class="r">RUNNERS IN {n}</b>.':
      'אין איילים על הכביש, אבל <b class="r">רצים בעוד {n}</b>.',
    '{n} senbei left: deer smell them {r} tiles away. <b class="g">STEP</b> on and feed the deer that come.':
      'נשארו {n} סנביי: איילים מריחים אותם ממרחק {r} משבצות. <b class="g">צעדו</b> הלאה והאכילו את מי שמגיע.',
    'TODAIJI {n}': "טודאיג'י {n}",
    'PURIFIED AT<br>TODAIJI!': "היטהרתם<br>בטודאיג'י!",
    'MUNCHED!': 'נאכלתם!',
    'TODAIJI +5000<br>CLOTHES +{clothes} &middot; QUICK HANDS +{quick}<br>PACE +{pace} &middot; DEER FED +{fed}':
      "טודאיג'י +5000<br>בגדים +{clothes} &middot; ידיים זריזות +{quick}<br>קצב +{pace} &middot; איילים שהואכלו +{fed}",
    ' &middot; SENBEI LEFT -{n}': ' &middot; סנביי שנשארו -{n}',
    'GOT {n} OF {of} STEPS TO TODAIJI': "עברתם {n} מתוך {of} צעדים לטודאיג'י",
    'STILL HOLDING SENBEI': 'עדיין מחזיקים סנביי',
    'DEER WHISPERER': 'הלוחש לאיילים',
    'GRACIOUS GUEST': 'אורח אדיב',
    'BRUISED PILGRIM': 'צליין חבול',
    'SO CLOSE': 'כל כך קרוב',
    'DEER CHOW': 'אוכל לאיילים',
    'MUNCHED BY THE STATION': 'נאכלתם ליד התחנה',
    'SENBEI: {n} IN THE STACK': 'סנביי: {n} בערימה',
    '{handed} HANDED &middot; {thrown} THROWN &middot; {scattered} SCATTERED &middot; {charged} LOST IN CHARGES &middot; {left} LEFT':
      '{handed} ניתנו &middot; {thrown} נזרקו &middot; {scattered} פוזרו &middot; {charged} אבדו בהסתערויות &middot; {left} נשארו',
    'EATEN OFF YOU:<br>': 'נאכל מעליכם:<br>',
    '{piece}: A {type} CHARGE AT STEP {at}': '{piece}: הסתערות של {type} בצעד {at}',
    '{piece}: A {type} AT STEP {at}': '{piece}: {type} בצעד {at}',
    'NOT A THREAD LOST': 'לא אבד אף חוט',
    'THE RUNNERS BUMPED YOU {n} TIMES': 'הרצים הדפו אתכם {n} פעמים',
    'THE RUNNERS BUMPED YOU ONCE': 'הרצים הדפו אתכם פעם אחת',
    'AT TODAIJI: HER PHOTO, AND A DEER OMAMORI FOR HER CHARMS.':
      "בטודאיג'י: התמונה שלה, ואוממורי של אייל לאוסף הקמעות שלה.",
    'TURNS {turns} &middot; HOLDING SENBEI {holding} &middot; BEST {best}':
      'תורות {turns} &middot; החזקת סנביי {holding} &middot; שיא {best}',
    'Ariel and Arielle in Nara': 'אריאל ואריאל בנארה',
    'Ariel and Arielle at Todaiji': "אריאל ואריאל בטודאיג'י",
    'Ariel and Arielle at the roadside': 'אריאל ואריאל בצד הדרך',
    'NARA MARATHON': 'מרתון נארה',
    "THEY'VE BEEN GETTING SPICY LATELY.": 'הם נהיו חריפים בזמן האחרון.',
    'TWO RACES': 'שני מרוצים',
    'Out of Nara Station, two races are on. On one side, the Nara Marathon. On the other, a sprint between tourists holding senbei and the deer chasing them, very, very excited.':
      'ביציאה מתחנת נארה מתנהלים שני מרוצים. מצד אחד, מרתון נארה. מצד שני, ספרינט בין תיירים שמחזיקים סנביי לבין האיילים שרודפים אחריהם, נרגשים מאוד מאוד.',
    NARA: 'נארה',
    "ARIEL'S APPROACH": 'הגישה של אריאל',
    "Ariel's opinion of deer remains unchanged. He has taken the approach of Clouseau, his family's little Havanese: deer are to be barked at, not engaged with.":
      'דעתו של אריאל על איילים לא השתנתה. הוא אימץ את הגישה של קלוזו, כלב ההוואנז הקטן של משפחתו: על איילים נובחים, לא מתעסקים איתם.',
    'THE SENBEI STALL': 'דוכן הסנביי',
    'THE VENDOR': 'המוכר',
    "The senbei vendor sweeps two bucks apart with his broom. 'They've been getting spicy lately,' he says, and sells us a stack of senbei anyway. Get rid of them fast, and get to Todaiji.":
      'מוכר הסנביי מפריד בין שני זכרים עם המטאטא שלו. "הם נהיו חריפים בזמן האחרון," הוא אומר, ובכל זאת מוכר לנו ערימת סנביי. היפטרו מהם מהר, והגיעו לטודאיג\'י.',
    PURIFIED: 'מטוהרים',
    'We made it to the Daibutsuden. At the great incense burner we waft the smoke over ourselves and come out purified, and the deer have nothing left to want from us.':
      'הגענו לדאיבוצודן. ליד מבער הקטורת הגדול אנחנו מנופפים את העשן על עצמנו ויוצאים מטוהרים, ולאיילים כבר אין מה לרצות מאיתנו.',
    'THE ROADSIDE': 'צד הדרך',
    MUNCHED: 'נאכלנו',
    'We were found at the side of the road, with the deer eating our clothes.':
      'מצאו אותנו בצד הדרך, כשהאיילים אוכלים לנו את הבגדים.',
  },
});
