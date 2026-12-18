/** Kanpaha! in Japanese, Korean and Hebrew (see engine/i18n.ts). */
import { gameTranslator } from '../engine/i18n';

export const t = gameTranslator({
  ja: {
    'Kanpaha!': 'カンパハ！',
    'Japanese bar & izakaya comedy strategy game: build Japanese phrases in word order to make seven regional bartenders and izakaya hosts laugh':
      '日本語の語順で会話を作って、7人のご当地バーテンダーや居酒屋の大将・女将を笑わせる戦略ゲーム',
    'Toggle sound': '音のオンオフ',
    'Pocket Phrasebook': 'ポケット単語帳',
    'BAR {n}/{of}': '店 {n}/{of}',
    'WORDS {n}/{of}': '単語 {n}/{of}',
    'KANPAHA!': 'カンパハ！',
    pink: 'アリエル＆アリエル。7軒の店。44語。<br />バーと居酒屋の名物店主たちを爆笑させよう！',
    goal: '<span class="y">目標</span> 正しい日本語の語順で話して<br /><span class="g">爆笑！</span>を引き出そう',
    rules:
      '<span class="y">正しい語順</span> 飲み物/料理＋数＋ください（例：<i>ビール</i> / <i>やきとり ひとつ ください</i>）。<br /><span class="b">敬語でガード崩し</span> ガード0のあとに<span class="g">方言スラング</span>で<span class="y">フリ＆オチ倍率</span>！<br /><span class="b">ほろ酔い 2〜3 が絶好調</span> おつまみで酔い-1、<span class="b">おみず</span>で-2。締めは <i>おあいそ</i>/<i>おやすみ</i>！<br /><span class="y">キープ＆入れ替え</span> 場に言葉を置いてから残りを<span class="y">SWAP</span>できる。',
    keys: 'キー: 1-9, BACKSPACE, C, S, ENTER, P',
    TOURIST: '観光客',
    REGULAR: '常連',
    MASTER: '名人',
    'all glosses, gentle': '訳あり・やさしい',
    'first-look glosses': '初見に訳あり・標準',
    'strict order, no mercy': '厳格な語順・本気',
    'TAP WORDS IN JAPANESE ORDER...': '日本語の語順にタップして並べよう…',
    CLEAR: 'けす',
    'SWAP ({n})': '入替 ({n})',
    'SPEAK!': '話す！',
    'POCKET PHRASEBOOK': 'ポケット単語帳',
    'Discovered {n} of {of} bar words. Tap words into phrases to unlock more!':
      '{of}語中 {n}語を発見。会話で使って新しい言葉をアンロックしよう！',
    'DRINKS & BAR': 'お酒・お店',
    'IZAKAYA FOOD': '居酒屋フード',
    COUNTERS: '数え方',
    'PARTICLES & BOOSTERS': '助詞・強調',
    'POLITE PHRASES': 'ていねいな表現',
    'SLANG & REACTIONS': '方言・リアクション',
    BACK: 'もどる',
    'BAKUWARAI!!': '爆笑！！',
    'LAST CALL MISSED!': '閉店時間！',
    'LAUGH {laugh}/{goal}': '笑い {laugh}/{goal}',
    'CLEAR BONUS +{n}': 'クリアボーナス +{n}',
    'WORDS KNOWN {n}/{of}': '覚えた単語 {n}/{of}',
    'STREAK x{n}': '連続クリア x{n}',
    'NEXT BAR': '次の店へ',
    'NEXT STOP': '次の店へ',
    'TOUR COMPLETE!': '全国制覇！',
    'CUT OFF!': 'おひらき！',
    'STOPS CRACKED {n}/7  WORDS {w}/44': '笑わせた店 {n}/7  単語 {w}/44',
    'KANSAI COMEDY LEGEND': '関西お笑いレジェンド',
    'NEIGHBORHOOD REGULAR': 'ご近所の大常連',
    'TIPSILY FLUENT': 'ほろ酔いペラペラ',
    'PHRASEBOOK ROOKIE': '単語帳ルーキー',
    'SILENT TOURIST': '無口な旅人',

    // Roles & hints
    NOUN: '名詞',
    COUNT: '数',
    GLUE: 'つなぎ',
    POLITE: '敬語',
    SLANG: '方言',
    'ORDER: [DRINK] -> [O] -> [COUNT] -> [PLEASE]': '注文: [飲み物] → [を] → [数] → [ください]',
    'ORDER: [DRINK/FOOD] -> [O] -> [COUNT] -> [PLEASE]':
      '注文: [飲み物/料理] → [を] → [数] → [ください]',
    'TASTE: [DRINK] -> [WA/GA] -> [BOOSTER] -> [UMAI!]':
      '感想: [飲み物] → [は/が] → [めっちゃ] → [うまい！]',
    'BANTER: [HONMA] -> [BOCHI BOCHI] -> [DENNA!]': '掛け合い: [ほんま] → [ぼちぼち] → [でんな！]',
    'THANKS: [ARIGATOU] -> [GOZAIMASU] or [OOKINI!]':
      'お礼: [ありがとう] → [ございます] または [おおきに！]',
    'CLOSE: [OKAIKEI/OAISO] + [PLEASE] or [GOCHISOUSAMA] + [OYASUMI]':
      'お開き: [おかいけい/おあいそ]＋[おねがいします] または [ごちそうさま]＋[おやすみ]',
    'Tap words in Japanese word order first!': 'まず日本語の語順で言葉を並べよう！',
    'NEW WORD!': '新しい単語！',
    '+{n} NEW WORDS!': '+{n} 新しい単語！',

    // Cities & Bartenders
    Osaka: '大阪',
    Shinjuku: '新宿',
    Tokyo: '東京',
    Kyoto: '京都',
    Yokohama: '横浜',
    Fukuoka: '福岡',
    Sapporo: '札幌',
    KENTA: 'ケンタ',
    'OYAJI GORO': '親父ゴロー',
    'MAMA REIKO': 'レイコママ',
    'MASTER KENJIRO': '賢二郎マスター',
    'OKAMI HANA': '女将ハナ',
    'TAISHO DAIKI': '大将ダイキ',
    'MASTER TETSU': '鉄マスター',
    'Dotonbori Stand': '道頓堀スタンド',
    'Omoide Yakitori': '思い出やきとり',
    'Golden Gai Bar': 'ゴールデン街バー',
    'Pontocho Salon': '先斗町サロン',
    'Noge Izakaya': '野毛居酒屋',
    'Nakasu Yatai': '中洲屋台',
    'Susukino Lodge': 'すすきのロッジ',
    'CALL & RESPONSE': '掛け合い勝負',
    'CHARCOAL & PAIRINGS': '炭火＆ペアリング',
    'DRY POKER FACE': '都会のポーカーフェイス',
    'STRICT FORMAL GATE': '敬語ファースト',
    'FULL COURSE': 'フルコース',
    'MANZAI STREAK': '漫才テンポ',
    'LIVE STANCE SHIFT': '毎ターン気質変化',
    'When Kenta asks "Mokarimakka?", hit back with bochi bochi (denna)!':
      'ケンタが「もうかりまっか？」と聞いたら「ぼちぼち（でんな）」で返そう！',
    'Yakitori grill master! Pair drink + food with "to" (count food with hitotsu/futatsu), and close with oaiso or gochisousama!':
      'やきとりの名店親父！お酒と料理を「と」でペア注文（料理は「ひとつ/ふたつ」）、締めは「おあいそ」か「ごちそうさま」！',
    'Kansai slang bounces off while Guard > 0. Break Guard politely or toast 2 glasses first!':
      'ガードが残っていると関西弁は空振り。先に敬語で崩すか2杯乾杯しよう！',
    'Slang fails while Guard > 0! Break Guard with formal Japanese (o + ippai + onegaishimasu) first!':
      'ガード中はスラングNG！まず「を＋いっぱい＋おねがいします」で敬語ガード崩し！',
    'Izakaya hospitality! Food cracks her Guard; praise the meal, then close with okaikei/oaiso or gochisousama + oyasumi!':
      '人情派女将！料理でガードを崩し、味をほめて「おかいけい/おあいそ」か「ごちそうさま＋おやすみ」で締めよう！',
    'Switch phrase types every turn (Order -> Taste -> Toast -> Thanks) for a Manzai streak! Loves bari & yoka.':
      '毎ターン会話の種類を変えると漫才コンボ！「ばり」「よか」が大好物。',
    'Watch his stance shift every turn (STIFF / BANTER / TEST / LAST CALL). Namara & strict counters shine!':
      '毎ターン変化する構え（厳格/雑談/作法テスト/閉店）を読め！「なまら」と「いっぱい」が効く。',

    // Stances & Prompt English subtitles
    'STANCE: WARM': '構え: 気さく',
    'STANCE: GRILL': '構え: 炭火焼き',
    'STANCE: DRY': '構え: クール',
    'STANCE: STRICT': '構え: 厳格',
    'STANCE: HOST': '構え: もてなし',
    'STANCE: MANZAI': '構え: 漫才',
    'STANCE: STIFF': '構え: 鉄仮面',
    'STANCE: BANTER': '構え: 雑談',
    'STANCE: TEST': '構え: 作法テスト',
    'STANCE: LAST CALL': '構え: ラストオーダー',
    'Welcome! What are you having?': 'いらっしゃい！何にします？',
    'Here you go! How does it taste?': 'どうぞ！味はいかがですか？',
    'By the way... how is business?': 'ところで…景気はどう？',
    'One more round, or some water?': 'もう一杯いく？それともお水？',
    'Last call! Check or one last laugh!': 'ラストオーダー！会計か最後の一笑いを！',
    "Welcome! Grill's hot—what drink or yakitori?":
      'いらっしゃい！炭が起きてるよ—飲み物かやきとり、何にする？',
    "Eat while it's hot! How does it taste?": '熱いうちにどうぞ！味のほうはどうだい？',
    'Drinks and skewers—best combo, right?': '酒と串焼き、これ以上ない組み合わせだろ？',
    'Another drink, water, or more skewers?': 'おかわり、お水、それとも串を追加するかい？',
    'All done tonight! Ready for the bill & good night?':
      '今夜はここまでかな！おあいそかおやすみの挨拶にするかい？',
    'Good evening. Your order?': 'こんばんは。ご注文は？',
    'Here is your glass. How is it?': 'お待たせしました。いかが？',
    'Quiet night in Golden Gai...': '今夜のゴールデン街は静かね…',
    'Another round, or some water?': 'おかわり？それともお水？',
    'Almost closing time here.': 'そろそろ閉店の時間よ。',
    'Welcome. What may I pour for you?': 'ようこそ。お飲み物は？',
    'Please, savor it slowly.': 'どうぞ、ゆっくり味わってください。',
    'Polite words open stiff doors...': '丁寧な言葉が心の扉を開きます。',
    'How about a next glass or water?': '次の一杯、それともお水はいかが？',
    'Time to wrap up tonight.': '今宵もそろそろお開きですな。',
    'Welcome home! First drink and a snack?':
      'おかえりなさい！最初の一杯とおつまみは何にしましょう？',
    "Fresh from the kitchen! How's the flavor?": 'できたてよ！お味のほうはいかがかしら？',
    'Eat hearty and share a laugh with us!': 'たくさん食べて、みんなで大笑いしましょ！',
    'Karaage, gyoza, another drink, or water?':
      'からあげ？ぎょうざ？それともお酒かお水のおかわり？',
    'Closing up soon! Check please or good night?':
      'もうすぐ閉店よ！お会計にする？それともおやすみ？',
    'Glad you came! What are you drinking?': 'よく来たね！何を飲む？',
    'Looks great, right? How is the taste?': 'いい色でしょ！味はどう？',
    'Keep the comedy rhythm alternating!': '毎回違う返しでテンポよくいこう！',
    'Still going strong! Water or another?': 'まだまだいけるね！水かおかわりは？',
    'Time to pack up the stall!': 'そろそろ屋台をたたむ時間だよ！',
    'Snow outside. Start polite and proper.': '外は雪だ。まずは礼儀正しくな。',
    'Hmm... now we can trade some banter.': 'ふむ…少し話がわかるようになってきたか。',
    'Test! Show chaser water or proper glass counters!':
      '作法テスト！和らぎ水か正しい杯数の数え方を見せてみろ！',
    'All right, how does Hokkaido taste?': 'さあ、北海道の味はどうだ？',
    'Closing bell. Give me your best closer.': '看板だ。最後の一言を聞かせろ。',

    // Callouts & Turn feedback
    'FOREIGNER PASS +12': '外国人ボーナス +12',
    'ORDER FLIP!': '語順が逆！',
    'MUMBLE!': '意味不明！',
    'GUARDED!': 'ガードされた！',
    'WRONG CITY!': '街が違う！',
    'STONE-FACED!': '鉄仮面！',
    'STALE JOKE! 0': 'ネタ切れ！ 0',
    'STALE JOKE!': 'ネタ切れ！',
    'TOO DRUNK!': '酔っぱらい！',
    'OSAKA BONANZA!': '大阪大爆笑！',
    'WARM SEND-OFF!': '温かいお見送り！',
    'IZAKAYA PAIR!': '居酒屋ペアリング！',
    'GOCHISOUSAMA!': 'ごちそうさま！',
    'GOOD NIGHT!': 'おやすみ！',
    'CHECK PLEASE!': 'お会計！',
    'OTSUMAMI!': 'おつまみ効果！',
    'WHIPLASH x2!': 'フリ＆オチ x2！',
    'WHIPLASH x2.0!': 'フリ＆オチ x2！',
    'WHIPLASH x2.4!': 'フリ＆オチ x2.4！',
    'YAWARAGI-MIZU!': '和らぎ水！',
    'SHARED ROUND!': '一緒に乾杯！',
    'GUARD BROKEN!': 'ガード粉砕！',
    'GUARD -1!': 'ガード -1！',
    'GUARD -2!': 'ガード -2！',
    'GUARD -3!': 'ガード -3！',
    'HOROYOI HIT!': 'ほろ酔いヒット！',
    'HOROYOI!': 'ほろ酔い！',
    'NICE LINE!': 'ナイス返し！',

    'Too casual for Kyoto! Break Guard with formal Japanese first.':
      '京都ではくだけすぎ！まず敬語でガードを崩そう。',
    'Wrong city! Warm Tokyo up politely before Kansai slang.':
      'ここは東京！関西弁の前にていねいな言葉で和ませよう。',
    "He's stone-faced! Break Guard with polite Japanese!":
      '鉄仮面の構え！ていねいな日本語でガードを崩そう！',
    'Break his Guard with formal Japanese or counters first!':
      '先に敬語や「いっぱい/にはい」でガードを崩そう！',
    'Guard is too high! Use polite Japanese to crack it first.':
      'ガードが固い！まずは敬語でガードを削ろう。',
    'Order a drink or snack before tasting it!': '味わう前に、まず飲み物かおつまみを注文しよう！',
    'Order a drink or snack before saying good night!':
      '締めの挨拶の前に、まず飲み物かおつまみを注文しよう！',
    'Heard that joke here already! Try fresh words.':
      'そのネタはこの店で使い済み！別の言葉を試そう。',
    'Too drunk! Order O-MIZU (water) or food to sober up!':
      '酔いすぎ！おみずかおつまみを注文して酔いをさまそう！',
    'Aha! "Bochi bochi denna!" Classic Osaka comedy!':
      '出た！「ぼちぼちでんな！」大阪王道の掛け合い！',
    'Okami Hana beams at your full-course izakaya farewell!':
      '完璧な居酒屋フルコースの締めに、女将ハナも満面の笑み！',
    'Perfect polite setup into punchy local slang!': '完璧な敬語のフリからキレのある方言オチ！',
    'Cold drink and hot izakaya food—classic pairing!':
      '冷たいお酒に熱々の居酒屋料理—王道ペアリング！',
    'Heartfelt gratitude for the meal melts the host!':
      '心のこもった「ごちそうさま」に店主の心もほぐれる！',
    'Chaser water! Host respects your izakaya manners.':
      '和らぎ水！通な飲み方に店主も一目置いている。',
    'Two glasses raised together—instant warmth!': '2杯で乾杯！一気に場があたたまった！',
    'Warm good-night send-off to wrap the evening!': '今夜を温かく締めくくるおやすみの挨拶！',
    'Clean closing check request—ready to wrap up!':
      'スマートなお会計の合図—きれいに今夜を締めよう！',
    'Snack time (-1 buzz)! Soaks up alcohol nicely.':
      'おつまみタイム（酔い-1）！程よくお酒を和らげる。',
    'Guard shattered! Setup primed—drop your slang punchline!':
      'ガード粉砕！フリ準備完了—方言でオチを決めよう！',

    // Grammar lessons & Order-flip diagnoses
    'Tap word tiles to build a Japanese phrase!': '単語をタップして日本語を組み立てよう！',
    'ippai / nihai are for drinks! Count food with hitotsu or futatsu!':
      '「いっぱい/にはい」は飲み物用！料理は「ひとつ/ふたつ」で数えよう！',
    'kanpai! is for drinks—toast with a glass!': '「かんぱい！」は飲み物でグラスを合わせて！',
    'Use to (and) BETWEEN two drinks or dishes!': '2つの飲み物や料理の間に「と」を入れよう！',
    'to joins TWO nouns: [Item] + to + [Item]!':
      '「と」は2つの名詞をつなぐ: [品物] + と + [品物]！',
    'Pick a drink, food, or reaction word first!': 'まず飲み物・料理・感想の言葉を選ぼう！',
    'Try [Item] + [Count] + [kudasai] or [Booster] + [umai]!':
      '[品物]+[数]+[ください] か [強調]+[うまい！] を試そう！',
    'arigatou comes BEFORE gozaimasu!': '「ありがとう」が先、「ございます」が後！',
    'Say gochisousama BEFORE oyasumi or mata ne!':
      '「ごちそうさま」を「おやすみ」「またね！」の前に言おう！',
    'Say thanks BEFORE oyasumi or mata ne!': '感謝の言葉を「おやすみ」「またね！」の前に置こう！',
    'Say oyasumi BEFORE mata ne!': '「おやすみ」を「またね！」の前に言おう！',
    'bochi bochi comes BEFORE denna!': '「ぼちぼち」が先、「でんな」が後！',
    'Put kudasai / onegaishimasu at the END!': '「ください / おねがいします」は一番最後！',
    'desu ka? goes at the END of a question!': '「ですか？」は質問の一番最後！',
    'sumimasen goes at the START!': '「すみません」は一番最初！',
    'Particle o / wa / ga goes RIGHT AFTER the noun!': '助詞「を・は・が」は名詞のすぐ後ろ！',
    'Put boosters (meccha, honma, bari, namara) BEFORE the taste word!':
      '「めっちゃ・ほんま・ばり・なまら」は味言葉の前！',
    'Put honma BEFORE meccha, bari, or namara!': '「ほんま」は「めっちゃ・ばり・なまら」の前！',
    'to goes BETWEEN two drinks or dishes!': '「と」は2つの飲み物や料理の間に置こう！',
    'Count words go AFTER the drink or food!': '数え方は飲み物や料理の後ろに置こう！',
    'Try Japanese word order: [Thing] + [Count] + [Please]!':
      '日本語の語順: [もの] + [数] + [ください]！',
    'Order O-MIZU (water): polite and refreshing!': 'おみずを注文！丁寧でさわやか！',
    'Polite izakaya food order! Food cools buzz (-1).': '丁寧な居酒屋注文！料理で酔いが-1覚める。',
    'Clean izakaya order! Food cools buzz (-1) and warms hosts.':
      'きれいな居酒屋注文！料理で酔い-1＆店主もほっこり。',
    'Blunt food order—understood, though kudasai lands better!':
      '料理注文が通じた！「ください」を添えるともっと良い。',
    'Izakaya pairing! Drink + food joined cleanly with to!':
      '居酒屋ペアリング！お酒＋料理を「と」できれいに注文！',
    'Combo order! Two items linked cleanly with to.': 'セット注文！「と」で2つきれいに接続！',
    'Encore! Calling mou ippai like a neighborhood regular.':
      '常連の「もういっぱい」！いいリズム！',
    'Asking for the check in clean bar Japanese!': 'スマートなお会計フレーズ！',
    'Natural question order: question mark at the end!': '自然な質問の語順！',
    'Full formal gratitude! Arigatou BEFORE gozaimasu.': '完璧な「ありがとうございます」！',
    'Warm local gratitude!': 'あたたかい地元流の「おおきに！」',
    'Friendly thanks!': '気さくなお礼！',
    'Classy send-off! Meal thanks before good night.':
      '粋な帰り際！食事のお礼のあとに「おやすみ」。',
    'Heartfelt gochisousama—true Japanese dining gratitude!':
      '心からの「ごちそうさま」—これぞ日本の食の礼儀！',
    'Warm Japanese farewell! Thanks or good night before parting.':
      '温かいお別れの挨拶！感謝やおやすみに続けて「またね！」。',
    'Friendly good night! Shines brightest at last call.':
      '親しみやすいおやすみ！閉店前にぴったり。',
    'Punchy reaction! Booster right before the taste word.': 'キレのある感想！強調＋味言葉！',
    'Clean taste reaction!': 'きれいな感想！',
    'Classic Kansai banter rhythm!': '王道の関西テンポ！',
    'Shared round toast! Two glasses + kanpai!': '2杯で乾杯！最高のシェア！',
    'Raise a glass: kanpai!': 'グラスを上げて、かんぱい！',
    'Textbook bar Japanese! Object marker & formal closer.':
      '模範的な丁寧注文！「を」と「おねがいします」完璧！',
    'Clean Japanese order: drink first, polite closer last!':
      'きれいな注文順：飲み物が先、くださいが最後！',
    'Broken survival Japanese—understood, though a bit blunt!': '片言でも通じた！ちょっと短め。',

    // All 44 word glosses & cultural notes
    beer: 'ビール',
    cocktail: 'カクテル',
    water: 'お水',
    highball: 'ハイボール',
    sake: '日本酒',
    'chuhai fizz': 'チューハイ',
    'grilled skewers': '焼き鳥',
    'salted soybeans': '枝豆',
    'pan-fried dumplings': '餃子',
    'fried chicken': '唐揚げ',
    recommendation: 'おすすめ',
    'the check': 'お会計',
    'the bill (izakaya)': 'おあいそ',
    'one (thing)': 'ひとつ（1つ）',
    'two (things)': 'ふたつ（2つ）',
    'one glass': 'いっぱい（1杯）',
    'two glasses': 'にはい（2杯）',
    'one more glass': 'もういっぱい',
    '(object mark)': '助詞「を」',
    '(topic mark)': '助詞「は」',
    '(subject mark)': '助詞「が」',
    and: 'と（接続）',
    'super! (Kansai)': 'すごく（関西弁）',
    'really! (Kansai)': '本当に（関西弁）',
    'super! (Hakata)': 'すごく（博多弁）',
    'mega! (Hokkaido)': 'すごく（北海道弁）',
    'a bit / excuse me': 'ちょっと',
    'excuse me': 'すみません',
    please: 'ください',
    'please (formal)': 'おねがいします',
    'thank you': 'ありがとう',
    'very much': 'ございます',
    'thanks for the meal': 'ごちそうさま',
    'good night': 'おやすみ',
    'is it?': 'ですか？',
    'tasty!': 'うまい！',
    delicious: 'おいしい',
    'cheers!': 'かんぱい！',
    'thanks! (Kansai)': 'ありがとう（関西弁）',
    'so-so / getting by': 'ぼちぼち',
    'it sure is! (Kansai)': 'でんな！',
    'how much? (Kansai)': 'いくら？（関西弁）',
    'awesome! (Hakata)': 'いい！（博多弁）',
    'see you again!': 'またね！',
    'A cold draft beer. Goes before count words and kudasai.':
      '冷たい生ビール。数え方や「ください」の前に置きます。',
    'Strong mixed drink (+2 buzz). Raises buzz fast toward Horoyoi!':
      '強めのカクテル（酔い+2）。ほろ酔い帯へ一気に近づく！',
    'Yawaragi-mizu: chaser water cools buzz (-2) and earns bartender respect.':
      '和らぎ水：酔いを-2冷まし、通な飲み方で一目置かれる。',
    'Whisky and crisp soda (+1 buzz). Tokyo izakaya classic.':
      'ウイスキーの炭酸割り（酔い+1）。東京居酒屋の定番。',
    'Brewed rice wine (+2 buzz). Pairs naturally with formal Japanese.':
      '日本酒（酔い+2）。丁寧な日本語と好相性。',
    'Shochu soda (+1 buzz). Crisp, casual, and lively.':
      '焼酎ハイボール（酔い+1）。気さくで陽気な一杯。',
    'Charcoal-grilled chicken skewers (-1 buzz). Count with hitotsu/futatsu, not ippai!':
      '炭火の焼き鳥（酔い-1）。「いっぱい」ではなく「ひとつ/ふたつ」で数える！',
    'Classic izakaya starter snack (-1 buzz). Helps keep buzz in the sweet spot!':
      '居酒屋の定番おつまみ（酔い-1）。ほろ酔い帯のキープに便利！',
    'Crispy pan-fried dumplings (-1 buzz). Classic pairing with biiru using to!':
      'パリッと焼いた餃子（酔い-1）。「ビールと ぎょうざ」が王道！',
    'Crispy Japanese fried chicken (-1 buzz). Legendary combo with haibooru!':
      'ジューシーな唐揚げ（酔い-1）。「ハイボールと」で無敵のハイカラ！',
    'Ask "osusume wa desu ka?" to ask what the bartender recommends.':
      '「おすすめは ですか？」でマスターのイチオシを聞ける。',
    'Used at last call: "okaikei onegaishimasu" or Osaka "okaikei nanbo?".':
      '締めに「おかいけい おねがいします」や大阪流「なんぼ？」。',
    'Classic Tokyo izakaya & counter word for the check! Pair with onegaishimasu or kudasai.':
      '江戸前の居酒屋で通うお会計の言葉。「おねがいします」「ください」と合わせよう。',
    'General counter for 1 item. Goes after the drink.':
      '1つを表す数え方。飲み物の後ろに置きます。',
    'General counter for 2 items. Double glasses, double buzz!':
      '2つを表す数え方。2倍の量で酔いも2倍！',
    'Proper cup/glass counter for 1 drink. Impresses strict bartenders!':
      '飲み物1杯の正しい助数詞。厳しいマスターも納得！',
    'Proper glass counter for 2 drinks. Pair with kanpai for a shared round!':
      '飲み物2杯の助数詞。「かんぱい」と合わせると一緒に乾杯！',
    'Same-again encore order! Can stand on its own or follow a drink.':
      'おかわりの定番！単独でも飲み物の後でも通じる。',
    'Marks what you are ordering. Always goes right AFTER the drink noun.':
      '目的語の助詞「を」。必ず飲み物のすぐ後ろに置きます。',
    'Sets the topic: "biiru wa umai" or "osusume wa desu ka?".':
      '主題の助詞「は」：「ビールは うまい」「おすすめは ですか？」。',
    'Highlights the subject: "nihonshu ga oishii!".':
      '主格の助詞「が」：「にほんしゅが おいしい！」。',
    'Joins two nouns: "biiru to omizu" orders both in one turn!':
      '2つの名詞をつなぐ「と」：「ビールと おみず」で同時注文！',
    'Kansai booster meaning "super/very". Always goes BEFORE umai or oishii.':
      '関西の強調語。必ず「うまい・おいしい」の前に置きます。',
    'Kansai "truly/really". Stacks before meccha, ookini, or bochi bochi!':
      '関西の「本当に」。「めっちゃ」「おおきに」「ぼちぼち」の前へ！',
    'Fukuoka Hakata-ben booster. Pair with yoka or umai!':
      '福岡・博多弁の強調語。「よか！」「うまい！」と相性抜群。',
    'Sapporo Hokkaido-ben booster. Goes BEFORE umai or oishii.':
      '札幌・北海道弁の強調語。「うまい！」「おいしい」の前に。',
    'Softens an opening ("sumimasen chotto...") or light reaction.':
      '呼びかけや感想をやわらげる便利な一言。',
    'Polite opener to catch the bartender. Always goes at the START.':
      '声をかける丁寧な入り。必ず一番最初に置きます。',
    'Polite request closer. Goes at the END after the drink and count.':
      '丁寧なお願いの締め。飲み物や数の後ろ、一番最後に置きます。',
    'Humble bar closer. Shatters bartender Guard and primes Whiplash!':
      'かしこまった締め。ガードを大きく削りフリを仕込む！',
    'Friendly thanks. Put gozaimasu AFTER it to make it full formal.':
      '親しみやすい感謝。後ろに「ございます」を足すと敬語に。',
    'Completes "arigatou gozaimasu" (thank you very much). Never comes first!':
      '「ありがとう ございます」の後半。絶対に先に置かない！',
    'Heartfelt thanks after food & drinks! Pair before oyasumi or mata ne at closing.':
      '食事とお酒のあとの温かい感謝！締めは「おやすみ」「またね」の前に。',
    'Warm "good night!" — put AFTER gochisousama, arigatou, or ookini at last call!':
      '温かい「おやすみ！」—閉店時は「ごちそうさま」「ありがとう」「おおきに」の後ろに！',
    'Polite question ending. Always goes at the END of a question.':
      '質問の結び。疑問文の一番最後に置きます。',
    'Earthy, punchy "delicious!". Stronger comedy punch than oishii.':
      '勢いのある「うまい！」。「おいしい」より笑いを取りやすい。',
    'Polite taste praise. Safe even before Guard is broken.':
      '丁寧なほめ言葉。ガードが残っていても安心。',
    'Toast closer! Pair with 2 glasses (futatsu/nihai) for a Shared Round.':
      '乾杯の締め！2杯と合わせると「一緒に乾杯」ボーナス！',
    'Warm Osaka & Kyoto "thank you!". Huge laugh once Guard is down.':
      '大阪・京都の温かい感謝。ガード0の後に放つと大受け！',
    'Classic Osaka reply to "Mokarimakka?" (How is business?).':
      '「もうかりまっか？」への大阪王道の返し「ぼちぼち」。',
    'Kansai punchline closer. Follow bochi bochi or umai with denna!':
      '関西流のオチ締め。「ぼちぼち」や「うまい」の後ろに！',
    'Kansai way to ask the price ("okaikei nanbo?" / "biiru nanbo?").':
      '値段を聞く関西弁（「おかいけい なんぼ？」）。',
    'Warm Hakata dialect "good/great!". Unlocks big laughs in Fukuoka.':
      '温かい博多弁の「いい！」。福岡で爆発的な笑い！',
    'Friendly parting closer! Follow oyasumi, gochisousama, or ookini with mata ne!':
      '親しみやすい別れの挨拶！「おやすみ」「ごちそうさま」「おおきに」の後ろに！',
  },
  ko: {
    'Kanpaha!': '칸파하!',
    'Japanese bar & izakaya comedy strategy game: build Japanese phrases in word order to make seven regional bartenders and izakaya hosts laugh':
      '일본어 어순으로 말을 만들어 7개 도시 바와 이자카야 주인을 웃기는 전략 언어 게임',
    'Toggle sound': '소리 켜기/끄기',
    'Pocket Phrasebook': '포켓 회화 수첩',
    'BAR {n}/{of}': '지점 {n}/{of}',
    'WORDS {n}/{of}': '단어 {n}/{of}',
    'KANPAHA!': '칸파하!',
    pink: '아리엘과 아리엘. 7곳의 가게. 단어 44개.<br />바와 이자카야 주인의 포커페이스를 무너뜨리자!',
    goal: '<span class="y">목표</span> 일본어 어순대로 단어를 놓아<br /><span class="g">대폭소!</span>를 터뜨리자',
    rules:
      '<span class="y">일본어 어순</span> 술/안주 + 수량 + 주세요 (<i>biiru</i> / <i>yakitori hitotsu kudasai</i>).<br /><span class="b">존댓말로 가드 붕괴</span> 가드 0 뒤 <span class="g">사투리</span>로 <span class="y">반전 배수</span>!<br /><span class="b">취기 2-3 = 황금 구간</span> 안주 -1, <span class="b">o-mizu</span> -2; 마무리는 <i>okaikei</i>/<i>oyasumi</i>.<br /><span class="y">보관 &amp; 교체</span> 문장칸에 두고 나머지만 <span class="y">SWAP</span> 가능.',
    keys: '키: 1-9, BACKSPACE, C, S, ENTER, P',
    TOURIST: '여행자',
    REGULAR: '단골',
    MASTER: '장인',
    'all glosses, gentle': '뜻 표시・순한 맛',
    'first-look glosses': '첫 등장 뜻 표시',
    'strict order, no mercy': '엄격한 어순・진검승부',
    'TAP WORDS IN JAPANESE ORDER...': '일본어 어순대로 단어를 탭하세요…',
    CLEAR: '비우기',
    'SWAP ({n})': '교체 ({n})',
    'SPEAK!': '말하기!',
    'POCKET PHRASEBOOK': '포켓 회화 수첩',
    'Discovered {n} of {of} bar words. Tap words into phrases to unlock more!':
      '{of}개 중 {n}개 발견. 문장을 만들어 더 많은 단어를 해금하세요!',
    'DRINKS & BAR': '음료・바',
    'IZAKAYA FOOD': '이자카야 안주',
    COUNTERS: '수량・잔',
    'PARTICLES & BOOSTERS': '조사・강조',
    'POLITE PHRASES': '정중한 표현',
    'SLANG & REACTIONS': '사투리・반응',
    BACK: '뒤로',
    'BAKUWARAI!!': '대폭소!!',
    'LAST CALL MISSED!': '마감 시간!',
    'LAUGH {laugh}/{goal}': '웃음 {laugh}/{goal}',
    'CLEAR BONUS +{n}': '클리어 보너스 +{n}',
    'WORDS KNOWN {n}/{of}': '알아낸 단어 {n}/{of}',
    'STREAK x{n}': '연속 성공 x{n}',
    'NEXT BAR': '다음 바로',
    'NEXT STOP': '다음 가게로',
    'TOUR COMPLETE!': '투어 완주!',
    'CUT OFF!': '영업 종료!',
    'STOPS CRACKED {n}/7  WORDS {w}/44': '웃긴 가게 {n}/7  단어 {w}/44',
    'KANSAI COMEDY LEGEND': '간사이 코미디 전설',
    'NEIGHBORHOOD REGULAR': '동네 단골손님',
    'TIPSILY FLUENT': '알딸딸한 유창함',
    'PHRASEBOOK ROOKIE': '회화 수첩 루키',
    'SILENT TOURIST': '말없는 여행자',
    NOUN: '명사',
    COUNT: '수량',
    GLUE: '연결',
    POLITE: '존댓말',
    SLANG: '사투리',
    'ORDER: [DRINK] -> [O] -> [COUNT] -> [PLEASE]': '주문: [음료] → [o] → [수량] → [주세요]',
    'ORDER: [DRINK/FOOD] -> [O] -> [COUNT] -> [PLEASE]':
      '주문: [음료/안주] → [o] → [수량] → [주세요]',
    'TASTE: [DRINK] -> [WA/GA] -> [BOOSTER] -> [UMAI!]':
      '맛 표현: [음료] → [wa/ga] → [강조] → [맛있다!]',
    'BANTER: [HONMA] -> [BOCHI BOCHI] -> [DENNA!]': '만담: [honma] → [bochi bochi] → [denna!]',
    'THANKS: [ARIGATOU] -> [GOZAIMASU] or [OOKINI!]':
      '감사: [arigatou] → [gozaimasu] 또는 [ookini!]',
    'CLOSE: [OKAIKEI/OAISO] + [PLEASE] or [GOCHISOUSAMA] + [OYASUMI]':
      '마무리: [okaikei/oaiso] + [주세요] 또는 [gochisousama] + [oyasumi]',
    'Tap words in Japanese word order first!': '먼저 일본어 어순으로 단어를 올려 주세요!',
    'NEW WORD!': '새 단어 발견!',
    '+{n} NEW WORDS!': '+{n} 새 단어 발견!',
    Osaka: '오사카',
    Shinjuku: '신주쿠',
    Tokyo: '도쿄',
    Kyoto: '교토',
    Yokohama: '요코하마',
    Fukuoka: '후쿠오카',
    Sapporo: '삿포로',
    KENTA: '켄타',
    'OYAJI GORO': '오야지 고로',
    'MAMA REIKO': '레이코 마마',
    'MASTER KENJIRO': '켄지로 마스터',
    'OKAMI HANA': '오카미 하나',
    'TAISHO DAIKI': '다이키 사장님',
    'MASTER TETSU': '테츠 마스터',
    'Dotonbori Stand': '도톤보리 스탠드',
    'Omoide Yakitori': '오모이데 야키토리',
    'Golden Gai Bar': '골든가이 바',
    'Pontocho Salon': '폰토초 살롱',
    'Noge Izakaya': '노게 이자카야',
    'Nakasu Yatai': '나카스 포장마차',
    'Susukino Lodge': '스스키노 롯지',
    'CALL & RESPONSE': '호흡 맞추기',
    'CHARCOAL & PAIRINGS': '숯불 & 페어링',
    'DRY POKER FACE': '도쿄 포커페이스',
    'STRICT FORMAL GATE': '격식 먼저',
    'FULL COURSE': '풀코스 대접',
    'MANZAI STREAK': '만담 콤보',
    'LIVE STANCE SHIFT': '매 턴 태세 전환',
    'When Kenta asks "Mokarimakka?", hit back with bochi bochi (denna)!':
      '켄타가 "모카리맛카?" 하면 bochi bochi (denna)로 받아치세요!',
    'Yakitori grill master! Pair drink + food with "to" (count food with hitotsu/futatsu), and close with oaiso or gochisousama!':
      '숯불 꼬치 장인! 술과 안주를 to로 묶고(안주는 hitotsu/futatsu) oaiso나 gochisousama로 마무리하세요!',
    'Kansai slang bounces off while Guard > 0. Break Guard politely or toast 2 glasses first!':
      '가드가 있으면 간사이 사투리가 튕깁니다. 먼저 존댓말이나 2잔 건배로 가드를 깨세요!',
    'Slang fails while Guard > 0! Break Guard with formal Japanese (o + ippai + onegaishimasu) first!':
      '가드 중엔 사투리 금지! o + ippai + onegaishimasu 같은 격식 표현으로 먼저 깨세요!',
    'Izakaya hospitality! Food cracks her Guard; praise the meal, then close with okaikei/oaiso or gochisousama + oyasumi!':
      '이자카야의 정! 안주로 가드를 허물고 맛을 칭찬한 뒤 okaikei/oaiso나 gochisousama + oyasumi로 인사하세요!',
    'Switch phrase types every turn (Order -> Taste -> Toast -> Thanks) for a Manzai streak! Loves bari & yoka.':
      '매 턴 말의 종류를 바꿔 연속 콤보를 쌓으세요! bari와 yoka를 좋아합니다.',
    'Watch his stance shift every turn (STIFF / BANTER / TEST / LAST CALL). Namara & strict counters shine!':
      '매 턴 바뀌는 태세(엄격/잡담/예법/라스트콜)를 읽으세요! namara와 잔 단위 카운터가 빛납니다.',
    'STANCE: WARM': '태세: 푸근함',
    'STANCE: GRILL': '태세: 숯불 화력',
    'STANCE: DRY': '태세: 시크함',
    'STANCE: STRICT': '태세: 엄격함',
    'STANCE: HOST': '태세: 따뜻한 환대',
    'STANCE: MANZAI': '태세: 만담',
    'STANCE: STIFF': '태세: 철벽',
    'STANCE: BANTER': '태세: 농담',
    'STANCE: TEST': '태세: 예법 시험',
    'STANCE: LAST CALL': '태세: 마지막 주문',
    'Welcome! What are you having?': '어서 오세요! 뭘로 드릴까요?',
    'Here you go! How does it taste?': '나왔습니다! 맛은 어떤가요?',
    'By the way... how is business?': '그나저나… 요즘 장사 좀 되십니까?',
    'One more round, or some water?': '한 잔 더, 아니면 물 드릴까요?',
    'Last call! Check or one last laugh!': '라스트 오더! 계산 아니면 마지막 한 방!',
    "Welcome! Grill's hot—what drink or yakitori?":
      '어서 와요! 화로 불 딱 좋네—술이랑 야키토리 뭐 드릴까?',
    "Eat while it's hot! How does it taste?": '뜨거울 때 드세요! 맛은 어때요?',
    'Drinks and skewers—best combo, right?': '술 한 잔에 꼬치구이, 최고 조합이지?',
    'Another drink, water, or more skewers?': '한 잔 더, 물, 아니면 꼬치 더 구울까?',
    'All done tonight! Ready for the bill & good night?':
      '오늘은 여기까지! 계산하고 잘 가 인사할까요?',
    'Good evening. Your order?': '안녕하세요. 주문하시겠어요?',
    'Here is your glass. How is it?': '오래 기다리셨죠. 어떠세요?',
    'Quiet night in Golden Gai...': '오늘 밤 골든가이는 조용하네요…',
    'Another round, or some water?': '한 잔 더? 아니면 물?',
    'Almost closing time here.': '슬슬 마감할 시간이에요.',
    'Welcome. What may I pour for you?': '어서 오십시오. 무엇을 따라 드릴까요?',
    'Please, savor it slowly.': '천천히 음미해 보시지요.',
    'Polite words open stiff doors...': '정중한 말이 굳은 마음을 엽니다.',
    'How about a next glass or water?': '다음 잔이나 물은 어떠신지요.',
    'Time to wrap up tonight.': '오늘 밤도 슬슬 마무리할 시간입니다.',
    'Welcome home! First drink and a snack?': '어서 와요! 첫 잔이랑 안주부터 골라 볼까요?',
    "Fresh from the kitchen! How's the flavor?": '방금 갓 나왔어요! 맛이 어떤가요?',
    'Eat hearty and share a laugh with us!': '배불리 먹고 기분 좋게 웃다 가세요!',
    'Karaage, gyoza, another drink, or water?': '가라아게? 교자? 아니면 술이나 물 더?',
    'Closing up soon! Check please or good night?': '곧 문 닫아요! 계산서나 잘 자요 인사 나눌까요?',
    'Glad you came! What are you drinking?': '잘 왔어요! 뭐 마실래요?',
    'Looks great, right? How is the taste?': '빛깔 좋죠? 맛이 어때요?',
    'Keep the comedy rhythm alternating!': '매 턴 다른 표현으로 리듬을 타 봐요!',
    'Still going strong! Water or another?': '아직 끄떡없죠! 물이나 한 잔 더?',
    'Time to pack up the stall!': '포장마차 접을 시간이에요!',
    'Snow outside. Start polite and proper.': '밖에 눈이 온다. 예의 바르게 시작하게.',
    'Hmm... now we can trade some banter.': '흠… 이제 농담도 좀 통하겠군.',
    'Test! Show chaser water or proper glass counters!':
      '예법 시험! 물이나 잔 단위 카운터를 보여 줘!',
    'All right, how does Hokkaido taste?': '자, 홋카이도의 맛은 어떤가?',
    'Closing bell. Give me your best closer.': '마감이다. 마지막 한마디를 들려주게.',
    'FOREIGNER PASS +12': '외국인 패스 +12',
    'ORDER FLIP!': '어순 뒤바뀜!',
    'MUMBLE!': '알아듣기 어려움!',
    'GUARDED!': '가드에 막힘!',
    'WRONG CITY!': '도시 불일치!',
    'STONE-FACED!': '철벽 무표정!',
    'STALE JOKE! 0': '식상한 개그! 0',
    'STALE JOKE!': '식상한 개그!',
    'TOO DRUNK!': '만취 주의!',
    'OSAKA BONANZA!': '오사카 대박!',
    'WARM SEND-OFF!': '따뜻한 배웅!',
    'IZAKAYA PAIR!': '이자카야 페어링!',
    'GOCHISOUSAMA!': '잘 먹었습니다!',
    'GOOD NIGHT!': '잘 자요!',
    'CHECK PLEASE!': '계산 부탁해요!',
    'OTSUMAMI!': '든든한 안주!',
    'WHIPLASH x2!': '반전 콤보 x2!',
    'WHIPLASH x2.0!': '반전 콤보 x2!',
    'WHIPLASH x2.4!': '반전 콤보 x2.4!',
    'YAWARAGI-MIZU!': '야와라기 물!',
    'SHARED ROUND!': '함께 건배!',
    'GUARD BROKEN!': '가드 붕괴!',
    'GUARD -1!': '가드 -1!',
    'GUARD -2!': '가드 -2!',
    'GUARD -3!': '가드 -3!',
    'HOROYOI HIT!': '알딸딸 명중!',
    'HOROYOI!': '알딸딸!',
    'NICE LINE!': '좋은 멘트!',
    'Too casual for Kyoto! Break Guard with formal Japanese first.':
      '교토에선 너무 가벼워요! 먼저 격식체로 가드를 깨세요.',
    'Wrong city! Warm Tokyo up politely before Kansai slang.':
      '여긴 도쿄! 간사이 사투리 전에 정중하게 분위기를 녹이세요.',
    "He's stone-faced! Break Guard with polite Japanese!":
      '철벽 태세입니다! 정중한 일본어로 가드를 깨세요!',
    'Break his Guard with formal Japanese or counters first!':
      '먼저 격식체나 ippai/nihai로 가드를 부수세요!',
    'Guard is too high! Use polite Japanese to crack it first.':
      '가드가 높습니다! 정중한 말로 먼저 틈을 내세요.',
    'Order a drink or snack before tasting it!':
      '맛을 평가하기 전에 먼저 술이나 안주를 주문하세요!',
    'Order a drink or snack before saying good night!':
      '작별 인사를 하기 전에 먼저 메뉴를 주문하세요!',
    'Heard that joke here already! Try fresh words.':
      '이 바에서 이미 쓴 농담이에요! 새 단어를 써 보세요.',
    'Too drunk! Order O-MIZU (water) or food to sober up!':
      '너무 취했어요! o-mizu(물)나 안주를 주문해서 깨세요!',
    'Aha! "Bochi bochi denna!" Classic Osaka comedy!':
      '바로 그거! "보치보치 덴나!" 오사카 정통 호흡!',
    'Okami Hana beams at your full-course izakaya farewell!':
      '오카미 하나가 정성 가득한 식사 마무리에 활짝 웃습니다!',
    'Perfect polite setup into punchy local slang!': '정중한 밑밥 뒤 완벽한 사투리 한 방!',
    'Cold drink and hot izakaya food—classic pairing!': '시원한 술과 따뜻한 안주의 환상 궁합!',
    'Heartfelt gratitude for the meal melts the host!':
      '진심 어린 식사 인사가 주인의 마음을 녹입니다!',
    'Chaser water! Host respects your izakaya manners.':
      '야와라기 물 주문! 이자카야 매너에 주인이 감탄합니다.',
    'Two glasses raised together—instant warmth!': '두 잔으로 건배! 순식간에 화기애애!',
    'Warm good-night send-off to wrap the evening!': '오늘 밤을 훈훈하게 닫는 잘 자요 인사!',
    'Clean closing check request—ready to wrap up!': '깔끔한 계산 요청으로 멋진 마무리!',
    'Snack time (-1 buzz)! Soaks up alcohol nicely.':
      '안주 타임(취기 -1)! 술기운을 기분 좋게 눌러 줍니다.',
    'Guard shattered! Setup primed—drop your slang punchline!':
      '가드 붕괴! 이제 사투리 펀치라인을 날리세요!',
    'Tap word tiles to build a Japanese phrase!': '단어를 탭해 일본어 문장을 만드세요!',
    'ippai / nihai are for drinks! Count food with hitotsu or futatsu!':
      'ippai / nihai는 잔을 셀 때! 음식은 hitotsu나 futatsu로 세세요!',
    'kanpai! is for drinks—toast with a glass!': 'kanpai!는 술잔을 부딪히며 외치는 건배예요!',
    'Use to (and) BETWEEN two drinks or dishes!': '두 메뉴 사이에 to(~와)를 넣으세요!',
    'to joins TWO nouns: [Item] + to + [Item]!': 'to는 두 명사를 잇습니다: [메뉴] + to + [메뉴]!',
    'Pick a drink, food, or reaction word first!': '먼저 술이나 안주, 반응 단어를 고르세요!',
    'Try [Item] + [Count] + [kudasai] or [Booster] + [umai]!':
      '[메뉴]+[수량]+[kudasai] 또는 [강조]+[umai]를 시도하세요!',
    'arigatou comes BEFORE gozaimasu!': 'arigatou가 gozaimasu보다 먼저 옵니다!',
    'Say gochisousama BEFORE oyasumi or mata ne!':
      'gochisousama를 oyasumi나 mata ne보다 먼저 말하세요!',
    'Say thanks BEFORE oyasumi or mata ne!': '고맙다는 인사를 oyasumi나 mata ne보다 먼저 놓으세요!',
    'Say oyasumi BEFORE mata ne!': 'oyasumi를 mata ne보다 먼저 말하세요!',
    'bochi bochi comes BEFORE denna!': 'bochi bochi가 denna보다 먼저 옵니다!',
    'Put kudasai / onegaishimasu at the END!': 'kudasai / onegaishimasu는 맨 뒤에!',
    'desu ka? goes at the END of a question!': 'desu ka?는 질문의 맨 뒤에!',
    'sumimasen goes at the START!': 'sumimasen은 맨 앞에!',
    'Particle o / wa / ga goes RIGHT AFTER the noun!': '조사 o / wa / ga는 명사 바로 뒤에!',
    'Put boosters (meccha, honma, bari, namara) BEFORE the taste word!':
      '강조(meccha, honma, bari, namara)는 맛 표현 앞에!',
    'Put honma BEFORE meccha, bari, or namara!': 'honma를 meccha, bari, namara 앞에 놓으세요!',
    'to goes BETWEEN two drinks or dishes!': 'to는 두 음료나 안주 사이에 놓으세요!',
    'Count words go AFTER the drink or food!': '수량 단어는 음료나 음식 뒤에 놓으세요!',
    'Try Japanese word order: [Thing] + [Count] + [Please]!':
      '일본어 어순: [무엇] + [수량] + [주세요]!',
    'Order O-MIZU (water): polite and refreshing!': '물(o-mizu) 주문! 깔끔하고 정중합니다!',
    'Polite izakaya food order! Food cools buzz (-1).':
      '정중한 이자카야 안주 주문! 취기를 -1 낮춰 줍니다.',
    'Clean izakaya order! Food cools buzz (-1) and warms hosts.':
      '깔끔한 안주 주문! 취기도 -1 식히고 주인도 반겨요.',
    'Blunt food order—understood, though kudasai lands better!':
      '짧게 주문해도 통했지만 kudasai를 붙이면 훨씬 좋아요!',
    'Izakaya pairing! Drink + food joined cleanly with to!':
      '이자카야 콤보! 술 + 안주를 to로 멋지게 연결했어요!',
    'Combo order! Two items linked cleanly with to.': '콤보 주문! to로 두 가지를 멋지게 연결!',
    'Encore! Calling mou ippai like a neighborhood regular.': '단골의 "한 잔 더"! 자연스러워요!',
    'Asking for the check in clean bar Japanese!': '깔끔한 계산 요청!',
    'Natural question order: question mark at the end!': '자연스러운 의문문 어순!',
    'Full formal gratitude! Arigatou BEFORE gozaimasu.': '완벽한 "아리가토 고자이마스"!',
    'Warm local gratitude!': '따뜻한 사투리 감사!',
    'Friendly thanks!': '친근한 감사 인사!',
    'Classy send-off! Meal thanks before good night.':
      '품격 있는 인사! 잘 먹었다는 감사 뒤 잘 자요!',
    'Heartfelt gochisousama—true Japanese dining gratitude!':
      '진심 어린 gochisousama—진짜 일본 식사 예절이에요!',
    'Warm Japanese farewell! Thanks or good night before parting.':
      '훈훈한 마무리! 감사·잘 자요 인사 뒤 작별 인사!',
    'Friendly good night! Shines brightest at last call.':
      '다정한 밤 인사! 마감 시간에 특히 빛납니다.',
    'Punchy reaction! Booster right before the taste word.': '강렬한 맛 표현!',
    'Clean taste reaction!': '깔끔한 맛 칭찬!',
    'Classic Kansai banter rhythm!': '정통 간사이 리듬!',
    'Shared round toast! Two glasses + kanpai!': '두 잔 건배! 완벽한 한 잔!',
    'Raise a glass: kanpai!': '잔을 들어 건배!',
    'Textbook bar Japanese! Object marker & formal closer.': '교과서급 주문! 조사와 공손한 마무리!',
    'Clean Japanese order: drink first, polite closer last!':
      '정확한 어순: 음료 먼저, 주세요는 마지막!',
    'Broken survival Japanese—understood, though a bit blunt!': '서툰 일본어지만 통했어요!',
    beer: '맥주',
    cocktail: '칵테일',
    water: '물',
    highball: '하이볼',
    sake: '사케',
    'chuhai fizz': '츄하이',
    'grilled skewers': '닭꼬치 구이',
    'salted soybeans': '삶은 풋콩',
    'pan-fried dumplings': '군만두 교자',
    'fried chicken': '닭튀김 가라아게',
    recommendation: '추천 메뉴',
    'the check': '계산서',
    'the bill (izakaya)': '계산 (이자카야)',
    'one (thing)': '하나',
    'two (things)': '둘',
    'one glass': '한 잔',
    'two glasses': '두 잔',
    'one more glass': '한 잔 더',
    '(object mark)': '목적격 조사',
    '(topic mark)': '주제 조사',
    '(subject mark)': '주격 조사',
    and: '~와/과',
    'super! (Kansai)': '엄청! (간사이)',
    'really! (Kansai)': '진짜! (간사이)',
    'super! (Hakata)': '완전! (하카타)',
    'mega! (Hokkaido)': '초대박! (홋카이도)',
    'a bit / excuse me': '잠깐/조금',
    'excuse me': '실례합니다',
    please: '주세요',
    'please (formal)': '부탁드립니다',
    'thank you': '고마워요',
    'very much': '대단히',
    'thanks for the meal': '잘 먹었습니다',
    'good night': '안녕히 주무세요',
    'is it?': '~인가요?',
    'tasty!': '맛있다!',
    delicious: '맛있어요',
    'cheers!': '건배!',
    'thanks! (Kansai)': '고마워! (간사이)',
    'so-so / getting by': '그럭저럭',
    'it sure is! (Kansai)': '그렇구먼! (간사이)',
    'how much? (Kansai)': '얼마예요? (간사이)',
    'awesome! (Hakata)': '최고! (하카타)',
    'see you again!': '또 만나요!',
    'A cold draft beer. Goes before count words and kudasai.':
      '시원한 생맥주. 수량 단어나 kudasai 앞에 놓습니다.',
    'Strong mixed drink (+2 buzz). Raises buzz fast toward Horoyoi!':
      '도수 있는 칵테일(취기 +2). 알딸딸 구간에 빠르게 도달!',
    'Yawaragi-mizu: chaser water cools buzz (-2) and earns bartender respect.':
      '야와라기 물: 취기를 -2 낮추고 바텐더의 존중을 얻습니다.',
    'Whisky and crisp soda (+1 buzz). Tokyo izakaya classic.':
      '위스키 소다 하이볼(취기 +1). 도쿄 이자카야 기본 메뉴.',
    'Brewed rice wine (+2 buzz). Pairs naturally with formal Japanese.':
      '일본 청주 사케(취기 +2). 격식 있는 일본어와 잘 어울립니다.',
    'Shochu soda (+1 buzz). Crisp, casual, and lively.':
      '소주 탄산 츄하이(취기 +1). 경쾌하고 편한 한 잔.',
    'Charcoal-grilled chicken skewers (-1 buzz). Count with hitotsu/futatsu, not ippai!':
      '숯불 닭꼬치 구이(취기 -1). ippai가 아니라 hitotsu/futatsu로 세어요!',
    'Classic izakaya starter snack (-1 buzz). Helps keep buzz in the sweet spot!':
      '대표 기본 안주 에다마메(취기 -1). 알딸딸 구간 유지에 좋아요!',
    'Crispy pan-fried dumplings (-1 buzz). Classic pairing with biiru using to!':
      '바삭한 군만두(취기 -1). biiru와 to로 함께 주문하면 최고!',
    'Crispy Japanese fried chicken (-1 buzz). Legendary combo with haibooru!':
      '바삭한 일본식 닭튀김(취기 -1). haibooru와 환상의 궁합!',
    'Ask "osusume wa desu ka?" to ask what the bartender recommends.':
      '"osusume wa desu ka?"로 바텐더의 추천 메뉴를 물어보세요.',
    'Used at last call: "okaikei onegaishimasu" or Osaka "okaikei nanbo?".':
      '마감 시 "okaikei onegaishimasu" 또는 오사카식 "nanbo?".',
    'Classic Tokyo izakaya & counter word for the check! Pair with onegaishimasu or kudasai.':
      '도쿄 이자카야와 카운터의 전통 계산 표현! onegaishimasu나 kudasai와 함께 쓰세요.',
    'General counter for 1 item. Goes after the drink.':
      '1개를 세는 일반 표현. 메뉴 뒤에 놓습니다.',
    'General counter for 2 items. Double glasses, double buzz!':
      '2개를 세는 일반 표현. 두 배 수량이면 취기도 두 배!',
    'Proper cup/glass counter for 1 drink. Impresses strict bartenders!':
      '음료 1잔의 정확한 단위. 엄격한 바텐더를 감탄시킵니다!',
    'Proper glass counter for 2 drinks. Pair with kanpai for a shared round!':
      '음료 2잔의 단위. kanpai와 함께 쓰면 함께 건배!',
    'Same-again encore order! Can stand on its own or follow a drink.':
      '한 잔 더! 단독으로도, 음료 뒤에도 쓸 수 있습니다.',
    'Marks what you are ordering. Always goes right AFTER the drink noun.':
      '주문 대상을 가리키는 조사. 항상 메뉴 명사 바로 뒤에 옵니다.',
    'Sets the topic: "biiru wa umai" or "osusume wa desu ka?".':
      '화제를 잡는 조사: "biiru wa umai" 또는 "osusume wa desu ka?".',
    'Highlights the subject: "nihonshu ga oishii!".':
      '주어를 강조하는 조사: "nihonshu ga oishii!".',
    'Joins two nouns: "biiru to omizu" orders both in one turn!':
      '두 명사를 잇는 접속사: "biiru to omizu"로 한 번에 주문!',
    'Kansai booster meaning "super/very". Always goes BEFORE umai or oishii.':
      '간사이 사투리 강조어. 항상 umai나 oishii 앞에 놓습니다.',
    'Kansai "truly/really". Stacks before meccha, ookini, or bochi bochi!':
      '간사이의 "진짜로". meccha, ookini, bochi bochi 앞에 겹쳐 씁니다!',
    'Fukuoka Hakata-ben booster. Pair with yoka or umai!':
      '후쿠오카 하카타 사투리 강조어. yoka나 umai와 찰떡궁합!',
    'Sapporo Hokkaido-ben booster. Goes BEFORE umai or oishii.':
      '삿포로 홋카이도 사투리 강조어. umai나 oishii 앞에 놓습니다.',
    'Softens an opening ("sumimasen chotto...") or light reaction.':
      '호출이나 반응을 부드럽게 해 주는 말.',
    'Polite opener to catch the bartender. Always goes at the START.':
      '바텐더를 부르는 정중한 시작 말. 항상 맨 앞에 둡니다.',
    'Polite request closer. Goes at the END after the drink and count.':
      '정중한 요청 마무리. 메뉴와 수량 뒤, 맨 끝에 둡니다.',
    'Humble bar closer. Shatters bartender Guard and primes Whiplash!':
      '공손한 마무리. 가드를 크게 깎고 반전 콤보를 준비합니다!',
    'Friendly thanks. Put gozaimasu AFTER it to make it full formal.':
      '친근한 감사 인사. 뒤에 gozaimasu를 붙이면 정식 존댓말!',
    'Completes "arigatou gozaimasu" (thank you very much). Never comes first!':
      '"arigatou gozaimasu"를 완성하는 뒷말. 절대 먼저 나오지 않아요!',
    'Heartfelt thanks after food & drinks! Pair before oyasumi or mata ne at closing.':
      '식사와 술 뒤 따뜻한 감사 인사! 마무리할 때 oyasumi나 mata ne 앞에 두세요.',
    'Warm "good night!" — put AFTER gochisousama, arigatou, or ookini at last call!':
      '다정한 "안녕히 주무세요!" — 마감 때 gochisousama, arigatou, ookini 뒤에 두세요!',
    'Polite question ending. Always goes at the END of a question.':
      '정중한 질문 어미. 항상 질문의 맨 뒤에 놓습니다.',
    'Earthy, punchy "delicious!". Stronger comedy punch than oishii.':
      '시원하고 강렬한 "맛있다!". oishii보다 웃음 펀치가 큽니다.',
    'Polite taste praise. Safe even before Guard is broken.':
      '정중한 맛 칭찬. 가드가 남아 있어도 안전합니다.',
    'Toast closer! Pair with 2 glasses (futatsu/nihai) for a Shared Round.':
      '건배 마무리! 2잔과 함께 쓰면 함께 건배 보너스!',
    'Warm Osaka & Kyoto "thank you!". Huge laugh once Guard is down.':
      '따뜻한 간사이 감사 인사. 가드가 깨진 뒤 크게 먹힙니다!',
    'Classic Osaka reply to "Mokarimakka?" (How is business?).':
      '"모카리맛카?"에 대한 오사카 정통 대답 "보치보치".',
    'Kansai punchline closer. Follow bochi bochi or umai with denna!':
      '간사이식 끝맺음. bochi bochi나 umai 뒤에 붙이세요!',
    'Kansai way to ask the price ("okaikei nanbo?" / "biiru nanbo?").':
      '값을 묻는 간사이 표현("okaikei nanbo?" / "biiru nanbo?").',
    'Warm Hakata dialect "good/great!". Unlocks big laughs in Fukuoka.':
      '정겨운 하카타 사투리 "좋다!". 후쿠오카에서 큰 웃음을 줍니다.',
    'Friendly parting closer! Follow oyasumi, gochisousama, or ookini with mata ne!':
      '정겨운 작별 인사! oyasumi, gochisousama, ookini 뒤에 이어 말하세요!',
  },
  he: {
    'Kanpaha!': 'קנפאהה!',
    'Japanese bar & izakaya comedy strategy game: build Japanese phrases in word order to make seven regional bartenders and izakaya hosts laugh':
      'משחק אסטרטגיה ביפנית: סדרו מילים לפי סדר המשפט היפני כדי להצחיק שבעה מארחי ברים ואיזאקאיה',
    'Toggle sound': 'הפעלה/השתקה של צליל',
    'Pocket Phrasebook': 'שיחון כיס',
    'BAR {n}/{of}': 'מקום {n}/{of}',
    'WORDS {n}/{of}': 'מילים {n}/{of}',
    'KANPAHA!': 'קנפאהה!',
    pink: 'אריאל ואריאל. 7 מקומות. 44 מילים.<br />שברו את ארשת הפוקר של כל מארח בבר ובאיזאקאיה!',
    goal: '<span class="y">מטרה</span> סדרו מילים בסדר יפני<br />וגרמו ל<span class="g">פרץ צחוק!</span>',
    rules:
      '<span class="y">סדר יפני</span> משקה/אוכל + כמות + בבקשה (<i>biiru</i> / <i>yakitori hitotsu kudasai</i>).<br /><span class="b">נימוס שובר הגנה</span> <span class="g">סלנג</span> מפעיל <span class="y">מכפיל פאנץ׳</span> כשהמגן ב-0.<br /><span class="b">ראש טוב 2-3 = מושלם</span> אוכל -1, <span class="b">o-mizu</span> -2; סגרו עם <i>okaikei</i>/<i>oyasumi</i>.<br /><span class="y">שמירה והחלפה</span> הניחו מילים בשורה והחליפו את השאר עם <span class="y">SWAP</span>.',
    keys: 'מקשים: 1-9, BACKSPACE, C, S, ENTER, P',
    TOURIST: 'תיירים',
    REGULAR: 'קבועים',
    MASTER: 'מאסטר',
    'all glosses, gentle': 'פירושים מלאים, רגוע',
    'first-look glosses': 'תרגום בהופעה ראשונה',
    'strict order, no mercy': 'דקדוק קפדני, ללא רחמים',
    'TAP WORDS IN JAPANESE ORDER...': 'הקישו מילים בסדר יפני...',
    CLEAR: 'ניקוי',
    'SWAP ({n})': 'החלף ({n})',
    'SPEAK!': 'דברו!',
    'POCKET PHRASEBOOK': 'שיחון כיס',
    'Discovered {n} of {of} bar words. Tap words into phrases to unlock more!':
      'גיליתם {n} מתוך {of} מילים. הרכיבו משפטים כדי לפתוח עוד!',
    'DRINKS & BAR': 'משקאות ובר',
    'IZAKAYA FOOD': 'אוכל איזאקאיה',
    COUNTERS: 'כמויות וכוסות',
    'PARTICLES & BOOSTERS': 'מיליות וחיזוקים',
    'POLITE PHRASES': 'ביטויי נימוס',
    'SLANG & REACTIONS': 'סלנג ותגובות',
    BACK: 'חזרה',
    'BAKUWARAI!!': 'פרץ צחוק!!',
    'LAST CALL MISSED!': 'המקום נסגר!',
    'LAUGH {laugh}/{goal}': 'צחוק {laugh}/{goal}',
    'CLEAR BONUS +{n}': 'בונוס סיום +{n}',
    'WORDS KNOWN {n}/{of}': 'מילים שנפתחו {n}/{of}',
    'STREAK x{n}': 'רצף x{n}',
    'NEXT BAR': 'לבר הבא',
    'NEXT STOP': 'לתחנה הבאה',
    'TOUR COMPLETE!': 'הסיור הושלם!',
    'CUT OFF!': 'נחתכתם!',
    'STOPS CRACKED {n}/7  WORDS {w}/44': 'מקומות שצחקו {n}/7  מילים {w}/44',
    'KANSAI COMEDY LEGEND': 'אגדת קומדיה של קנסאי',
    'NEIGHBORHOOD REGULAR': 'קבוע שכונתי',
    'TIPSILY FLUENT': 'שוטפים בראש טוב',
    'PHRASEBOOK ROOKIE': 'טירוני שיחון',
    'SILENT TOURIST': 'תייר שקט',
    NOUN: 'שם',
    COUNT: 'כמות',
    GLUE: 'קישור',
    POLITE: 'נימוס',
    SLANG: 'סלנג',
    'ORDER: [DRINK] -> [O] -> [COUNT] -> [PLEASE]': 'הזמנה: [משקה] -> [o] -> [כמות] -> [בבקשה]',
    'ORDER: [DRINK/FOOD] -> [O] -> [COUNT] -> [PLEASE]':
      'הזמנה: [משקה/אוכל] -> [o] -> [כמות] -> [בבקשה]',
    'TASTE: [DRINK] -> [WA/GA] -> [BOOSTER] -> [UMAI!]':
      'טעם: [משקה] -> [wa/ga] -> [חיזוק] -> [טעים!]',
    'BANTER: [HONMA] -> [BOCHI BOCHI] -> [DENNA!]': 'צחוקים: [honma] -> [bochi bochi] -> [denna!]',
    'THANKS: [ARIGATOU] -> [GOZAIMASU] or [OOKINI!]':
      'תודה: [arigatou] -> [gozaimasu] או [ookini!]',
    'CLOSE: [OKAIKEI/OAISO] + [PLEASE] or [GOCHISOUSAMA] + [OYASUMI]':
      'סגירה: [okaikei/oaiso] + [בבקשה] או [gochisousama] + [oyasumi]',
    'Tap words in Japanese word order first!': 'הקישו מילים בסדר יפני תחילה!',
    'NEW WORD!': 'מילה חדשה!',
    '+{n} NEW WORDS!': '+{n} מילים חדשות!',
    Osaka: 'אוסקה',
    Shinjuku: 'שינג׳וקו',
    Tokyo: 'טוקיו',
    Kyoto: 'קיוטו',
    Yokohama: 'יוקוהמה',
    Fukuoka: 'פוקואוקה',
    Sapporo: 'סאפורו',
    KENTA: 'קנטה',
    'OYAJI GORO': 'אויאג׳י גורו',
    'MAMA REIKO': 'מאמא רייקו',
    'MASTER KENJIRO': 'מאסטר קנג׳ירו',
    'OKAMI HANA': 'אוקאמי האנה',
    'TAISHO DAIKI': 'טאישו דאיקי',
    'MASTER TETSU': 'מאסטר טטסו',
    'Dotonbori Stand': 'דוטונבורי סטאנד',
    'Omoide Yakitori': 'אומואידה יאקיטורי',
    'Golden Gai Bar': 'בר גולדן גאי',
    'Pontocho Salon': 'פונטוצ׳ו סלון',
    'Noge Izakaya': 'איזאקאיה נוגה',
    'Nakasu Yatai': 'יאטאי נאקאסו',
    'Susukino Lodge': 'לודג׳ סוסוקינו',
    'CALL & RESPONSE': 'שאלה ותשובה',
    'CHARCOAL & PAIRINGS': 'גחלים ושילובים',
    'DRY POKER FACE': 'פרצוף פוקר יבש',
    'STRICT FORMAL GATE': 'שער הנימוס',
    'FULL COURSE': 'ארוחה מלאה',
    'MANZAI STREAK': 'רצף מנגזאי',
    'LIVE STANCE SHIFT': 'שינוי גישה בכל תור',
    'When Kenta asks "Mokarimakka?", hit back with bochi bochi (denna)!':
      'כשקנטה שואל "Mokarimakka?", ענו עם bochi bochi (denna)!',
    'Yakitori grill master! Pair drink + food with "to" (count food with hitotsu/futatsu), and close with oaiso or gochisousama!':
      'מאסטר גריל! שלבו משקה ואוכל עם to (ספרו אוכל עם hitotsu/futatsu) וסגרו עם oaiso או gochisousama!',
    'Kansai slang bounces off while Guard > 0. Break Guard politely or toast 2 glasses first!':
      'סלנג קנסאי נחסם כשהמגן מעל 0. שברו בנימוס או הרימו כוסית של 2 כוסות!',
    'Slang fails while Guard > 0! Break Guard with formal Japanese (o + ippai + onegaishimasu) first!':
      'סלנג נכשל כשהמגן מעל 0! שברו אותו קודם עם יפנית רשמית (o + ippai + onegaishimasu)!',
    'Izakaya hospitality! Food cracks her Guard; praise the meal, then close with okaikei/oaiso or gochisousama + oyasumi!':
      'אירוח איזאקאיה! אוכל סודק את המגן; החמיאו לאוכל וסגרו עם okaikei/oaiso או gochisousama + oyasumi!',
    'Switch phrase types every turn (Order -> Taste -> Toast -> Thanks) for a Manzai streak! Loves bari & yoka.':
      'החליפו סוג משפט בכל תור כדי לצבור רצף! אוהב במיוחד bari ו-yoka.',
    'Watch his stance shift every turn (STIFF / BANTER / TEST / LAST CALL). Namara & strict counters shine!':
      'עקבו אחרי המצב המשתנה בכל תור (נוקשה / צחוקים / מבחן / סגירה). namara וספירת כוסות בולטים!',
    'STANCE: WARM': 'מצב: חמים',
    'STANCE: GRILL': 'מצב: גריל לוהט',
    'STANCE: DRY': 'מצב: יבש',
    'STANCE: STRICT': 'מצב: קפדן',
    'STANCE: HOST': 'מצב: אירוח חם',
    'STANCE: MANZAI': 'מצב: קצב מנגזאי',
    'STANCE: STIFF': 'מצב: קפוא',
    'STANCE: BANTER': 'מצב: צחוקים',
    'STANCE: TEST': 'מצב: מבחן',
    'STANCE: LAST CALL': 'מצב: סיבוב אחרון',
    'Welcome! What are you having?': 'ברוכים הבאים! מה תשתו?',
    'Here you go! How does it taste?': 'בבקשה! איך הטעם?',
    'By the way... how is business?': 'אגב... איך הולכים העסקים?',
    'One more round, or some water?': 'עוד כוס, או קצת מים?',
    'Last call! Check or one last laugh!': 'קריאה אחרונה! חשבון או בדיחה אחרונה!',
    "Welcome! Grill's hot—what drink or yakitori?":
      'ברוכים הבאים! הגריל לוהט—איזה משקה או יאקיטורי?',
    "Eat while it's hot! How does it taste?": 'אכלו כשזה חם! איך הטעם?',
    'Drinks and skewers—best combo, right?': 'שתייה ושיפודים—השילוב הכי טוב, נכון?',
    'Another drink, water, or more skewers?': 'עוד משקה, מים, או עוד שיפודים?',
    'All done tonight! Ready for the bill & good night?': 'מסיימים להערב! מוכנים לחשבון ולילה טוב?',
    'Good evening. Your order?': 'ערב טוב. ההזמנה שלכם?',
    'Here is your glass. How is it?': 'הכוס שלכם. איך זה?',
    'Quiet night in Golden Gai...': 'לילה שקט בגולדן גאי...',
    'Another round, or some water?': 'עוד סיבוב, או מים?',
    'Almost closing time here.': 'כמעט שעת סגירה כאן.',
    'Welcome. What may I pour for you?': 'ברוכים הבאים. מה אמזוג לכם?',
    'Please, savor it slowly.': 'בבקשה, התענגו לאט.',
    'Polite words open stiff doors...': 'מילים מנומסות פותחות דלתות סגורות...',
    'How about a next glass or water?': 'מה דעתכם על הכוס הבאה או מים?',
    'Time to wrap up tonight.': 'הגיע הזמן לסיים את הערב.',
    'Welcome home! First drink and a snack?': 'ברוכים השבים! משקה ראשון ונשנוש?',
    "Fresh from the kitchen! How's the flavor?": 'ישר מהמטבח! איך הטעם?',
    'Eat hearty and share a laugh with us!': 'אכלו לשובע ותצחקו איתנו!',
    'Karaage, gyoza, another drink, or water?': 'קאראגה, גיוזה, עוד משקה או מים?',
    'Closing up soon! Check please or good night?': 'סוגרים בקרוב! חשבון או ברכת לילה טוב?',
    'Glad you came! What are you drinking?': 'שמח שבאתם! מה שותים?',
    'Looks great, right? How is the taste?': 'נראה נהדר, נכון? איך הטעם?',
    'Keep the comedy rhythm alternating!': 'שמרו על קצב משתנה מתור לתור!',
    'Still going strong! Water or another?': 'ממשיכים חזק! מים או עוד אחד?',
    'Time to pack up the stall!': 'זמן לקפל את הדוכן!',
    'Snow outside. Start polite and proper.': 'שלג בחוץ. התחילו בנימוס ובכבוד.',
    'Hmm... now we can trade some banter.': 'הממ... עכשיו אפשר להחליף בדיחות.',
    'Test! Show chaser water or proper glass counters!':
      'מבחן! הראו מים לליווי או ספירת כוסות נכונה!',
    'All right, how does Hokkaido taste?': 'קדימה, איך הטעם של הוקאידו?',
    'Closing bell. Give me your best closer.': 'צלצול סגירה. תנו את משפט הסיום הכי טוב!',
    'FOREIGNER PASS +12': 'הנחת תיירים +12',
    'ORDER FLIP!': 'הסדר הפוך!',
    'MUMBLE!': 'גמגום!',
    'GUARDED!': 'נחסם במגן!',
    'WRONG CITY!': 'עיר לא נכונה!',
    'STONE-FACED!': 'פנים קפואות!',
    'STALE JOKE! 0': 'בדיחה שחוקה! 0',
    'STALE JOKE!': 'בדיחה שחוקה!',
    'TOO DRUNK!': 'שיכור מדי!',
    'OSAKA BONANZA!': 'בוננזת אוסקה!',
    'WARM SEND-OFF!': 'פרידה חמימה!',
    'IZAKAYA PAIR!': 'שילוב איזאקאיה!',
    'GOCHISOUSAMA!': 'תודה על הארוחה!',
    'GOOD NIGHT!': 'לילה טוב!',
    'CHECK PLEASE!': 'חשבון בבקשה!',
    'OTSUMAMI!': 'נשנוש מאזן!',
    'WHIPLASH x2!': 'פאנץ׳ מפתיע x2!',
    'WHIPLASH x2.0!': 'פאנץ׳ מפתיע x2!',
    'WHIPLASH x2.4!': 'פאנץ׳ מפתיע x2.4!',
    'YAWARAGI-MIZU!': 'מים מרגיעים!',
    'SHARED ROUND!': 'סיבוב משותף!',
    'GUARD BROKEN!': 'המגן נשבר!',
    'GUARD -1!': 'מגן -1!',
    'GUARD -2!': 'מגן -2!',
    'GUARD -3!': 'מגן -3!',
    'HOROYOI HIT!': 'מכת ראש טוב!',
    'HOROYOI!': 'ראש טוב!',
    'NICE LINE!': 'משפט יפה!',
    'Too casual for Kyoto! Break Guard with formal Japanese first.':
      'לא פורמלי מדי לקיוטו! שברו מגן עם יפנית רשמית קודם.',
    'Wrong city! Warm Tokyo up politely before Kansai slang.':
      'עיר לא נכונה! חממו את טוקיו בנימוס לפני סלנג קנסאי.',
    "He's stone-faced! Break Guard with polite Japanese!":
      'פנים קפואות! שברו את המגן עם יפנית מנומסת!',
    'Break his Guard with formal Japanese or counters first!':
      'שברו את המגן עם יפנית רשמית או ספירת כוסות קודם!',
    'Guard is too high! Use polite Japanese to crack it first.':
      'המגן גבוה מדי! השתמשו בנימוס כדי לסדוק אותו קודם.',
    'Order a drink or snack before tasting it!': 'הזמינו משקה או אוכל לפני שמגיבים על הטעם!',
    'Order a drink or snack before saying good night!': 'הזמינו משקה או מנה לפני שאומרים לילה טוב!',
    'Heard that joke here already! Try fresh words.':
      'כבר שמענו את הבדיחה הזו כאן! נסו מילים חדשות.',
    'Too drunk! Order O-MIZU (water) or food to sober up!':
      'שיכורים מדי! הזמינו o-mizu (מים) או אוכל כדי להתפכח!',
    'Aha! "Bochi bochi denna!" Classic Osaka comedy!':
      'אהא! "Bochi bochi denna!" קומדיה קלאסית של אוסקה!',
    'Okami Hana beams at your full-course izakaya farewell!':
      'אוקאמי האנה קורנת מהסיום החם לארוחת האיזאקאיה!',
    'Perfect polite setup into punchy local slang!': 'הכנה מנומסת מושלמת ישר לתוך סלנג מקומי חד!',
    'Cold drink and hot izakaya food—classic pairing!': 'משקה צונן ואוכל חם מהגריל—השילוב הקלאסי!',
    'Heartfelt gratitude for the meal melts the host!': 'תודה מעומק הלב על הארוחה ממיסה את המארח!',
    'Chaser water! Host respects your izakaya manners.':
      'מים לליווי! המארח מעריך את נימוסי האיזאקאיה שלכם.',
    'Two glasses raised together—instant warmth!': 'שתי כוסות מורמות יחד—חמימות מיידית!',
    'Warm good-night send-off to wrap the evening!': 'ברכת לילה טוב חמימה לסיום הערב!',
    'Clean closing check request—ready to wrap up!': 'בקשת חשבון חלקה לסיום—מוכנים לסגור!',
    'Snack time (-1 buzz)! Soaks up alcohol nicely.': 'נשנוש מצוין (-1 ראש טוב)! מאזן את האלכוהול.',
    'Guard shattered! Setup primed—drop your slang punchline!':
      'המגן נשבר! הכל מוכן—זרקו את שורת המחץ בסלנג!',
    'Tap word tiles to build a Japanese phrase!': 'הקישו על מילים כדי לבנות משפט ביפנית!',
    'ippai / nihai are for drinks! Count food with hitotsu or futatsu!':
      'ippai / nihai מיועדים לשתייה! ספרו אוכל עם hitotsu או futatsu!',
    'kanpai! is for drinks—toast with a glass!': 'kanpai! מיועד למשקאות—הרימו כוסית!',
    'Use to (and) BETWEEN two drinks or dishes!': 'שימו to (ו-) בין שני משקאות או מנות!',
    'to joins TWO nouns: [Item] + to + [Item]!': 'to מחבר שני שמות: [פריט] + to + [פריט]!',
    'Pick a drink, food, or reaction word first!': 'בחרו קודם משקה, מנה או מילת תגובה!',
    'Try [Item] + [Count] + [kudasai] or [Booster] + [umai]!':
      'נסו [פריט] + [כמות] + [kudasai] או [חיזוק] + [umai]!',
    'arigatou comes BEFORE gozaimasu!': 'arigatou בא לפני gozaimasu!',
    'Say gochisousama BEFORE oyasumi or mata ne!': 'אמרו gochisousama לפני oyasumi או mata ne!',
    'Say thanks BEFORE oyasumi or mata ne!': 'אמרו תודה לפני oyasumi או mata ne!',
    'Say oyasumi BEFORE mata ne!': 'אמרו oyasumi לפני mata ne!',
    'bochi bochi comes BEFORE denna!': 'bochi bochi בא לפני denna!',
    'Put kudasai / onegaishimasu at the END!': 'שימו kudasai / onegaishimasu בסוף!',
    'desu ka? goes at the END of a question!': 'desu ka? בא בסוף שאלה!',
    'sumimasen goes at the START!': 'sumimasen בא בהתחלה!',
    'Particle o / wa / ga goes RIGHT AFTER the noun!': 'המילית o / wa / ga באה מיד אחרי השם!',
    'Put boosters (meccha, honma, bari, namara) BEFORE the taste word!':
      'שימו חיזוק (meccha, honma, bari, namara) לפני מילת הטעם!',
    'Put honma BEFORE meccha, bari, or namara!': 'שימו honma לפני meccha, bari או namara!',
    'to goes BETWEEN two drinks or dishes!': 'to בא בין שני משקאות או מנות!',
    'Count words go AFTER the drink or food!': 'מילות ספירה באות אחרי המשקה או האוכל!',
    'Try Japanese word order: [Thing] + [Count] + [Please]!': 'סדר יפני: [דבר] + [כמות] + [בבקשה]!',
    'Order O-MIZU (water): polite and refreshing!': 'הזמנת מים (o-mizu): מנומס ומרענן!',
    'Polite izakaya food order! Food cools buzz (-1).':
      'הזמנת אוכל רשמית! האוכל מאזן ראש טוב (-1).',
    'Clean izakaya order! Food cools buzz (-1) and warms hosts.':
      'הזמנת אוכל נקייה! מאזנת ראש טוב (-1) ומחממת את המארחים.',
    'Blunt food order—understood, though kudasai lands better!':
      'הזמנת אוכל ישירה—מובן, אם כי kudasai נשמע טוב יותר!',
    'Izakaya pairing! Drink + food joined cleanly with to!':
      'שילוב איזאקאיה! משקה + אוכל מחוברים עם to!',
    'Combo order! Two items linked cleanly with to.': 'הזמנה משולבת! שני פריטים עם to.',
    'Encore! Calling mou ippai like a neighborhood regular.': 'עוד סיבוב! ממש כמו לקוחות קבועים.',
    'Asking for the check in clean bar Japanese!': 'בקשת חשבון ביפנית נקייה!',
    'Natural question order: question mark at the end!': 'סדר שאלה טבעי!',
    'Full formal gratitude! Arigatou BEFORE gozaimasu.':
      'תודה רשמית מלאה! arigatou לפני gozaimasu.',
    'Warm local gratitude!': 'תודה מקומית חמימה!',
    'Friendly thanks!': 'תודה ידידותית!',
    'Classy send-off! Meal thanks before good night.':
      'פרידה אלגנטית! תודה על הארוחה לפני לילה טוב.',
    'Heartfelt gochisousama—true Japanese dining gratitude!':
      'gochisousama מהלב—הכרת תודה יפנית אמיתית על הארוחה!',
    'Warm Japanese farewell! Thanks or good night before parting.':
      'פרידה יפנית חמה! תודה או לילה טוב לפני שיוצאים.',
    'Friendly good night! Shines brightest at last call.':
      'ברכת לילה טוב חברית! זוהרת במיוחד בסגירה.',
    'Punchy reaction! Booster right before the taste word.': 'תגובה חדה! חיזוק לפני מילת הטעם.',
    'Clean taste reaction!': 'תגובת טעם נקייה!',
    'Classic Kansai banter rhythm!': 'קצב שיחה קלאסי של קנסאי!',
    'Shared round toast! Two glasses + kanpai!': 'הרמת כוסית משותפת! 2 כוסות + kanpai!',
    'Raise a glass: kanpai!': 'להרים כוסית: קנפאי!',
    'Textbook bar Japanese! Object marker & formal closer.':
      'יפנית לפי הספר! מילית מושא וסיום רשמי.',
    'Clean Japanese order: drink first, polite closer last!':
      'סדר יפני נקי: משקה בהתחלה, בבקשה בסוף!',
    'Broken survival Japanese—understood, though a bit blunt!': 'יפנית שבורה—מובן, אם כי ישיר קצת!',
    beer: 'בירה',
    cocktail: 'קוקטייל',
    water: 'מים',
    highball: 'הייבול',
    sake: 'סאקה',
    'chuhai fizz': 'צ׳והאי תוסס',
    'grilled skewers': 'שיפודים בגריל',
    'salted soybeans': 'אדממה',
    'pan-fried dumplings': 'גיוזה צרובה',
    'fried chicken': 'עוף מטוגן קאראגה',
    recommendation: 'המלצה',
    'the check': 'החשבון',
    'the bill (izakaya)': 'החשבון (איזאקאיה)',
    'one (thing)': 'אחד',
    'two (things)': 'שניים',
    'one glass': 'כוס אחת',
    'two glasses': 'שתי כוסות',
    'one more glass': 'עוד כוס אחת',
    '(object mark)': '(סימן מושא)',
    '(topic mark)': '(סימן נושא)',
    '(subject mark)': '(סימן עושה)',
    and: 'ו-',
    'super! (Kansai)': 'ממש! (קנסאי)',
    'really! (Kansai)': 'באמת! (קנסאי)',
    'super! (Hakata)': 'לגמרי! (הקאטה)',
    'mega! (Hokkaido)': 'מטורף! (הוקאידו)',
    'a bit / excuse me': 'קצת / סליחה',
    'excuse me': 'סליחה',
    please: 'בבקשה',
    'please (formal)': 'בבקשה (רשמי)',
    'thank you': 'תודה',
    'very much': 'מאוד',
    'thanks for the meal': 'תודה על הארוחה',
    'good night': 'לילה טוב',
    'is it?': 'האם?',
    'tasty!': 'טעים!',
    delicious: 'טעים מאוד',
    'cheers!': 'לחיים!',
    'thanks! (Kansai)': 'תודה! (קנסאי)',
    'so-so / getting by': 'ככה ככה / מסתדרים',
    'it sure is! (Kansai)': 'לגמרי ככה! (קנסאי)',
    'how much? (Kansai)': 'כמה זה? (קנסאי)',
    'awesome! (Hakata)': 'מעולה! (הקאטה)',
    'see you again!': 'נתראה שוב!',
    'A cold draft beer. Goes before count words and kudasai.':
      'בירה מהחבית קרה. באה לפני מילות ספירה ו-kudasai.',
    'Strong mixed drink (+2 buzz). Raises buzz fast toward Horoyoi!':
      'משקה חזק (+2 ראש טוב). מעלה במהירות לאזור המתוק!',
    'Yawaragi-mizu: chaser water cools buzz (-2) and earns bartender respect.':
      'מי ליווי: מים מורידים ראש טוב (-2) ומזכים בהערכת הברמן.',
    'Whisky and crisp soda (+1 buzz). Tokyo izakaya classic.':
      'ויסקי וסודה צוננת (+1 ראש טוב). קלאסיקה של טוקיו.',
    'Brewed rice wine (+2 buzz). Pairs naturally with formal Japanese.':
      'יין אורז יפני (+2 ראש טוב). משתלב טבעית עם נימוס רשמי.',
    'Shochu soda (+1 buzz). Crisp, casual, and lively.':
      'סודה שוצ׳ו (+1 ראש טוב). מרענן, קליל ושמח.',
    'Charcoal-grilled chicken skewers (-1 buzz). Count with hitotsu/futatsu, not ippai!':
      'שיפודי עוף על גחלים (-1 ראש טוב). סופרים עם hitotsu/futatsu, לא ippai!',
    'Classic izakaya starter snack (-1 buzz). Helps keep buzz in the sweet spot!':
      'מנת פתיחה קלאסית (-1 ראש טוב). עוזרת לשמור על ראש טוב מאוזן!',
    'Crispy pan-fried dumplings (-1 buzz). Classic pairing with biiru using to!':
      'כיסונים פריכים (-1 ראש טוב). שילוב מושלם עם biiru דרך to!',
    'Crispy Japanese fried chicken (-1 buzz). Legendary combo with haibooru!':
      'עוף פריך בסגנון יפני (-1 ראש טוב). שילוב אגדי עם haibooru!',
    'Ask "osusume wa desu ka?" to ask what the bartender recommends.':
      'שאלו "osusume wa desu ka?" כדי לשאול על המלצת הבית.',
    'Used at last call: "okaikei onegaishimasu" or Osaka "okaikei nanbo?".':
      'בסיום הערב: "okaikei onegaishimasu" או באוסקה "nanbo?".',
    'Classic Tokyo izakaya & counter word for the check! Pair with onegaishimasu or kudasai.':
      'מילת איזאקאיה קלאסית לחשבון בטוקיו! שלבו עם onegaishimasu או kudasai.',
    'General counter for 1 item. Goes after the drink.':
      'ספירה כללית לפריט אחד. באה אחרי שם הפריט.',
    'General counter for 2 items. Double glasses, double buzz!':
      'ספירה כללית לשני פריטים. כמות כפולה, השפעה כפולה!',
    'Proper cup/glass counter for 1 drink. Impresses strict bartenders!':
      'מילת ספירה מדויקת לכוס אחת. מרשימה ברמנים קפדניים!',
    'Proper glass counter for 2 drinks. Pair with kanpai for a shared round!':
      'מילת ספירה מדויקת לשתי כוסות. שלבו עם kanpai לסיבוב משותף!',
    'Same-again encore order! Can stand on its own or follow a drink.':
      'עוד כוס מאותו דבר! עובד לבד או מיד אחרי שם משקה.',
    'Marks what you are ordering. Always goes right AFTER the drink noun.':
      'מסמן את המושא המוזמן. בא תמיד מיד אחרי הפריט.',
    'Sets the topic: "biiru wa umai" or "osusume wa desu ka?".':
      'קובע את הנושא: "biiru wa umai" או "osusume wa desu ka?".',
    'Highlights the subject: "nihonshu ga oishii!".': 'מדגיש את הנושא: "nihonshu ga oishii!".',
    'Joins two nouns: "biiru to omizu" orders both in one turn!':
      'מחבר שני שמות: "biiru to omizu" מזמין את שניהם יחד!',
    'Kansai booster meaning "super/very". Always goes BEFORE umai or oishii.':
      'חיזוק מקנסאי. בא תמיד לפני umai או oishii.',
    'Kansai "truly/really". Stacks before meccha, ookini, or bochi bochi!':
      'מילת אמת בקנסאי. באה לפני meccha, ookini או bochi bochi!',
    'Fukuoka Hakata-ben booster. Pair with yoka or umai!':
      'חיזוק בדיאלקט הקאטה. משתלב נהדר עם yoka או umai!',
    'Sapporo Hokkaido-ben booster. Goes BEFORE umai or oishii.':
      'חיזוק בדיאלקט הוקאידו. בא לפני umai או oishii.',
    'Softens an opening ("sumimasen chotto...") or light reaction.':
      'מרכך פנייה ("sumimasen chotto...") או תגובה קלה.',
    'Polite opener to catch the bartender. Always goes at the START.':
      'פתיחה מנומסת למשוך תשומת לב. תמיד בהתחלה.',
    'Polite request closer. Goes at the END after the drink and count.':
      'סיום בקשה מנומס. בא בסוף אחרי הפריט והכמות.',
    'Humble bar closer. Shatters bartender Guard and primes Whiplash!':
      'סיום רשמי ומכבד. שובר מגן וטוען מכפיל פאנץ׳!',
    'Friendly thanks. Put gozaimasu AFTER it to make it full formal.':
      'תודה חברותית. הוסיפו gozaimasu אחריה לנימוס רשמי.',
    'Completes "arigatou gozaimasu" (thank you very much). Never comes first!':
      'משלים את "arigatou gozaimasu". לעולם לא בא ראשון!',
    'Heartfelt thanks after food & drinks! Pair before oyasumi or mata ne at closing.':
      'תודה לבבית אחרי אוכל ושתייה! שלבו לפני oyasumi או mata ne בסיום.',
    'Warm "good night!" — put AFTER gochisousama, arigatou, or ookini at last call!':
      'ברכת "לילה טוב!" חמה—שימו אחרי gochisousama, arigatou או ookini בסגירה!',
    'Polite question ending. Always goes at the END of a question.':
      'סיום שאלה מנומס. תמיד בסוף השאלה.',
    'Earthy, punchy "delicious!". Stronger comedy punch than oishii.':
      'תגובת טעם עממית וחזקה! מצחיקה יותר מ-oishii.',
    'Polite taste praise. Safe even before Guard is broken.':
      'מחמאת טעם מנומסת. בטוחה גם לפני שהמגן נשבר.',
    'Toast closer! Pair with 2 glasses (futatsu/nihai) for a Shared Round.':
      'סיום להרמת כוסית! עם 2 כוסות נותן בונוס סיבוב משותף.',
    'Warm Osaka & Kyoto "thank you!". Huge laugh once Guard is down.':
      'תודה חמה של אוסקה וקיוטו! צחוק גדול כשהמגן ירד.',
    'Classic Osaka reply to "Mokarimakka?" (How is business?).':
      'תשובה קלאסית באוסקה לשאלה "Mokarimakka?".',
    'Kansai punchline closer. Follow bochi bochi or umai with denna!':
      'סיום קלאסי של קנסאי. שימו אחרי bochi bochi או umai!',
    'Kansai way to ask the price ("okaikei nanbo?" / "biiru nanbo?").':
      'שאלת מחיר בסלנג קנסאי ("okaikei nanbo?").',
    'Warm Hakata dialect "good/great!". Unlocks big laughs in Fukuoka.':
      'ביטוי חמים בהקאטה שפירושו מעולה! שובר את הקרח בפוקואוקה.',
    'Friendly parting closer! Follow oyasumi, gochisousama, or ookini with mata ne!':
      'פרידה ידידותית! הוסיפו אחרי oyasumi, gochisousama או ookini!',
  },
});
