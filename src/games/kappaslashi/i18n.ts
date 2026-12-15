/** Kappaslashi in Japanese, Korean and Hebrew (see engine/i18n.ts). */
import { gameTranslator } from '../engine/i18n';

export const t = gameTranslator({
  ja: {
    Kappaslashi: 'カッパスラッシ',
    'Knife slicing game': '包丁で切るゲーム',
    'Show the artwork': '絵を見る',
    ART: '絵',
    TEXT: '文字',
    'TAP ANYWHERE FOR THE TEXT': 'どこかタップで文字にもどる',
    goal: '<span class="y">目標</span> できるだけ<span class="g">いい包丁</span>を持って帰る。買えるのは<span class="r">一本</span>だけ。店を見比べよう: 店は三軒、包丁も三本。いちばんの逸品は奥の部屋にある。',
    rules:
      '<span class="y">スワイプ</span>でまっすぐ切って、言われた数に<span class="g">ぴったり</span>分ける。きれいに切れば認めてもらえる。しくじれば店を追い出される。連続のきれいな切りと隠しコンボで、もっと感心される。',
    'PICK YOUR KNIFE': '包丁をえらぶ',
    'The knife you hunt for sets the day. Harder knives need more skill, and multiply your score.':
      'さがす包丁で一日が決まる。むずかしい包丁ほど腕が要り、スコアの倍率も上がる。',
    easy: 'かんたん',
    'slice or chop': '引くか叩く',
    'long, hard': '長い、むずかしい',
    KAPPABASHI: 'かっぱ橋',
    'goal slim':
      '<span class="y">目標</span> いちばんいい包丁を買う。一本だけ: 先に店を見比べよう。',
    'BACK TO STREET': '通りにもどる',
    OK: 'OK',
    'HAPPY WITH IT?': 'これでいい？',
    'BUY & GO HOME': '買って帰る',
    'KEEP LOOKING': 'もっと見る',
    'SHOWN THE DOOR': '追い出された',
    'LEAVE QUIETLY': 'そっと出る',
    'WRAPPED!': 'お包みしました！',
    ' Heard: "{what}"': ' うわさ: 「{what}」',
    "You've saved for months for one thing: the best hand-forged knife you can find on Kappabashi, Tokyo's kitchen-knife street.":
      '何か月もお金をためてきた。目的はひとつ: 東京の包丁の街、かっぱ橋でいちばんの手打ち包丁。',
    "Each shop keeps one master's knife in the back room, and they are not equal. Win a keeper's respect and they'll start hinting about theirs.":
      'どの店も奥の部屋に名匠の包丁を一本しまっている。出来はそれぞれちがう。店主に認められると、その包丁のことをほのめかしてくれる。',
    'Three shops, three different knives. Shop around: test a knife to learn its quality, and cut exact, even and straight to win respect. Botch it and you are shown the door.':
      '店は三軒、包丁も三本。見比べよう: 試し切りで出来がわかる。ぴったり、均等に、まっすぐ切れば認めてもらえる。しくじれば追い出される。',
    'You can buy only ONE knife, and buying ends your day. So compare the shops first, then buy the best you can: the better the knife, the bigger your score. Shops shut at 18:00.':
      '買えるのは一本だけ。買ったらその日はおしまい。だから先に店を見比べて、いちばんいいのを買おう: いい包丁ほど高スコア。店は18:00に閉まる。',
    'PICK KNIFE': '包丁をえらぶ',
    '10:00. Three shops sell a {name}, and no two are as good. Which first? (No walk to your first shop.)':
      '10:00。{name}を売る店が三軒、出来はみんなちがう。どこから？（最初の店までは歩かない）',
    'NOT WELCOME': 'お断り',
    CLOSED: '閉店',
    'OPENS {time}': '{time}開店',
    'OPEN TILL {time}': '{time}まで',
    '{shop} shut at {time}. Their hours vary! Time lost.':
      '{shop}は{time}に閉まっていた。営業時間はまちまち！時間をむだにした。',
    "The master's knife: a {knife} from {shop}, quality {quality}. It ends your day and adds about {worth} to your score. You only get one knife.":
      '名匠の包丁: {shop}の{knife}、品質{quality}。今日はこれでおしまい、スコアに約{worth}加わる。包丁は一本だけ。',
    'A {knife} from {shop}, quality {quality}. It ends your day and adds about {worth} to your score. You only get one knife.':
      '{shop}の{knife}、品質{quality}。今日はこれでおしまい、スコアに約{worth}加わる。包丁は一本だけ。',
    "Their master's knife is still in the back room. Win RESPECT {need} (you're at {respect}) and it comes out.":
      '名匠の包丁はまだ奥の部屋。信頼{need}（今は{respect}）で出てくる。',
    "Their master's knife is out, and it's finer than this one.":
      '名匠の包丁が出ている。こっちより上等だ。',
    'You tried a better one at {shop} (quality {quality}).':
      '{shop}でもっといいのを試した（品質{quality}）。',
    "Still open to you: {shops}. A better knife, or a master's knife, there would score more.":
      'まだ行ける店: {shops}。そこでもっといい包丁か名匠の包丁なら高スコア。',
    ' and ': 'と',
    "But remember the rumour: {shop} isn't the shop with the finest master's knife.":
      'でもうわさを思い出して: 最高の名匠の包丁は{shop}にはない。',
    'BEFORE YOU GO: {warnings}': '買う前に: {warnings}',
    "Every other shop is closed or won't have you. This is as good as today gets.":
      'ほかの店は閉まったか、入れてくれない。今日はこれがいちばん。',
    POOF: 'ぽろっ',
    '{n} CRUMBS COUNT!': 'かけら{n}個も数に！',
    'A CRUMB COUNTS!': 'かけらも数に！',
    'WOBBLY SWIPE': 'ふらふら',
    wobbly: 'ふらふら',
    miss: 'からぶり',
    'SWIPE ACROSS TO CUT': '横切るようにスワイプ',
    'CHOP!': 'トン！',
    'TAP RIGHT ON IT TO CHOP': '真上をタップで叩き切り',
    'A crumb counted as a piece. Cut well clear of the ends.':
      'かけらも一切れに数えられた。端からはなして切ろう。',
    'Your last swipe cut {n} peanuts at once. Angle it to cross only what you need.':
      '最後のスワイプでピーナツを{n}個いっしょに切った。必要なものだけ横切る角度で。',
    'One cut too many. Plan your cuts before you swipe.':
      '一太刀多かった。スワイプの前に切り方を考えよう。',
    ' {n} swipes missed: start and finish outside the piece.':
      ' からぶり{n}回: 外から始めて外で終わろう。',
    ' {n} swipe missed: start and finish outside the piece.':
      ' からぶり{n}回: 外から始めて外で終わろう。',
    'You needed {n} more cuts. Start swiping sooner.':
      'あと{n}太刀たりなかった。早めに切りはじめよう。',
    'You needed {n} more cut. Start swiping sooner.':
      'あと{n}太刀たりなかった。早めに切りはじめよう。',
    'Lopsided pieces cost respect. The dashed lines show where even cuts go.':
      '不ぞろいだと信頼が下がる。点線が均等に切る場所。',
    'Lopsided pieces cost respect. Cut each peanut through its middle.':
      '不ぞろいだと信頼が下がる。ピーナツはまん中で切ろう。',
    'Too slow: they want it done with time to spare. Plan your cuts, then go.':
      'おそすぎ: 時間に余裕をもって終えてほしい。切り方を決めてから一気に。',
    'Wobbly swipes cost respect: keep your finger in a straight line.':
      'ふらふらのスワイプは信頼が下がる: 指はまっすぐに。',
    'Par was {par} cuts, you used {cuts}. One swipe can cut two things in a row.':
      'パーは{par}太刀、きみは{cuts}太刀。一回のスワイプで並んだ二つを切れる。',
    'Clean! More pieces, cut evenly, win the most respect.':
      'おみごと！たくさん、均等に切るほど信頼が上がる。',
    'streak {n}': '連続{n}',
    'NEW COMBO! {name} +{n}': '新コンボ！{name} +{n}',
    'STREAK x{n}': '連続 x{n}',
    MIRROR: '鏡写し',
    PARALLEL: '平行',
    SQUARE: '直角',
    QUICKDRAW: '早業',
    LIGHTNING: '電光',
    DAIKON: '大根',
    FOAM: '緩衝材',
    'OK +{points} EVEN {percent}%': 'OK +{points} 均等{percent}%',
    ' PAR': ' パー',
    exact: 'ぴったり',
    par: 'パー',
    even: '均等',
    lopsided: '不ぞろい',
    slow: 'おそい',
    'too many': '多すぎ',
    'time up': '時間切れ',
    'TOO MANY: {n}': '多すぎ: {n}',
    'TIME UP: {n}': '時間切れ: {n}',
    'ONE SHORT!': 'あと一つ！',
    "{shop} won't have you back today.": '{shop}には今日はもう入れない。',
    'You clearly know knives.': '包丁がわかってるね。',
    'Well? How did it feel?': 'さて、どうだった？',
    'Hm. Maybe something simpler?': 'うーん。もっと簡単なのにする？',
    "That's enough testing for today. Buy it, or try another shop.":
      '今日の試し切りはここまで。買うか、ほかの店へ。',
    'Between us... {clue}': 'ここだけの話... {clue}',
    'You have good hands. Let me bring something out from the back...':
      'いい手をしてる。奥から持ってこよう...',
    '{shop} pulls the shutter down behind you.': '{shop}がうしろでシャッターを下ろした。',
    'Back on the street.': '通りにもどった。',
    RESPECT: '信頼',
    'TEST {n}/{of}': '試し {n}/{of}',
    'CUT INTO {n}': '{n}つに切る',
    'SWIPE ACROSS, OR TAP TO CHOP': 'スワイプかタップで叩き切り',
    'PACKING PEANUT': '緩衝材',
    'PIECES {n}/{of}': '{n}/{of}切れ',
    '  {n} TO GO': '  あと{n}',
    'CUTS {cuts} PAR {par}': '{cuts}太刀 パー{par}',
    '- - - EVEN CUTS': '- - - 均等の線',
    'EXACT!': 'ぴったり！',
    'Test a knife in a shop to learn its quality.': '店で試し切りして品質を知ろう。',
    ' {n} shops not tried yet.': ' まだ試していない店が{n}軒。',
    ' {n} shop not tried yet.': ' まだ試していない店が{n}軒。',
    "Best tried so far: {shop} (master's knife), quality {quality}.":
      'これまでの最高: {shop}（名匠の包丁）、品質{quality}。',
    'Best tried so far: {shop}, quality {quality}.': 'これまでの最高: {shop}、品質{quality}。',
    ' They remember you...': ' 顔を覚えられている...',
    ' They like you.': ' 気に入られている。',
    'CALL IT A DAY': '今日はおしまい',
    '{time}. {n} min walk to any shop.': '{time}。どの店へも歩いて{n}分。',
    'LONG: CUTS RUN ON': '長い: 切れ目がのびる',
    'STOPS AT YOUR FINGER': '指先で止まる',
    'TAP CHOP': 'タップで叩き切り',
    "The master's knife is out!": '名匠の包丁が出ている！',
    "Master's knife at RESPECT {n}.": '信頼{n}で名匠の包丁。',
    '"{say}" {keeper}. Shuts {close}. RESPECT {respect}/100. {goal} Tests left: {left}.':
      '「{say}」{keeper}。{close}閉店。信頼{respect}/100。{goal} 残りの試し切り: {left}。',
    "MASTER'S KNIFE": '名匠の包丁',
    'QUALITY {n}': '品質{n}',
    'QUALITY ? (test it)': '品質？（試してみて）',
    'TEST {n}m': '試す{n}分',
    'NO MORE TESTS': 'もう試せない',
    'NO TIME': '時間がない',
    'TRY IT FIRST': 'まず試す',
    "THE MASTER'S KNIFE!": '名匠の包丁！',
    'BOUGHT. BARELY.': 'なんとか買えた',
    'BOUGHT!': '買えた！',
    "The master's knife, from the back room! ": '奥の部屋から名匠の包丁！',
    'They bowed you out of the shop.': 'おじぎで見送ってくれた。',
    'They sold it to you with a long sigh.': '長いため息とともに売ってくれた。',
    'They wrapped it politely.': 'ていねいに包んでくれた。',
    'A {knife} from {shop}, quality {quality}. {wrap}': '{shop}の{knife}、品質{quality}。{wrap}',
    'EMPTY-HANDED': '手ぶら',
    'Shown the door by {n} shops. Word travels fast on Kappabashi. Home with no knife.':
      '{n}軒から追い出された。かっぱ橋ではうわさが早い。包丁なしで帰宅。',
    'Shown the door by {n} shop. Word travels fast on Kappabashi. Home with no knife.':
      '{n}軒から追い出された。かっぱ橋ではうわさが早い。包丁なしで帰宅。',
    'The shutters came down all along Kappabashi. Home with no knife.':
      'かっぱ橋じゅうでシャッターが下りた。包丁なしで帰宅。',
    'COMBOS FOUND {n}/{of}: {list}': '見つけたコンボ {n}/{of}: {list}',
    'TESTS {tests} · CUTS {cuts} · KNIFE {knife} · BEST {best}':
      '試し{tests} · 切り{cuts} · 包丁{knife} · ベスト{best}',
    '{time}. Back out on Kappabashi.': '{time}。かっぱ橋の通りにもどった。',
    '{time}. Back out on Kappabashi. Tsubaya was only the first: two more shops, each with its own hours, its own snob and its own {knife}. Which is best?':
      '{time}。かっぱ橋の通りにもどった。つば屋は最初の一軒。あと二軒、それぞれ営業時間も気むずかしさも{knife}もちがう。どこがいちばん？',
    'Take your time. The knives are not going anywhere.': 'ごゆっくり。包丁は逃げませんよ。',
    NAKIRI: '菜切包丁',
    'Square vegetable blade. Tap to chop straight down.':
      '四角い野菜用の刃。タップでまっすぐ叩き切り。',
    GYUTO: '牛刀',
    'Long blade: every cut carries on past your finger. Hard to control.':
      '長い刃: 切れ目が指先より先までのびる。あつかいがむずかしい。',
    BUNKA: '文化包丁',
    'Nimble k-tip: cuts stop right at your finger. +2s every cut.':
      '小回りのきく剣型の先: 切れ目は指先で止まる。毎回+2秒。',
    TSUBAYA: 'つば屋',
    'Over 1,000 knives, quick 15-min tests.': '包丁1,000本以上、試し切りは15分。',
    'Knife nut in round glasses': '丸めがねの包丁マニア',
    'Every steel, every grind. What shall we try?': 'どの鋼も、どの研ぎも。何を試します？',
    'Hm! Not bad.': 'ほう！悪くない。',
    'Clean. You have done this before.': 'きれい。やったことあるね。',
    'Oh! The knife liked that.': 'おっ！包丁が喜んでる。',
    'Nice. I may write that down.': 'いいね。メモしておこう。',
    'Ooh, you did not even squint.': 'おお、目を細めもしなかった。',
    'That cut has a future.': 'その切り口、将来有望。',
    'Good. My glasses did not fog up once.': 'よし。めがねが一度もくもらなかった。',
    'Oh dear.': 'あらら。',
    'That is not how we hold a knife.': '包丁はそう持つものじゃない。',
    'You are sawing. Why are you sawing?': 'のこぎりみたい。なんでのこぎり？',
    'Please do not wave it, it is not a fan.': '振らないで、うちわじゃないから。',
    'My glasses just fogged up in shame.': 'はずかしさでめがねがくもった。',
    'Gently. It is a knife, not a hammer.': 'やさしく。包丁で、金づちじゃない。',
    'Was that on purpose? Tell me it was not.': 'わざと？ちがうと言って。',
    'I have 1,000 knives and not one of them deserves what you just did.':
      '包丁は1,000本あるけど、今のをされていい包丁は一本もない。',
    'You hold that like a TV remote. Out you go, please.':
      'テレビのリモコンみたいに持つね。お帰りください。',
    'I am going to need to lie down. Please see yourself out.':
      'ちょっと横にならないと。お帰りはあちら。',
    'Every knife in here just went a little bit blunt out of sadness.':
      'ここの包丁がみんな悲しみで少し切れなくなった。',
    "Our master's knife? The owner traded three good ones for it.":
      'うちの名匠の包丁？店主がいい包丁三本と交換したんだ。',
    'The owner keeps the back-room knife in a box lined with silk. He talks to it.':
      '店主は奥の包丁を絹張りの箱にしまってる。話しかけてるよ。',
    "A chef from Osaka once cried when we showed him our master's knife. Happy crying.":
      '大阪の料理人がうちの名匠の包丁を見て泣いた。うれし泣き。',
    "Only twelve customers have held our master's knife. You could be thirteen.":
      'うちの名匠の包丁を持ったお客は十二人だけ。きみが十三人目かも。',
    'Our back-room knife has its own little cushion. It is a very good cushion.':
      '奥の包丁には専用の小さな座布団がある。とてもいい座布団。',
    SEISUKE: '清助刃物',
    'Named smiths. The snobbiest on the street. Hours vary!':
      '銘入りの鍛冶。通りでいちばん気むずかしい。営業時間はまちまち！',
    'Sharp young assistant': '切れ者の若い店員',
    'All signed by the smith. Feel that finish.': 'すべて鍛冶の銘入り。この仕上げを感じて。',
    'Acceptable.': '許容範囲。',
    'The smith would approve.': '鍛冶も認めるだろう。',
    'Hm. Not entirely shameful.': 'ふむ。まったくの恥ではない。',
    'Fine. I will stop frowning. For now.': 'いいだろう。しかめっ面はやめる。今は。',
    'The steel is pleased. Do not let it go to your head.':
      '鋼が喜んでいる。調子に乗らないように。',
    'Adequate. I mean that as a compliment.': 'まずまず。ほめ言葉だよ。',
    'The smith nodded. Once.': '鍛冶がうなずいた。一度だけ。',
    '*sharp intake of breath*': '＊息をのむ＊',
    'Please. That is a Kurosaki-class edge.': 'やめて。それは黒崎級の刃だ。',
    'The smith felt that. From across town.': '鍛冶が今のを感じた。町の向こうから。',
    'You have the hands of a man opening a parcel.': '小包を開ける人の手つきだね。',
    'Are you cutting, or negotiating with it?': '切ってるの？交渉してるの？',
    'I will pretend I did not see that.': '見なかったことにする。',
    'That knife cost more than your shoes.': 'その包丁、きみの靴より高い。',
    'We are, ah, closing early. For you.': 'あー、早じまいです。あなたのために。',
    'You have disgraced my master, his master, and the anvil they share.':
      '師匠も、師匠の師匠も、ふたりの金床も、きみが汚した。',
    'The smith will hear of this. He will weep into his whetstone.':
      '鍛冶の耳に入るぞ。砥石に涙を落とすだろう。',
    'Kindly leave before the knives notice who touched them.':
      '包丁がだれにさわられたか気づく前に、お引き取りを。',
    'Do you also open wine bottles with a katana? Please go.':
      'ワインも刀で開けるの？お帰りください。',
    'I will need to purify this cutting board. With fire. Goodbye.':
      'このまな板はお清めが要る。火で。さようなら。',
    'The smith signs every knife in our back room. Every one.':
      '奥の部屋の包丁にはすべて鍛冶の銘がある。一本残らず。',
    'Our back-room knife took the smith eleven months. He only spoke to it.':
      '奥の包丁は鍛冶が十一か月かけた。話す相手はその包丁だけ。',
    "They say the smith quenched our master's knife in snow from Mount Fuji. They say.":
      'うちの名匠の包丁は富士山の雪で焼き入れしたそうだ。そうだ。',
    'The back room is locked twice. The second lock is for people like you.':
      '奥の部屋は鍵が二つ。二つ目はきみみたいな人のため。',
    'The smith refuses to sell the back-room knife to anyone who says "awesome".':
      '「ヤバい」と言う人に、鍛冶は奥の包丁を売らない。',
    'KAMA-ASA': '釜浅商店',
    'Since 1908. Patient and forgiving: +3s every cut.': '1908年創業。気長でやさしい: 毎回+3秒。',
    'Calm lady in indigo': '藍色の服の穏やかな女性',
    'Nothing flashy. Just knives that work.': '派手さはなし。よく切れる包丁だけ。',
    'Nicely done.': 'お上手。',
    'Good, steady hands.': 'いい、落ち着いた手。',
    'Lovely. Like slicing silk.': 'すてき。絹を切るみたい。',
    'My grandmother would have smiled at that.': '祖母が見たらほほえんだわ。',
    'Calm and clean. That is the way.': '落ち着いてきれいに。それでいいの。',
    'There you go, dear.': 'ほらね、あなた。',
    'Mm. Very tidy.': 'うん。とてもきれい。',
    'Mm. Slowly, slowly.': 'うん。ゆっくり、ゆっくり。',
    'Again, calmer this time.': 'もう一度、今度は落ち着いて。',
    'Breathe, dear. The daikon is not going anywhere.': '深呼吸して。大根は逃げないわ。',
    'Oh my. Shall I fetch you a spoon?': 'あらまあ。スプーンを持ってこようか？',
    'Softer. You are not angry at it.': 'もっとやさしく。怒ってるんじゃないでしょ。',
    'Try again. Pretend it is tofu.': 'もう一度。豆腐だと思って。',
    'Goodness, the whole counter shook.': 'まあ、カウンターごとゆれたわ。',
    'Perhaps come back after some practice? Some years of practice.':
      '少し練習してからまた来たら？何年か練習して。',
    'My grandmother cut better with her eyes closed. In 1952. Goodnight, dear.':
      '祖母は目をつぶってもっと上手に切ったわ。1952年に。おやすみなさい。',
    'Oh dear. You saw the daikon like it owes you money.':
      'あらら。大根に貸しでもあるみたいにのこぎり。',
    'I think you would be happier with scissors. Lovely scissors.':
      'はさみのほうが幸せかも。すてきなはさみ。',
    'Our founder is turning in his grave, and he was a calm man.':
      '創業者がお墓で寝返りを打ってる。穏やかな人だったのに。',
    'Go home, drink some tea, and stay away from sharp things for a while.':
      '帰ってお茶を飲んで、しばらく刃物から離れて。',
    'Ours is old, honest steel. My grandmother cooked with it.':
      'うちのは古くて正直な鋼。祖母がそれで料理してたの。',
    "Our master's knife has fed four generations. And one very lucky cat.":
      'うちの名匠の包丁は四世代を養った。それと運のいい猫を一匹。',
    'The back-room knife was a wedding present. The marriage did not last. The knife did.':
      '奥の包丁は結婚祝いだった。結婚は続かなかった。包丁は続いた。',
    "We keep the master's knife wrapped in my grandfather's old apron.":
      '名匠の包丁は祖父の古い前かけに包んであるの。',
    'Our back-room knife has never once been in a dishwasher. We checked.':
      '奥の包丁は食洗機に入ったことが一度もない。確認ずみ。',
    'Between you and me, there is no finer knife on this street. Not anywhere.':
      'ここだけの話、この通りにこれより上の包丁はない。どこにも。',
    'The other shops? They come here to look at ours. Quietly.':
      'ほかの店？うちのを見にこっそり来るよ。',
    'If you find a better knife than ours on this street, I will eat my apron.':
      'この通りでうちよりいい包丁があったら、前かけを食べてやる。',
    'Ours is the one the other keepers whisper about.':
      'ほかの店主たちがひそひそ話すのはうちの包丁。',
    'Very fine. But they say {best} keeps something finer in the back.':
      'とても上等。でも{best}の奥にはもっといいのがあるらしい。',
    'Ours is excellent. {best} has better. Do not tell them I said that.':
      'うちのは見事。{best}のはもっと。言ったのはないしょ。',
    'Second best on the street. {best} beat us. We do not talk about {best}.':
      '通りで二番目。{best}に負けた。{best}の話はしないの。',
    'Lovely knife. Still, I would go and charm {best} if I were you.':
      'いい包丁よ。でも私なら{best}に気に入られに行く。',
    'An honest knife, not a show piece. Both the others keep finer ones.':
      '飾りじゃない正直な包丁。ほかの二軒はもっと上等なのを持ってる。',
    'Ours is the humble one. If you want the best, try {best}.':
      'うちのは控えめ。最高がほしいなら{best}へ。',
    'Honestly? {best} has the knife you want. Ours is for cooking, not showing off.':
      '正直に？きみがほしい包丁は{best}にある。うちのは見せびらかすんじゃなく料理用。',
    'We are not the shop for treasures. {best} is. Ours is for Tuesday dinners.':
      'うちはお宝の店じゃない。{best}がそう。うちのは火曜の晩ごはん用。',
    'Oh, I can tell you put your knives in the dishwasher. These are not for you.':
      'ああ、包丁を食洗機に入れる人だね。これはきみ向けじゃない。',
    'There is a 100-yen shop round the corner. Their peelers are very forgiving.':
      '角に100円ショップがある。あそこのピーラーはとても寛大だよ。',
    'Maybe you should try buying your knives at Don Quijote.':
      'ドン・キホーテで包丁を買ってみたら？',
  },
  ko: {
    Kappaslashi: '갓파슬래시',
    'Knife slicing game': '칼로 써는 게임',
    'Show the artwork': '그림 보기',
    ART: '그림',
    TEXT: '글',
    'TAP ANYWHERE FOR THE TEXT': '아무 데나 탭하면 글로',
    goal: '<span class="y">목표</span> 가능한 한 <span class="g">좋은 칼</span>을 들고 집에 가기. 살 수 있는 건 <span class="r">한 자루</span>뿐이니 둘러보자: 가게 셋, 칼도 셋, 최고의 명품은 안쪽 방에 숨어 있다.',
    rules:
      '<span class="y">스와이프</span>로 똑바로 가로질러 요청한 수에 <span class="g">딱 맞게</span> 자른다. 깔끔하게 자르면 인정받고, 망치면 쫓겨난다. 깔끔한 연속과 숨은 콤보는 더 큰 감동을 준다.',
    'PICK YOUR KNIFE': '칼을 고르자',
    'The knife you hunt for sets the day. Harder knives need more skill, and multiply your score.':
      '찾는 칼이 하루를 정한다. 어려운 칼일수록 솜씨가 필요하고, 점수 배율도 오른다.',
    easy: '쉬움',
    'slice or chop': '썰기 또는 내리치기',
    'long, hard': '길고 어려움',
    KAPPABASHI: '갓파바시',
    'goal slim':
      '<span class="y">목표</span> 가장 좋은 칼을 사기. 한 자루뿐: 먼저 가게를 비교하자.',
    'BACK TO STREET': '거리로',
    OK: '확인',
    'HAPPY WITH IT?': '이걸로 할까?',
    'BUY & GO HOME': '사서 집으로',
    'KEEP LOOKING': '더 둘러보기',
    'SHOWN THE DOOR': '쫓겨났다',
    'LEAVE QUIETLY': '조용히 나가기',
    'WRAPPED!': '포장 완료!',
    ' Heard: "{what}"': ' 소문: "{what}"',
    "You've saved for months for one thing: the best hand-forged knife you can find on Kappabashi, Tokyo's kitchen-knife street.":
      '몇 달 동안 돈을 모았다. 목표는 하나: 도쿄의 주방칼 거리, 갓파바시에서 찾을 수 있는 최고의 수제 칼.',
    "Each shop keeps one master's knife in the back room, and they are not equal. Win a keeper's respect and they'll start hinting about theirs.":
      '가게마다 안쪽 방에 장인의 칼을 한 자루씩 두고 있고, 품질은 제각각이다. 주인의 인정을 얻으면 자기 칼에 대해 슬쩍 알려 준다.',
    'Three shops, three different knives. Shop around: test a knife to learn its quality, and cut exact, even and straight to win respect. Botch it and you are shown the door.':
      '가게 셋, 칼도 셋. 둘러보자: 시험해 보면 품질을 알 수 있고, 딱 맞게, 고르게, 똑바로 자르면 인정받는다. 망치면 쫓겨난다.',
    'You can buy only ONE knife, and buying ends your day. So compare the shops first, then buy the best you can: the better the knife, the bigger your score. Shops shut at 18:00.':
      '칼은 한 자루만 살 수 있고, 사면 하루가 끝난다. 그러니 먼저 가게를 비교하고 최고를 사자: 좋은 칼일수록 점수가 크다. 가게는 18:00에 닫는다.',
    'PICK KNIFE': '칼 고르기',
    '10:00. Three shops sell a {name}, and no two are as good. Which first? (No walk to your first shop.)':
      '10:00. {name} 칼을 파는 가게가 셋, 품질은 다 다르다. 어디부터? (첫 가게까지는 걷지 않는다.)',
    'NOT WELCOME': '출입 금지',
    CLOSED: '닫힘',
    'OPENS {time}': '{time} 개점',
    'OPEN TILL {time}': '{time}까지',
    '{shop} shut at {time}. Their hours vary! Time lost.':
      '{shop} 가게는 {time}에 닫았다. 영업시간이 들쭉날쭉! 시간 낭비.',
    "The master's knife: a {knife} from {shop}, quality {quality}. It ends your day and adds about {worth} to your score. You only get one knife.":
      '장인의 칼: {shop}의 {knife}, 품질 {quality}. 오늘은 여기서 끝, 점수에 약 {worth} 더해진다. 칼은 한 자루뿐.',
    'A {knife} from {shop}, quality {quality}. It ends your day and adds about {worth} to your score. You only get one knife.':
      '{shop}의 {knife}, 품질 {quality}. 오늘은 여기서 끝, 점수에 약 {worth} 더해진다. 칼은 한 자루뿐.',
    "Their master's knife is still in the back room. Win RESPECT {need} (you're at {respect}) and it comes out.":
      '장인의 칼은 아직 안쪽 방에 있다. 신뢰 {need}(지금 {respect})이면 나온다.',
    "Their master's knife is out, and it's finer than this one.":
      '장인의 칼이 나와 있고, 이것보다 낫다.',
    'You tried a better one at {shop} (quality {quality}).':
      '{shop}에서 더 좋은 걸 써 봤다(품질 {quality}).',
    "Still open to you: {shops}. A better knife, or a master's knife, there would score more.":
      '아직 갈 수 있는 곳: {shops}. 거기서 더 좋은 칼이나 장인의 칼이면 점수가 더 높다.',
    ' and ': ', ',
    "But remember the rumour: {shop} isn't the shop with the finest master's knife.":
      '하지만 소문을 기억하자: 최고의 장인 칼은 {shop}에 없다.',
    'BEFORE YOU GO: {warnings}': '사기 전에: {warnings}',
    "Every other shop is closed or won't have you. This is as good as today gets.":
      '다른 가게는 닫았거나 받아 주지 않는다. 오늘은 이게 최선.',
    POOF: '바스락',
    '{n} CRUMBS COUNT!': '부스러기 {n}개도 셈!',
    'A CRUMB COUNTS!': '부스러기도 셈!',
    'WOBBLY SWIPE': '삐뚤삐뚤',
    wobbly: '삐뚤',
    miss: '헛손질',
    'SWIPE ACROSS TO CUT': '가로질러 스와이프',
    'CHOP!': '탁!',
    'TAP RIGHT ON IT TO CHOP': '바로 위를 탭해 내리치기',
    'A crumb counted as a piece. Cut well clear of the ends.':
      '부스러기도 한 조각으로 셌다. 끝에서 멀리 자르자.',
    'Your last swipe cut {n} peanuts at once. Angle it to cross only what you need.':
      '마지막 스와이프로 땅콩 {n}개를 한꺼번에 잘랐다. 필요한 것만 지나가게 각도를 잡자.',
    'One cut too many. Plan your cuts before you swipe.':
      '한 번 더 잘랐다. 스와이프 전에 계획하자.',
    ' {n} swipes missed: start and finish outside the piece.':
      ' 헛손질 {n}번: 바깥에서 시작해 바깥에서 끝내자.',
    ' {n} swipe missed: start and finish outside the piece.':
      ' 헛손질 {n}번: 바깥에서 시작해 바깥에서 끝내자.',
    'You needed {n} more cuts. Start swiping sooner.': '{n}번 더 잘라야 했다. 더 빨리 시작하자.',
    'You needed {n} more cut. Start swiping sooner.': '{n}번 더 잘라야 했다. 더 빨리 시작하자.',
    'Lopsided pieces cost respect. The dashed lines show where even cuts go.':
      '고르지 않으면 신뢰가 깎인다. 점선이 고르게 자를 자리.',
    'Lopsided pieces cost respect. Cut each peanut through its middle.':
      '고르지 않으면 신뢰가 깎인다. 땅콩은 가운데를 자르자.',
    'Too slow: they want it done with time to spare. Plan your cuts, then go.':
      '너무 느림: 시간 여유를 두고 끝내길 원한다. 계획하고 단번에.',
    'Wobbly swipes cost respect: keep your finger in a straight line.':
      '삐뚤삐뚤한 스와이프는 신뢰가 깎인다: 손가락을 똑바로.',
    'Par was {par} cuts, you used {cuts}. One swipe can cut two things in a row.':
      '파는 {par}번, 너는 {cuts}번. 한 번의 스와이프로 나란한 두 개를 자를 수 있다.',
    'Clean! More pieces, cut evenly, win the most respect.':
      '깔끔! 많이, 고르게 자를수록 신뢰가 오른다.',
    'streak {n}': '연속 {n}',
    'NEW COMBO! {name} +{n}': '새 콤보! {name} +{n}',
    'STREAK x{n}': '연속 x{n}',
    MIRROR: '거울',
    PARALLEL: '평행',
    SQUARE: '직각',
    QUICKDRAW: '번개손',
    LIGHTNING: '전광석화',
    DAIKON: '무',
    FOAM: '완충재',
    'OK +{points} EVEN {percent}%': 'OK +{points} 균등 {percent}%',
    ' PAR': ' 파',
    exact: '정확',
    par: '파',
    even: '균등',
    lopsided: '불균등',
    slow: '느림',
    'too many': '너무 많음',
    'time up': '시간 끝',
    'TOO MANY: {n}': '너무 많음: {n}',
    'TIME UP: {n}': '시간 끝: {n}',
    'ONE SHORT!': '하나 모자람!',
    "{shop} won't have you back today.": '{shop}은 오늘 다시 받아 주지 않는다.',
    'You clearly know knives.': '칼을 아는군.',
    'Well? How did it feel?': '자, 어땠어?',
    'Hm. Maybe something simpler?': '음. 더 쉬운 걸로?',
    "That's enough testing for today. Buy it, or try another shop.":
      '오늘 시험은 여기까지. 사든지, 다른 가게로.',
    'Between us... {clue}': '우리끼리 얘긴데... {clue}',
    'You have good hands. Let me bring something out from the back...':
      '손이 좋군. 안쪽에서 뭘 좀 꺼내 오지...',
    '{shop} pulls the shutter down behind you.': '{shop} 가게가 등 뒤로 셔터를 내린다.',
    'Back on the street.': '다시 거리로.',
    RESPECT: '신뢰',
    'TEST {n}/{of}': '시험 {n}/{of}',
    'CUT INTO {n}': '{n}조각으로',
    'SWIPE ACROSS, OR TAP TO CHOP': '스와이프 또는 탭해서 내리치기',
    'PACKING PEANUT': '완충재',
    'PIECES {n}/{of}': '조각 {n}/{of}',
    '  {n} TO GO': '  {n} 남음',
    'CUTS {cuts} PAR {par}': '자르기 {cuts} 파 {par}',
    '- - - EVEN CUTS': '- - - 균등선',
    'EXACT!': '정확!',
    'Test a knife in a shop to learn its quality.': '가게에서 칼을 시험해 품질을 알아보자.',
    ' {n} shops not tried yet.': ' 아직 안 가 본 가게 {n}곳.',
    ' {n} shop not tried yet.': ' 아직 안 가 본 가게 {n}곳.',
    "Best tried so far: {shop} (master's knife), quality {quality}.":
      '지금까지 최고: {shop}(장인의 칼), 품질 {quality}.',
    'Best tried so far: {shop}, quality {quality}.': '지금까지 최고: {shop}, 품질 {quality}.',
    ' They remember you...': ' 너를 기억한다...',
    ' They like you.': ' 너를 마음에 들어 한다.',
    'CALL IT A DAY': '오늘은 그만',
    '{time}. {n} min walk to any shop.': '{time}. 어느 가게든 걸어서 {n}분.',
    'LONG: CUTS RUN ON': '긴 칼: 자국이 이어짐',
    'STOPS AT YOUR FINGER': '손끝에서 멈춤',
    'TAP CHOP': '탭 내리치기',
    "The master's knife is out!": '장인의 칼이 나왔다!',
    "Master's knife at RESPECT {n}.": '신뢰 {n}이면 장인의 칼.',
    '"{say}" {keeper}. Shuts {close}. RESPECT {respect}/100. {goal} Tests left: {left}.':
      '"{say}" {keeper}. {close} 마감. 신뢰 {respect}/100. {goal} 남은 시험: {left}.',
    "MASTER'S KNIFE": '장인의 칼',
    'QUALITY {n}': '품질 {n}',
    'QUALITY ? (test it)': '품질 ? (시험해 보자)',
    'TEST {n}m': '시험 {n}분',
    'NO MORE TESTS': '시험 끝',
    'NO TIME': '시간 없음',
    'TRY IT FIRST': '먼저 시험',
    "THE MASTER'S KNIFE!": '장인의 칼!',
    'BOUGHT. BARELY.': '간신히 샀다',
    'BOUGHT!': '샀다!',
    "The master's knife, from the back room! ": '안쪽 방에서 나온 장인의 칼! ',
    'They bowed you out of the shop.': '고개 숙여 배웅해 주었다.',
    'They sold it to you with a long sigh.': '긴 한숨과 함께 팔아 주었다.',
    'They wrapped it politely.': '정중하게 포장해 주었다.',
    'A {knife} from {shop}, quality {quality}. {wrap}': '{shop}의 {knife}, 품질 {quality}. {wrap}',
    'EMPTY-HANDED': '빈손',
    'Shown the door by {n} shops. Word travels fast on Kappabashi. Home with no knife.':
      '가게 {n}곳에서 쫓겨났다. 갓파바시에선 소문이 빠르다. 칼 없이 귀가.',
    'Shown the door by {n} shop. Word travels fast on Kappabashi. Home with no knife.':
      '가게 {n}곳에서 쫓겨났다. 갓파바시에선 소문이 빠르다. 칼 없이 귀가.',
    'The shutters came down all along Kappabashi. Home with no knife.':
      '갓파바시 전체에 셔터가 내려왔다. 칼 없이 귀가.',
    'COMBOS FOUND {n}/{of}: {list}': '찾은 콤보 {n}/{of}: {list}',
    'TESTS {tests} · CUTS {cuts} · KNIFE {knife} · BEST {best}':
      '시험 {tests} · 자르기 {cuts} · 칼 {knife} · 최고 {best}',
    '{time}. Back out on Kappabashi.': '{time}. 다시 갓파바시 거리.',
    '{time}. Back out on Kappabashi. Tsubaya was only the first: two more shops, each with its own hours, its own snob and its own {knife}. Which is best?':
      '{time}. 다시 갓파바시 거리. 츠바야는 첫 가게일 뿐: 가게가 둘 더 있고, 저마다 영업시간도 까다로움도 {knife}도 다르다. 어디가 최고일까?',
    'Take your time. The knives are not going anywhere.': '천천히 하세요. 칼은 도망가지 않아요.',
    NAKIRI: '나키리',
    'Square vegetable blade. Tap to chop straight down.':
      '네모난 채소용 칼날. 탭하면 똑바로 내리친다.',
    GYUTO: '규토',
    'Long blade: every cut carries on past your finger. Hard to control.':
      '긴 칼날: 자국이 손끝보다 더 이어진다. 다루기 어렵다.',
    BUNKA: '분카',
    'Nimble k-tip: cuts stop right at your finger. +2s every cut.':
      '날렵한 칼끝: 자국이 손끝에서 멈춘다. 매번 +2초.',
    TSUBAYA: '츠바야',
    'Over 1,000 knives, quick 15-min tests.': '칼 1,000자루 이상, 시험은 15분.',
    'Knife nut in round glasses': '동그란 안경의 칼 덕후',
    'Every steel, every grind. What shall we try?': '모든 강철, 모든 연마. 뭘 써 볼까요?',
    'Hm! Not bad.': '흠! 나쁘지 않군.',
    'Clean. You have done this before.': '깔끔해. 해 본 솜씨군.',
    'Oh! The knife liked that.': '오! 칼이 좋아하네.',
    'Nice. I may write that down.': '좋아. 적어 둬야겠어.',
    'Ooh, you did not even squint.': '오, 눈도 안 찡그렸어.',
    'That cut has a future.': '그 단면, 장래가 있어.',
    'Good. My glasses did not fog up once.': '좋아. 안경에 김이 한 번도 안 서렸어.',
    'Oh dear.': '어머나.',
    'That is not how we hold a knife.': '칼은 그렇게 잡는 게 아니야.',
    'You are sawing. Why are you sawing?': '톱질하고 있잖아. 왜 톱질을?',
    'Please do not wave it, it is not a fan.': '흔들지 마, 부채가 아니야.',
    'My glasses just fogged up in shame.': '부끄러워서 안경에 김이 서렸어.',
    'Gently. It is a knife, not a hammer.': '부드럽게. 칼이지 망치가 아니야.',
    'Was that on purpose? Tell me it was not.': '일부러? 아니라고 말해 줘.',
    'I have 1,000 knives and not one of them deserves what you just did.':
      '칼이 1,000자루 있지만 방금 그런 일을 당해도 될 칼은 하나도 없어.',
    'You hold that like a TV remote. Out you go, please.': '리모컨 잡듯 잡는군. 나가 주세요.',
    'I am going to need to lie down. Please see yourself out.':
      '좀 누워야겠어. 알아서 나가 주세요.',
    'Every knife in here just went a little bit blunt out of sadness.':
      '여기 칼들이 슬퍼서 조금씩 무뎌졌어.',
    "Our master's knife? The owner traded three good ones for it.":
      '우리 장인의 칼? 주인이 좋은 칼 세 자루랑 바꿨지.',
    'The owner keeps the back-room knife in a box lined with silk. He talks to it.':
      '주인은 안쪽 칼을 비단 상자에 둬. 말도 걸어.',
    "A chef from Osaka once cried when we showed him our master's knife. Happy crying.":
      '오사카 요리사가 우리 장인의 칼을 보고 울었지. 기쁨의 눈물.',
    "Only twelve customers have held our master's knife. You could be thirteen.":
      '우리 장인의 칼을 쥐어 본 손님은 열두 명뿐. 네가 열세 번째일지도.',
    'Our back-room knife has its own little cushion. It is a very good cushion.':
      '안쪽 칼에겐 전용 방석이 있어. 아주 좋은 방석이야.',
    SEISUKE: '세이스케',
    'Named smiths. The snobbiest on the street. Hours vary!':
      '이름난 대장장이. 거리에서 가장 까다롭다. 영업시간 들쭉날쭉!',
    'Sharp young assistant': '예리한 젊은 점원',
    'All signed by the smith. Feel that finish.': '전부 대장장이 서명. 이 마감을 느껴 봐.',
    'Acceptable.': '봐줄 만하군.',
    'The smith would approve.': '대장장이도 인정하겠군.',
    'Hm. Not entirely shameful.': '흠. 완전히 창피하진 않군.',
    'Fine. I will stop frowning. For now.': '좋아. 찡그리는 건 그만하지. 지금은.',
    'The steel is pleased. Do not let it go to your head.': '강철이 기뻐해. 우쭐하진 말고.',
    'Adequate. I mean that as a compliment.': '무난해. 칭찬이야.',
    'The smith nodded. Once.': '대장장이가 고개를 끄덕였다. 한 번.',
    '*sharp intake of breath*': '*헉 하고 숨을 들이켬*',
    'Please. That is a Kurosaki-class edge.': '제발. 그건 구로사키급 날이야.',
    'The smith felt that. From across town.': '대장장이가 느꼈어. 시내 건너편에서.',
    'You have the hands of a man opening a parcel.': '택배 상자 뜯는 손놀림이군.',
    'Are you cutting, or negotiating with it?': '자르는 거야, 협상하는 거야?',
    'I will pretend I did not see that.': '못 본 걸로 하지.',
    'That knife cost more than your shoes.': '그 칼, 네 신발보다 비싸.',
    'We are, ah, closing early. For you.': '아, 일찍 닫습니다. 당신 때문에.',
    'You have disgraced my master, his master, and the anvil they share.':
      '내 스승과 그 스승과 둘이 함께 쓰는 모루까지 욕보였군.',
    'The smith will hear of this. He will weep into his whetstone.':
      '대장장이 귀에 들어갈 거야. 숫돌에 눈물을 떨구겠지.',
    'Kindly leave before the knives notice who touched them.':
      '칼들이 누가 만졌는지 알아채기 전에 나가 주시죠.',
    'Do you also open wine bottles with a katana? Please go.': '와인도 일본도로 따나? 가 주세요.',
    'I will need to purify this cutting board. With fire. Goodbye.':
      '이 도마는 정화해야겠어. 불로. 안녕히.',
    'The smith signs every knife in our back room. Every one.':
      '안쪽 방 칼엔 전부 대장장이 서명이 있어. 하나도 빠짐없이.',
    'Our back-room knife took the smith eleven months. He only spoke to it.':
      '안쪽 칼은 대장장이가 열한 달 걸렸어. 그 칼하고만 얘기했지.',
    "They say the smith quenched our master's knife in snow from Mount Fuji. They say.":
      '우리 장인의 칼은 후지산 눈으로 담금질했대. 그렇대.',
    'The back room is locked twice. The second lock is for people like you.':
      '안쪽 방은 자물쇠가 둘. 두 번째는 너 같은 사람용.',
    'The smith refuses to sell the back-room knife to anyone who says "awesome".':
      '"대박"이라고 하는 사람에겐 대장장이가 안쪽 칼을 안 팔아.',
    'KAMA-ASA': '가마아사',
    'Since 1908. Patient and forgiving: +3s every cut.': '1908년 창업. 너그럽고 느긋함: 매번 +3초.',
    'Calm lady in indigo': '쪽빛 옷의 차분한 여성',
    'Nothing flashy. Just knives that work.': '화려하진 않아요. 잘 드는 칼뿐.',
    'Nicely done.': '잘했어요.',
    'Good, steady hands.': '좋아요, 차분한 손.',
    'Lovely. Like slicing silk.': '멋져요. 비단을 써는 것 같아.',
    'My grandmother would have smiled at that.': '우리 할머니가 보셨으면 웃으셨겠어요.',
    'Calm and clean. That is the way.': '차분하고 깔끔하게. 그거예요.',
    'There you go, dear.': '봐요, 됐잖아요.',
    'Mm. Very tidy.': '음. 아주 깔끔해요.',
    'Mm. Slowly, slowly.': '음. 천천히, 천천히.',
    'Again, calmer this time.': '다시, 이번엔 차분하게.',
    'Breathe, dear. The daikon is not going anywhere.': '숨 쉬어요. 무는 도망가지 않아요.',
    'Oh my. Shall I fetch you a spoon?': '어머. 숟가락 갖다줄까요?',
    'Softer. You are not angry at it.': '더 부드럽게. 화난 거 아니잖아요.',
    'Try again. Pretend it is tofu.': '다시 해 봐요. 두부라고 생각하고.',
    'Goodness, the whole counter shook.': '세상에, 카운터가 다 흔들렸어요.',
    'Perhaps come back after some practice? Some years of practice.':
      '연습 좀 하고 다시 올래요? 몇 년쯤.',
    'My grandmother cut better with her eyes closed. In 1952. Goodnight, dear.':
      '우리 할머니는 눈 감고도 더 잘 썰었어요. 1952년에. 잘 가요.',
    'Oh dear. You saw the daikon like it owes you money.':
      '어머나. 무가 빚이라도 진 것처럼 톱질하네요.',
    'I think you would be happier with scissors. Lovely scissors.':
      '가위가 더 맞겠어요. 예쁜 가위.',
    'Our founder is turning in his grave, and he was a calm man.':
      '창업자가 무덤에서 돌아눕겠어요. 차분한 분이었는데.',
    'Go home, drink some tea, and stay away from sharp things for a while.':
      '집에 가서 차 마시고, 한동안 날붙이는 멀리해요.',
    'Ours is old, honest steel. My grandmother cooked with it.':
      '우리 건 오래된 정직한 강철. 할머니가 그걸로 요리했죠.',
    "Our master's knife has fed four generations. And one very lucky cat.":
      '우리 장인의 칼은 네 세대를 먹여 살렸어요. 운 좋은 고양이 한 마리도.',
    'The back-room knife was a wedding present. The marriage did not last. The knife did.':
      '안쪽 칼은 결혼 선물이었어요. 결혼은 못 갔고, 칼은 남았죠.',
    "We keep the master's knife wrapped in my grandfather's old apron.":
      '장인의 칼은 할아버지의 낡은 앞치마에 싸 둬요.',
    'Our back-room knife has never once been in a dishwasher. We checked.':
      '안쪽 칼은 식기세척기에 들어간 적이 한 번도 없어요. 확인했어요.',
    'Between you and me, there is no finer knife on this street. Not anywhere.':
      '우리끼리 얘긴데, 이 거리에 이보다 나은 칼은 없어. 어디에도.',
    'The other shops? They come here to look at ours. Quietly.': '다른 가게? 몰래 우리 칼 보러 와.',
    'If you find a better knife than ours on this street, I will eat my apron.':
      '이 거리에서 우리보다 좋은 칼을 찾으면 앞치마를 먹겠어.',
    'Ours is the one the other keepers whisper about.': '다른 주인들이 수군대는 게 바로 우리 칼.',
    'Very fine. But they say {best} keeps something finer in the back.':
      '아주 좋아. 그런데 {best} 안쪽엔 더 좋은 게 있대.',
    'Ours is excellent. {best} has better. Do not tell them I said that.':
      '우리 건 훌륭해. {best} 건 더 좋고. 내가 말했다고 하지 마.',
    'Second best on the street. {best} beat us. We do not talk about {best}.':
      '거리에서 두 번째. {best}에 졌지. {best} 얘긴 안 해.',
    'Lovely knife. Still, I would go and charm {best} if I were you.':
      '좋은 칼이야. 그래도 나라면 {best}의 마음을 사러 가겠어.',
    'An honest knife, not a show piece. Both the others keep finer ones.':
      '전시용 아닌 정직한 칼. 다른 두 곳이 더 좋은 걸 갖고 있어.',
    'Ours is the humble one. If you want the best, try {best}.':
      '우리 건 소박해. 최고를 원하면 {best}로.',
    'Honestly? {best} has the knife you want. Ours is for cooking, not showing off.':
      '솔직히? 네가 원하는 칼은 {best}에 있어. 우리 건 자랑용이 아니라 요리용.',
    'We are not the shop for treasures. {best} is. Ours is for Tuesday dinners.':
      '우린 보물 가게가 아니야. {best} 가게가 그렇지. 우리 건 화요일 저녁용.',
    'Oh, I can tell you put your knives in the dishwasher. These are not for you.':
      '아, 칼을 식기세척기에 넣는 사람이군. 이건 네 칼이 아니야.',
    'There is a 100-yen shop round the corner. Their peelers are very forgiving.':
      '모퉁이에 100엔 숍이 있어. 거기 필러는 아주 너그러워.',
    'Maybe you should try buying your knives at Don Quijote.': '돈키호테에서 칼을 사 보는 게 어때.',
  },
  he: {
    Kappaslashi: 'קאפאסלאשי',
    'Knife slicing game': 'משחק חיתוך בסכין',
    'Show the artwork': 'הצגת האיור',
    ART: 'איור',
    TEXT: 'טקסט',
    'TAP ANYWHERE FOR THE TEXT': 'הקישו בכל מקום לטקסט',
    goal: '<span class="y">המטרה</span> לחזור הביתה עם <span class="g">הסכין הכי טובה</span> שאפשר. אפשר לקנות רק <span class="r">אחת</span>, אז הסתובבו קצת: שלוש חנויות, שלוש סכינים, והמשובחת מכולן מסתתרת בחדר אחורי.',
    rules:
      '<span class="y">החליקו</span> ישר לרוחב כדי לחתוך <span class="g">בדיוק</span> למספר שביקשו. חיתוכים נקיים מזכים בכבוד, ועל פשלות מראים לכם את הדלת. רצפים נקיים וקומבואים נסתרים מרשימים עוד יותר.',
    'PICK YOUR KNIFE': 'בחרו סכין',
    'The knife you hunt for sets the day. Harder knives need more skill, and multiply your score.':
      'הסכין שאתם מחפשים קובעת את היום. סכינים קשות יותר דורשות יותר מיומנות, ומכפילות את הניקוד.',
    easy: 'קל',
    'slice or chop': 'פריסה או קיצוץ',
    'long, hard': 'ארוכה, קשה',
    KAPPABASHI: 'קאפאבאשי',
    'goal slim':
      '<span class="y">המטרה</span> לקנות את הסכין הכי טובה. יש לכם רק אחת: השוו קודם בין החנויות.',
    'BACK TO STREET': 'חזרה לרחוב',
    OK: 'אישור',
    'HAPPY WITH IT?': 'מרוצים ממנה?',
    'BUY & GO HOME': 'לקנות וללכת הביתה',
    'KEEP LOOKING': 'להמשיך לחפש',
    'SHOWN THE DOOR': 'הראו לכם את הדלת',
    'LEAVE QUIETLY': 'לצאת בשקט',
    'WRAPPED!': 'נעטפה!',
    ' Heard: "{what}"': ' שמעתם: "{what}"',
    "You've saved for months for one thing: the best hand-forged knife you can find on Kappabashi, Tokyo's kitchen-knife street.":
      'חסכתם חודשים בשביל דבר אחד: סכין בעבודת יד, הכי טובה שתמצאו בקאפאבאשי, רחוב סכיני המטבח של טוקיו.',
    "Each shop keeps one master's knife in the back room, and they are not equal. Win a keeper's respect and they'll start hinting about theirs.":
      'כל חנות שומרת סכין אומן אחת בחדר האחורי, והן לא שוות זו לזו. זכו בכבוד של בעל החנות והוא יתחיל לרמוז על שלו.',
    'Three shops, three different knives. Shop around: test a knife to learn its quality, and cut exact, even and straight to win respect. Botch it and you are shown the door.':
      'שלוש חנויות, שלוש סכינים שונות. הסתובבו: נסו סכין כדי לגלות את האיכות שלה, וחתכו מדויק, שווה וישר כדי לזכות בכבוד. אם תפשלו, יראו לכם את הדלת.',
    'You can buy only ONE knife, and buying ends your day. So compare the shops first, then buy the best you can: the better the knife, the bigger your score. Shops shut at 18:00.':
      'אפשר לקנות רק סכין אחת, והקנייה מסיימת את היום. אז השוו קודם בין החנויות, ואז קנו את הכי טובה שתוכלו: ככל שהסכין טובה יותר, הניקוד גבוה יותר. החנויות נסגרות ב-18:00.',
    'PICK KNIFE': 'בחרו סכין',
    '10:00. Three shops sell a {name}, and no two are as good. Which first? (No walk to your first shop.)':
      '10:00. שלוש חנויות מוכרות {name}, ואין שתיים באותה רמה. לאן קודם? (אין הליכה לחנות הראשונה.)',
    'NOT WELCOME': 'לא רצויים',
    CLOSED: 'סגור',
    'OPENS {time}': 'נפתח ב-{time}',
    'OPEN TILL {time}': 'פתוח עד {time}',
    '{shop} shut at {time}. Their hours vary! Time lost.':
      '{shop} נסגרה ב-{time}. השעות שלהם משתנות! הזמן אבד.',
    "The master's knife: a {knife} from {shop}, quality {quality}. It ends your day and adds about {worth} to your score. You only get one knife.":
      'סכין האומן: {knife} מ{shop}, איכות {quality}. היא מסיימת את היום ומוסיפה בערך {worth} לניקוד. מקבלים רק סכין אחת.',
    'A {knife} from {shop}, quality {quality}. It ends your day and adds about {worth} to your score. You only get one knife.':
      '{knife} מ{shop}, איכות {quality}. היא מסיימת את היום ומוסיפה בערך {worth} לניקוד. מקבלים רק סכין אחת.',
    "Their master's knife is still in the back room. Win RESPECT {need} (you're at {respect}) and it comes out.":
      'סכין האומן שלהם עדיין בחדר האחורי. הגיעו לכבוד {need} (יש לכם {respect}) והיא תצא.',
    "Their master's knife is out, and it's finer than this one.":
      'סכין האומן שלהם כבר בחוץ, והיא משובחת מזאת.',
    'You tried a better one at {shop} (quality {quality}).':
      'ניסיתם אחת טובה יותר ב{shop} (איכות {quality}).',
    "Still open to you: {shops}. A better knife, or a master's knife, there would score more.":
      'עדיין פתוחות בפניכם: {shops}. סכין טובה יותר, או סכין אומן, שם תזכה ביותר נקודות.',
    ' and ': ' ו-',
    "But remember the rumour: {shop} isn't the shop with the finest master's knife.":
      'אבל זכרו את השמועה: {shop} היא לא החנות עם סכין האומן המשובחת ביותר.',
    'BEFORE YOU GO: {warnings}': 'לפני שהולכים: {warnings}',
    "Every other shop is closed or won't have you. This is as good as today gets.":
      'כל שאר החנויות סגורות או לא מוכנות לקבל אתכם. יותר טוב מזה לא יהיה היום.',
    POOF: 'פוף',
    '{n} CRUMBS COUNT!': '{n} פירורים נספרים!',
    'A CRUMB COUNTS!': 'פירור נספר!',
    'WOBBLY SWIPE': 'החלקה עקומה',
    wobbly: 'עקום',
    miss: 'פספוס',
    'SWIPE ACROSS TO CUT': 'החליקו לרוחב כדי לחתוך',
    'CHOP!': 'קיצוץ!',
    'TAP RIGHT ON IT TO CHOP': 'הקישו בדיוק עליו כדי לקצוץ',
    'A crumb counted as a piece. Cut well clear of the ends.':
      'פירור נספר כחתיכה. חתכו רחוק מהקצוות.',
    'Your last swipe cut {n} peanuts at once. Angle it to cross only what you need.':
      'ההחלקה האחרונה חתכה {n} בוטני קלקר בבת אחת. הטו אותה כך שתחצה רק את מה שצריך.',
    'One cut too many. Plan your cuts before you swipe.':
      'חיתוך אחד יותר מדי. תכננו את החיתוכים לפני שמחליקים.',
    ' {n} swipes missed: start and finish outside the piece.':
      ' {n} החלקות פספסו: התחילו וסיימו מחוץ לחתיכה.',
    ' {n} swipe missed: start and finish outside the piece.':
      ' החלקה אחת פספסה: התחילו וסיימו מחוץ לחתיכה.',
    'You needed {n} more cuts. Start swiping sooner.':
      'חסרו לכם עוד {n} חיתוכים. התחילו להחליק מוקדם יותר.',
    'You needed {n} more cut. Start swiping sooner.':
      'חסר לכם עוד חיתוך אחד. התחילו להחליק מוקדם יותר.',
    'Lopsided pieces cost respect. The dashed lines show where even cuts go.':
      'חתיכות לא שוות עולות בכבוד. הקווים המקווקווים מראים איפה עוברים חיתוכים שווים.',
    'Lopsided pieces cost respect. Cut each peanut through its middle.':
      'חתיכות לא שוות עולות בכבוד. חתכו כל בוטן קלקר באמצע.',
    'Too slow: they want it done with time to spare. Plan your cuts, then go.':
      'לאט מדי: הם רוצים שתסיימו עם זמן בצד. תכננו את החיתוכים, ואז קדימה.',
    'Wobbly swipes cost respect: keep your finger in a straight line.':
      'החלקות עקומות עולות בכבוד: שמרו על האצבע בקו ישר.',
    'Par was {par} cuts, you used {cuts}. One swipe can cut two things in a row.':
      'הפאר היה {par} חיתוכים, השתמשתם ב-{cuts}. החלקה אחת יכולה לחתוך שני דברים ברצף.',
    'Clean! More pieces, cut evenly, win the most respect.':
      'נקי! יותר חתיכות, חתוכות שווה, מזכות בהכי הרבה כבוד.',
    'streak {n}': 'רצף {n}',
    'NEW COMBO! {name} +{n}': 'קומבו חדש! {name} +{n}',
    'STREAK x{n}': 'רצף x{n}',
    MIRROR: 'מראה',
    PARALLEL: 'מקביל',
    SQUARE: 'ריבוע',
    QUICKDRAW: 'שליפה מהירה',
    LIGHTNING: 'ברק',
    DAIKON: 'דאיקון',
    FOAM: 'קלקר',
    'OK +{points} EVEN {percent}%': 'בסדר +{points} שווה {percent}%',
    ' PAR': ' פאר',
    exact: 'מדויק',
    par: 'פאר',
    even: 'שווה',
    lopsided: 'לא שווה',
    slow: 'לאט',
    'too many': 'יותר מדי',
    'time up': 'נגמר הזמן',
    'TOO MANY: {n}': 'יותר מדי: {n}',
    'TIME UP: {n}': 'נגמר הזמן: {n}',
    'ONE SHORT!': 'חסר אחד!',
    "{shop} won't have you back today.": '{shop} לא תקבל אתכם שוב היום.',
    'You clearly know knives.': 'רואים שאתם מבינים בסכינים.',
    'Well? How did it feel?': 'נו? איך זה הרגיש?',
    'Hm. Maybe something simpler?': 'המם. אולי משהו פשוט יותר?',
    "That's enough testing for today. Buy it, or try another shop.":
      'מספיק ניסיונות להיום. קנו אותה, או נסו חנות אחרת.',
    'Between us... {clue}': 'בינינו... {clue}',
    'You have good hands. Let me bring something out from the back...':
      'יש לכם ידיים טובות. תנו לי להוציא משהו מהחדר האחורי...',
    '{shop} pulls the shutter down behind you.': '{shop} מורידה את התריס מאחוריכם.',
    'Back on the street.': 'חזרה ברחוב.',
    RESPECT: 'כבוד',
    'TEST {n}/{of}': 'ניסיון {n}/{of}',
    'CUT INTO {n}': 'חתכו ל-{n}',
    'SWIPE ACROSS, OR TAP TO CHOP': 'החליקו לרוחב, או הקישו לקיצוץ',
    'PACKING PEANUT': 'בוטן קלקר',
    'PIECES {n}/{of}': 'חתיכות {n}/{of}',
    '  {n} TO GO': '  נשארו {n}',
    'CUTS {cuts} PAR {par}': 'חיתוכים {cuts} פאר {par}',
    '- - - EVEN CUTS': '- - - חיתוכים שווים',
    'EXACT!': 'מדויק!',
    'Test a knife in a shop to learn its quality.': 'נסו סכין בחנות כדי לגלות את האיכות שלה.',
    ' {n} shops not tried yet.': ' {n} חנויות שעוד לא ניסיתם.',
    ' {n} shop not tried yet.': ' חנות אחת שעוד לא ניסיתם.',
    "Best tried so far: {shop} (master's knife), quality {quality}.":
      'הכי טובה שניסיתם עד עכשיו: {shop} (סכין אומן), איכות {quality}.',
    'Best tried so far: {shop}, quality {quality}.':
      'הכי טובה שניסיתם עד עכשיו: {shop}, איכות {quality}.',
    ' They remember you...': ' זוכרים אתכם שם...',
    ' They like you.': ' מחבבים אתכם שם.',
    'CALL IT A DAY': 'לסיים את היום',
    '{time}. {n} min walk to any shop.': '{time}. {n} דקות הליכה לכל חנות.',
    'LONG: CUTS RUN ON': 'ארוכה: החיתוך ממשיך הלאה',
    'STOPS AT YOUR FINGER': 'נעצרת באצבע',
    'TAP CHOP': 'הקשה = קיצוץ',
    "The master's knife is out!": 'סכין האומן בחוץ!',
    "Master's knife at RESPECT {n}.": 'סכין אומן בכבוד {n}.',
    '"{say}" {keeper}. Shuts {close}. RESPECT {respect}/100. {goal} Tests left: {left}.':
      '"{say}" {keeper}. נסגר ב-{close}. כבוד {respect}/100. {goal} ניסיונות שנשארו: {left}.',
    "MASTER'S KNIFE": 'סכין אומן',
    'QUALITY {n}': 'איכות {n}',
    'QUALITY ? (test it)': 'איכות ? (נסו אותה)',
    'TEST {n}m': "לנסות {n} דק'",
    'NO MORE TESTS': 'אין עוד ניסיונות',
    'NO TIME': 'אין זמן',
    'TRY IT FIRST': 'קודם נסו אותה',
    "THE MASTER'S KNIFE!": 'סכין האומן!',
    'BOUGHT. BARELY.': 'נקנתה. בקושי.',
    'BOUGHT!': 'נקנתה!',
    "The master's knife, from the back room! ": 'סכין האומן, מהחדר האחורי! ',
    'They bowed you out of the shop.': 'ליוו אתכם בקידות אל מחוץ לחנות.',
    'They sold it to you with a long sigh.': 'מכרו לכם אותה באנחה ארוכה.',
    'They wrapped it politely.': 'עטפו אותה בנימוס.',
    'A {knife} from {shop}, quality {quality}. {wrap}': '{knife} מ{shop}, איכות {quality}. {wrap}',
    'EMPTY-HANDED': 'בידיים ריקות',
    'Shown the door by {n} shops. Word travels fast on Kappabashi. Home with no knife.':
      'הראו לכם את הדלת ב-{n} חנויות. שמועות עוברות מהר בקאפאבאשי. הביתה בלי סכין.',
    'Shown the door by {n} shop. Word travels fast on Kappabashi. Home with no knife.':
      'הראו לכם את הדלת בחנות אחת. שמועות עוברות מהר בקאפאבאשי. הביתה בלי סכין.',
    'The shutters came down all along Kappabashi. Home with no knife.':
      'התריסים ירדו לכל אורך קאפאבאשי. הביתה בלי סכין.',
    'COMBOS FOUND {n}/{of}: {list}': 'קומבואים שהתגלו {n}/{of}: {list}',
    'TESTS {tests} · CUTS {cuts} · KNIFE {knife} · BEST {best}':
      'ניסיונות {tests} · חיתוכים {cuts} · סכין {knife} · שיא {best}',
    '{time}. Back out on Kappabashi.': '{time}. חזרה בקאפאבאשי.',
    '{time}. Back out on Kappabashi. Tsubaya was only the first: two more shops, each with its own hours, its own snob and its own {knife}. Which is best?':
      '{time}. חזרה בקאפאבאשי. צובאיה הייתה רק הראשונה: יש עוד שתי חנויות, לכל אחת שעות משלה, סנוב משלה ו{knife} משלה. מי הכי טובה?',
    'Take your time. The knives are not going anywhere.':
      'קחו את הזמן. הסכינים לא הולכות לשום מקום.',
    NAKIRI: 'נאקירי',
    'Square vegetable blade. Tap to chop straight down.':
      'להב ירקות מרובע. הקישו כדי לקצוץ ישר למטה.',
    GYUTO: 'גיוטו',
    'Long blade: every cut carries on past your finger. Hard to control.':
      'להב ארוך: כל חיתוך ממשיך מעבר לאצבע. קשה לשלוט.',
    BUNKA: 'בונקה',
    'Nimble k-tip: cuts stop right at your finger. +2s every cut.':
      'חוד K זריז: החיתוך נעצר בדיוק באצבע. +2s לכל חיתוך.',
    TSUBAYA: 'צובאיה',
    'Over 1,000 knives, quick 15-min tests.': 'יותר מ-1,000 סכינים, ניסיונות זריזים של 15 דקות.',
    'Knife nut in round glasses': 'משוגע לסכינים במשקפיים עגולים',
    'Every steel, every grind. What shall we try?': 'כל פלדה, כל השחזה. מה ננסה?',
    'Hm! Not bad.': 'המם! לא רע.',
    'Clean. You have done this before.': 'נקי. כבר עשיתם את זה פעם.',
    'Oh! The knife liked that.': 'או! הסכין אהבה את זה.',
    'Nice. I may write that down.': 'יפה. אולי ארשום את זה.',
    'Ooh, you did not even squint.': 'אוו, אפילו לא צמצמתם עיניים.',
    'That cut has a future.': 'לחיתוך הזה יש עתיד.',
    'Good. My glasses did not fog up once.': 'טוב. המשקפיים שלי לא התערפלו אפילו פעם.',
    'Oh dear.': 'אוי ואבוי.',
    'That is not how we hold a knife.': 'לא ככה מחזיקים סכין.',
    'You are sawing. Why are you sawing?': 'אתם מנסרים. למה אתם מנסרים?',
    'Please do not wave it, it is not a fan.': 'בבקשה לא לנופף בה, זאת לא מניפה.',
    'My glasses just fogged up in shame.': 'המשקפיים שלי התערפלו מרוב בושה.',
    'Gently. It is a knife, not a hammer.': 'בעדינות. זאת סכין, לא פטיש.',
    'Was that on purpose? Tell me it was not.': 'זה היה בכוונה? תגידו לי שלא.',
    'I have 1,000 knives and not one of them deserves what you just did.':
      'יש לי 1,000 סכינים, ואף אחת מהן לא ראויה למה שעשיתם עכשיו.',
    'You hold that like a TV remote. Out you go, please.':
      'אתם מחזיקים אותה כמו שלט של טלוויזיה. החוצה, בבקשה.',
    'I am going to need to lie down. Please see yourself out.':
      'אני צריך לשכב קצת. צאו בבקשה בעצמכם.',
    'Every knife in here just went a little bit blunt out of sadness.':
      'כל סכין פה נהייתה קצת קהה מרוב עצב.',
    "Our master's knife? The owner traded three good ones for it.":
      'סכין האומן שלנו? הבעלים החליף אותה בשלוש סכינים טובות.',
    'The owner keeps the back-room knife in a box lined with silk. He talks to it.':
      'הבעלים שומר את הסכין מהחדר האחורי בקופסה מרופדת משי. הוא מדבר איתה.',
    "A chef from Osaka once cried when we showed him our master's knife. Happy crying.":
      'שף מאוסקה בכה פעם כשהראינו לו את סכין האומן שלנו. בכי של אושר.',
    "Only twelve customers have held our master's knife. You could be thirteen.":
      'רק שנים עשר לקוחות החזיקו את סכין האומן שלנו. אתם יכולים להיות השלושה עשר.',
    'Our back-room knife has its own little cushion. It is a very good cushion.':
      'לסכין מהחדר האחורי יש כרית קטנה משלה. כרית טובה מאוד.',
    SEISUKE: 'סייסוקה',
    'Named smiths. The snobbiest on the street. Hours vary!':
      'נפחים עם שם. הכי סנובים ברחוב. השעות משתנות!',
    'Sharp young assistant': 'עוזר צעיר וחד',
    'All signed by the smith. Feel that finish.': 'הכול חתום בידי הנפח. תרגישו את הגימור.',
    'Acceptable.': 'קביל.',
    'The smith would approve.': 'הנפח היה מאשר.',
    'Hm. Not entirely shameful.': 'המם. לא לגמרי מביש.',
    'Fine. I will stop frowning. For now.': 'בסדר. אפסיק לקמט את המצח. בינתיים.',
    'The steel is pleased. Do not let it go to your head.': 'הפלדה מרוצה. שלא יעלה לכם לראש.',
    'Adequate. I mean that as a compliment.': 'מספק. אני מתכוון לזה כמחמאה.',
    'The smith nodded. Once.': 'הנפח הנהן. פעם אחת.',
    '*sharp intake of breath*': '*שאיפה חדה של אוויר*',
    'Please. That is a Kurosaki-class edge.': 'בבקשה. זה להב ברמה של קורוסאקי.',
    'The smith felt that. From across town.': 'הנפח הרגיש את זה. מהצד השני של העיר.',
    'You have the hands of a man opening a parcel.': 'יש לכם ידיים של מישהו שפותח חבילה.',
    'Are you cutting, or negotiating with it?': 'אתם חותכים, או מנהלים איתה משא ומתן?',
    'I will pretend I did not see that.': 'אעמיד פנים שלא ראיתי את זה.',
    'That knife cost more than your shoes.': 'הסכין הזאת עלתה יותר מהנעליים שלכם.',
    'We are, ah, closing early. For you.': 'אנחנו, אה, סוגרים מוקדם. בשבילכם.',
    'You have disgraced my master, his master, and the anvil they share.':
      'ביישתם את המורה שלי, את המורה שלו, ואת הסדן המשותף שלהם.',
    'The smith will hear of this. He will weep into his whetstone.':
      'הנפח ישמע על זה. הוא יבכה לתוך אבן ההשחזה שלו.',
    'Kindly leave before the knives notice who touched them.':
      'צאו בבקשה לפני שהסכינים ישימו לב מי נגע בהן.',
    'Do you also open wine bottles with a katana? Please go.':
      'אתם גם פותחים בקבוקי יין עם קטאנה? לכו בבקשה.',
    'I will need to purify this cutting board. With fire. Goodbye.':
      'אצטרך לטהר את קרש החיתוך הזה. באש. שלום.',
    'The smith signs every knife in our back room. Every one.':
      'הנפח חותם על כל סכין בחדר האחורי שלנו. על כל אחת.',
    'Our back-room knife took the smith eleven months. He only spoke to it.':
      'הסכין מהחדר האחורי לקחה לנפח אחד עשר חודשים. הוא דיבר רק איתה.',
    "They say the smith quenched our master's knife in snow from Mount Fuji. They say.":
      "אומרים שהנפח חיסם את סכין האומן שלנו בשלג מהר פוג'י. אומרים.",
    'The back room is locked twice. The second lock is for people like you.':
      'החדר האחורי נעול פעמיים. המנעול השני הוא בשביל אנשים כמוכם.',
    'The smith refuses to sell the back-room knife to anyone who says "awesome".':
      'הנפח מסרב למכור את הסכין מהחדר האחורי למי שאומר "מגניב".',
    'KAMA-ASA': 'קאמה-אסה',
    'Since 1908. Patient and forgiving: +3s every cut.': 'מאז 1908. סבלנית וסלחנית: +3s לכל חיתוך.',
    'Calm lady in indigo': 'גברת רגועה בכחול אינדיגו',
    'Nothing flashy. Just knives that work.': 'שום דבר נוצץ. פשוט סכינים שעובדות.',
    'Nicely done.': 'יפה מאוד.',
    'Good, steady hands.': 'ידיים טובות ויציבות.',
    'Lovely. Like slicing silk.': 'מקסים. כמו לפרוס משי.',
    'My grandmother would have smiled at that.': 'סבתא שלי הייתה מחייכת מזה.',
    'Calm and clean. That is the way.': 'רגוע ונקי. ככה צריך.',
    'There you go, dear.': 'הנה, חמודים.',
    'Mm. Very tidy.': 'ממ. מסודר מאוד.',
    'Mm. Slowly, slowly.': 'ממ. לאט, לאט.',
    'Again, calmer this time.': 'שוב, הפעם ברוגע.',
    'Breathe, dear. The daikon is not going anywhere.': 'לנשום, חמודים. הדאיקון לא הולך לשום מקום.',
    'Oh my. Shall I fetch you a spoon?': 'אוי. להביא לכם כפית?',
    'Softer. You are not angry at it.': 'יותר ברכות. אתם לא כועסים עליו.',
    'Try again. Pretend it is tofu.': 'נסו שוב. דמיינו שזה טופו.',
    'Goodness, the whole counter shook.': 'אלוהים, כל הדלפק רעד.',
    'Perhaps come back after some practice? Some years of practice.':
      'אולי תחזרו אחרי קצת אימון? כמה שנים של אימון.',
    'My grandmother cut better with her eyes closed. In 1952. Goodnight, dear.':
      'סבתא שלי חתכה יותר טוב בעיניים עצומות. ב-1952. לילה טוב, חמודים.',
    'Oh dear. You saw the daikon like it owes you money.':
      'אוי. אתם מנסרים את הדאיקון כאילו הוא חייב לכם כסף.',
    'I think you would be happier with scissors. Lovely scissors.':
      'נראה לי שתהיו מאושרים יותר עם מספריים. מספריים מקסימים.',
    'Our founder is turning in his grave, and he was a calm man.':
      'המייסד שלנו מתהפך בקברו, והוא היה איש רגוע.',
    'Go home, drink some tea, and stay away from sharp things for a while.':
      'לכו הביתה, שתו תה, והתרחקו מדברים חדים לזמן מה.',
    'Ours is old, honest steel. My grandmother cooked with it.':
      'שלנו היא פלדה ישנה והגונה. סבתא שלי בישלה איתה.',
    "Our master's knife has fed four generations. And one very lucky cat.":
      'סכין האומן שלנו האכילה ארבעה דורות. וחתול אחד עם הרבה מזל.',
    'The back-room knife was a wedding present. The marriage did not last. The knife did.':
      'הסכין מהחדר האחורי הייתה מתנת חתונה. הנישואים לא החזיקו מעמד. הסכין כן.',
    "We keep the master's knife wrapped in my grandfather's old apron.":
      'אנחנו שומרים את סכין האומן עטופה בסינר הישן של סבא שלי.',
    'Our back-room knife has never once been in a dishwasher. We checked.':
      'הסכין מהחדר האחורי שלנו לא הייתה אף פעם במדיח. בדקנו.',
    'Between you and me, there is no finer knife on this street. Not anywhere.':
      'בינינו, אין סכין משובחת יותר ברחוב הזה. בשום מקום.',
    'The other shops? They come here to look at ours. Quietly.':
      'החנויות האחרות? הם באים לכאן להסתכל על שלנו. בשקט.',
    'If you find a better knife than ours on this street, I will eat my apron.':
      'אם תמצאו ברחוב הזה סכין טובה משלנו, אני אוכל את הסינר שלי.',
    'Ours is the one the other keepers whisper about.':
      'שלנו היא זאת שבעלי החנויות האחרים מתלחשים עליה.',
    'Very fine. But they say {best} keeps something finer in the back.':
      'משובחת מאוד. אבל אומרים שב{best} שומרים משהו משובח יותר מאחור.',
    'Ours is excellent. {best} has better. Do not tell them I said that.':
      'שלנו מצוינת. ב{best} יש טובה יותר. אל תגידו להם שאמרתי.',
    'Second best on the street. {best} beat us. We do not talk about {best}.':
      'השנייה הכי טובה ברחוב. {best} ניצחו אותנו. אנחנו לא מדברים על {best}.',
    'Lovely knife. Still, I would go and charm {best} if I were you.':
      'סכין מקסימה. ובכל זאת, במקומכם הייתי הולך להקסים את {best}.',
    'An honest knife, not a show piece. Both the others keep finer ones.':
      'סכין הגונה, לא פריט לתצוגה. בשתי האחרות שומרים משובחות יותר.',
    'Ours is the humble one. If you want the best, try {best}.':
      'שלנו היא הצנועה. אם אתם רוצים את הכי טובה, נסו את {best}.',
    'Honestly? {best} has the knife you want. Ours is for cooking, not showing off.':
      'בכנות? ב{best} יש את הסכין שאתם רוצים. שלנו היא לבישול, לא להשוויץ.',
    'We are not the shop for treasures. {best} is. Ours is for Tuesday dinners.':
      'אנחנו לא החנות לאוצרות. {best} כן. שלנו היא לארוחות של יום שלישי.',
    'Oh, I can tell you put your knives in the dishwasher. These are not for you.':
      'אה, רואים עליכם שאתם שמים סכינים במדיח. אלה לא בשבילכם.',
    'There is a 100-yen shop round the corner. Their peelers are very forgiving.':
      'יש חנות של 100 ין מעבר לפינה. הקולפנים שלהם סלחניים מאוד.',
    'Maybe you should try buying your knives at Don Quijote.':
      'אולי כדאי שתקנו סכינים בדון קיחוטה.',
  },
});
