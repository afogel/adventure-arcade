/**
 * The library, the cabinet page and the player dialog, in Japanese, Korean and Hebrew.
 * Keys are the English copy as written in the pages; see lang.ts.
 */
import { isLang, translator, type Dicts, type Lang } from './lang';
import { TAGLINES } from './taglines';

const PAGES: Dicts = {
  ja: {
    // Page
    "Ariel & Arielle's great Japan/Korea adventure, one silly game at a time.":
      'アリエルとアリエルの日本・韓国大冒険を、ゆかいなゲームでひとつずつ。',
    'Adventure Arcade': 'アドベンチャー・アーケード',
    LANGUAGE: 'ことば',
    // Offline pill
    '📴 OFFLINE': '📴 オフライン',
    '📴 OFFLINE ・ {scores} saved': '📴 オフライン ・ スコア{n}件を保存中',
    '⏳ {scores} waiting to sync': '⏳ スコア{n}件 送信待ち',
    // Library
    'Ariel and Arielle eating sushi at a wooden counter while the chef works behind it':
      '木のカウンターでお寿司を食べるアリエルとアリエル。奥では板前さんが握っている',
    "Ariel &amp; Arielle's great": 'アリエル＆アリエルの',
    'JAPAN <span>×</span> KOREA<br />ADVENTURE ARCADE':
      '日本 <span>×</span> 韓国<br />大冒険アーケード',
    'GAME LIBRARY': 'ゲームライブラリー',
    'Pick a cartridge': 'カセットをえらぼう',
    'Find a game': 'ゲームをさがす',
    'Find a game…': 'ゲームをさがす…',
    'Show games as': '表示のしかた',
    Shelf: 'たな',
    List: 'リスト',
    Show: '表示',
    ALL: 'ぜんぶ',
    'PLAY NOW': 'あそべる',
    'COMING SOON': 'もうすぐ',
    'NEW!': 'NEW!',
    'NOT PLAYED': 'まだあそんでない',
    'No cartridges match.': '当てはまるカセットはありません。',
    'SHOW ALL': 'ぜんぶ見る',
    JAPAN: 'JAPAN',
    KOREA: 'KOREA',
    '{n} GAME': '{n}本',
    '{n} GAMES': '{n}本',
    '{shown} OF {all} GAMES': '{all}本中{shown}本',
    'HALL OF FAME': '殿堂入り',
    'No champions yet. Save your name, play a game and claim the first crown!':
      'チャンピオンはまだいません。名前を登録して、最初の王冠をつかもう！',
    '{n} PT': '{n}点',
    '🥇 3 pt ・ 🥈 2 pt ・ 🥉 1 pt per game': '1ゲームごとに 🥇 3点 ・ 🥈 2点 ・ 🥉 1点',
    'LATEST NEWS': '最新ニュース',
    'Quiet in here. Go make some noise!': 'まだ静か。さあ、盛り上げよう！',
    'played {game}': 'が{game}をプレイ',
    'took the crown on {game}': 'が{game}でチャンピオンに！',
    'beat their own best on {game}': 'が{game}で自己ベスト更新',
    'joined the board on {game}': 'が{game}のランキングに登場',
    'HIGH SCORES': 'ハイスコア',
    Game: 'ゲーム',
    'Nobody on the board. Be the first!': 'まだ誰もいません。一番乗りしよう！',
    'Made with love, for family.': '家族のために、愛をこめて。',
    Backoffice: '管理画面',
    'NOW LOADING': 'ロード中',
    // Cartridge
    OPENS: '公開',
    opens: '公開',
    'Still in the workshop.': 'まだ工房で制作中。',
    'No champion yet!': 'チャンピオン募集中！',
    // Stops on the trip
    Tokyo: '東京',
    Shibuya: '渋谷',
    Beppu: '別府',
    Karatsu: '唐津',
    Kyoto: '京都',
    Nara: '奈良',
    Shinjuku: '新宿',
    Kappabashi: 'かっぱ橋',
    'Hama-rikyu': '浜離宮',
    'Meiji Jingu': '明治神宮',
    Hakone: '箱根',
    Osaka: '大阪',
    'Mt. Hiei': '比叡山',
    'Awaji Island': '淡路島',
    Tokushima: '徳島',
    Imabari: '今治',
    // Player
    'YOUR NAME?': 'なまえは？',
    "WHO'S PLAYING?": 'だれがあそぶ？',
    "No login. Pick a name and you'll show up on the leaderboards.":
      'ログインは不要。名前を決めればランキングにのります。',
    NAME: 'なまえ',
    'PICK A FACE': 'かおをえらぶ',
    LATER: 'あとで',
    SAVE: '保存',
    'Something went wrong.': 'うまくいきませんでした。',
    'Could not reach the arcade. Try again?': 'アーケードにつながりません。もう一度試す？',
    "You're offline. Save your name once you're back online; your scores are kept.":
      'オフラインです。オンラインに戻ったら名前を保存してね。スコアは残っています。',
    'Pick a name between 1 and 14 characters.': '名前は1〜14文字にしてね。',
    'That name is taken. Try another!': 'その名前は使われています。別の名前にしてね！',
    'Save your name first.': '先に名前を保存してね。',
    'That game is not open yet.': 'そのゲームはまだ公開されていません。',
    // Other devices
    'OTHER DEVICES': 'ほかの端末',
    '📱 PLAY ON ANOTHER DEVICE': '📱 ほかの端末でもあそぶ',
    'On the other device, open this panel, pick "I play on another device" and type this code. It works once, for 10 minutes.':
      'ほかの端末でこの画面をひらき、「ほかの端末であそんでいます」をえらんで、このコードを入力してね。使えるのは1回だけ、10分間です。',
    'I play on another device': 'ほかの端末であそんでいます',
    'On the device you already play on, open this panel and pick "Play on another device". Type the code it shows here.':
      'いつもあそんでいる端末でこの画面をひらき、「ほかの端末でもあそぶ」をえらんでね。表示されたコードをここに入力します。',
    CODE: 'コード',
    CHECK: 'たしかめる',
    JOIN: 'つなぐ',
    "That's already you on this device.": 'この端末はもうその名前であそんでいます。',
    'Play here as {who}?': 'この端末で{who}としてあそぶ？',
    'Your scores as {me} move over to {who}, and the name {me} goes away.':
      '{me}のスコアは{who}にうつり、{me}という名前はなくなります。',
    "You're offline. Try again once you're back online.":
      'オフラインです。オンラインに戻ったらもう一度試してね。',
    "That code didn't work. Codes last 10 minutes.":
      'そのコードは使えませんでした。コードは10分で切れます。',
    'Too many wrong codes. Wait a few minutes and try again.':
      'まちがいが多すぎます。数分待ってからもう一度試してね。',
    'Lots of new names from here just now. Try again in a little while.':
      'ここから新しい名前がたくさん登録されました。少したってから試してね。',
    'That score does not look right.': 'そのスコアはおかしいようです。',
    // Inbox
    Messages: 'メッセージ',
    MESSAGES: 'メッセージ',
    'Messages ・ {n} new': 'メッセージ ・ 新着{n}件',
    'No messages yet. News from the arcade lands here.':
      'メッセージはまだありません。アーケードからのお知らせはここに届きます。',
    '🕹️ The arcade': '🕹️ アーケード',
    You: 'あなた',
    REPLY: '返信',
    'Reply to {subject}': '「{subject}」に返信',
    'Write a reply…': '返信を書く…',
    'Only the arcade sees your reply.': '返信はアーケードだけに届きます。',
    'Write a reply of up to 500 characters.': '返信は500文字までで書いてね。',
    'Lots of replies just now. Try again in a little while.':
      '返信が多すぎます。少したってから試してね。',
    'That message is gone.': 'そのメッセージはもうありません。',
    // Cabinet
    'Back to the library': 'ライブラリーにもどる',
    'Back again to leave the game': 'もういちど「もどる」でゲームをやめる',
    LIBRARY: 'ライブラリー',
    Scores: 'スコア',
    'PREVIEW ・ not released ・ scores are not saved':
      'プレビュー ・ 未公開 ・ スコアは保存されません',
    'Preview unavailable': 'プレビューを表示できません',
    'PREVIEW LINK UNAVAILABLE': 'プレビューリンクは無効です',
    'This test link has expired or is no longer active.':
      'このテスト用リンクは期限切れか、無効になっています。',
    'The board opens when the game is released.': 'ランキングはゲームの公開後に始まります。',
    'SAVE YOUR NAME': '名前を保存',
    CLOSE: 'とじる',
    'SAVE NAME': '名前を保存',
    '{score} ・ preview, not saved': '{score} ・ プレビューなので保存されません',
    '{score}! Save your name to get on the board.': '{score}！ 名前を保存してランキングにのろう。',
    "📴 {score} ・ saved on this device, it goes on the board when you're back online":
      '📴 {score} ・ この端末に保存しました。オンラインに戻るとランキングにのります',
    "{score} ・ the scoreboard didn't take that one":
      '{score} ・ このスコアは受け付けられませんでした',
    '⚠️ {score} ・ the arcade had a problem. Saved on this device, it tries again later':
      '⚠️ {score} ・ アーケードで問題が起きました。この端末に保存して、あとでもう一度送ります',
    '👑 {score}! NEW CHAMPION!': '👑 {score}！ 新チャンピオン！',
    "{score}! You're on the board at {place}.": '{score}！ {place}でランクイン。',
    '{score}! New personal best ・ {place}': '{score}！ 自己ベスト更新 ・ {place}',
    '{score} ・ your best is {best} ({place})': '{score} ・ 自己ベストは{best}（{place}）',
  },
  ko: {
    // Page
    "Ariel & Arielle's great Japan/Korea adventure, one silly game at a time.":
      '아리엘과 아리엘의 일본·한국 대모험을 엉뚱한 게임으로 하나씩.',
    'Adventure Arcade': '어드벤처 아케이드',
    LANGUAGE: '언어',
    // Offline pill
    '📴 OFFLINE': '📴 오프라인',
    '📴 OFFLINE ・ {scores} saved': '📴 오프라인 ・ 점수 {n}개 저장됨',
    '⏳ {scores} waiting to sync': '⏳ 점수 {n}개 전송 대기 중',
    // Library
    'Ariel and Arielle eating sushi at a wooden counter while the chef works behind it':
      '나무 카운터에서 초밥을 먹는 아리엘과 아리엘, 뒤에서 요리사가 초밥을 쥐고 있다',
    "Ariel &amp; Arielle's great": '아리엘 & 아리엘의',
    'JAPAN <span>×</span> KOREA<br />ADVENTURE ARCADE':
      '일본 <span>×</span> 한국<br />대모험 오락실',
    'GAME LIBRARY': '게임 라이브러리',
    'Pick a cartridge': '카트리지를 골라요',
    'Find a game': '게임 찾기',
    'Find a game…': '게임 찾기…',
    'Show games as': '보기 방식',
    Shelf: '선반',
    List: '목록',
    Show: '보기',
    ALL: '전체',
    'PLAY NOW': '플레이 가능',
    'COMING SOON': '출시 예정',
    'NEW!': 'NEW!',
    'NOT PLAYED': '안 해 본 게임',
    'No cartridges match.': '맞는 카트리지가 없어요.',
    'SHOW ALL': '전체 보기',
    JAPAN: 'JAPAN',
    KOREA: 'KOREA',
    '{n} GAME': '게임 {n}개',
    '{n} GAMES': '게임 {n}개',
    '{shown} OF {all} GAMES': '게임 {all}개 중 {shown}개',
    'HALL OF FAME': '명예의 전당',
    'No champions yet. Save your name, play a game and claim the first crown!':
      '아직 챔피언이 없어요. 이름을 저장하고 첫 왕관을 차지하세요!',
    '{n} PT': '{n}점',
    '🥇 3 pt ・ 🥈 2 pt ・ 🥉 1 pt per game': '게임마다 🥇 3점 ・ 🥈 2점 ・ 🥉 1점',
    'LATEST NEWS': '최신 소식',
    'Quiet in here. Go make some noise!': '아직 조용하네요. 신나게 놀아 봐요!',
    'played {game}': '님이 {game} 플레이',
    'took the crown on {game}': '님이 {game} 챔피언 등극!',
    'beat their own best on {game}': '님이 {game} 개인 최고 기록 경신',
    'joined the board on {game}': '님이 {game} 순위표에 등장',
    'HIGH SCORES': '최고 점수',
    Game: '게임',
    'Nobody on the board. Be the first!': '아직 아무도 없어요. 첫 번째가 되어 보세요!',
    'Made with love, for family.': '가족을 위해, 사랑을 담아.',
    Backoffice: '관리 페이지',
    'NOW LOADING': '로딩 중',
    // Cartridge
    OPENS: '공개',
    opens: '공개',
    'Still in the workshop.': '아직 작업실에서 만드는 중.',
    'No champion yet!': '아직 챔피언 없음!',
    // Stops on the trip
    Tokyo: '도쿄',
    Shibuya: '시부야',
    Beppu: '벳푸',
    Karatsu: '가라쓰',
    Kyoto: '교토',
    Nara: '나라',
    Shinjuku: '신주쿠',
    Kappabashi: '갓파바시',
    'Hama-rikyu': '하마리큐',
    'Meiji Jingu': '메이지 신궁',
    Hakone: '하코네',
    Osaka: '오사카',
    'Mt. Hiei': '히에이산',
    'Awaji Island': '아와지섬',
    Tokushima: '도쿠시마',
    Imabari: '이마바리',
    // Player
    'YOUR NAME?': '이름은?',
    "WHO'S PLAYING?": '누가 플레이해요?',
    "No login. Pick a name and you'll show up on the leaderboards.":
      '로그인은 필요 없어요. 이름을 정하면 순위표에 올라가요.',
    NAME: '이름',
    'PICK A FACE': '얼굴 고르기',
    LATER: '나중에',
    SAVE: '저장',
    'Something went wrong.': '문제가 생겼어요.',
    'Could not reach the arcade. Try again?': '오락실에 연결할 수 없어요. 다시 해 볼까요?',
    "You're offline. Save your name once you're back online; your scores are kept.":
      '오프라인이에요. 다시 연결되면 이름을 저장하세요. 점수는 그대로 남아 있어요.',
    'Pick a name between 1 and 14 characters.': '이름은 1~14자로 정해 주세요.',
    'That name is taken. Try another!': '이미 있는 이름이에요. 다른 이름으로 해 보세요!',
    'Save your name first.': '먼저 이름을 저장하세요.',
    'That game is not open yet.': '아직 공개되지 않은 게임이에요.',
    // Other devices
    'OTHER DEVICES': '다른 기기',
    '📱 PLAY ON ANOTHER DEVICE': '📱 다른 기기에서도 하기',
    'On the other device, open this panel, pick "I play on another device" and type this code. It works once, for 10 minutes.':
      '다른 기기에서 이 창을 열고 "다른 기기에서 하고 있어요"를 고른 뒤 이 코드를 입력하세요. 한 번만, 10분 동안 쓸 수 있어요.',
    'I play on another device': '다른 기기에서 하고 있어요',
    'On the device you already play on, open this panel and pick "Play on another device". Type the code it shows here.':
      '평소에 하는 기기에서 이 창을 열고 "다른 기기에서도 하기"를 고르세요. 거기 나온 코드를 여기에 입력하세요.',
    CODE: '코드',
    CHECK: '확인',
    JOIN: '연결',
    "That's already you on this device.": '이 기기는 이미 그 이름으로 하고 있어요.',
    'Play here as {who}?': '이 기기에서 {who}(으)로 할까요?',
    'Your scores as {me} move over to {who}, and the name {me} goes away.':
      '{me}의 점수는 {who}(으)로 옮겨지고, {me}라는 이름은 사라져요.',
    "You're offline. Try again once you're back online.":
      '오프라인이에요. 다시 연결되면 시도해 보세요.',
    "That code didn't work. Codes last 10 minutes.":
      '그 코드는 안 돼요. 코드는 10분 동안만 쓸 수 있어요.',
    'Too many wrong codes. Wait a few minutes and try again.':
      '틀린 코드가 너무 많아요. 몇 분 뒤에 다시 해 보세요.',
    'Lots of new names from here just now. Try again in a little while.':
      '여기서 새 이름이 많이 만들어졌어요. 잠시 뒤에 다시 해 보세요.',
    'That score does not look right.': '점수가 이상해요.',
    // Inbox
    Messages: '메시지',
    MESSAGES: '메시지',
    'Messages ・ {n} new': '메시지 ・ 새 메시지 {n}개',
    'No messages yet. News from the arcade lands here.':
      '아직 메시지가 없어요. 오락실 소식이 여기로 와요.',
    '🕹️ The arcade': '🕹️ 오락실',
    You: '나',
    REPLY: '답장',
    'Reply to {subject}': '"{subject}"에 답장',
    'Write a reply…': '답장 쓰기…',
    'Only the arcade sees your reply.': '답장은 오락실에만 전달돼요.',
    'Write a reply of up to 500 characters.': '답장은 500자까지 쓸 수 있어요.',
    'Lots of replies just now. Try again in a little while.':
      '답장이 너무 많아요. 잠시 후에 다시 해 보세요.',
    'That message is gone.': '그 메시지는 이제 없어요.',
    // Cabinet
    'Back to the library': '라이브러리로 돌아가기',
    'Back again to leave the game': '한 번 더 뒤로 가면 게임에서 나갑니다',
    LIBRARY: '라이브러리',
    Scores: '점수',
    'PREVIEW ・ not released ・ scores are not saved':
      '미리보기 ・ 미공개 ・ 점수는 저장되지 않아요',
    'Preview unavailable': '미리보기를 볼 수 없어요',
    'PREVIEW LINK UNAVAILABLE': '미리보기 링크를 사용할 수 없어요',
    'This test link has expired or is no longer active.':
      '이 테스트 링크는 만료되었거나 더 이상 유효하지 않아요.',
    'The board opens when the game is released.': '게임이 공개되면 순위표가 열려요.',
    'SAVE YOUR NAME': '이름 저장하기',
    CLOSE: '닫기',
    'SAVE NAME': '이름 저장',
    '{score} ・ preview, not saved': '{score} ・ 미리보기라 저장되지 않아요',
    '{score}! Save your name to get on the board.': '{score}! 이름을 저장하고 순위표에 올라가요.',
    "📴 {score} ・ saved on this device, it goes on the board when you're back online":
      '📴 {score} ・ 이 기기에 저장했어요. 다시 연결되면 순위표에 올라가요',
    "{score} ・ the scoreboard didn't take that one": '{score} ・ 이 점수는 받아들여지지 않았어요',
    '⚠️ {score} ・ the arcade had a problem. Saved on this device, it tries again later':
      '⚠️ {score} ・ 오락실에 문제가 생겼어요. 이 기기에 저장했고 나중에 다시 보낼게요',
    '👑 {score}! NEW CHAMPION!': '👑 {score}! 새 챔피언!',
    "{score}! You're on the board at {place}.": '{score}! {place}로 순위표에 올랐어요.',
    '{score}! New personal best ・ {place}': '{score}! 개인 최고 기록 ・ {place}',
    '{score} ・ your best is {best} ({place})': '{score} ・ 최고 기록은 {best} ({place})',
  },
  he: {
    // Page
    "Ariel & Arielle's great Japan/Korea adventure, one silly game at a time.":
      'ההרפתקה הגדולה של אריאל ואריאל ביפן ובקוריאה, משחק מצחיק אחד בכל פעם.',
    'Adventure Arcade': 'ארקייד ההרפתקאות',
    LANGUAGE: 'שפה',
    // Offline pill
    '📴 OFFLINE': '📴 אין חיבור',
    '📴 OFFLINE ・ {scores} saved': '📴 אין חיבור ・ {n} תוצאות נשמרו',
    '⏳ {scores} waiting to sync': '⏳ {n} תוצאות ממתינות לשליחה',
    // Library
    'Ariel and Arielle eating sushi at a wooden counter while the chef works behind it':
      'אריאל ואריאל אוכלים סושי ליד דלפק עץ, והשף עובד מאחוריו',
    "Ariel &amp; Arielle's great": 'ההרפתקה הגדולה של אריאל ואריאל',
    'JAPAN <span>×</span> KOREA<br />ADVENTURE ARCADE':
      'יפן <span>×</span> קוריאה<br />ארקייד ההרפתקאות',
    'GAME LIBRARY': 'ספריית המשחקים',
    'Pick a cartridge': 'בחרו קלטת',
    'Find a game': 'חיפוש משחק',
    'Find a game…': 'חיפוש משחק…',
    'Show games as': 'תצוגת המשחקים',
    Shelf: 'מדף',
    List: 'רשימה',
    Show: 'הצגה',
    ALL: 'הכול',
    'PLAY NOW': 'אפשר לשחק',
    'COMING SOON': 'בקרוב',
    'NEW!': 'חדש!',
    'NOT PLAYED': 'עוד לא שיחקתם',
    'No cartridges match.': 'אין קלטות מתאימות.',
    'SHOW ALL': 'הצגת הכול',
    JAPAN: 'יפן',
    KOREA: 'קוריאה',
    '{n} GAME': 'משחק אחד',
    '{n} GAMES': '{n} משחקים',
    '{shown} OF {all} GAMES': '{shown} מתוך {all} משחקים',
    'HALL OF FAME': 'היכל התהילה',
    'No champions yet. Save your name, play a game and claim the first crown!':
      'עוד אין אלופים. שמרו את השם שלכם, שחקו במשחק וזכו בכתר הראשון!',
    '{n} PT': '{n} נק׳',
    '🥇 3 pt ・ 🥈 2 pt ・ 🥉 1 pt per game': '🥇 3 ・ 🥈 2 ・ 🥉 1 נקודות לכל משחק',
    'LATEST NEWS': 'חדשות אחרונות',
    'Quiet in here. Go make some noise!': 'שקט פה. לכו לעשות קצת רעש!',
    'played {game}': 'סיבוב ב-{game}',
    'took the crown on {game}': 'כתר חדש ב-{game}!',
    'beat their own best on {game}': 'שיא אישי חדש ב-{game}',
    'joined the board on {game}': 'כניסה לטבלה של {game}',
    'HIGH SCORES': 'שיאים',
    Game: 'משחק',
    'Nobody on the board. Be the first!': 'הטבלה ריקה. היו הראשונים!',
    'Made with love, for family.': 'נעשה באהבה, בשביל המשפחה.',
    Backoffice: 'ניהול',
    'NOW LOADING': 'טוען',
    // Cartridge
    OPENS: 'נפתח',
    opens: 'נפתח',
    'Still in the workshop.': 'עדיין בסדנה.',
    'No champion yet!': 'עוד אין אלוף!',
    // Stops on the trip
    Tokyo: 'טוקיו',
    Shibuya: 'שיבויה',
    Beppu: 'בפו',
    Karatsu: 'קראצו',
    Kyoto: 'קיוטו',
    Nara: 'נארה',
    Shinjuku: "שינג'וקו",
    Kappabashi: 'קאפאבאשי',
    'Hama-rikyu': 'האמה-ריקיו',
    'Meiji Jingu': "מקדש מייג'י",
    Hakone: 'האקונה',
    Osaka: 'אוסקה',
    'Mt. Hiei': 'הר הייאי',
    'Awaji Island': "האי אוואג'י",
    Tokushima: 'טוקושימה',
    Imabari: 'אימבארי',
    // Player
    'YOUR NAME?': 'מה השם?',
    "WHO'S PLAYING?": 'מי משחק?',
    "No login. Pick a name and you'll show up on the leaderboards.":
      'בלי התחברות. בחרו שם ותופיעו בטבלאות השיאים.',
    NAME: 'שם',
    'PICK A FACE': 'בחרו פרצוף',
    LATER: 'אחר כך',
    SAVE: 'שמירה',
    'Something went wrong.': 'משהו השתבש.',
    'Could not reach the arcade. Try again?': 'לא הצלחנו להגיע לארקייד. לנסות שוב?',
    "You're offline. Save your name once you're back online; your scores are kept.":
      'אין חיבור. שמרו את השם כשהחיבור יחזור; התוצאות שלכם נשמרות.',
    'Pick a name between 1 and 14 characters.': 'בחרו שם באורך 1 עד 14 תווים.',
    'That name is taken. Try another!': 'השם הזה תפוס. נסו שם אחר!',
    'Save your name first.': 'קודם שמרו את השם שלכם.',
    'That game is not open yet.': 'המשחק הזה עוד לא נפתח.',
    // Other devices
    'OTHER DEVICES': 'מכשירים אחרים',
    '📱 PLAY ON ANOTHER DEVICE': '📱 לשחק גם במכשיר אחר',
    'On the other device, open this panel, pick "I play on another device" and type this code. It works once, for 10 minutes.':
      'במכשיר האחר, פתחו את החלון הזה, בחרו "כבר יש לי שם במכשיר אחר" והקלידו את הקוד הזה. הוא עובד פעם אחת, למשך 10 דקות.',
    'I play on another device': 'כבר יש לי שם במכשיר אחר',
    'On the device you already play on, open this panel and pick "Play on another device". Type the code it shows here.':
      'במכשיר שבו אתם כבר משחקים, פתחו את החלון הזה ובחרו "לשחק גם במכשיר אחר". הקלידו כאן את הקוד שמופיע שם.',
    CODE: 'קוד',
    CHECK: 'בדיקה',
    JOIN: 'חיבור',
    "That's already you on this device.": 'זה כבר השם שלכם במכשיר הזה.',
    'Play here as {who}?': 'לשחק כאן בשם {who}?',
    'Your scores as {me} move over to {who}, and the name {me} goes away.':
      'התוצאות של {me} יעברו אל {who}, והשם {me} ייעלם.',
    "You're offline. Try again once you're back online.": 'אין חיבור. נסו שוב כשהחיבור יחזור.',
    "That code didn't work. Codes last 10 minutes.": 'הקוד לא עבד. קודים תקפים ל-10 דקות.',
    'Too many wrong codes. Wait a few minutes and try again.':
      'יותר מדי קודים שגויים. חכו כמה דקות ונסו שוב.',
    'Lots of new names from here just now. Try again in a little while.':
      'נוצרו מכאן הרבה שמות חדשים עכשיו. נסו שוב בעוד זמן קצר.',
    'That score does not look right.': 'התוצאה הזאת לא נראית תקינה.',
    // Inbox
    Messages: 'הודעות',
    MESSAGES: 'הודעות',
    'Messages ・ {n} new': 'הודעות ・ {n} חדשות',
    'No messages yet. News from the arcade lands here.':
      'עוד אין הודעות. חדשות מהארקייד יגיעו לכאן.',
    '🕹️ The arcade': '🕹️ הארקייד',
    You: 'אתם',
    REPLY: 'תשובה',
    'Reply to {subject}': 'תשובה אל "{subject}"',
    'Write a reply…': 'כתבו תשובה…',
    'Only the arcade sees your reply.': 'רק הארקייד רואה את התשובה שלכם.',
    'Write a reply of up to 500 characters.': 'כתבו תשובה של עד 500 תווים.',
    'Lots of replies just now. Try again in a little while.':
      'הרבה תשובות נשלחו עכשיו. נסו שוב בעוד זמן קצר.',
    'That message is gone.': 'ההודעה הזאת כבר לא קיימת.',
    // Cabinet
    'Back to the library': 'חזרה לספרייה',
    'Back again to leave the game': 'חזרה נוספת כדי לצאת מהמשחק',
    LIBRARY: 'ספרייה',
    Scores: 'תוצאות',
    'PREVIEW ・ not released ・ scores are not saved':
      'תצוגה מקדימה ・ לא שוחרר ・ התוצאות לא נשמרות',
    'Preview unavailable': 'התצוגה המקדימה אינה זמינה',
    'PREVIEW LINK UNAVAILABLE': 'קישור הבדיקה אינו זמין',
    'This test link has expired or is no longer active.':
      'קישור הבדיקה הזה פג תוקף או שאינו פעיל עוד.',
    'The board opens when the game is released.': 'הטבלה תיפתח כשהמשחק ישוחרר.',
    'SAVE YOUR NAME': 'שמרו את השם',
    CLOSE: 'סגירה',
    'SAVE NAME': 'שמירת שם',
    '{score} ・ preview, not saved': '{score} ・ תצוגה מקדימה, לא נשמר',
    '{score}! Save your name to get on the board.': '{score}! שמרו את השם כדי להיכנס לטבלה.',
    "📴 {score} ・ saved on this device, it goes on the board when you're back online":
      '📴 {score} ・ נשמר במכשיר הזה, וייכנס לטבלה כשהחיבור יחזור',
    "{score} ・ the scoreboard didn't take that one": '{score} ・ הטבלה לא קיבלה את התוצאה הזאת',
    '⚠️ {score} ・ the arcade had a problem. Saved on this device, it tries again later':
      '⚠️ {score} ・ הייתה תקלה בארקייד. נשמר במכשיר הזה, וננסה שוב אחר כך',
    '👑 {score}! NEW CHAMPION!': '👑 {score}! אלוף חדש!',
    "{score}! You're on the board at {place}.": '{score}! נכנסתם לטבלה במקום {place}.',
    '{score}! New personal best ・ {place}': '{score}! שיא אישי חדש ・ {place}',
    '{score} ・ your best is {best} ({place})': '{score} ・ השיא שלכם הוא {best} ({place})',
  },
};

const SHELL: Dicts = {
  ja: { ...PAGES.ja, ...TAGLINES.ja },
  ko: { ...PAGES.ko, ...TAGLINES.ko },
  he: { ...PAGES.he, ...TAGLINES.he },
};

/** The library's `t` in `lang`. */
export function shellT(lang: Lang): ReturnType<typeof translator> {
  return translator(lang, SHELL);
}

/** In the browser: the language the server rendered the page in. */
export function pageLang(): Lang {
  const lang = document.documentElement.lang;
  return isLang(lang) ? lang : 'en';
}

/** `Intl` locale for each language. */
export const LOCALES: Readonly<Record<Lang, string>> = {
  en: 'en',
  ja: 'ja-JP',
  ko: 'ko-KR',
  he: 'he-IL',
};
