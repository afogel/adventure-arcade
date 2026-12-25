/**
 * Shokkenki! in Japanese, Korean and Hebrew (see engine/i18n.ts).
 */
import type { Dicts } from '../../i18n/lang';
import { gameTranslator } from '../engine/i18n';

export const DICTS: Dicts = {
  ja: {
    'Shokkenki!': 'ショッケンキ！',
    'Tokyo Ramen Ticket Slot Adventure': '東京ラーメン食券機スロット',
    pink: '東京ラーメン横丁。<br />アリエル＆アリエルと東京招き猫タマちゃんの<br />食券機スロット大作戦！',
    goal: '<span class="y">目標</span> 限られたコインで<span class="g">注文のラーメン</span>を<br />そろえて全6店を制覇しよう！',
    rules:
      '・リールをタップで<span class="y">HOLD（最大2列）</span>して狙い撃ち！<br />' +
      '・3つそろうと<span class="g">連鎖カスケード</span>＆金色食券が誕生！<br />' +
      '・上の<span class="r">3つのどんぶり</span>が弾けると<span class="y">BROTH LINK</span>突入！<br />' +
      '・メーター満タンで<span class="b">タマちゃん出汁玉</span>発動！',
    keys: 'キー: SPACE回す, 1-5ホールド, Tタマ投げ, P一時停止',
    MILD: 'あっさり',
    UMAMI: 'うま味',
    KAIJU: '激辛怪獣',
    '+3 pulls': '+3コイン',
    standard: '標準',
    '-2 pulls': '-2コイン',
    'SHOP {n}/{of}': '{n}/{of}店目',
    'PULLS {n}': '残り{n}',
    PULL: '食券ボタン！',
    'PULL!': '回す！',
    'SPIN BONUS': 'ボーナス回転！',
    'TAMA TOSS!': 'タマ出汁玉！',
    'TAMA {n}%': 'タマ {n}%',
    HOLD: '固定',
    HELD: '固定中',
    'HOLD MAX 2': '固定は2列まで',
    'TAMA-CHAN': 'タマちゃん',
    'OOMORI 2X': '大盛り2倍',
    KAEDAMA: '替え玉回転',
    'BROTH LINK!': 'ブロスリンク！',
    'DOUBLE LINK!': 'ダブルリンク！',
    'TRIPLE MEGA LINK!': 'トリプルメガリンク！',
    'LUCK HAS ARRIVED!': '招福大当たり！',
    'RESPINS {n}': '残り{n}回',
    'COLLECT!': '回収！',
    'COLLECT +{n}': '+{n} 回収！',
    'CASCADE x{n}!': '{n}連鎖！',
    'DASHI BLAST!': '出汁玉スマッシュ！',
    'WILD FORGED!': '金色食券できた！',
    'SOLD OUT!': '売切',
    FROST: '氷結',
    STEAM: '湯気',
    'CLEAR SOLD OUT': '売切を解除',
    'CRACK FROST': '氷を割る',
    'SCORE {n}': '{n}点',
    'ORDER COMPLETE!': '注文コンプリート！',
    'KAEDAMA BONUS!': '替え玉ボーナス！',
    'NEXT SHOP': '次のラーメン店へ',
    'GRAND FEAST!': '全店制覇！',
    'SHOP CLOSED!': '閉店時間！',
    'SHINJUKU ALLEY': '新宿・思い出横丁',
    'IKEBUKURO RUSH': '池袋ラーメン激戦区',
    'SAPPORO WINTER STALL': '札幌・冬の屋台',
    'SHIBUYA MIDNIGHT': '渋谷・深夜の一杯',
    'ASAKUSA LANTERN BAR': '浅草・提灯ラーメン',
    'TOKYO RAMEN STREET': '東京ラーメンストリート',
    'Classic Shoyu & Ajitama! Tap reels to HOLD, pull to cascade!':
      '王道の醤油＆味玉！列をHOLDして連鎖を狙おう！',
    'SOLD OUT shutters jam the slots! Win beside them or fire Tama Toss!':
      '売切シャッター出現！隣で揃えるかタマ出汁玉で破壊しよう！',
    'Winter frost chills the vending glass — crack it to heat up Tama-chan!':
      '冬の霜ボタンを割るとタマちゃんの赤どんぶりが一気に沸騰！',
    'Kitchen steam fogs missed pulls! Chain cascades & Blue Oomori Gems!':
      'ハズレで湯気が広がる！連鎖と青の大盛りジェムで吹き飛ばせ！',
    'Shutters + frost lock the cabinet! Pop 2+ pots for MEGA BROTH LINK!':
      '売切＋氷結の難関！2つ以上の鍋を同時発動させよう！',
    'All 3 pots boiling hot! Land the Grand Ramen Feast for Ariel & Arielle!':
      '3鍋すべて沸騰中！トリプルリンクで伝説の一杯を！',
    'Two Shoyu bowls & extra jammy eggs! Hit the glowing ticket button!':
      '醤油ラーメン2杯と半熟味玉！光るボタンを押して！',
    'Four buttons say SOLD OUT! Crack the shutters for Miso Butter Corn!':
      '売切が4つも！シャッターを割って味噌バターコーンを出そう！',
    'Nyaa! Crack the frosty buttons and I will toss golden Dashi Orbs!':
      'ニャー！凍ったボタンを割ったら黄金の出汁玉を投げるニャ！',
    'Spicy Tantan + crispy gyoza! Keep the combos hot to clear the steam!':
      'ピリ辛担々麺とパリパリ餃子！連鎖で湯気を晴らそう！',
    'Pop two or three bowls at once for an expanded 5x6 Grand Broth Link!':
      '鍋を2つ3つ同時に割れば5x6の超拡大リンクだ！',
    'Final stop on Ramen Street! Trigger Triple Broth Link and feast!':
      'いよいよ最終店！トリプルブロスリンクで大宴会だ！',
    'Shoyu Ramen': '醤油ラーメン',
    'Miso Corn': '味噌コーン',
    'Yuzu Shio': 'ゆず塩',
    'Spicy Tantan': '担々麺',
    'Ajitama Egg': '味玉',
    'Nori & Naruto': '海苔なると',
    'Menma & Negi': 'メンマネギ',
    'Crispy Gyoza': '焼き餃子',
    'Ariel & Arielle slurped every last bowl across Tokyo!':
      'アリエル＆アリエルは東京中のラーメンを完食！',
    'Out of yen coins before the last ticket printed!': '最後の食券が出る前にコイン切れ！',
    'BEST CHAIN x{n} · {b} BONUSES': '最大{n}連鎖 · ボーナス{b}回',
    'ITADAKIMASU!': 'いただきます！',
  },
  ko: {
    'Shokkenki!': '쇼켄키!',
    'Tokyo Ramen Ticket Slot Adventure': '도쿄 라멘 식권 자판기 슬롯',
    pink: '도쿄 라멘 골목.<br />아리엘 & 아리엘, 그리고 도쿄 복고양이 타마짱의<br />식권 자판기 슬롯 대모험!',
    goal: '<span class="y">목표</span> 제한된 코인으로 <span class="g">주문 라멘</span>을<br />완성해 6개 가게를 정복하세요!',
    rules:
      '・릴을 탭해 <span class="y">HOLD(최대 2열)</span>로 전략 배치!<br />' +
      '・3개 이상 맞으면 <span class="g">연쇄 캐스케이드</span> & 황금 식권 생성!<br />' +
      '・위쪽 <span class="r">3개 그릇</span>이 터지면 <span class="y">BROTH LINK</span> 발동!<br />' +
      '・게이지가 차면 <span class="b">타마짱 육수 구슬</span> 투척!',
    keys: '키: SPACE 스핀, 1-5 홀드, T 타마 투척, P 일시정지',
    MILD: '순한맛',
    UMAMI: '감칠맛',
    KAIJU: '괴수매운맛',
    '+3 pulls': '+3코인',
    standard: '기본',
    '-2 pulls': '-2코인',
    'SHOP {n}/{of}': '{n}/{of}호점',
    'PULLS {n}': '남은 {n}',
    PULL: '식권 뽑기!',
    'PULL!': '스핀!',
    'SPIN BONUS': '보너스 스핀!',
    'TAMA TOSS!': '타마 구슬!',
    'TAMA {n}%': '타마 {n}%',
    HOLD: '고정',
    HELD: '고정됨',
    'HOLD MAX 2': '최대 2열 고정',
    'TAMA-CHAN': '타마짱',
    'OOMORI 2X': '곱빼기 2X',
    KAEDAMA: '면추가 스핀',
    'BROTH LINK!': '브로스 링크!',
    'DOUBLE LINK!': '더블 링크!',
    'TRIPLE MEGA LINK!': '트리플 메가 링크!',
    'LUCK HAS ARRIVED!': '복고양이 행운 도착!',
    'RESPINS {n}': '리스핀 {n}',
    'COLLECT!': '획득!',
    'COLLECT +{n}': '+{n} 획득!',
    'CASCADE x{n}!': '{n}연쇄!',
    'DASHI BLAST!': '황금 육수 폭발!',
    'WILD FORGED!': '황금 식권 탄생!',
    'SOLD OUT!': '매진',
    FROST: '성애',
    STEAM: '김서림',
    'CLEAR SOLD OUT': '매진 해제',
    'CRACK FROST': '얼음 깨기',
    'SCORE {n}': '{n}점',
    'ORDER COMPLETE!': '주문 완료!',
    'KAEDAMA BONUS!': '면추가 보너스!',
    'NEXT SHOP': '다음 라멘집으로',
    'GRAND FEAST!': '전 지점 정복!',
    'SHOP CLOSED!': '영업 종료!',
    'SHINJUKU ALLEY': '신주쿠 추억의 골목',
    'IKEBUKURO RUSH': '이케부쿠로 라멘 거리',
    'SAPPORO WINTER STALL': '삿포로 겨울 포장마차',
    'SHIBUYA MIDNIGHT': '시부야 심야 라멘',
    'ASAKUSA LANTERN BAR': '아사쿠사 등불 라멘',
    'TOKYO RAMEN STREET': '도쿄 라멘 스트리트',
    'Classic Shoyu & Ajitama! Tap reels to HOLD, pull to cascade!':
      '클래식 소유 & 반숙 계란! 릴을 HOLD하고 연쇄를 터뜨리세요!',
    'SOLD OUT shutters jam the slots! Win beside them or fire Tama Toss!':
      '매진 셔터를 옆에서 맞추거나 타마 구슬로 깨뜨리세요!',
    'Winter frost chills the vending glass — crack it to heat up Tama-chan!':
      '겨울 성에 버튼을 깨면 타마짱 그릇이 빠르게 차오릅니다!',
    'Kitchen steam fogs missed pulls! Chain cascades & Blue Oomori Gems!':
      '빗나가면 김이 퍼져요! 연쇄와 파란 곱빼기 젬으로 날려버리세요!',
    'Shutters + frost lock the cabinet! Pop 2+ pots for MEGA BROTH LINK!':
      '매진 + 성에 콤보! 2개 이상 그릇을 동시에 터뜨려 보세요!',
    'All 3 pots boiling hot! Land the Grand Ramen Feast for Ariel & Arielle!':
      '3개 그릇 모두 끓는 중! 트리플 링크로 그랜드 만찬을!',
    'Two Shoyu bowls & extra jammy eggs! Hit the glowing ticket button!':
      '소유 라멘 두 그릇에 반숙 계란 추가! 빛나는 버튼을 눌러요!',
    'Four buttons say SOLD OUT! Crack the shutters for Miso Butter Corn!':
      '매진이 4개나! 셔터를 깨고 미소 버터 콘을 뽑자!',
    'Nyaa! Crack the frosty buttons and I will toss golden Dashi Orbs!':
      '냐앙! 얼음 버튼을 깨면 황금 육수 구슬을 던져줄게!',
    'Spicy Tantan + crispy gyoza! Keep the combos hot to clear the steam!':
      '매콤 탄탄멘과 바삭 교자! 콤보로 김을 싹 날려요!',
    'Pop two or three bowls at once for an expanded 5x6 Grand Broth Link!':
      '그릇 2~3개를 동시에 터뜨리면 5x6 초대형 보너스가 열립니다!',
    'Final stop on Ramen Street! Trigger Triple Broth Link and feast!':
      '마지막 라멘 스트리트! 트리플 브로스 링크로 대축제를!',
    'Shoyu Ramen': '소유 라멘',
    'Miso Corn': '미소 콘',
    'Yuzu Shio': '유자 시오',
    'Spicy Tantan': '탄탄멘',
    'Ajitama Egg': '반숙 계란',
    'Nori & Naruto': '김 & 나루토',
    'Menma & Negi': '멘마 & 파',
    'Crispy Gyoza': '군만두',
    'Ariel & Arielle slurped every last bowl across Tokyo!':
      '아리엘과 아리엘이 도쿄의 모든 라멘을 완식했습니다!',
    'Out of yen coins before the last ticket printed!': '마지막 식권 전에 코인이 떨어졌어요!',
    'BEST CHAIN x{n} · {b} BONUSES': '최고 {n}연쇄 · 보너스 {b}회',
    'ITADAKIMASU!': '잘 먹겠습니다!',
  },
  he: {
    'Shokkenki!': 'שוקנקי!',
    'Tokyo Ramen Ticket Slot Adventure': 'מכונת מזל של כרטיסי ראמן בטוקיו',
    pink: 'סמטאות הראמן של טוקיו.<br />אריאל ואריאל עם טאמה-צ׳אן חתול המזל<br />במכונת הכרטיסים הנוצצת!',
    goal: '<span class="y">מטרה</span> השלימו את <span class="g">הזמנת הראמן</span><br />בכל 6 הדוכנים לפני שייגמרו המטבעות!',
    rules:
      '・הקישו על עמודה ל-<span class="y">נעילה (עד 2)</span> לפני הסיבוב!<br />' +
      '・שלישייה מפעילה <span class="g">מפולת שרשרת</span> וכרטיס זהב פראי!<br />' +
      '・כש-<span class="r">3 הקערות</span> למעלה מתפוצצות נפתח <span class="y">BROTH LINK</span>!<br />' +
      '・מד מלא משחרר <span class="b">כדורי דאשי של טאמה-צ׳אן</span>!',
    keys: 'מקשים: רווח סיבוב, 1-5 נעילה, T זריקת טאמה, P הפסקה',
    MILD: 'עדין',
    UMAMI: 'אומאמי',
    KAIJU: 'חריף אש',
    '+3 pulls': '+3 משיכות',
    standard: 'רגיל',
    '-2 pulls': '-2 משיכות',
    'SHOP {n}/{of}': 'דוכן {n}/{of}',
    'PULLS {n}': 'נותרו {n}',
    PULL: 'הדפיסו כרטיס!',
    'PULL!': 'סובבו!',
    'SPIN BONUS': 'סובבו בונוס!',
    'TAMA TOSS!': 'זריקת טאמה!',
    'TAMA {n}%': 'טאמה {n}%',
    HOLD: 'נעילה',
    HELD: 'נעול',
    'HOLD MAX 2': 'עד 2 נעילות',
    'TAMA-CHAN': 'טאמה-צ׳אן',
    'OOMORI 2X': 'כפול אומורי',
    KAEDAMA: 'עוד סיבובים',
    'BROTH LINK!': 'לינק מרק!',
    'DOUBLE LINK!': 'דאבל לינק!',
    'TRIPLE MEGA LINK!': 'טריפל מגה לינק!',
    'LUCK HAS ARRIVED!': 'מזל טוב הגיע!',
    'RESPINS {n}': '{n} סיבובים',
    'COLLECT!': 'אספו!',
    'COLLECT +{n}': 'איסוף +{n}!',
    'CASCADE x{n}!': 'שרשרת x{n}!',
    'DASHI BLAST!': 'פיצוץ דאשי!',
    'WILD FORGED!': 'נוצר כרטיס זהב!',
    'SOLD OUT!': 'אזל',
    FROST: 'כפור',
    STEAM: 'אדים',
    'CLEAR SOLD OUT': 'שחררו אזל',
    'CRACK FROST': 'שברו כפור',
    'SCORE {n}': '{n} נק׳',
    'ORDER COMPLETE!': 'ההזמנה מוכנה!',
    'KAEDAMA BONUS!': 'בונוס קאדאמה!',
    'NEXT SHOP': 'לדוכן הבא',
    'GRAND FEAST!': 'סעודת ענק!',
    'SHOP CLOSED!': 'הדוכן נסגר!',
    'SHINJUKU ALLEY': 'סמטת שינג׳וקו',
    'IKEBUKURO RUSH': 'הטירוף של איקבוקורו',
    'SAPPORO WINTER STALL': 'דוכן החורף בסאפורו',
    'SHIBUYA MIDNIGHT': 'חצות בשיבויה',
    'ASAKUSA LANTERN BAR': 'בר הפנסים באסאקוסה',
    'TOKYO RAMEN STREET': 'רחוב הראמן בטוקיו',
    'Classic Shoyu & Ajitama! Tap reels to HOLD, pull to cascade!':
      'שויו קלאסי וביצת אג׳יטאמה! נעלו גלגלים והפעילו שרשראות!',
    'SOLD OUT shutters jam the slots! Win beside them or fire Tama Toss!':
      'תריסי אזל חוסמים כפתורים! נצחו לידם או זרקו כדור דאשי!',
    'Winter frost chills the vending glass — crack it to heat up Tama-chan!':
      'כפור חורפי על הזכוכית — שברו אותו כדי לחמם את טאמה-צ׳אן!',
    'Kitchen steam fogs missed pulls! Chain cascades & Blue Oomori Gems!':
      'אדים מתפשטים בהחטאה! שרשראות ואבני אומורי כפולות מנקות הכל!',
    'Shutters + frost lock the cabinet! Pop 2+ pots for MEGA BROTH LINK!':
      'תריסים + כפור! פוצצו 2 קערות יחד למגה לינק 5x6!',
    'All 3 pots boiling hot! Land the Grand Ramen Feast for Ariel & Arielle!':
      'כל 3 הקערות רותחות! הפעילו טריפל לינק לחגיגה הגדולה!',
    'Two Shoyu bowls & extra jammy eggs! Hit the glowing ticket button!':
      'שתי קערות שויו ואקסטרה ביצים רכות! לחצו על הכפתור הזוהר!',
    'Four buttons say SOLD OUT! Crack the shutters for Miso Butter Corn!':
      'ארבעה כפתורים חסומים! שברו אותם בשביל מיסו חמאה ותירס!',
    'Nyaa! Crack the frosty buttons and I will toss golden Dashi Orbs!':
      'מיאו! שברו את כפתורי הכפור ואזרוק כדורי דאשי מוזהבים!',
    'Spicy Tantan + crispy gyoza! Keep the combos hot to clear the steam!':
      'טנטאן חריף וגיוזה פריכה! שמרו על הקומבו חם כדי לגרש אדים!',
    'Pop two or three bowls at once for an expanded 5x6 Grand Broth Link!':
      'פוצצו שתיים או שלוש קערות יחד ללוח בונוס ענק של 5x6!',
    'Final stop on Ramen Street! Trigger Triple Broth Link and feast!':
      'תחנה אחרונה ברחוב הראמן! בואו נפתח טריפל לינק ונסעד!',
    'Shoyu Ramen': 'ראמן שויו',
    'Miso Corn': 'מיסו תירס',
    'Yuzu Shio': 'יוזו שיו',
    'Spicy Tantan': 'טנטאן חריף',
    'Ajitama Egg': 'ביצת אג׳יטאמה',
    'Nori & Naruto': 'נורי ונארוטו',
    'Menma & Negi': 'מנמה ובצל ירוק',
    'Crispy Gyoza': 'גיוזה פריכה',
    'Ariel & Arielle slurped every last bowl across Tokyo!':
      'אריאל ואריאל סיימו כל קערת ראמן בטוקיו!',
    'Out of yen coins before the last ticket printed!': 'נגמרו המטבעות לפני הכרטיס האחרון!',
    'BEST CHAIN x{n} · {b} BONUSES': 'שיא שרשרת x{n} · {b} בונוסים',
    'ITADAKIMASU!': 'בתיאבון!',
  },
};

export const t = gameTranslator(DICTS);
