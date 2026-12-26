// 目的地検索。同梱した全国の施設データを端末内で検索し、オンラインの施設・住所検索と合わせる。
(() => {
  'use strict';
  /* ---------- 表記ゆれの吸収 ---------- */
  const NUM = { 〇: 0, 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
  const OLD = { 澤: '沢', 髙: '高', 國: '国', 龍: '竜', 瀧: '滝', 廣: '広', 藏: '蔵', 邊: '辺', 邉: '辺', 齋: '斎', 齊: '斉', 舘: '館', 嶋: '島', 﨑: '崎', 壽: '寿', 驛: '駅', 縣: '県', 濱: '浜', 櫻: '桜', 眞: '真', 圓: '円', 峯: '峰', 礒: '磯', 苺: 'いちご', 珈: 'こー', 琲: 'ひー' };
  const O_ROW = 'おこそとのほもよろごぞどぼぽょ', U_ROW = 'うくすつぬふむゆるぐずぶぷゅ', E_ROW = 'えけせてねへめれげぜでべぺ';
  // 名前の比較用：全半角・大小・カナ・旧字・漢数字・記号の違いを無視する。
  function key(text) {
    return String(text || '').normalize('NFKC').toLowerCase()
      .replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 96)).replace(/ゖ/g, 'け').replace(/ゕ/g, 'か')
      .replace(/[^\p{L}\p{N}ー]/gu, '')
      .replace(/([一二三四五六七八九])?十([一二三四五六七八九])?/g, (_, a, b) => String((a ? NUM[a] : 1) * 10 + (b ? NUM[b] : 0)))
      .replace(/[〇一二三四五六七八九]/g, c => NUM[c]).replace(/./gu, c => OLD[c] || c);
  }
  // 読みの比較用：長音・づ/ず・小さい文字の違いも無視する。
  function sound(text) {
    const s = key(text).replace(/ゔぁ/g, 'ば').replace(/ゔぃ/g, 'び').replace(/ゔぇ/g, 'べ').replace(/ゔぉ/g, 'ぼ').replace(/ゔ/g, 'ぶ').replace(/づ/g, 'ず').replace(/ぢ/g, 'じ').replace(/を/g, 'お');
    let out = '';
    for (const c of s) {
      const last = out[out.length - 1];
      if (c === 'ー') continue;
      if (last && ((c === 'う' && (O_ROW.includes(last) || U_ROW.includes(last))) || (c === 'お' && O_ROW.includes(last)) || (c === 'い' && E_ROW.includes(last)))) continue;
      out += c;
    }
    return out;
  }
  const ROMA = {};
  for (const [c, kana] of Object.entries({ '': 'あいうえお', k: 'かきくけこ', s: 'さしすせそ', t: 'たちつてと', n: 'なにぬねの', h: 'はひふへほ', m: 'まみむめも', r: 'らりるれろ', g: 'がぎぐげご', z: 'ざじずぜぞ', d: 'だぢづでど', b: 'ばびぶべぼ', p: 'ぱぴぷぺぽ' })) [...'aiueo'].forEach((v, i) => { ROMA[c + v] = kana[i]; });
  for (const [c, i] of Object.entries({ ky: 'き', sy: 'し', sh: 'し', ty: 'ち', ch: 'ち', ny: 'に', hy: 'ひ', my: 'み', ry: 'り', gy: 'ぎ', jy: 'じ', zy: 'じ', j: 'じ', by: 'び', py: 'ぴ' })) { ROMA[c + 'a'] = i + 'ゃ'; ROMA[c + 'u'] = i + 'ゅ'; ROMA[c + 'o'] = i + 'ょ'; ROMA[c + 'e'] = i + 'ぇ'; }
  Object.assign(ROMA, { shi: 'し', chi: 'ち', tsu: 'つ', ji: 'じ', fu: 'ふ', fa: 'ふぁ', fi: 'ふぃ', fe: 'ふぇ', fo: 'ふぉ', ya: 'や', yu: 'ゆ', yo: 'よ', wa: 'わ', wo: 'お', la: 'ら', li: 'り', lu: 'る', le: 'れ', lo: 'ろ', va: 'ば', vi: 'び', vu: 'ぶ', ve: 'べ', vo: 'ぼ', ca: 'か', co: 'こ', cu: 'く' });
  function romaji(text) {
    const s = text.normalize('NFKC').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z]/g, '');
    let out = '', i = 0;
    while (i < s.length) {
      if (s[i] === s[i + 1] && !'aiueon'.includes(s[i])) { out += 'っ'; i++; continue; }
      if (s.startsWith('tch', i)) { out += 'っ'; i++; continue; }
      const n = [3, 2, 1].find(size => ROMA[s.slice(i, i + size)]);
      if (n) { out += ROMA[s.slice(i, i + n)]; i += n; continue; }
      if (s[i] === 'n' || (s[i] === 'm' && /[bmp]/.test(s[i + 1] || ''))) { out += 'ん'; i += s[i + 1] === "'" ? 2 : 1; continue; }
      if (s[i] === 'h') { i++; continue; }
      return '';
    }
    return out;
  }

  /* ---------- 通称とジャンル ---------- */
  const ALIASES = [
    ['札幌駅', '札駅', 'さつえき'], ['新千歳空港', '新千歳', '千歳空港', 'ちとせくうこう', 'CTS'], ['エスコンフィールドHOKKAIDO', 'エスコン', 'エスコンフィールド', 'エスコンフィールド北海道', 'ファイターズ球場', '日ハム球場', 'ボールパーク', 'Fビレッジ', '北海道ボールパーク'],
    ['札幌ドーム', '札ドーム', 'プレミストドーム', '大和ハウスプレミストドーム'], ['旭山動物園', '旭川動物園', '旭山zoo', '旭山', 'あさひやま'], ['円山動物園', '札幌動物園'], ['おたる水族館', '小樽水族館'],
    ['白い恋人パーク', '白恋', '白い恋人'], ['北海道庁旧本庁舎', '赤レンガ庁舎', '赤れんが庁舎', '道庁赤レンガ'], ['札幌市時計台', '時計台'], ['さっぽろテレビ塔', 'テレビ塔', '札幌テレビ塔'], ['青い池', '美瑛の青い池', '白金青い池'],
    ['もいわ山', '藻岩山', '札幌夜景', 'もいわやまロープウェイ'], ['三井アウトレットパーク札幌北広島', '三井アウトレット', 'アウトレット', '北広島アウトレット'], ['千歳アウトレットモール・レラ', 'レラ', '千歳アウトレット'],
    ['函館山', '函館夜景', '函館の夜景'], ['摩周湖', 'ましゅうこ'], ['ファーム富田', 'ラベンダー畑', '富良野ラベンダー'], ['ニッカウヰスキー余市蒸溜所', 'ニッカ', 'ニッカウイスキー', '余市蒸留所'], ['北海道神宮', '円山神社'], ['五稜郭', '五稜郭公園', '五稜郭タワー'],
    ['サッポロビール園', 'ビール園'], ['モエレ沼公園', 'モエレ沼', 'モエレ'], ['国営滝野すずらん丘陵公園', '滝野公園', '滝野すずらん'], ['登別地獄谷', '地獄谷'], ['ルスツリゾート', 'ルスツ', 'ルスツ遊園地'], ['星野リゾートトマム', 'トマム', '雲海テラス'], ['札幌市民交流プラザ', '交流プラザ'], ['北海道大学', '北大', 'ほくだい'], ['ウポポイ', '民族共生象徴空間'], ['札幌医科大学附属病院', '札幌医大', '札医大', '医大病院']
    , ['東京ディズニーランド', 'ディズニーランド', 'ディズニー', 'TDL', '東京ディズニー'], ['東京ディズニーシー', 'ディズニーシー', 'TDS'], ['ユニバーサル・スタジオ・ジャパン', 'USJ', 'ユニバ', 'ユニバーサル', 'ユニバーサルスタジオ'], ['東京スカイツリー', 'スカイツリー'], ['東京国際空港', '羽田空港', '羽田', 'HND'], ['成田国際空港', '成田空港', '成田', 'NRT'], ['関西国際空港', '関空', '関西空港', 'KIX'], ['大阪国際空港', '伊丹空港', '伊丹', 'ITM'], ['中部国際空港', 'セントレア', '中部空港', '名古屋空港', 'NGO'], ['福岡空港', 'FUK'], ['那覇空港', '沖縄空港', 'OKA'],
    ['恩賜上野動物園', '上野動物園'], ['沖縄美ら海水族館', '美ら海水族館', 'ちゅらうみ水族館', '美ら海', 'ちゅらうみ'], ['新江ノ島水族館', 'えのすい', '江ノ島水族館'], ['海遊館', '大阪水族館'], ['横浜・八景島シーパラダイス', '八景島', 'シーパラ', '八景島シーパラダイス'], ['鹿苑寺', '金閣寺', '金閣'], ['慈照寺', '銀閣寺', '銀閣'], ['清水寺', 'きよみずでら'], ['伏見稲荷大社', '伏見稲荷', '千本鳥居'], ['厳島神社', '宮島'], ['伊勢神宮', 'お伊勢さん', '伊勢神宮内宮'], ['浅草寺', '雷門'], ['原爆ドーム', '広島平和記念碑'], ['富士急ハイランド', '富士急'], ['長島スパーランド', 'ナガシマスパーランド', 'ナガスパ'], ['ナガシマリゾート', '長島リゾート'], ['ハウステンボス', 'ハウテン'], ['東京ビッグサイト', '東京国際展示場', 'ビッグサイト'], ['幕張メッセ', '幕張'], ['さいたまスーパーアリーナ', 'たまアリ'], ['日本武道館', '武道館'], ['阪神甲子園球場', '甲子園', '甲子園球場'], ['明治神宮野球場', '神宮球場'], ['横浜中華街', '中華街'], ['横浜赤レンガ倉庫', '赤レンガ倉庫', '赤レンガ'], ['江の島', '江ノ島'], ['アドベンチャーワールド', 'アドベンチャー'], ['草津温泉', '草津'], ['箱根湯本', '箱根']
    , ['運転免許試験場', '免許センター', '免許試験場', '運転免許センター']
  ].map(list => list.map(key));
  // チェーン店などの略称
  const NICKNAMES = new Map(Object.entries({ マック: 'マクドナルド', マクド: 'マクドナルド', スタバ: 'スターバックス', ケンタ: 'ケンタッキー', ミスド: 'ミスタードーナツ', モス: 'モスバーガー', セイコマ: 'セイコーマート', セコマ: 'セイコーマート', セブン: 'セブン-イレブン', ファミマ: 'ファミリーマート', ドンキ: 'ドン・キホーテ', メガドンキ: 'MEGAドン・キホーテ', ヤマダ: 'ヤマダデンキ', びくドン: 'びっくりドンキー', ビクドン: 'びっくりドンキー', ツルハ: 'ツルハドラッグ', サツドラ: 'サツドラ', 業スー: '業務スーパー', トライアル: 'トライアル', ラルズ: 'ラルズマート', コープ: 'コープさっぽろ', ENEOS: 'エネオス', ユニクロ: 'ユニクロ', パルコ: 'PARCO', ブックオフ: 'BOOKOFF', コメダ: 'コメダ珈琲', サイゼ: 'サイゼリヤ', ルタオ: 'ルタオ', 牛角: '牛角' }).map(([a, b]) => [key(a), b]));
  // [表示名, 検索語, 種別の正規表現, 名前の正規表現]
  const GENRES = [
    ['ラーメン', 'ラーメン らーめん 拉麺 らあめん 味噌ラーメン ramen', /cuisine=[^|]*ramen/, /ラーメン|らーめん|拉麺|らぁ麺|らあめん|らぅめん|麺屋|麺処/],
    ['回転寿司', '回転寿司 回転ずし 回転すし', null, /回転|トリトン|根室花まる|なごやか亭|スシロー|くら寿司|はま寿司|かっぱ寿司|函太郎|とっぴー|ちょいす|まつりや|まつりば/],
    ['寿司', '寿司 すし 鮨 お寿司 sushi', /cuisine=[^|]*sushi/, /寿司|鮨|すし|寿し|スシロー/],
    ['スープカレー', 'スープカレー soupcurry', null, /スープカレー|soup ?curry|スープカリー/i], ['カレー', 'カレー curry', /cuisine=[^|]*(curry|indian)/, /カレー|カリー|curry/i],
    ['ジンギスカン', 'ジンギスカン 成吉思汗 ラム肉', /cuisine=[^|]*(jingisukan|genghis|lamb)/, /ジンギスカン|成吉思汗|ひつじ|羊/],
    ['焼肉', '焼肉 焼き肉 ホルモン', /cuisine=[^|]*(yakiniku|korean_bbq|barbecue|bbq)/, /焼肉|焼き肉|ホルモン|牛角|カルビ/],
    ['海鮮・海鮮丼', '海鮮 海鮮丼 かに 蟹 カニ シーフード', /cuisine=[^|]*(seafood|fish)|shop=seafood/, /海鮮|かに|カニ|蟹|漁師|浜焼/],
    ['そば', 'そば 蕎麦 お蕎麦 soba', /cuisine=[^|]*soba/, /そば|蕎麦/], ['うどん', 'うどん udon', /cuisine=[^|]*udon/, /うどん/], ['とんかつ', 'とんかつ カツ丼 豚丼', /cuisine=[^|]*tonkatsu/, /とんかつ|カツ|豚丼/],
    ['ハンバーガー', 'ハンバーガー バーガー', /cuisine=[^|]*burger/, /バーガー|マクドナルド|burger/i], ['ピザ・イタリアン', 'ピザ イタリアン パスタ', /cuisine=[^|]*(pizza|italian|pasta)/, /ピザ|ピッツァ|パスタ|イタリアン/],
    ['中華料理', '中華 中華料理 餃子', /cuisine=[^|]*(chinese|gyoza)/, /中華|餃子|飯店/], ['ファミレス', 'ファミレス ファミリーレストラン', null, /ガスト|サイゼリヤ|ココス|ビッグボーイ|びっくりドンキー|ジョイフル|バーミヤン|デニーズ|とんでん|ビクトリアステーション/],
    ['居酒屋・バー', '居酒屋 飲み屋 バー 酒場 izakaya', /amenity=(bar|pub)|cuisine=[^|]*izakaya/, /居酒屋|酒場|炉端/], ['カフェ・喫茶店', 'カフェ 喫茶店 喫茶 コーヒー cafe 珈琲', /amenity=cafe/, /カフェ|喫茶|珈琲|コーヒー|cafe|coffee/i],
    ['スイーツ・アイス', 'スイーツ ケーキ アイス ソフトクリーム デザート お菓子 ジェラート', /amenity=ice_cream|shop=(confectionery|pastry|ice_cream|chocolate)/, /スイーツ|ケーキ|ジェラート|アイス|ソフトクリーム|六花亭|ルタオ|LeTAO|菓子/i], ['パン屋', 'パン屋 パン ベーカリー', /shop=bakery/, /ベーカリー|パン工房|パン屋/],
    ['食事・レストラン', 'レストラン 食事 ご飯 ごはん ランチ ディナー 昼ごはん 晩ごはん グルメ 飲食店 食堂', /amenity=(restaurant|fast_food|food_court)/, /食堂|レストラン/],
    ['コンビニ', 'コンビニ コンビニエンスストア', /shop=convenience/, null], ['スーパー', 'スーパー スーパーマーケット 食料品', /shop=supermarket/, null], ['ドラッグストア・薬局', '薬局 ドラッグストア 薬 薬屋', /amenity=pharmacy|shop=chemist/, /薬局|ドラッグ/],
    ['ショッピングモール', 'ショッピングモール モール ショッピング 買い物 デパート 百貨店 アウトレットモール', /shop=(mall|department_store)/, /ショッピング|モール|アウトレット/], ['ホームセンター', 'ホームセンター', /shop=(doityourself|hardware)/, /ホーマック|DCM|コメリ/], ['100円ショップ', '100均 百均 100円ショップ 100円ショップ', null, /ダイソー|セリア|キャンドゥ|100円|daiso/i], ['家電量販店', '家電 電気屋 家電量販店', /shop=electronics/, /電器|ヤマダ電機|ケーズデンキ|ヨドバシ|ビックカメラ/], ['本屋', '本屋 書店', /shop=books/, /書店|書房/], ['お土産', 'お土産 土産 おみやげ', /shop=gift/, /土産|みやげ/],
    ['温泉・銭湯', '温泉 銭湯 日帰り温泉 お風呂 サウナ スパ 風呂 onsen', /amenity=public_bath|natural=hot_spring/, /温泉(?!.*(神社|郵便|小学|中学|駐在|交番|駅|橋|線|IC|スキー))|銭湯|の湯|サウナ|(^|[^ァ-ヶー])スパ($|[^ァ-ヶー])/, /専用|cuisine=|shop=|amenity=(restaurant|cafe|post_office|police|place_of_worship|fuel|clinic|school)|railway=|natural=(peak|water)|waterway=|highway=/], ['ホテル・宿', 'ホテル 宿 旅館 宿泊 民宿 ペンション hotel', /tourism=(hotel|hostel|guest_house|motel|chalet|apartment)/, null],
    ['道の駅', '道の駅 みちのえき', null, /道の駅/], ['ガソリンスタンド', 'ガソリンスタンド ガソスタ ガソリン 給油 gs スタンド', /amenity=fuel/, null], ['サービスエリア・PA', 'サービスエリア パーキングエリア sa pa', /highway=(services|rest_area)/, null], ['インターチェンジ', 'インターチェンジ インター ic', /highway=motorway_junction/, null],
    ['駅', '駅 電車 jr 地下鉄', /railway=(station|halt)/, null], ['空港', '空港 飛行場', /aeroway=(aerodrome|terminal)/, /空港/], ['フェリー乗り場', 'フェリー フェリーターミナル 港', /amenity=ferry_terminal/, /フェリー/], ['バスターミナル', 'バスターミナル バス停', /amenity=bus_station/, /バスターミナル/],
    ['動物園', '動物園 zoo', /tourism=zoo/, /動物園/], ['水族館', '水族館', /tourism=aquarium/, /水族館/], ['遊園地', '遊園地 テーマパーク', /tourism=theme_park|leisure=water_park/, /遊園地/], ['観光スポット', '観光 観光地 観光スポット 名所 デート ドライブ 遊ぶ 遊び場 絶景', /tourism=(attraction|viewpoint|zoo|aquarium|theme_park|museum)/, null],
    ['美術館・博物館', '美術館 博物館 資料館 ミュージアム', /tourism=(museum|gallery)/, /美術館|博物館|資料館|記念館/], ['展望台・夜景', '展望台 夜景 景色 展望', /tourism=viewpoint/, /展望/], ['公園', '公園 こうえん 広場', /leisure=(park|garden|nature_reserve)/, null], ['キャンプ場', 'キャンプ場 キャンプ オートキャンプ バーベキュー bbq', /tourism=(camp_site|caravan_site)/, /キャンプ場/],
    ['スキー場', 'スキー場 スキー スノボ スノーボード ゲレンデ ski', /landuse=winter_sports|leisure=ski_resort/, /スキー場|スノーパーク|スキーリゾート/], ['ゴルフ場', 'ゴルフ場 ゴルフ', /leisure=golf_course/, /カントリークラブ|ゴルフ/], ['海水浴場・ビーチ', '海 海水浴場 海水浴 ビーチ 砂浜', /natural=beach/, /海水浴場|ビーチ|海浜/], ['湖・沼', '湖 沼 池', /natural=water/, /湖|沼/], ['滝', '滝 たき', /waterway=waterfall|natural=waterfall/, /滝$/], ['岬', '岬 みさき', /natural=cape/, /岬/], ['山', '山 登山 峠', /natural=(peak|volcano)/, null], ['灯台', '灯台', /man_made=lighthouse/, /灯台/], ['ダム', 'ダム', /waterway=dam/, /ダム/],
    ['牧場', '牧場', null, /牧場|ファーム/], ['ワイナリー・酒蔵', 'ワイナリー ワイン 酒蔵 蒸留所 ビール工場', /craft=(winery|brewery|distillery)/, /ワイナリー|酒造|蒸溜所|蒸留所|ビール園/],
    ['映画館', '映画館 映画 シネマ', /amenity=cinema/, /シネマ|映画館/], ['カラオケ', 'カラオケ', /amenity=karaoke_box/, /カラオケ|まねきねこ/], ['ボウリング場', 'ボウリング ボーリング', /leisure=bowling_alley/, /ボウル|ボウリング/], ['ゲームセンター', 'ゲームセンター ゲーセン', /leisure=amusement_arcade/, /ゲームセンター|GiGO|ラウンドワン/], ['ジム・体育館', 'ジム 体育館 フィットネス スポーツジム プール', /leisure=(fitness_centre|sports_centre|swimming_pool)/, /体育館|プール/], ['スタジアム', 'スタジアム 球場 競技場 野球場', /leisure=stadium/, /球場|競技場|スタジアム/],
    ['病院', '病院 クリニック 医院 救急', /amenity=(hospital|clinic|doctors)/, /病院|クリニック|医院/, /歯科|デンタル|動物|ペット|dentist|veterinary|shop=/], ['歯科', '歯医者 歯科', /amenity=dentist/, /歯科/], ['郵便局', '郵便局 ゆうびんきょく', /amenity=post_office/, null], ['銀行', '銀行 atm 信金', /amenity=bank/, /銀行|信用金庫/], ['警察・免許', '警察 交番 警察署', /amenity=police/, /警察|交番|運転免許/], ['役所', '市役所 役所 役場 区役所 町役場', /amenity=townhall/, /市役所|区役所|役場/], ['図書館', '図書館', /amenity=library/, /図書館/], ['学校', '学校 小学校 中学校 高校', /amenity=school/, null], ['大学', '大学 専門学校', /amenity=(university|college)/, /大学/], ['神社・お寺', '神社 お寺 寺 初詣 御朱印', /amenity=place_of_worship/, /神社|神宮|寺$/], ['レンタカー', 'レンタカー', /amenity=car_rental/, /レンタカー/], ['美容室', '美容室 床屋 美容院 理容', /shop=hairdresser/, null], ['服屋', '服 服屋 洋服 アパレル', /shop=clothes/, null], ['釣具店', '釣具 釣り', /shop=fishing/, /釣具/], ['車の店', '車屋 ディーラー カー用品 タイヤ', /shop=(car|car_parts|car_repair|tyres)/, null]
  ].map(([label, words, tags, name, not]) => ({ label, words: new Set(words.split(' ').map(key)), tags, name, not }));
  const genreOf = word => GENRES.find(genre => genre.words.has(word));

  /* ---------- 同梱データ ---------- */
  // places/index.json … 全国の主な場所（駅・空港・観光地など）と市区町村　　places/000.json〜 … 地域ごとの細かい場所（お店・公園など）
  // 細かい場所は、地図の近くと、言葉に出てきた地域の分だけを読み込む。
  const DIR = './places/', VERSION = '56', NEAR_COUNT = 40000, KEEP = 14;
  let dataPromise, data; const tiles = new Map();
  async function json(path) { const response = await fetch(path); if (!response.ok) throw Error('施設データを読み込めませんでした。'); return response.json(); }
  const km = (a, b) => { const x = (a.lng - b.lng) * Math.cos(a.lat * Math.PI / 180), y = a.lat - b.lat; return Math.sqrt(x * x + y * y) * 111.2; };
  function load() {
    return dataPromise || (dataPromise = json(DIR + 'index.json?v=' + VERSION).then(raw => {
      data = { base: [], places: [], areas: new Map(), maxArea: 12, prefs: raw.prefs, day: raw.checkedAt, aliased: new Set(), tiles: raw.tiles.map(([name, south, west, north, east, count]) => ({ name, count, south: south / 1e5, west: west / 1e5, north: north / 1e5, east: east / 1e5 })) };
      for (const [full, read, lat, lng] of raw.areas) {
        const pref = full.slice(0, 2), name = full.slice(2), area = { rank: 9, pref, city: name, lat: lat / 1e5, lng: lng / 1e5, label: name };
        const ward = name.replace(/^.+?市(?=.+区$)/, ''), short = ward.replace(/[市町村区]$/, ''), shortRead = read.replace(/(し|ちょう|まち|むら|そん|く)$/, '');
        for (const word of new Set([name, ward, short, name.replace(/[市町村区]$/, ''), read, ward === name ? shortRead : ''].map(key))) addArea(word, area);
      }
      raw.capitals.forEach(([lat, lng], i) => { const pref = String(i + 1).padStart(2, '0'), name = raw.prefs[i], area = { rank: 8, pref, city: '', lat: lat / 1e5, lng: lng / 1e5, label: name }; for (const word of new Set([name, name.replace(/[都府県]$/, '')])) addArea(key(word), area); });
      data.base = build(raw, true); data.places = data.base; return data;
    }).catch(error => { dataPromise = null; throw error; }));
  }
  function addArea(word, area) { if (word.length < 2) return; const list = data.areas.get(word); if (list) list.push(area); else data.areas.set(word, [area]); }
  // 同じ名前の地域（中央区・府中など）は、大きい地域と近い地域を優先する。
  function areaOf(word, center) { let best = null, top = -Infinity; for (const area of data.areas.get(word) || []) { const score = area.rank - Math.log2(1 + km(area, center)) * .8; if (score > top) { top = score; best = area; } } return best; }
  function build(raw, whole) {
    const cities = raw.cities.map(text => ({ pref: text.slice(0, 2), city: text.slice(2), area: data.prefs[+text.slice(0, 2) - 1] + ' ' + text.slice(2), key: key(data.prefs[+text.slice(0, 2) - 1] + text.slice(2)) }));
    const places = raw.places.map(([name, read, lat, lng, type, city, weight, extra, phone]) => {
      const place = { name, lat: lat / 1e5, lng: lng / 1e5, tags: raw.types[type], where: cities[city], weight, phone: phone || '' };
      place.key = key(name); place.sound = sound(read || name); place.extra = extra ? extra.split('|').map(sound) : [];
      return place;
    });
    const byKey = new Map();
    for (const place of places) { if (!byKey.has(place.key)) byKey.set(place.key, []); byKey.get(place.key).push(place); }
    for (const [canonical, ...names] of ALIASES) {
      if (data.aliased.has(canonical)) continue;
      let hits = byKey.get(canonical) || (canonical.length > 4 || whole ? places.filter(p => p.key.includes(canonical)).slice(0, 2) : []);
      if (!hits.length) hits = names.filter(name => !canonical.startsWith(name)).map(name => byKey.get(name)).find(Boolean) || []; /* 「幕張メッセ」がない所で、幕張駅を代わりにしない */
      if (byKey.has(canonical)) data.aliased.add(canonical);
      for (const place of hits) place.alias = (place.alias || []).concat(canonical, names);
    }
    for (const p of places) {
      if (/railway=station|railway=halt/.test(p.tags)) { const area = { rank: 5, lat: p.lat, lng: p.lng, radius: 1.5, label: p.name }, short = p.key.replace(/駅$/, ''); for (const word of new Set([p.key, short, short + '駅'])) addArea(word, area); }
      else if (/place=(suburb|quarter|village|town|island)/.test(p.tags)) { const area = { rank: 6, lat: p.lat, lng: p.lng, radius: 2.5, label: p.name }; addArea(p.key, area); if (p.sound.length > 2 && p.sound !== p.key) addArea(p.sound, { ...area, rank: 1 }); }
      else if (/natural=(water|cape)/.test(p.tags) && p.weight >= 3 && p.key.length > 2) addArea(p.key, { rank: 4, lat: p.lat, lng: p.lng, radius: 7, label: p.name });
      else if (p.weight >= 6 && p.key.length > 2 && !/shop=/.test(p.tags)) addArea(p.key, { rank: 3, lat: p.lat, lng: p.lng, radius: 3, label: p.name });
    }
    return places;
  }
  // その地点に近い地域のファイルを、近い順に選ぶ。
  function tilesNear(point, count = NEAR_COUNT, limit = 150) {
    const far = tile => km(point, { lat: Math.max(tile.south, Math.min(tile.north, point.lat)), lng: Math.max(tile.west, Math.min(tile.east, point.lng)) });
    const list = data.tiles.map(tile => [far(tile), tile]).filter(item => item[0] <= limit).sort((a, b) => a[0] - b[0]), chosen = [];
    for (const [, tile] of list) { if (count <= 0) break; chosen.push(tile); count -= tile.count; }
    return chosen;
  }
  function tile(item) {
    const old = tiles.get(item.name); if (old) { tiles.delete(item.name); tiles.set(item.name, old); return old.job; }
    const entry = { places: null }; entry.job = json(DIR + item.name + '.json?d=' + data.day).then(raw => { entry.places = build(raw, false); }).catch(() => { tiles.delete(item.name); });
    tiles.set(item.name, entry); return entry.job;
  }
  // 地図の近く（＋言葉に出てきた地域）の場所をそろえる。遅い時は、読めた分だけで先に答える。
  async function prepare(points, wait = 1500, count = NEAR_COUNT, limit = 150) {
    await load();
    const chosen = [...new Set(points.flatMap((point, i) => tilesNear(point, i ? count / 2 : count, limit)))], jobs = Promise.all(chosen.map(tile));
    await (wait ? Promise.race([jobs, new Promise(resolve => setTimeout(resolve, wait))]) : jobs);
    data.places = data.base.concat(...chosen.map(item => tiles.get(item.name)?.places || []));
    for (const name of [...tiles.keys()].slice(0, Math.max(0, tiles.size - Math.max(KEEP, chosen.length)))) if (!chosen.some(item => item.name === name)) tiles.delete(name);
    return data;
  }
  // 貸出場所のすぐ周りの場所（近くの目印用）
  async function around(point) { await load(); const chosen = tilesNear(point, Infinity, .4); await Promise.all(chosen.map(tile)); return data.base.concat(...chosen.map(item => tiles.get(item.name)?.places || [])); }

  /* ---------- 採点 ---------- */
  const pairs = s => { const set = new Set(); if (s.length < 2) set.add(s); for (let i = 0; i < s.length - 1; i++) set.add(s.slice(i, i + 2)); return set; };
  // 入力の文字の並びが、名前にどれだけ含まれるか（打ち間違い用）。
  function similar(set, text) {
    if (!text) return 0;
    let hit = 0; for (const pair of set) if (text.includes(pair)) hit++;
    if (!hit) return 0;
    const cover = hit / set.size, size = Math.max(1, text.length - 1);
    return cover * .75 + (2 * hit / (set.size + size)) * .25;
  }
  function textScore(place, word) {
    const { k, s } = word, has = (text, q) => !text || !q ? 0 : text === q ? 100 : text.startsWith(q) ? 80 + 12 * q.length / text.length : text.includes(q) ? 62 + 16 * q.length / text.length : 0;
    let best = has(place.key, k);
    if (best < 100 && s.length > 1 && (s.length > 2 || k.length <= 2 || s === place.sound)) { const heard = has(place.sound, s) * .98; if (heard > 78 || s.length / place.sound.length >= .34) best = Math.max(best, heard); }
    if (best < 100 && place.alias) for (const alias of place.alias) best = Math.max(best, alias === k || sound(alias) === s ? 99 : k.length > 1 && alias.startsWith(k) ? 86 : 0);
    if (best < 90 && s.length > 2) for (const extra of place.extra) best = Math.max(best, has(extra, word.latin || s) * .95);
    if (best < 100 && /駅$/.test(k) && /railway/.test(place.tags) && place.key.replace(/駅$/, '') === k.slice(0, -1)) best = 100;
    return best;
  }
  // 「アサヒヤマ動物園」のように、かなと漢字が混ざった入力も読みで比べる。
  const READ = { 動物園: 'どうぶつえん', 水族館: 'すいぞくかん', 美術館: 'びじゅつかん', 博物館: 'はくぶつかん', 展望台: 'てんぼうだい', 公園: 'こうえん', 温泉: 'おんせん', 空港: 'くうこう', 神社: 'じんじゃ', 神宮: 'じんぐう', 病院: 'びょういん', 市場: 'いちば', 牧場: 'ぼくじょう', 大学: 'だいがく', 高校: 'こうこう', 運河: 'うんが', 駅: 'えき', 山: 'やま', 湖: 'こ', 岬: 'みさき', 滝: 'たき', 川: 'かわ', 町: 'ちょう' };
  const kana = k => /[ぁ-ん]/.test(k) && /[一-龥]/.test(k) ? Object.entries(READ).reduce((t, [a, b]) => t.replaceAll(a, b), k) : k;
  // 1〜2文字違いの打ち間違いか
  function typo(a, b) {
    const limit = a.length >= 7 ? 2 : a.length >= 4 ? 1 : 0; if (!limit || a === b || Math.abs(a.length - b.length) > limit) return false;
    let row = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) { const next = [i]; let low = i; for (let j = 1; j <= b.length; j++) { next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); low = Math.min(low, next[j]); } if (low > limit) return false; row = next; }
    return row[b.length] <= limit;
  }
  function makeWord(text) {
    const k = key(text), latin = /^[a-z0-9]+$/.test(k) ? k : '';
    return { k, s: latin ? sound(romaji(text)) || k : sound(kana(k)), latin };
  }
  const inArea = (place, area) => area.pref ? place.where.pref === area.pref && (!area.city || place.where.city === area.city || /市$/.test(area.city) && /区$/.test(place.where.city) && place.where.city.startsWith(area.city)) : km(place, area) <= area.radius;
  // 「小樽水族館」「函館のラーメン」などを、地域と探すものに分ける。
  function splitArea(text, center) {
    const found = [], k = key(text);
    for (let n = Math.min(data.maxArea, k.length - 1); n >= 2; n--) { const area = areaOf(k.slice(0, n), center); if (area) { found.push([area, k.slice(n).replace(/^(の|にある|周辺の?|付近の?|近くの?)(?=.)/, '')]); if (found.length > 1) break; } }
    return found;
  }
  const wordsOf = query => query.normalize('NFKC').trim().split(/[\s、,]+/).filter(Boolean);
  function readingsOf(query, center) {
    const readings = [], words = wordsOf(query);
    if (words.length > 1) for (let i = 0; i < words.length; i++) {
      const area = areaOf(key(words[i]).replace(/の$/, ''), center); if (area) readings.push([area, words.filter((_, n) => n !== i).join('')]);
    }
    for (const part of splitArea(query, center)) if (part[1]) readings.push(part);
    return readings;
  }
  function genreHits(genre, center, area) {
    const hits = [];
    for (const place of data.places) {
      if (area && !inArea(place, area)) continue;
      if (/^place=/.test(place.tags) || !((genre.tags && genre.tags.test(place.tags)) || (genre.name && genre.name.test(place.name))) || (genre.not && genre.not.test(place.name + ' ' + place.tags))) continue;
      const distance = km(place, center);
      hits.push({ place, distance, score: 90 - Math.min(40, distance / 4) + place.weight * .8 });
    }
    return hits;
  }
  function local(query, center, limit = 12) {
    if (!data) return { places: [], strong: false, label: '' };
    const whole = makeWord(query); if (!whole.k) return { places: [], strong: false, label: '' };
    const scored = new Map(), add = (place, score) => { if (score > (scored.get(place) || 0)) scored.set(place, score); };
    let label = '';
    // お店は近さを重視し、観光地は名前の一致を重視する。
    const isShop = place => /shop=|amenity=(restaurant|cafe|fast_food|bar|pub|fuel|bank|post_office|pharmacy)/.test(place.tags);
    // 「六花亭」と「六花亭 札幌本店」は同じ店名として扱い、近い順に並べる。
    const rank = (place, score) => isShop(place) ? (score >= 80 ? Math.max(score, 97) : score) + place.weight * .3 - near(place) : score + (score >= 98 && whole.k.length > 2 && !genreOf(whole.k) ? 8 : 0) + place.weight * 2.2 - near(place);
    const near = place => { const n = Math.log2(1 + km(place, center)); return isShop(place) ? Math.min(30, n * 4) : Math.min(16, n * 1.6); };
    // 電話番号
    const digits = query.normalize('NFKC').replace(/[^\d]/g, '');
    if (digits.length >= 9 && /^[\d\s()+‐-]+$/.test(query.normalize('NFKC'))) for (const place of data.places) if (place.phone && place.phone === digits.replace(/^81/, '0')) add(place, 120);
    // 名前・読み・通称（ジャンル名だけの入力では、近い順を優先する）
    const genre = genreOf(whole.k), nick = NICKNAMES.get(whole.k), full = nick && makeWord(nick);
    let named = 0;
    for (const place of data.places) { const score = Math.max(textScore(place, whole) * (genre || full ? .6 : 1), full ? textScore(place, full) : 0); named = Math.max(named, score); if (score) add(place, rank(place, score)); }
    // 空白区切り、または地域＋名前・ジャンル
    const words = wordsOf(query), readings = readingsOf(query, center);
    for (const [area, rest] of readings) {
      const genre = genreOf(key(rest));
      if (genre) { if (named < 90) label = label || area.label + '周辺の' + genre.label; let hits = genreHits(genre, area, area); if (!hits.length) hits = genreHits(genre, area).filter(hit => hit.distance < 25); /* その市区町村にない時は、すぐ近くまで広げる */ for (const hit of hits) add(hit.place, hit.score + 4); }
      const word = makeWord(NICKNAMES.get(key(rest)) || rest); if (word.k.length < 1) continue;
      for (const place of data.places) { if (!inArea(place, area)) continue; const score = textScore(place, word); if (score) add(place, score * .97 + place.weight * 1.6); }
    }
    if (words.length > 1) { const list = words.map(makeWord); for (const place of data.places) { let sum = 0; for (const word of list) { const n = Math.max(textScore(place, word), place.where.key.includes(word.k) ? 70 : 0); if (!n) { sum = 0; break; } sum += n; } if (sum) add(place, sum / list.length * .95 + place.weight - near(place)); } }
    // ジャンルだけ：地図の中心から近い順
    if (genre) { label = genre.label + '（近い順）'; for (const hit of genreHits(genre, center)) add(hit.place, 108 - Math.min(60, hit.distance * 1.2) + hit.place.weight * .15); }
    let list = [...scored].sort((a, b) => b[1] - a[1]), strong = list.length > 0 && list[0][1] >= 60;
    // 打ち間違い：一致が弱い時だけ、似た名前を探す
    if (!strong && whole.k.length >= 3) {
      const a = pairs(whole.k), b = pairs(whole.s), fuzzy = [];
      for (const place of data.places) {
        let score = Math.max(similar(a, place.key), whole.s.length > 3 ? similar(b, place.sound) * .97 : 0);
        if (typo(whole.k, place.key) || typo(whole.s, place.sound)) score = Math.max(score, .85);
        if (place.alias) for (const alias of place.alias) score = Math.max(score, similar(a, alias));
        if (whole.latin && place.extra.length) for (const extra of place.extra) score = Math.max(score, similar(a, extra) * .97);
        if (score >= .55) fuzzy.push([place, score * 55 + place.weight * .8 - near(place) * .3]);
      }
      if (fuzzy.length) { fuzzy.sort((x, y) => y[1] - x[1]); if (!list.length) label = 'もしかして'; list = list.concat(fuzzy).sort((x, y) => y[1] - x[1]); }
    }
    return { places: unique(list.map(([place, score]) => ({ ...result(place), score }))).slice(0, limit), strong, label, weak: !genre && !readings.length && named < 62 };
  }
  const result = place => ({ lat: place.lat, lng: place.lng, name: place.name, area: place.where.area, kind: (place.tags.split('|')[0].split('=')[1] || ''), type: typeLabel(place.tags) });
  function typeLabel(tags) { if (/^place=/.test(tags)) return '地名'; if (/tourism=/.test(tags) && /information|artwork/.test(tags)) return ''; const genre = GENRES.find(g => g.tags && g.label !== '観光スポット' && g.label !== '食事・レストラン' && g.tags.test(tags)) || GENRES.find(g => g.tags && g.tags.test(tags)); return genre ? genre.label : ''; }
  function unique(list) {
    const kept = [];
    for (const item of list) { const k = key(item.name).replace(/駅$/, ''); if (!kept.some(other => other.k === k && km(other.item, item) < (/^(peak|volcano|water|cape)$/.test(item.kind) ? 5 : 1.2))) kept.push({ k, item }); if (kept.length >= 40) break; }
    return kept.map(entry => entry.item);
  }

  /* ---------- 座標・地図リンク・郵便番号 ---------- */
  function coordinates(query) {
    const text = query.normalize('NFKC'), m = text.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/) || text.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/) || text.match(/[?&](?:q|ll|query|destination)=(-?\d+\.\d+)(?:,|%2C)\s*(-?\d+\.\d+)/i) || text.match(/^\s*\(?(-?\d{2}\.\d+)\s*[,\s、]\s*(\d{3}\.\d+)\)?\s*$/);
    if (!m) return null;
    const lat = +m[1], lng = +m[2];
    return lat >= 20 && lat <= 46 && lng >= 122 && lng <= 154 ? { lat, lng, name: '指定した座標', area: lat.toFixed(4) + ', ' + lng.toFixed(4), kind: '', type: '', score: 200 } : null;
  }
  const postcode = query => { const m = query.normalize('NFKC').trim().match(/^〒?\s*(\d{3})[-‐–—−ー]?(\d{4})$/); return m ? m[1] + m[2] : ''; };

  // オンライン結果も同じ物差しで並べる。
  function merge(offline, online, query, center) {
    const word = makeWord(query), tokens = query.normalize('NFKC').trim().split(/\s+/).map(makeWord);
    const items = online.map(item => {
      const place = { key: key(item.name), sound: sound(item.name), extra: [], tags: '' };
      let score = textScore(place, word);
      if (!score && tokens.length > 1) { const text = key(item.name + item.area); score = 70 * tokens.filter(t => text.includes(t.k)).length / tokens.length; }
      if (item.address) score = Math.max(score, 85);
      return { ...item, type: item.type || typeLabel(item.tags || ''), score: Math.max(score, 30) - Math.min(16, Math.log2(1 + km(item, center)) * 1.6) };
    });
    return unique(offline.places.concat(items).sort((a, b) => b.score - a.score)).slice(0, 15);
  }
  const withDistance = (list, center) => list.map(item => ({ ...item, distance: km(item, center) }));

  // 入力中：同梱データだけで検索する（近い地域と、言葉に出てきた地域のファイルを必要な時に読む）。
  async function gather(query, center) { await load(); const far = readingsOf(query, center).map(part => part[0]).filter(area => km(area, center) > 5).slice(0, 2); return prepare([center, ...far]); }
  async function suggest(query, center) {
    const point = coordinates(query); if (point) return { places: withDistance([point], center), label: '', strong: true };
    await gather(query, center); let found = local(query, center, 12);
    // 近くに名前の合う場所がない時だけ、もう少し広い範囲まで読んで探し直す
    if (found.weak && key(query).length > 2) { await prepare([center], 1500, NEAR_COUNT * 2.5, 250); found = local(query, center, 12); } return { ...found, places: withDistance(found.places, center) };
  }
  // 検索ボタン：端末内とオンラインを合わせる。片方が失敗しても、もう片方を表示する。
  async function search(config, query, center, early) {
    const point = coordinates(query); if (point) return { places: withDistance([point], center), label: '', offline: false };
    const code = postcode(query);
    const [offline, online] = await Promise.all([gather(query, center).then(() => { let found = local(query, center, 15); if (!found.places.length) { const short = query.replace(/[\d０-９一二三四五六七八九十〇丁目番地号の‐–—−ー-]+$/, ''); for (const text of [short, short.replace(/町$/, '')]) if (!found.places.length && text.length > 1 && text !== query) { found = local(text, center, 15); if (found.places.length) found.label = '「' + text + '」の候補'; } } if (early && found.places.length && !code) early({ ...found, places: withDistance(found.places, center) }); return found; }).catch(() => null), (code ? window.MapServices.postal(config, code) : window.MapServices.search(config, query, center)).catch(() => null)]);
    if (!offline?.places.length && !online) throw Error('検索サービスに接続できませんでした。');
    const base = offline || { places: [], label: '', strong: false }, places = code && online?.length ? online : merge(base, online || [], query, center);
    return { places: withDistance(places, center), label: base.strong || !(online || []).length ? base.label : '', offline: !online };
  }
  window.PlaceSearch = { load, prepare: center => prepare([center], 0), around, suggest, search, key, sound, romaji, local };
})();
