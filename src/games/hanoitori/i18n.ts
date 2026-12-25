/** Hanoitori! in Japanese, Korean and Hebrew (see engine/i18n.ts). */
import { gameTranslator } from '../engine/i18n';

export const t = gameTranslator({
  ja: {
    'Hanoitori!': 'ハノイトリ！',
    'Omoide Yokocho, Shinjuku. Stack skewers by size and spark binchotan cascades!':
      '新宿・思い出横丁。大きさ順に串を積んで備長炭カスケードを決めよう！',
    'Ariel and Arielle at an Omoide Yokocho yakitori counter':
      '思い出横丁の焼き鳥カウンターのアリエルとアリエル',
    goal: '<span class="y">目標</span> 手数が尽きる前に<span class="r">7つのラウンド</span>を焼き切れ',
    rules:
      '1. 上の具材を<span class="y">同じか大きい具材</span>へ移動。<br />2. 下から<span class="y">4→3→2→1</span>（うちわ）か<span class="y">同じ3つ</span>（タレ）で消える。<br />3. 特別な具材は<span class="y">どこでも</span>置けて、2つ重ねると大爆発！',
    'Tap skewer 2 (1), then skewer 1 (4-3-2) to sear your first Hanoi skewer!':
      '2番の串（1）をタップして、1番の串（4-3-2）へ乗せよう！',
    'Drop on skewer 1 to finish 4-3-2-1 PERFECT KUSHI!':
      '1番の串へ落として 4-3-2-1 完璧な一串を決めよう！',
    'Tap again to fire, or drop on another SPECIAL for a combo!':
      'もう一度タップで発動！別の特別な具材へ重ねるとメガコンボ！',
    '4-3-2-1 tower': '4→3→2→1 串',
    '3 of a kind': '同じ具材3つ',
    '4-stack / x2': '4連 / 同時消し',
    'Chain x3+': '3連鎖以上',
    'PICK A HEAT': '火力をえらぶ',
    SHIO: '塩',
    TARE: 'タレ',
    BINCHOTAN: '備長炭',
    'generous moves': '手数たっぷり',
    'classic rush': '定番の混み具合',
    'hot charcoal': '激アツ備長炭',
    SHISHITO: 'ししとう',
    NEGI: 'ねぎ',
    TSUKUNE: 'つくね',
    MOMO: 'もも',
    'SIZZLE!': 'ジュワッ！',
    'SEAR!': 'こんがり！',
    'BLAZE!': '強火！',
    'INFERNO!': '大炎上！',
    'HANOITORI!': 'ハノイトリ！',
    'COAL CARRIER': '炭運び',
    'SKEWER PREP': '串打ち見習い',
    'TARE BRUSHER': 'タレ塗り係',
    'FAN WAVING': 'うちわ職人',
    'GRILL HAND': '焼き場スタッフ',
    'ALLEY FAVORITE': '横丁の人気者',
    'OMOIDE STAR': '思い出の星',
    'YAKITORI MASTER': '焼き鳥マスター',
    'FIRST SKEWERS': '最初の一本',
    'CHARCOAL ASH': '炭の灰',
    'GREASE FLARE': '脂の炎',
    'TARE RUSH': 'タレ大忙し',
    'BAMBOO CLAMPS': '竹の留め具',
    'VIP FEAST': 'VIPごちそう',
    'OMOIDE FINALE': '思い出フィナーレ',
    DUSK: '夕暮れ',
    RUSH: '満席ラッシュ',
    MIDNIGHT: '終電前',
    'STAGE {n} OF {all} - {mood}': 'ラウンド {n}/{all} - {mood}',
    'GRILL!': '焼く！',
    'KANPAI!': '乾杯！',
    'tap: {n} free specials': 'タップ: 特別な具材{n}個',
    'towers and chains fill the mug': 'ハノイ串と連鎖でジョッキが満ちる',
    'The mug is full! Tap KANPAI! for free specials.':
      'ジョッキ満タン！乾杯！をタップで特別な具材ゲット。',
    'PERFECT KUSHI!': '完璧な一串！',
    'TARE BRUSH': 'タレ刷毛',
    'BAMBOO FAN': 'うちわ',
    'YUZU BOMB': '柚子ボム',
    'GOLDEN KUSHI': '黄金串',
    'OMOIDE SUPERNOVA!': '思い出スーパーノヴァ！',
    'GOLDEN BLAZE!': '黄金バースト！',
    'TRIPLE GLAZE!': '三段タレ波！',
    'TWIN TYPHOON!': '双竜うちわ！',
    'GRAND CROSS-SEAR!': '十字強火焼き！',
    'MEGA YUZU!': 'メガ柚子爆弾！',
    'CITRUS INFERNO!': '柚子クロス炎上！',
    'VIP SERVED!': 'VIPお届け！',
    'BONUS!': 'ボーナス！',
    '{n} SEARED! +{bonus}': '{n}個焼き上げ！ +{bonus}',
    'A grease flare spread! Extinguish one every turn.':
      '脂の炎が広がった！毎ターンひとつは消そう。',
    'Grill jammed: fresh cuts tossed on!': '詰まったので具材を入れ替え！',
    'Smaller or equal cuts only!': '同じか小さい具材しか乗せられない！',
    'Tap again to fire right here!': 'もう一度タップでここで発動！',
    'STAGE CLEAR!': 'ラウンドクリア！',
    'OUT OF MOVES': '手数切れ',
    'ROUND COOLED - {n} SPARE LEFT': '焼き損ね - 予備あと{n}',
    ' - NEW BEST!': ' - 新記録！',
    ' - BEST {n}': ' - ベスト {n}',
    '{cleared} of {all} rounds, {hanoi} Hanoi skewers, best chain x{chain}':
      'ラウンド{cleared}/{all}、ハノイ串{hanoi}本、最高連鎖x{chain}',
    ', {n} spare trays +{points}': '、予備トレイ{n} +{points}',
    HANOI: 'ハノイ串',
    ASH: '炭灰',
    FLARE: '炎',
    CLAMP: '留め具',
    SPECIALS: '特別',
    VIP: 'VIP',
    MOVES: '手数',
    GOAL: '目標',
    'BUILD 4-3-2-1': '4-3-2-1串を完成',
    'SCRUB ASH': '炭灰をすべて消す',
    'PUT OUT FLARE': '炎をすべて消す',
    'FIRE SPECIALS': '特別な具材を発動',
    'BREAK CLAMPS': '留め具をすべて割る',
    'DROP VIP DISH': 'VIP皿を一番下へ',
    'GOAL: Build 3 full 4-3-2-1 Skewers (bottom to top)!':
      '目標：下から4-3-2-1のハノイ串を3本完成させよう！',
    'GOAL: Scrub all Charcoal Ash off the skewers!': '目標：串の炭灰をすべて落とそう！',
    'GOAL: Extinguish all Grease Flares!': '目標：脂の炎をすべて消火しよう！',
    'GOAL: Fire 5 Specials (or pair two for a combo)!':
      '目標：特別な具材を5回発動しよう（重ねてコンボもOK）！',
    'GOAL: Break every Bamboo Clamp!': '目標：竹の留め具をすべて割ろう！',
    'GOAL: Drop 3 Golden VIP Dishes to the bottom plate!':
      '目標：黄金VIP皿を3つ一番下の受け皿へ落とそう！',
    'GOAL: Drop 2 VIP Dishes, put out Flares, and build 2 full Skewers!':
      '目標：VIP皿2つ、全消火、ハノイ串2本を決めよう！',
    'Omoide Yokocho at dusk. Ariel and Arielle grab two warm cedar stools as the charcoal glows awake.':
      '夕暮れの思い出横丁。炭火が赤く目覚めるなか、アリエルとアリエルは木の丸椅子に腰かけた。',
    'Stack 3 HANOI SKEWERS (4-3-2-1 bottom to top) and sear 8 MOMO.':
      'ハノイ串（下から4-3-2-1）を3本完成させ、ももを8個焼こう。',
    'Only smaller or equal cuts land on top. 4-3-2-1 makes a FAN; 3 alike makes TARE!':
      '同じか小さい具材だけ上に積める。4-3-2-1でうちわ、3つ揃えてタレ刷毛！',
    'The first round cooled before the skewers lined up.':
      '串がそろう前に最初の炭が冷めてしまった。',
    'Old white ash clings to the lower skewers. Sear right over the ash slots to scrub them bright.':
      '下の段に白い灰がこびりついている。灰の上で串を消してきれいにしよう。',
    'Scrub all CHARCOAL ASH and serve 2 HANOI SKEWERS.':
      '炭灰をすべて落とし、ハノイ串を2本仕上げよう。',
    'Clear a triple or Hanoi skewer over ash, or sweep across with a TARE BRUSH.':
      '灰の上で3連やハノイ串を決めるか、タレ刷毛で横に一掃しよう。',
    'Too much ash left on the grate for Arielle to approve.':
      '網に灰が残りすぎてアリエルも苦笑い。',
    'Dinner rush! Dripping tare sparks wild flares on the grill. Put one out every turn or they spread!':
      '夕食どきの満席ラッシュ！垂れたタレから炎が上がる。毎ターン消さないと広がるぞ！',
    'Extinguish all GREASE FLARES. Clear beside them or blast with specials.':
      '脂の炎をすべて消火しよう。隣で消すか特別な具材で吹き飛ばせ。',
    'Any turn you extinguish zero flares, a new flare pops up!':
      '1つも炎を消さないターンがあると、新しい炎が広がるぞ！',
    'Smoke filled the alley and the chef waved the towel!':
      '横丁じゅう煙だらけで大将がタオルを振った！',
    'Ariel dares the master to glaze five skewers at once. Drop one SPECIAL onto another for mega combos!':
      'アリエルが大将に5本同時タレ塗りを挑戦！特別な具材同士を重ねてメガコンボだ！',
    'Fire 6 SPECIALS and serve 3 HANOI SKEWERS.':
      '特別な具材を6回発動し、ハノイ串を3本仕上げよう。',
    'Drop any SPECIAL onto another SPECIAL (any size!) for a huge combo blast.':
      '特別な具材同士はサイズ関係なく重ねて大爆発できる！',
    'The glaze pot ran low before the crowd got their show.':
      '見せ場が来る前にタレ壺が空になってしまった。',
    'Heavy bamboo clamps pin down the best thigh cuts. Crack them twice from beside or above!':
      '太い竹の留め具が極上のももを押さえている。隣や上から2回当てて割ろう！',
    'Break every BAMBOO CLAMP and serve 3 HANOI SKEWERS.':
      '竹の留め具をすべて割り、ハノイ串を3本仕上げよう。',
    'You can stack cuts right on top of a clamp to pop a triple and crack it.':
      '留め具の上にも具材を積める。すぐ上で3連を消して叩き割ろう。',
    'The clamps held fast while the lunch bell rang out.':
      '留め具が外れないまま閉店時間になってしまった。',
    'Golden VIP egg dishes balance atop the skewers! Clear the cuts underneath to drop them onto the plate.':
      '黄金のVIP玉子皿が串のてっぺんに！下の具材を消して一番下の受け皿まで落とそう。',
    'Deliver 4 GOLDEN VIP DISHES to the bottom plate (tier 0).':
      '黄金VIP皿を4つ、一番下の受け皿まで届けよう。',
    'VIP dishes are blast-proof! Sweep under them with TARE BRUSHES or FANS.':
      'VIP皿は爆発しても無傷！タレ刷毛やうちわで下を一気に掃こう。',
    'The VIP egg stayed perched above the charcoal.':
      'VIP玉子が炭火の上に残ったままになってしまった。',
    'Last order before the Yamanote train! Ash, flares, clamps, and VIP bowls all at once. Kanpai!':
      '山手線の終電前ラストオーダー！灰・炎・留め具・VIP皿が総登場。乾杯！',
    'Deliver 3 VIP DISHES, extinguish FLARES, and serve 3 HANOI SKEWERS.':
      'VIP皿を3つ届け、炎を消し、ハノイ串を3本仕上げよう。',
    'Fill the KANPAI! bar for 2 free specials, then combine them for board-wide chains!':
      '乾杯バーを満タンにして特別な具材を2つ呼び、重ねて大連鎖を狙おう！',
    'So close! Last train rolled out of Shinjuku Station.':
      'あと一歩！新宿駅から終電が出てしまった。',
    'Last skewer served! Ariel, Arielle & the Master raise a frosty glass. KANPAI!':
      '最後の一串が出た！アリエル、アリエル、大将が冷えたジョッキで乾杯！',
    ' Fresh charcoal on the grate: try this round once more.':
      ' 新しい炭を足したよ。このラウンドをもう一回！',
  },
  ko: {
    'Hanoitori!': '하노이토리!',
    'Omoide Yokocho, Shinjuku. Stack skewers by size and spark binchotan cascades!':
      '신주쿠 오모이데 요코초. 크기 순서로 꼬치를 쌓아 비장탄 연쇄를 터뜨리자!',
    'Ariel and Arielle at an Omoide Yokocho yakitori counter':
      '오모이데 요코초 야키토리 카운터의 아리엘과 아리엘',
    goal: '<span class="y">목표</span> 횟수가 끝나기 전에 <span class="r">7개 라운드</span>를 구워 내자',
    rules:
      '1. 맨 위 재료를 <span class="y">같거나 큰 재료</span> 위에 올려요.<br />2. <span class="y">4→3→2→1</span>(부채) 또는 <span class="y">같은 3개</span>(타레)로 구워 터뜨려요.<br />3. 특수 재료는 <span class="y">어디든</span> 이동, 둘을 겹치면 메가 콤보!',
    'Tap skewer 2 (1), then skewer 1 (4-3-2) to sear your first Hanoi skewer!':
      '2번 꼬치(1)를 탭한 뒤 1번 꼬치(4-3-2)에 올려 첫 하노이 꼬치를 완성해요!',
    'Drop on skewer 1 to finish 4-3-2-1 PERFECT KUSHI!':
      '1번 꼬치에 올려 4-3-2-1 완벽한 꼬치를 터뜨리세요!',
    'Tap again to fire, or drop on another SPECIAL for a combo!':
      '한 번 더 탭하면 발동! 다른 특수 재료에 올리면 메가 콤보!',
    '4-3-2-1 tower': '4→3→2→1 탑',
    '3 of a kind': '같은 재료 3개',
    '4-stack / x2': '4연속 / 동시',
    'Chain x3+': '3연쇄 이상',
    'PICK A HEAT': '화력 선택',
    SHIO: '소금',
    TARE: '타레',
    BINCHOTAN: '비장탄',
    'generous moves': '여유로운 횟수',
    'classic rush': '정통 러시',
    'hot charcoal': '뜨거운 비장탄',
    SHISHITO: '꽈리고추',
    NEGI: '대파',
    TSUKUNE: '츠쿠네',
    MOMO: '닭다리',
    'SIZZLE!': '지글지글!',
    'SEAR!': '노릇노릇!',
    'BLAZE!': '강불!',
    'INFERNO!': '불꽃쇼!',
    'HANOITORI!': '하노이토리!',
    'COAL CARRIER': '숯 나르기',
    'SKEWER PREP': '꼬치 견습',
    'TARE BRUSHER': '소스 붓질',
    'FAN WAVING': '부채 장인',
    'GRILL HAND': '화로 담당',
    'ALLEY FAVORITE': '골목 인기스타',
    'OMOIDE STAR': '오모이데 스타',
    'YAKITORI MASTER': '야키토리 마스터',
    'FIRST SKEWERS': '첫 꼬치',
    'CHARCOAL ASH': '숯재',
    'GREASE FLARE': '기름 불꽃',
    'TARE RUSH': '타레 러시',
    'BAMBOO CLAMPS': '대나무 집게',
    'VIP FEAST': 'VIP 만찬',
    'OMOIDE FINALE': '오모이데 피날레',
    DUSK: '해질녘',
    RUSH: '러시 타임',
    MIDNIGHT: '막차 전',
    'STAGE {n} OF {all} - {mood}': '라운드 {n}/{all} - {mood}',
    'GRILL!': '굽기!',
    'KANPAI!': '건배!',
    'tap: {n} free specials': '탭: 무료 특수 {n}개',
    'towers and chains fill the mug': '하노이 탑과 연쇄로 맥주잔 채우기',
    'The mug is full! Tap KANPAI! for free specials.':
      '잔이 가득 찼어요! 건배!를 눌러 무료 특수 재료를 받으세요.',
    'PERFECT KUSHI!': '완벽한 꼬치!',
    'TARE BRUSH': '타레 붓',
    'BAMBOO FAN': '대나무 부채',
    'YUZU BOMB': '유자 폭탄',
    'GOLDEN KUSHI': '황금 꼬치',
    'OMOIDE SUPERNOVA!': '오모이데 초신성!',
    'GOLDEN BLAZE!': '황금 화염!',
    'TRIPLE GLAZE!': '3줄 타레 웨이브!',
    'TWIN TYPHOON!': '쌍부채 태풍!',
    'GRAND CROSS-SEAR!': '십자 강불 구이!',
    'MEGA YUZU!': '메가 유자 폭탄!',
    'CITRUS INFERNO!': '유자 십자 화염!',
    'VIP SERVED!': 'VIP 서빙 완료!',
    'BONUS!': '보너스!',
    '{n} SEARED! +{bonus}': '{n}개 구움! +{bonus}',
    'A grease flare spread! Extinguish one every turn.':
      '기름 불꽃이 번졌어요! 매 턴 하나씩 끄세요.',
    'Grill jammed: fresh cuts tossed on!': '막혀서 새 재료를 올렸어요!',
    'Smaller or equal cuts only!': '같거나 작은 재료만 올릴 수 있어요!',
    'Tap again to fire right here!': '한 번 더 탭해서 여기서 발동!',
    'STAGE CLEAR!': '라운드 클리어!',
    'OUT OF MOVES': '횟수 종료',
    'ROUND COOLED - {n} SPARE LEFT': '숯이 식음 - 예비 {n}회 남음',
    ' - NEW BEST!': ' - 신기록!',
    ' - BEST {n}': ' - 최고 {n}',
    '{cleared} of {all} rounds, {hanoi} Hanoi skewers, best chain x{chain}':
      '{cleared}/{all} 라운드, 하노이 꼬치 {hanoi}개, 최고 연쇄 x{chain}',
    ', {n} spare trays +{points}': ', 예비 트레이 {n} +{points}',
    HANOI: '하노이',
    ASH: '숯재',
    FLARE: '불꽃',
    CLAMP: '집게',
    SPECIALS: '특수',
    VIP: 'VIP',
    MOVES: '횟수',
    GOAL: '목표',
    'BUILD 4-3-2-1': '4-3-2-1 꼬치 완성',
    'SCRUB ASH': '숯재 모두 닦기',
    'PUT OUT FLARE': '불꽃 모두 끄기',
    'FIRE SPECIALS': '특수 재료 발동',
    'BREAK CLAMPS': '집게 모두 깨기',
    'DROP VIP DISH': 'VIP 접시 내리기',
    'GOAL: Build 3 full 4-3-2-1 Skewers (bottom to top)!':
      '목표: 아래부터 4-3-2-1 하노이 꼬치 3개 완성!',
    'GOAL: Scrub all Charcoal Ash off the skewers!': '목표: 꼬치의 숯재를 모두 닦아 내세요!',
    'GOAL: Extinguish all Grease Flares!': '목표: 기름 불꽃을 모두 끄세요!',
    'GOAL: Fire 5 Specials (or pair two for a combo)!':
      '목표: 특수 재료를 5번 발동하세요 (둘을 겹쳐 콤보도 가능)!',
    'GOAL: Break every Bamboo Clamp!': '목표: 대나무 집게를 모두 깨뜨리세요!',
    'GOAL: Drop 3 Golden VIP Dishes to the bottom plate!':
      '목표: 황금 VIP 접시 3개를 맨 아래 접시로 내리세요!',
    'GOAL: Drop 2 VIP Dishes, put out Flares, and build 2 full Skewers!':
      '목표: VIP 접시 2개, 불꽃 진화, 하노이 꼬치 2개 완성!',
    'Omoide Yokocho at dusk. Ariel and Arielle grab two warm cedar stools as the charcoal glows awake.':
      '해질녘 오모이데 요코초. 숯불이 붉게 살아나는 사이 아리엘과 아리엘이 나무 의자에 앉았어요.',
    'Stack 3 HANOI SKEWERS (4-3-2-1 bottom to top) and sear 8 MOMO.':
      '하노이 꼬치(아래부터 4-3-2-1) 3개를 완성하고 닭다리 8개를 구워요.',
    'Only smaller or equal cuts land on top. 4-3-2-1 makes a FAN; 3 alike makes TARE!':
      '같거나 작은 재료만 위에 올려요. 4-3-2-1은 부채, 같은 3개는 타레 붓!',
    'The first round cooled before the skewers lined up.':
      '꼬치가 완성되기 전에 첫 숯불이 식어 버렸어요.',
    'Old white ash clings to the lower skewers. Sear right over the ash slots to scrub them bright.':
      '꼬치 아래쪽에 하얀 숯재가 붙어 있어요. 재 위에서 터뜨려 깨끗이 닦아요.',
    'Scrub all CHARCOAL ASH and serve 2 HANOI SKEWERS.':
      '숯재를 모두 닦아 내고 하노이 꼬치 2개를 완성해요.',
    'Clear a triple or Hanoi skewer over ash, or sweep across with a TARE BRUSH.':
      '재 위에서 3연속이나 하노이 꼬치를 터뜨리거나 타레 붓으로 쓸어 내세요.',
    'Too much ash left on the grate for Arielle to approve.':
      '그릴에 재가 너무 많이 남아 아리엘이 고개를 저었어요.',
    'Dinner rush! Dripping tare sparks wild flares on the grill. Put one out every turn or they spread!':
      '저녁 러시! 떨어지는 소스에 불꽃이 튀었어요. 매 턴 끄지 않으면 번져요!',
    'Extinguish all GREASE FLARES. Clear beside them or blast with specials.':
      '기름 불꽃을 모두 끄세요. 옆에서 터뜨리거나 특수 재료로 날려 버리세요.',
    'Any turn you extinguish zero flares, a new flare pops up!':
      '불꽃을 하나도 못 끈 턴에는 새 불꽃이 번져요!',
    'Smoke filled the alley and the chef waved the towel!':
      '골목이 연기로 가득 차 주방장이 수건을 흔들었어요!',
    'Ariel dares the master to glaze five skewers at once. Drop one SPECIAL onto another for mega combos!':
      '아리엘이 장인에게 5꼬치 동시 글레이즈를 제안했어요. 특수 재료끼리 겹쳐 메가 콤보를!',
    'Fire 6 SPECIALS and serve 3 HANOI SKEWERS.': '특수 재료 6번 발동, 하노이 꼬치 3개를 완성해요.',
    'Drop any SPECIAL onto another SPECIAL (any size!) for a huge combo blast.':
      '특수 재료끼리는 크기 상관없이 겹쳐서 대폭발 콤보를 일으켜요!',
    'The glaze pot ran low before the crowd got their show.':
      '손님들이 쇼를 보기도 전에 소스 단지가 바닥났어요.',
    'Heavy bamboo clamps pin down the best thigh cuts. Crack them twice from beside or above!':
      '단단한 대나무 집게가 최고급 닭다리를 누르고 있어요. 옆이나 위에서 두 번 쳐서 깨뜨려요!',
    'Break every BAMBOO CLAMP and serve 3 HANOI SKEWERS.':
      '대나무 집게를 모두 깨고 하노이 꼬치 3개를 완성해요.',
    'You can stack cuts right on top of a clamp to pop a triple and crack it.':
      '집게 바로 위에도 재료를 올릴 수 있어요. 위에서 3연속을 터뜨려 깨세요.',
    'The clamps held fast while the lunch bell rang out.': '집게를 풀지 못한 채 영업이 끝났어요.',
    'Golden VIP egg dishes balance atop the skewers! Clear the cuts underneath to drop them onto the plate.':
      '황금 VIP 계란 접시가 꼬치 위에! 아래 재료를 치워 맨 아래 접시까지 내려 보내요.',
    'Deliver 4 GOLDEN VIP DISHES to the bottom plate (tier 0).':
      '황금 VIP 접시 4개를 맨 아래 접시까지 배달해요.',
    'VIP dishes are blast-proof! Sweep under them with TARE BRUSHES or FANS.':
      'VIP 접시는 폭발에 끄떡없어요! 타레 붓이나 부채로 아래를 쓸어 내리세요.',
    'The VIP egg stayed perched above the charcoal.': 'VIP 계란이 숯불 위에 그대로 남았어요.',
    'Last order before the Yamanote train! Ash, flares, clamps, and VIP bowls all at once. Kanpai!':
      '야마노테선 막차 전 마지막 주문! 숯재, 불꽃, 집게, VIP 접시 총출동. 건배!',
    'Deliver 3 VIP DISHES, extinguish FLARES, and serve 3 HANOI SKEWERS.':
      'VIP 접시 3개 배달, 불꽃 전부 진화, 하노이 꼬치 3개 완성!',
    'Fill the KANPAI! bar for 2 free specials, then combine them for board-wide chains!':
      '건배! 게이지를 채워 무료 특수 2개를 얻고 겹쳐서 전체 연쇄를 터뜨리세요!',
    'So close! Last train rolled out of Shinjuku Station.':
      '아깝다! 신주쿠역 막차가 떠나 버렸어요.',
    'Last skewer served! Ariel, Arielle & the Master raise a frosty glass. KANPAI!':
      '마지막 꼬치 완성! 아리엘, 아리엘, 마스터가 시원한 잔을 들었어요. 건배!',
    ' Fresh charcoal on the grate: try this round once more.':
      ' 새 숯을 올렸어요. 이 라운드를 한 번 더!',
  },
  he: {
    'Hanoitori!': 'האנויטורי!',
    'Omoide Yokocho, Shinjuku. Stack skewers by size and spark binchotan cascades!':
      'אומוידה יוקוצ׳ו, שינג׳וקו. ערמו שיפודים לפי גודל והציתו שרשראות גחלים!',
    'Ariel and Arielle at an Omoide Yokocho yakitori counter':
      'אריאל ואריאל בדוכן יקיטורי באומוידה יוקוצ׳ו',
    goal: '<span class="y">מטרה</span> צלו את <span class="r">7 הסיבובים</span> לפני שיגמרו המהלכים',
    rules:
      '1. העבירו נתח עליון על <span class="y">נתח זהה או גדול יותר</span>.<br />2. בנו <span class="y">4→3→2→1</span> (מניפה) או <span class="y">3 זהים</span> (טארה).<br />3. מיוחדים זזים <span class="y">לכל מקום</span> — שלבו שניים למגה קומבו!',
    'Tap skewer 2 (1), then skewer 1 (4-3-2) to sear your first Hanoi skewer!':
      'הקישו על שיפוד 2 (1), ואז על שיפוד 1 (4-3-2) לשיפוד האנוי ראשון!',
    'Drop on skewer 1 to finish 4-3-2-1 PERFECT KUSHI!':
      'הפילו על שיפוד 1 להשלמת 4-3-2-1 שיפוד מושלם!',
    'Tap again to fire, or drop on another SPECIAL for a combo!':
      'הקישו שוב להפעלה, או הפילו על מיוחד אחר למגה קומבו!',
    '4-3-2-1 tower': 'מגדל 4-3-2-1',
    '3 of a kind': 'שלישייה זהה',
    '4-stack / x2': 'רביעייה / כפול',
    'Chain x3+': 'שרשרת x3+',
    'PICK A HEAT': 'בחרו חום',
    SHIO: 'מלח',
    TARE: 'זיגוג',
    BINCHOTAN: 'בינצ׳וטאן',
    'generous moves': 'הרבה מהלכים',
    'classic rush': 'קצב קלאסי',
    'hot charcoal': 'גחלים לוהטות',
    SHISHITO: 'פלפל',
    NEGI: 'בצל ירוק',
    TSUKUNE: 'קציצה',
    MOMO: 'פרגית',
    'SIZZLE!': 'צלייה!',
    'SEAR!': 'חריכה!',
    'BLAZE!': 'להבה!',
    'INFERNO!': 'תופת!',
    'HANOITORI!': 'האנויטורי!',
    'COAL CARRIER': 'נושא גחלים',
    'SKEWER PREP': 'משפד מתחיל',
    'TARE BRUSHER': 'מבריש רוטב',
    'FAN WAVING': 'מניף מניפה',
    'GRILL HAND': 'איש גריל',
    'ALLEY FAVORITE': 'אהוב הסמטה',
    'OMOIDE STAR': 'כוכב אומוידה',
    'YAKITORI MASTER': 'מאסטר יקיטורי',
    'FIRST SKEWERS': 'שיפודים ראשונים',
    'CHARCOAL ASH': 'אפר גחלים',
    'GREASE FLARE': 'להבות שומן',
    'TARE RUSH': 'מרוץ הזיגוג',
    'BAMBOO CLAMPS': 'מהדקי במבוק',
    'VIP FEAST': 'סעודת VIP',
    'OMOIDE FINALE': 'גמר אומוידה',
    DUSK: 'דמדומים',
    RUSH: 'שעת עומס',
    MIDNIGHT: 'חצות',
    'STAGE {n} OF {all} - {mood}': 'סיבוב {n}/{all} - {mood}',
    'GRILL!': 'לצלות!',
    'KANPAI!': 'קאנפאי!',
    'tap: {n} free specials': 'הקישו: {n} מיוחדים חינם',
    'towers and chains fill the mug': 'מגדלים ושרשראות ממלאים את הכוס',
    'The mug is full! Tap KANPAI! for free specials.':
      'הכוס מלאה! הקישו קאנפאי! לקבלת מיוחדים חינם.',
    'PERFECT KUSHI!': 'שיפוד מושלם!',
    'TARE BRUSH': 'מברשת טארה',
    'BAMBOO FAN': 'מניפת במבוק',
    'YUZU BOMB': 'פצצת יוזו',
    'GOLDEN KUSHI': 'שיפוד זהב',
    'OMOIDE SUPERNOVA!': 'סופרנובת אומוידה!',
    'GOLDEN BLAZE!': 'להבת זהב!',
    'TRIPLE GLAZE!': 'זיגוג משולש!',
    'TWIN TYPHOON!': 'טייפון כפול!',
    'GRAND CROSS-SEAR!': 'צלייה צולבת!',
    'MEGA YUZU!': 'מגה יוזו!',
    'CITRUS INFERNO!': 'סערת הדרים!',
    'VIP SERVED!': 'VIP הוגש!',
    'BONUS!': 'בונוס!',
    '{n} SEARED! +{bonus}': '{n} נצלו! +{bonus}',
    'A grease flare spread! Extinguish one every turn.': 'להבת שומן התפשטה! כבו אחת בכל תור.',
    'Grill jammed: fresh cuts tossed on!': 'הגריל נתקע: נוספו נתחים חדשים!',
    'Smaller or equal cuts only!': 'רק נתח קטן או שווה מעל!',
    'Tap again to fire right here!': 'הקישו שוב כדי להפעיל כאן!',
    'STAGE CLEAR!': 'הסיבוב הושלם!',
    'OUT OF MOVES': 'נגמרו המהלכים',
    'ROUND COOLED - {n} SPARE LEFT': 'הגריל התקרר - נשארו {n} נסיונות',
    ' - NEW BEST!': ' - שיא חדש!',
    ' - BEST {n}': ' - שיא {n}',
    '{cleared} of {all} rounds, {hanoi} Hanoi skewers, best chain x{chain}':
      '{cleared}/{all} סיבובים, {hanoi} שיפודי האנוי, שרשרת שיא x{chain}',
    ', {n} spare trays +{points}': ', {n} מגשי גיבוי +{points}',
    HANOI: 'האנוי',
    ASH: 'אפר',
    FLARE: 'להבה',
    CLAMP: 'מהדק',
    SPECIALS: 'מיוחדים',
    VIP: 'VIP',
    MOVES: 'מהלכים',
    GOAL: 'מטרה',
    'BUILD 4-3-2-1': 'בנו 4-3-2-1',
    'SCRUB ASH': 'נקו את האפר',
    'PUT OUT FLARE': 'כבו להבות',
    'FIRE SPECIALS': 'הפעילו מיוחדים',
    'BREAK CLAMPS': 'שברו מהדקים',
    'DROP VIP DISH': 'הורידו VIP',
    'GOAL: Build 3 full 4-3-2-1 Skewers (bottom to top)!':
      'מטרה: בנו 3 שיפודי 4-3-2-1 מלאים (מלמטה למעלה)!',
    'GOAL: Scrub all Charcoal Ash off the skewers!': 'מטרה: נקו את כל אפר הגחלים מהשיפודים!',
    'GOAL: Extinguish all Grease Flares!': 'מטרה: כבו את כל להבות השומן!',
    'GOAL: Fire 5 Specials (or pair two for a combo)!':
      'מטרה: הפעילו 5 מיוחדים (או שלבו שניים לקומבו)!',
    'GOAL: Break every Bamboo Clamp!': 'מטרה: שברו את כל מהדקי הבמבוק!',
    'GOAL: Drop 3 Golden VIP Dishes to the bottom plate!':
      'מטרה: הורידו 3 מנות VIP מוזהבות לצלחת התחתונה!',
    'GOAL: Drop 2 VIP Dishes, put out Flares, and build 2 full Skewers!':
      'מטרה: הורידו 2 מנות VIP, כבו להבות ובנו 2 שיפודים מלאים!',
    'Omoide Yokocho at dusk. Ariel and Arielle grab two warm cedar stools as the charcoal glows awake.':
      'אומוידה יוקוצ׳ו בדמדומים. אריאל ואריאל תופסים שני שרפרפי ארז כשהגחלים מתעוררות.',
    'Stack 3 HANOI SKEWERS (4-3-2-1 bottom to top) and sear 8 MOMO.':
      'בנו 3 שיפודי האנוי (4-3-2-1 מלמטה למעלה) וצלו 8 פרגיות.',
    'Only smaller or equal cuts land on top. 4-3-2-1 makes a FAN; 3 alike makes TARE!':
      'רק נתח קטן או שווה עולה מעל. 4-3-2-1 יוצר מניפה; 3 זהים יוצרים מברשת טארה!',
    'The first round cooled before the skewers lined up.':
      'הסיבוב הראשון התקרר לפני שהשיפודים הסתדרו.',
    'Old white ash clings to the lower skewers. Sear right over the ash slots to scrub them bright.':
      'אפר לבן נדבק לשיפודים למטה. צלו מעל האפר כדי לנקות אותו.',
    'Scrub all CHARCOAL ASH and serve 2 HANOI SKEWERS.':
      'נקו את כל אפר הגחלים והגישו 2 שיפודי האנוי.',
    'Clear a triple or Hanoi skewer over ash, or sweep across with a TARE BRUSH.':
      'פוצצו שלישייה או האנוי על האפר, או טאטאו עם מברשת טארה.',
    'Too much ash left on the grate for Arielle to approve.':
      'נשאר יותר מדי אפר על הרשת בשביל אריאל.',
    'Dinner rush! Dripping tare sparks wild flares on the grill. Put one out every turn or they spread!':
      'שעת עומס! רוטב מטפטף מצית להבות פראיות. כבו אחת בכל תור אחרת הן מתפשטות!',
    'Extinguish all GREASE FLARES. Clear beside them or blast with specials.':
      'כבו את כל להבות השומן. נקו לידן או פוצצו עם מיוחדים.',
    'Any turn you extinguish zero flares, a new flare pops up!':
      'בכל תור שלא כיביתם להבה, נדלקת להבה חדשה!',
    'Smoke filled the alley and the chef waved the towel!': 'עשן מילא את הסמטה והשף הניף מגבת!',
    'Ariel dares the master to glaze five skewers at once. Drop one SPECIAL onto another for mega combos!':
      'אריאל מאתגר את השף לזגג חמישה שיפודים יחד. הפילו מיוחד על מיוחד לקומבו ענק!',
    'Fire 6 SPECIALS and serve 3 HANOI SKEWERS.': 'הפעילו 6 מיוחדים והגישו 3 שיפודי האנוי.',
    'Drop any SPECIAL onto another SPECIAL (any size!) for a huge combo blast.':
      'הפילו כל מיוחד על מיוחד אחר (בכל גודל!) לפיצוץ קומבו ענק.',
    'The glaze pot ran low before the crowd got their show.':
      'קערת הרוטב התרוקנה לפני שהקהל קיבל מופע.',
    'Heavy bamboo clamps pin down the best thigh cuts. Crack them twice from beside or above!':
      'מהדקי במבוק כבדים נועלים את הפרגיות הטובות. פצחו אותם פעמיים מהצד או מלמעלה!',
    'Break every BAMBOO CLAMP and serve 3 HANOI SKEWERS.':
      'שברו את כל מהדקי הבמבוק והגישו 3 שיפודי האנוי.',
    'You can stack cuts right on top of a clamp to pop a triple and crack it.':
      'אפשר לערום נתחים ישר מעל מהדק כדי לפוצץ שלישייה ולסדוק אותו.',
    'The clamps held fast while the lunch bell rang out.': 'המהדקים נשארו סגורים כשהפעמון צלצל.',
    'Golden VIP egg dishes balance atop the skewers! Clear the cuts underneath to drop them onto the plate.':
      'מנות ביצת VIP מוזהבות מאוזנות בראש השיפודים! נקו מתחתיהן כדי שינחתו בצלחת.',
    'Deliver 4 GOLDEN VIP DISHES to the bottom plate (tier 0).':
      'הורידו 4 מנות VIP מוזהבות לצלחת התחתונה.',
    'VIP dishes are blast-proof! Sweep under them with TARE BRUSHES or FANS.':
      'מנות VIP חסינות לפיצוצים! טאטאו מתחתיהן עם מברשת טארה או מניפה.',
    'The VIP egg stayed perched above the charcoal.': 'ביצת ה-VIP נשארה תקועה מעל הגחלים.',
    'Last order before the Yamanote train! Ash, flares, clamps, and VIP bowls all at once. Kanpai!':
      'הזמנה אחרונה לפני הרכבת! אפר, להבות, מהדקים ומנות VIP יחד. קאנפאי!',
    'Deliver 3 VIP DISHES, extinguish FLARES, and serve 3 HANOI SKEWERS.':
      'הורידו 3 מנות VIP, כבו להבות והגישו 3 שיפודי האנוי.',
    'Fill the KANPAI! bar for 2 free specials, then combine them for board-wide chains!':
      'מלאו את מד הקאנפאי! ל-2 מיוחדים חינם ושלבו אותם לשרשרת ענק!',
    'So close! Last train rolled out of Shinjuku Station.':
      'כל כך קרוב! הרכבת האחרונה יצאה משינג׳וקו.',
    'Last skewer served! Ariel, Arielle & the Master raise a frosty glass. KANPAI!':
      'השיפוד האחרון הוגש! אריאל, אריאל והמאסטר מרימים כוס קרה. קאנפאי!',
    ' Fresh charcoal on the grate: try this round once more.':
      ' גחלים טריות על הרשת: נסו את הסיבוב הזה שוב.',
  },
});
