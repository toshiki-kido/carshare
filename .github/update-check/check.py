# 3社の公式ページ（お知らせ・ステーション・車種・料金）を見比べ、
#   安全な変更 … アプリのデータへ反映する
#   判断がいる変更 … 知らせる
# 動かし方は2通り。同じファイルを使う。
#   パソコン … 手元のアプリへ反映し、報告ページと Windows の通知で知らせる（公開サイトには触らない）。反映先は同じ場所の local.json
#   クラウド … --cloud リポジトリの場所 --home 記録の場所。GitHub Actions から run.sh が呼ぶ。料金も3日続けて同じなら直す
# 使い方: python watch.py [--full 全ステーションの車種を確認] [--no-apply 反映しない] [--no-toast 通知しない] [--open 終わったら報告ページを開く] [--sandbox DIR テスト用]
import argparse,base64,collections,concurrent.futures as cf,datetime as dt,hashlib,html,json,math,os,re,shutil,subprocess,sys,threading,time,unicodedata,urllib.error,urllib.parse,urllib.request,zipfile
from pathlib import Path
sys.stdout.reconfigure(encoding='utf-8',errors='replace')
ap=argparse.ArgumentParser();ap.add_argument('--full',action='store_true');ap.add_argument('--no-apply',action='store_true');ap.add_argument('--no-toast',action='store_true');ap.add_argument('--open',action='store_true');ap.add_argument('--sandbox');ap.add_argument('--daily',type=int,default=130);ap.add_argument('--cloud');ap.add_argument('--home');ap.add_argument('--fake');ap.add_argument('--today',help='テスト用の日付')
A=ap.parse_args()
HERE=Path(__file__).resolve().parent
if A.sandbox:
    B=Path(A.sandbox).resolve();APP=B/'pwa';PROJECT=B/'project';HOME=B/'watch';FAKE=json.loads((B/'fake.json').read_text('utf-8')) if (B/'fake.json').exists() else {}
elif A.cloud:
    B=Path(A.home).resolve();APP=Path(A.cloud).resolve();PROJECT=None;HOME=B;FAKE=json.loads(Path(A.fake).read_text('utf-8')) if A.fake else {}
else:
    APP=HERE.parent/'pwa';PROJECT=Path(json.loads((HERE/'local.json').read_text('utf-8'))['project']);HOME=HERE;FAKE={}
CLOUD=bool(A.cloud);SOFT='info' if CLOUD else 'check' # 自動で片付くもの。クラウドでは知らせず記録だけにする
REPORT=HOME if CLOUD else PROJECT/'更新チェック';STATE=HOME/'state.json';DATA='hokkaido-stations.json'
NOW=dt.datetime.fromisoformat(A.today+'T05:40:00') if A.today else dt.datetime.now(dt.timezone(dt.timedelta(hours=9))).replace(tzinfo=None);TODAY=NOW.date().isoformat()
NAMES={'times':'タイムズカー','mitsui':'三井のカーシェアーズ','orix':'オリックスカーシェア'}
CLASSES={'times':['ベーシック','ミドル','プレミアム'],'mitsui':['ベーシック','ミドル','ミドルプラス','プレミアム','プレミアムプラス'],'orix':['スタンダード','ミドル','プレミアム']}
# 1回で変わる数がこれを超えたら、ページの不具合を疑って反映しない
MAX_REMOVE={'times':12,'mitsui':5,'orix':4};MAX_ADD={'times':25,'mitsui':8,'orix':6}
FEW=150 # 車種を1回に反映する上限
# クラウドでは、同じ変化が DAYS 日続き、下の数までなら本物とみなして反映する
DAYS=3;HARD_REMOVE={'times':90,'mitsui':12,'orix':8};HARD_ADD={'times':120,'mitsui':15,'orix':10}
SITE={'times':'https://share.timescar.jp/','mitsui':'https://www.carshares.jp/','orix':'https://station.orix-carshare.com/'}
nf=lambda s:unicodedata.normalize('NFKC',s or '')
items=[];lock=threading.Lock()
def note(level,company,title,detail='',url=''):
    with lock:items.append({'level':level,'company':company,'title':title,'detail':detail,'url':url})

# ---- 取得（会社ごとに間隔をあける）----
last=collections.defaultdict(float);gate=threading.Lock()
class Failed(Exception):pass
def get(url,gap=.35):
    if url in FAKE:
        f=FAKE[url]
        if f.get('status',200) is None:raise Failed('通信できませんでした（テスト）')
        return f.get('status',200),f.get('text') if 'text' in f else (B/f['file']).read_text('utf-8') if 'file' in f else ''
    host=urllib.parse.urlparse(url).netloc
    for n in range(3):
        with gate:
            wait=max(0,last[host]+gap-time.time());last[host]=time.time()+wait
        time.sleep(wait)
        try:
            with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'Mozilla/5.0'}),timeout=20) as r:return r.status,r.read().decode('utf-8','replace')
        except urllib.error.HTTPError as e:
            if e.code in (404,410):return e.code,''
            why=f'エラー {e.code}'
        except Exception as e:why=type(e).__name__
        time.sleep(1.5*(n+1))
    raise Failed(f'{why}: {url}')
def text(s):
    s=re.sub(r'(?s)<!--.*?-->|<(script|style)[^>]*>.*?</\1>','',s);s=html.unescape(re.sub(r'<[^>]+>','\n',s))
    return re.sub(r'\s*\n\s*','\n',s).strip()
def meters(a,b,c,d):return math.hypot((a-c)*111200,(b-d)*111200*math.cos(math.radians(a)))
def base(s):
    s=re.sub(r'\(.*?\)','',nf(s)).replace('新型','').strip();s=re.sub(r'\s*(e:HEV|HYBRID|HV)$','',s);s=re.sub(r'\s+\d{3,4}$','',s).strip()
    return {'N BOX':'N-BOX'}.get(s,s)

line_id=lambda x:hashlib.sha256(re.sub(r'[\d,]+','0',nf(x)).encode()).hexdigest()[:12] # 数字の違いは無視して文章を見分ける

# ---- データ ----
raw=(APP/DATA).read_bytes();LAST=HOME/'last-data.json';digest=lambda b:hashlib.sha256(b).hexdigest()
state=json.loads(STATE.read_text('utf-8')) if STATE.exists() else {}
state.setdefault('versions',[]);SEEN=state['versions']
# 前に使っていた古いデータがアップロードされていたら、最新のデータから続ける
HEAL=CLOUD and bool(SEEN) and digest(raw)!=SEEN[-1] and digest(raw) in SEEN and LAST.exists() and digest(LAST.read_bytes())==SEEN[-1]
basis=LAST.read_bytes() if HEAL else raw
data=json.loads(basis);stations={s['id']:s for s in data['stations']};models=data['models']
first=not state
state.setdefault('news',{});state.setdefault('cars',{});state.setdefault('rules',{});state.setdefault('open',[])
for k in ('held','price','textdate','fails'):state.setdefault(k,{})
state['rules']={k:[line_id(x) for x in v.split('\n') if x.strip()] if isinstance(v,str) else v for k,v in state['rules'].items()} # 公式の文章そのものは残さない
REMOVE={};ADD=[];CARS={};READD=[]
def known(company,name):return {m['cls'] for m in models if m['company']==company and m['name']==name}
CITY=sorted({re.sub(r'^北海道\s*','',nf(s.get('address') or s.get('area') or '')).split('区')[0] for s in data['stations']})
CITY={m[0] for c in CITY if (m:=re.match(r'[^\s\d]{1,6}?[市町村]',c))}|{'北海道','札幌','函館','旭川','小樽','千歳','帯広','釧路','北見','苫小牧'}

def times_page(cd):
    url='https://share.timescar.jp/view/sp/station/detail.jsp?scd='+cd;status,s=get(url)
    if status!=200:return None
    t=text(s);name=re.search(r'\n住所\n',t) and t.split('\n住所\n')[0].split('\n')[-1].strip();a=re.search(r'\n住所\n([^\n]+)',t)
    if not name or not a or 'タイムズカー' not in t:raise Failed('ステーションのページの形が変わったようです: '+url)
    part=t.split('設置車両',1)[1].split('ステーション周辺地図')[0] if '設置車両' in t else ''
    cars=[];odd=[]
    for m in re.finditer(r'(?:^|\n)([^\n／]{2,12})／([^\n]+)',part):
        if m[1] in CLASSES['times']:cars.append((base(m[2]),CLASSES['times'].index(m[1])))
        elif 'クラス' in m[1] or 'プラス' in m[1]:odd.append(m[0].strip())
    return {'name':name,'address':a[1].strip(),'cars':sorted(set(cars)),'odd':odd}
def car_change(s,cars):
    now={(models[i]['name'],models[i]['cls']) for i in s.get('m',[])}
    if cars and set(cars)!=now:CARS[s['id']]=sorted(set(cars))
def locate(address):
    status,s=get('https://msearch.gsi.go.jp/address-search/AddressSearch?q='+urllib.parse.quote(nf(address)));g=json.loads(s or '[]')
    if not g:return None
    lng,lat=g[0]['geometry']['coordinates'];title=g[0]['properties']['title']
    # 番地まで一致した時だけ使う（町名までだと何百mもずれる）
    want=len(re.findall(r'\d+',re.sub(r'[南北東西]?\d+条[南北東西]?','',nf(address))));return (round(lat,6),round(lng,6)) if want>=2 and re.search(r'番',title) and 41.3<=lat<=45.7 and 139.2<=lng<=146.2 else None
def times():
    status,s=get('https://share.timescar.jp/station_detail.xml');codes=re.findall(r'detail\.jsp\?scd=(\w+)',s);now=set(codes);old=set(state.get('times_codes',[]))
    if status!=200 or len(now)<20000 or old and len(now)<len(old)*.97:raise Failed(f'公式の一覧が不完全です（{len(now)}件）')
    ours={k[6:]:v for k,v in stations.items() if v['company']=='times'}
    for cd in sorted(set(ours)-now):
        p=times_page(cd)
        if p is None:REMOVE[ours[cd]['id']]='公式の一覧とページから消えた'
        else:note(SOFT,'times',f'「{ours[cd]["name"]}」が公式の一覧にありません','ページは残っているので、アプリには残しています。',ours[cd]['url'])
    # 初回は前回の一覧がないため、最近付いた番号だけを調べる
    new=sorted(now-old|set(state.get('hokkaido',[]))&now-set(ours)) if old else sorted(c for c in now-set(ours) if re.match(r'[A-Z]{2}\d\d$',c) and c>='TF00')
    new=[c for c in new if c not in ours]
    if len(new)>1500:raise Failed(f'新しい番号が多すぎます（{len(new)}件）')
    todo=sorted(ours,key=lambda c:state['cars'].get('times-'+c,''));todo=[c for c in todo if c in now];todo=todo if A.full else todo[:A.daily]
    failed=[]
    def one(cd):
        try:return cd,times_page(cd)
        except Failed as e:failed.append((cd,str(e)));return cd,None
    with cf.ThreadPoolExecutor(3) as ex:
        for cd,p in ex.map(one,new):
            if p and p['address'].startswith('北海道'):
                spot=locate(p['address']);url='https://share.timescar.jp/view/station/detail.jsp?scd='+cd
                if spot:ADD.append({'id':'times-'+cd,'company':'times','name':p['name'],'address':p['address'],'lat':spot[0],'lng':spot[1],'url':url,'approx':True,'cars':p['cars']})
                else:note('check','times',f'新しい場所「{p["name"]}」の位置が決まりません','住所：'+p['address']+'。番地まで調べられなかったので、まだ追加していません。',url);READD.append(cd)
        for cd,p in ex.map(one,todo):
            if not p:continue
            car_change(ours[cd],p['cars']);state['cars']['times-'+cd]=TODAY
            for o in p['odd']:note('check','times','知らない料金クラスの車があります',ours[cd]['name']+'：'+o,ours[cd]['url'])
    if len(failed)>max(5,len(new+todo)*.1):raise Failed(f'{len(failed)}か所のページを読めませんでした。{failed[0][1]}')
    state['times_codes']=sorted(now-{c for c,_ in failed if c not in ours}-set(READD))
    return f'全国 {len(now):,}か所の一覧、車種 {len(todo)}か所、新しい番号 {len(new)}件'
def mitsui():
    root='https://www.carshares.jp';rows={};total=None
    for page in range(1,12):
        status,s=get(root+'/station/hokkaido/'+('' if page==1 else f'index_{page}.html'))
        if status!=200:break
        m=re.search(r'class="total"><span>(\d+)</span>',s);total=int(m[1]) if m else total
        for li in re.findall(r'(?s)<li>\s*<dl>\s*<dt>.*?class="link sname".*?</li>',s):
            a=re.search(r'class="link sname"><a href="([^"]+)">([^<]+)',li);ad=re.search(r'(?s)<dl class="addless">.*?<dd>(.*?)</dd>',li);c=re.search(r'(?s)<dl class="car">.*?<dd>(.*?)</dd>',li)
            rows[root+html.unescape(a[1])]={'name':html.unescape(a[2]).strip(),'address':text(ad[1]) if ad else '','cars':text(c[1]).replace('\n','') if c else ''}
        if f'index_{page+1}.html' not in s:break
    if not total or len(rows)!=total:raise Failed(f'一覧の件数が合いません（表示 {total}件・読めた {len(rows)}件）')
    ours={s['url']:s for s in stations.values() if s['company']=='mitsui'}
    def detail(url):
        status,s=get(urllib.parse.quote(url,safe=':/%?=&'))
        if status!=200:return None
        t=nf(text(s));t=t[t.find('このステーションのクルマ'):];la=re.search(r'<input[^>]*name="lat"[^>]*value="([\d.]+)"',s);ln=re.search(r'<input[^>]*name="lng"[^>]*value="([\d.]+)"',s);i=re.search(r'station_id=(\d+)',s)
        return {'classes':re.findall(r'\n車種クラス\n([^\n]+)',t),'lat':la and float(la[1]),'lng':ln and float(ln[1]),'id':i and i[1]}
    def cars(url,row):
        names=[base(x) for x in nf(row['cars']).split('、') if x.strip()];d=detail(url)
        if not d or len(d['classes'])!=len(names) or any(c not in CLASSES['mitsui'] for c in d['classes']):return d,None
        return d,sorted({(n,CLASSES['mitsui'].index(c)) for n,c in zip(names,d['classes'])})
    for url,s in ours.items():
        if url not in rows:REMOVE[s['id']]='公式の一覧から消えた';continue
        if nf(s.get('cars',''))!=nf(rows[url]['cars']):
            d,c=cars(url,rows[url])
            if c:CARS_TEXT[s['id']]=rows[url]['cars'];car_change(s,c)
            else:note('check','mitsui',f'「{s["name"]}」の車が変わりましたが、料金クラスを読めません',rows[url]['cars'],url)
        state['cars'][s['id']]=TODAY
    for url in rows.keys()-ours.keys():
        d,c=cars(url,rows[url]);r=rows[url]
        if d and d['id'] and d['lat'] and c is not None and 41.3<=d['lat']<=45.7:
            sid='mitsui-'+d['id']
            if sid in stations:REMOVE.pop(sid,None);note(SOFT,'mitsui',f'「{r["name"]}」は名前かページが変わりました','アプリでは「'+stations[sid]['name']+'」のままです。',url);continue
            ADD.append({'id':sid,'company':'mitsui','name':r['name'],'address':r['address'],'carsText':r['cars'],'lat':d['lat'],'lng':d['lng'],'url':url,'cars':c})
        else:note('check','mitsui',f'新しい場所「{r["name"]}」の情報を読み切れません',r['address'],url)
    return f'北海道 {len(rows)}か所'
CARS_TEXT={}
def orix():
    rows={};total=None
    for page in range(1,10):
        status,s=get('https://station.orix-carshare.com/orix-carshare/spot/list/map?address=01&search=address&page='+str(page));m=re.search(r'totalCount\s*=\s*(\d+)',s);total=int(m[1]) if m else total
        for li in re.findall(r'(?s)<li[^>]*nt-lat=.*?</li>',s):
            i=re.search(r'\bid="([^"]+)"',li);la=re.search(r'nt-lat="([\d.]+)"',li);ln=re.search(r'nt-lon="([\d.]+)"',li);a=re.search(r'(?s)<dt[^>]*>.*?<a[^>]*href="([^"]+)"[^>]*>(.*?)</a>',li);ad=re.search(r'(?s)spotAddress[^>]*>(.*?)</',li)
            if i and la and a:rows['orix-'+i[1]]={'name':text(a[2]).replace('\n',' '),'address':text(ad[1]) if ad else '','lat':float(la[1]),'lng':float(ln[1]),'url':urllib.parse.urljoin('https://station.orix-carshare.com',html.unescape(a[1]))}
        if status!=200 or total is not None and len(rows)>=total:break
    if not total or len(rows)!=total:raise Failed(f'一覧の件数が合いません（表示 {total}件・読めた {len(rows)}件）')
    ours={s['id']:s for s in stations.values() if s['company']=='orix'}
    def cars(url):
        status,s=get(url);out=[];odd=[]
        for x in re.findall(r'"image_path":"([^"]*)"[^{}]*"label":"([^"]+)","value":"true"',s):
            if re.match(r'(detail_|sharyou_|icon_type_|mini6|7SEDAN|7\.png)',x[0].rsplit('/',1)[-1]):continue # 設備・車のタイプの項目（車種ではない）
            n=nf(x[1]);hit=next((k for k in KNOWN_ORIX if n.replace(' ','').startswith(k.replace(' ',''))),None)
            if hit:out.append((hit,min(known('orix',hit))))
            else:odd.append(x[1])
        return sorted(set(out)),odd
    KNOWN_ORIX=sorted({m['name'] for m in models if m['company']=='orix'},key=len,reverse=True)
    for sid in ours.keys()-rows.keys():REMOVE[sid]='公式の一覧から消えた'
    for sid,r in rows.items():
        c,odd=cars(r['url'])
        for o in odd:note('check','orix',f'アプリにない車「{o}」があります',r['name']+'。料金クラスがページに載っていないので、確認がいります。',r['url'])
        if sid in ours:car_change(ours[sid],c if not odd else []);state['cars'][sid]=TODAY
        elif 41.3<=r['lat']<=45.7:ADD.append({**r,'id':sid,'company':'orix','cars':c})
    return f'北海道 {len(rows)}か所'

# ---- お知らせ ----
PRICE=re.compile(r'料金|価格|改定|値上|値下|補償|月額|月会費|プラン|パック|約款|規約');SPOT=re.compile(r'閉鎖|営業終了|減車|新設|オープン|増車')
PREF='青森|岩手|宮城|仙台|秋田|山形|福島|茨城|栃木|群馬|埼玉|千葉|東京|神奈川|横浜|川崎|新潟|富山|石川|金沢|福井|山梨|長野|岐阜|静岡|愛知|名古屋|三重|滋賀|京都|大阪|関西|伊丹|兵庫|神戸|奈良|和歌山|鳥取|島根|岡山|広島|山口|徳島|香川|愛媛|高知|福岡|佐賀|長崎|熊本|大分|宮崎|鹿児島|沖縄'
def judge(title,body):
    here=[c for c in CITY if c in title or c in body];local=bool(re.search(PREF,title)) and '北海道' not in title
    if local and not here:return 'info','ほかの地域の話です。'
    if here and SPOT.search(title):return 'check','北海道の場所が関係しています。'
    if PRICE.search(title):return 'check','料金や決まりが変わる可能性があります。'
    if any(c in title for c in CITY):return 'check','北海道の話です。'
    return 'info',''
def news(company):
    if company=='times':
        s=get('https://share.timescar.jp/news/')[1];rows=[(m[1],m[2],text(m[3])) for m in re.finditer(r'(?s)<a href="\s*([^"]+)">\s*<dl>.*?<span>([^<]+)</span>.*?<dd>(.*?)</dd>',s)];root='https://share.timescar.jp';cut=('個人入会\n法人入会\n','使い方はカンタン')
    elif company=='mitsui':
        s=get('https://www.carshares.jp/news/')[1];rows=[(m[2],m[1],text(m[3])) for m in re.finditer(r'(?s)<dt>([\d年月日]+)<span>.*?</dt>\s*<dd><a href="([^"]+)">(.*?)</a>',s)];root='https://www.carshares.jp';cut=('お知らせ 一覧へ',)
    else:
        s=get('https://www.orix-carshare.com/news/feed/')[1];rows=[];root='';cut=('FOR CORP TOP',)
        for it in re.findall(r'(?s)<item>.*?</item>',s):
            d=dt.datetime.strptime(re.search(r'<pubDate>\w+, (\d+ \w+ \d+)',it)[1],'%d %b %Y');rows.append((re.search(r'<link>([^<]+)',it)[1],f'{d.year}年{d.month}月{d.day}日',text(re.search(r'<title>(.*?)</title>',it)[1])))
    if not rows:raise Failed('お知らせの一覧を読めませんでした')
    seen=set(state['news'].get(company,[]));fresh=0;done=set()
    for link,day,title in rows:
        y,m,d=map(int,re.findall(r'\d+',day)[:3]);date=f'{y}-{m:02}-{d:02}';url=urllib.parse.urljoin(root+'/',link)
        if link in seen or not seen and date<data['checkedAt']:done.add(link);continue
        try:status,page=get(url)
        except Failed:continue # 次の回にもう一度読む
        t=text(page);b=t[t.rfind(title[:20])+len(title):] if title[:20] in t else ''
        for c in cut:b=b.split(c)[0]
        level,why=judge(title,b);fresh+=1;lines=[l for l in b.split('\n') if re.search(r'\d+円|\d+月\d+日',l)][:4]
        if company=='mitsui' and re.search('営業終了|減車',title):
            hits=[s for s in stations.values() if s['company']=='mitsui' and nf(s['name']) in nf(b)]
            if hits:
                for h in hits:
                    m=re.search(re.escape(nf(h['name']))+r'.{0,200}?(\d{1,2}/\d{1,2})',nf(b),re.S);note(SOFT,company,f'「{h["name"]}」が{"終了" if "終了" in title else "減車"}します',(f'最終利用日 {m[1]}。' if m else '')+'公式の一覧から消えたら、アプリからも自動で外します。',url)
                level,why='info','関係する北海道の場所は、1か所ずつ上に出しています。'
            else:level,why='info','北海道の場所は入っていませんでした。'
        note(level,company,title,(day+'。'+why+(' '+' ／ '.join(lines) if lines and level=='check' else '')).strip(),url);done.add(link)
    state['news'][company]=sorted(seen|done)
    return f'お知らせ {len(rows)}件を確認（新しいもの {fresh}件）'

# ---- 料金表 ----
num=lambda s:int(s.replace(',',''))
def app_prices():
    s=(APP/'index.html').read_text('utf-8')
    def pick(name,end):
        m=re.search(r'const '+name+r'=(.*?)'+end+';',s,re.S);t=(m[1]+end);return json.loads(re.sub(r'([{,])\s*(\w+):',r'\1"\2":',t))
    return pick('timesPrices',r']]'),pick('prices',r']]}'),pick('orixPrices',r']]}')
DIFF=collections.defaultdict(list);BLOCK=collections.defaultdict(list) # 料金の違い／自動で直さない理由
def compare(company,label,heads,ours,theirs,url,table,offset,width,skip=()):
    for c,(a,b) in enumerate(zip(ours,theirs)):
        for i,(h,o,t) in enumerate(zip(heads,a,b)):
            if o==t or (c,h,t) in skip:continue
            if o is None or t is None:BLOCK[company].append(f'{label}{CLASSES[company][c]}・{h}の有無が変わった');note('check',company,f'{label}{CLASSES[company][c]}の「{h}」の料金が、{"なくなった" if t is None else "新しくできた"}ようです','アプリの料金表を直す必要があります。',url);continue
            DIFF[company].append({'table':table,'at':offset+c*width+i,'old':o,'new':t,'text':f'{label}{CLASSES[company][c]}・{h}：{o:,}円 → {t:,}円','url':url})
def rules(company,part,url):
    old=state['rules'].get(company+url);rows=[x for x in part.split('\n') if x.strip()];now=[line_id(x) for x in rows];state['rules'][company+url]=now
    if old and old!=now:
        state['textdate'][company]=TODAY;added=[x for x,k in zip(rows,now) if k not in old];gone=len([k for k in old if k not in now])
        note('check',company,'料金ページの文章が変わりました','\n'.join(['追加：'+x[:80] for x in added[:6]]+([f'なくなった行：{gone}行'] if gone else [])),url)
def prices(company):
    T,M,O=app_prices()
    if company=='times':
        url='https://share.timescar.jp/fare/use.html';t=text(get(url)[1]);p=t[t.index('料金表\n'):t.index('ミニマムチャージ\n以下')];heads=['15分','6時間','12時間','24時間','36時間','48時間','72時間','以降1日','ナイト']
        r=[re.findall(r'([\d,]+)円/15分',p)[:3]]+[re.search(k+r'\n(?:※\d\n|\([^\n]*\)\n)*([\d,]+)円\n([\d,]+)円\n([\d,]+)円',p).groups() for k in ('6時間まで','12時間まで','24時間まで','36時間まで','48時間まで','72時間まで','以降1日毎','ナイトパック')]
        compare(company,'',heads,T,[[num(x[c]) for x in r] for c in range(3)],url,'timesPrices',0,9);km=re.findall(r'(\d+)円/km',p);free=re.search(r'(\d+)kmを超えて',p)
        if set(km)!={'20'} or not free or free[1]!='20':BLOCK[company].append('距離料金の決まりも変わった');note('check',company,'距離料金の決まりが変わったようです',f'公式：{"・".join(sorted(set(km)))}円/km、{free[1] if free else "?"}kmを超えた分。アプリ：20円/km、20kmを超えた分。',url)
        rules(company,p,url)
    elif company=='mitsui':
        heads=['10分','6時間','12時間','24時間','夜間']
        for plan,label,url in (('basic','ベーシックプラン ','https://www.carshares.jp/plan/'),('free','月会費無料プラン ','https://www.carshares.jp/plan/free/')):
            t=text(get(url)[1]);p=t[t.index('最短30分から10分単位'):t.index('※本ページの料金は')];r=[]
            for c in CLASSES[company]:
                v=re.search(r'\n'+c+r'\n((?:[\d,]+円\n)+)',p);v=[num(x) for x in re.findall(r'([\d,]+)円',v[1])];r.append(v[:4]+[v[4] if len(v)>4 else None])
            compare(company,label,heads,[x[:5] for x in M[plan]],r,url,'prices',0 if plan=='basic' else 30,6);km=re.findall(r'(\d+)円/km',p)[-3:]
            if [int(x) for x in km]!=[M[plan][0][5],M[plan][3][5],M[plan][4][5]]:BLOCK[company].append('距離料金も変わった');note('check',company,'距離料金がアプリと違います',label+'公式：'+'・'.join(km)+'円/km',url)
            rules(company,p,url)
    else:
        url='https://www.orix-carshare.com/plan/';t=text(get(url)[1]);p=t[t.index('料金表\n'):];r=re.findall(r'(スタンダード|ミドル|プレミアム)クラス\n通常料金\n\(15分あたり\)\n([\d,]+)\n円\n6時間まで\n([\d,]+)\n円\n12時間まで\n([\d,]+)\n円\n24時間まで\n([\d,]+)\n円\n以降1日ごと\n([\d,]+)\n円\n★夜間パック\n※\d\n[^\n]*\n([\d,]+)\n円',p)
        if [x[0] for x in r[:6]]!=CLASSES[company]*2:raise Failed('料金表の形が変わったようです: '+url)
        heads=['15分','6時間','12時間','24時間','以降1日','夜間'];v=[[num(y) for y in x[1:]] for x in r]
        compare(company,'個人A ',heads,O['a'],v[:3],url,'orixPrices',0,6)
        compare(company,'個人B ',heads,O['b'],v[3:6],url,'orixPrices',18,6,skip={(1,'12時間',12990)}) # 公式に12,990円と12,980円が両方載っている
        if len(v)>=9:compare(company,'U29 ',heads,O['a'],v[6:9],url,'orixPrices',0,6)
        rules(company,p[:p.index('月額基本料',50)+200] if '月額基本料' in p[50:] else p[:1500],url)
    return '料金表を照合'
TABLES={'times':['timesPrices'],'mitsui':['prices'],'orix':['orixPrices']}
def literal(s,name):
    m=re.search(r'const '+name+r'=([\[{][^;\n]*);',s)
    if not m:raise RuntimeError(f'アプリの {name} を見つけられません')
    return m
def rows_of(name,flat):
    w=9 if name=='timesPrices' else 6;n={'timesPrices':3,'prices':5,'orixPrices':3}[name];all_=[flat[i:i+w] for i in range(0,len(flat),w)];return [all_[i:i+n] for i in range(0,len(all_),n)]
def cells(s,name):return [None if x=='null' else int(x) for x in re.findall(r'\d+|null',literal(s,name)[1])]
def odd_prices(company,diff):
    s=(APP/'index.html').read_text('utf-8');want={}
    for d in diff:
        if not .7<=d['new']/d['old']<=1.5:return '変わり方が大きすぎる'
        if want.setdefault((d['table'],d['at']),d['new'])!=d['new']:return 'プランごとに変わり方が違う'
    for name in TABLES[company]:
        flat=cells(s,name)
        for (t,at),v in want.items():
            if t==name:flat[at]=v
        for plan in rows_of(name,flat):
            for x in plan:
                span=x[1:7] if name=='timesPrices' else x[1:4]
                if any(a>=b for a,b in zip(span,span[1:])):return '長い時間の方が安い表になる'
            for i in range(4):
                if any(a[i]>b[i] for a,b in zip(plan,plan[1:])):return '上のクラスの方が安い表になる'
    return ''
def settle_prices():
    # 続けて同じ金額を読めた時だけ、アプリの料金表を直す。迷う時は直さず、アプリに「公式で確認」と出す。
    edits=[];pending=[]
    for c in NAMES:
        diff=DIFF.get(c,[]);block=list(BLOCK.get(c,[]));old=state['price'].get(c)
        if (c,'料金') in BROKEN:
            if old:pending.append(c)
            continue
        if not diff and not block:state['price'].pop(c,None);state['textdate'].pop(c,None);continue
        key=sorted([d['table'],d['at'],d['new']] for d in diff);days=old['days'] if old and old['key']==key else []
        if TODAY not in days:days=days+[TODAY]
        state['price'][c]={'key':key,'days':days}
        if state['textdate'].get(c):block.append('料金ページの説明文も変わった')
        if diff and (why:=odd_prices(c,diff)):block.append(why)
        lines='\n'.join(dict.fromkeys(d['text'] for d in diff));url=diff[0]['url'] if diff else ''
        if CLOUD and diff and not block and len(days)>=DAYS and not A.no_apply:
            edits+=diff;state['price'].pop(c);note('done',c,f'料金を公式に合わせて直しました（{len(diff)}か所）',lines,url);TELL.append(items[-1]);continue
        pending.append(c)
        tail='自動では直しません（'+'・'.join(dict.fromkeys(block))+'）。' if block else f'{DAYS}日続けて同じなら、自動で直します。' if CLOUD else '金額は自動では書き換えません。確認してから直します。'
        if diff:note('check',c,f'料金がアプリと違います（{len(diff)}か所）',lines+'\n'+tail+('\nそれまでアプリには「公式で確認してください」と出します。' if CLOUD else ''),url)
    return edits,sorted(pending)
TELL=[]
def edit_index(edits,pending):
    files=[APP/'index.html',APP/'carshare.html'];before=[f.read_bytes() for f in files];s=before[0].decode('utf-8')
    if before[0]!=before[1]:raise RuntimeError('index.html と carshare.html の中身が違います')
    out=s
    for name in sorted({d['table'] for d in edits}):
        m=literal(out,name);body=m[1];marks=list(re.finditer(r'\d+|null',body))
        for at,(o,v) in sorted({d['at']:(d['old'],d['new']) for d in edits if d['table']==name}.items(),reverse=True):
            k=marks[at]
            if k[0]!=str(o):raise RuntimeError(f'{name} の {at} 番目が {o} ではありません')
            body=body[:k.start()]+str(v)+body[k.end():]
        out=out[:m.start(1)]+body+out[m.end(1):]
    m=literal(out,'priceNotice');out=out[:m.start(1)]+json.dumps({c:1 for c in pending},separators=(',',':'))+out[m.end(1):]
    if edits:
        out,n=re.subn(r'公式情報確認：\d+年\d+月\d+日',f'公式情報確認：{NOW.year}年{NOW.month}月{NOW.day}日',out)
        if n!=1:raise RuntimeError('確認日の場所が見つかりません')
    for name in ('timesPrices','prices','orixPrices'):
        want=cells(s,name)
        for d in edits:
            if d['table']==name:want[d['at']]=d['new']
        if cells(out,name)!=want:raise RuntimeError(name+' を正しく直せませんでした')
    if out==s:return []
    for f in files:f.write_bytes(out.encode('utf-8'))
    done=['index.html','carshare.html']
    if edits: # オフライン用に保存した画面も入れ替わるよう、印を付ける
        w=APP/'sw.js';t=re.sub(r'\n// 料金の更新 .*','',w.read_bytes().decode('utf-8')).rstrip('\n');w.write_bytes((t+f'\n// 料金の更新 {TODAY}\n').encode('utf-8'));done.append('sw.js')
    return done

# ---- 実行 ----
def run(company):
    out=[]
    for label,f in (('ステーション',{'times':times,'mitsui':mitsui,'orix':orix}[company]),('お知らせ',lambda:news(company)),('料金',lambda:prices(company))):
        try:out.append(f());state['fails'].pop(company+label,None)
        except Exception as e:
            days=state['fails'].get(company+label,[]);state['fails'][company+label]=days if TODAY in days else days+[TODAY];out.append(label+'：確認できず');note('error',company,label+'を確認できませんでした',(str(e) if isinstance(e,Failed) else f'ページの形が変わった可能性があります（{type(e).__name__}: {e}）')+'\nこの部分は反映していません。次の回にもう一度確認します。');BROKEN.add((company,label))
    return company,out
BROKEN=set();HELD=set()
def index(company,name,cls):
    for i,m in enumerate(models):
        if (m['company'],m['name'],m['cls'])==(company,name,cls):return i
    models.append({'company':company,'name':name,'cls':cls});note(SOFT,company,f'新しい車「{name}」を追加しました',CLASSES[company][cls]+'クラス。写真がまだないので「写真なし」と出ます。')
    return len(models)-1
def label(company,cars):return '・'.join(f'{n}（{CLASSES[company][c]}）' for n,c in cars) or 'なし'
def apply():
    done=0
    for company in NAMES:
        if (company,'ステーション') in BROKEN:
            for k in [k for k in REMOVE if k.startswith(company)]:REMOVE.pop(k)
            ADD[:]=[a for a in ADD if a['company']!=company]
            for k in [k for k in CARS if k.startswith(company)]:CARS.pop(k)
            continue
        r=[k for k in REMOVE if k.startswith(company+'-')];a=[x for x in ADD if x['company']==company]
        if len(r)<=MAX_REMOVE[company] and len(a)<=MAX_ADD[company]:state['held'].pop(company,None);continue
        key=sorted(r+[x['id'] for x in a]);h=state['held'].get(company);days=h['days'] if h and len(set(h['key'])&set(key))>=.8*max(len(h['key']),len(key)) else []
        if TODAY not in days:days=days+[TODAY]
        fit=len(r)<=HARD_REMOVE[company] and len(a)<=HARD_ADD[company];state['held'][company]={'key':key,'days':days}
        if CLOUD and fit and len(days)>=DAYS:state['held'].pop(company)
        else:
            note('check',company,f'一度に大きく変わったので、反映を止めました',(f'{DAYS}日続けて同じなら、本物の変化とみなして自動で反映します。\n' if CLOUD and fit else '')+f'なくなった場所 {len(r)}か所・新しい場所 {len(a)}か所。\n'+'、'.join(stations[k]['name'] for k in r[:10])+(' ほか' if len(r)>10 else ''))
            for k in r:REMOVE.pop(k)
            ADD[:]=[x for x in ADD if x['company']!=company];HELD.add(company)
            if company=='times':state['times_codes']=sorted(set(state.get('times_codes',[]))-{x['id'][6:] for x in a}) # 次の回にもう一度調べる
    if len(CARS)>FEW and not A.full:note('check','times',f'車種の変更が多すぎるので、反映を止めました（{len(CARS)}か所）');CARS.clear();HELD.add('cars')
    for k,why in REMOVE.items():
        s=stations.pop(k);state['cars'].pop(k,None);note('done',s['company'],f'「{s["name"]}」をアプリから外しました',(s.get('address') or s.get('area') or '')+'　理由：'+why,s['url']);done+=1
    for a in ADD:
        cars=a.pop('cars');t=a.pop('carsText',None);s={**a,**({'cars':t} if t else {}),'m':sorted({index(a['company'],n,c) for n,c in cars},key=lambda i:(models[i]['cls'],models[i]['name']))}
        if not s['m']:s.pop('m')
        stations[s['id']]=s;state['cars'][s['id']]=TODAY;note('done',s['company'],f'新しい場所「{s["name"]}」を追加しました',s['address']+'　車：'+label(s['company'],cars)+('\n位置は住所から出したので、100mほどずれることがあります。' if s.get('approx') else ''),s['url']);done+=1
    for k,cars in CARS.items():
        if k not in stations:continue
        s=stations[k];before=[(models[i]['name'],models[i]['cls']) for i in s.get('m',[])];s['m']=sorted({index(s['company'],n,c) for n,c in cars},key=lambda i:(models[i]['cls'],models[i]['name']))
        if k in CARS_TEXT:s['cars']=CARS_TEXT[k]
        note('done',s['company'],f'「{s["name"]}」の車を直しました',label(s['company'],before)+' → '+label(s['company'],cars),s['url']);done+=1
    for k,t in CARS_TEXT.items():
        if k in stations and k not in CARS:stations[k]['cars']=t # 色だけの違い
    return done
def save(done):
    rows=list(stations.values());count=collections.Counter(s['company'] for s in rows);allok=not HELD and not any(l=='ステーション' for _,l in BROKEN)
    if not done and not HEAL and not (allok and (NOW.date()-dt.date.fromisoformat(data['checkedAt'])).days>=7):return []
    data['stations']=rows;data['counts']={c:count[c] for c in ('mitsui','times','orix')}
    if allok:data['checkedAt']=TODAY
    for c in NAMES:
        d=[state['cars'].get(s['id'],data['carsCheckedAt'][c]) for s in rows if s['company']==c];data['carsCheckedAt'][c]=max(data['carsCheckedAt'][c],min(d)) if d else data['carsCheckedAt'][c]
    data['coverage']={'mitsui':{'listed':count['mitsui'],'collected':count['mitsui']},'orix':{'listed':count['orix'],'collected':count['orix']},'times':{'collected':count['times'],'method':'公式サイトマップとの差分'}}
    ids=[s['id'] for s in rows];assert len(ids)==len(set(ids)) and len(ids)>600
    for s in rows:
        assert 41.3<=s['lat']<=45.7 and 139.2<=s['lng']<=146.2 and 0<len(s['name'])<=80 and not re.search(r'[<>]',s['name']+(s.get('address') or '')) and s['url'].startswith(SITE[s['company']]),s
        assert all(0<=i<len(models) and models[i]['company']==s['company'] for i in s.get('m',[])),s
    new=json.dumps(data,ensure_ascii=False,separators=(',',':')).encode('utf-8');old=hashlib.sha256(raw).digest();written=[]
    if CLOUD:
        if (APP/DATA).read_bytes()!=raw:raise RuntimeError('確認中にアプリのデータが変わったので、反映しませんでした')
        (APP/DATA).write_bytes(new);return [DATA]
    keep=HOME/'backup';keep.mkdir(parents=True,exist_ok=True);(keep/(NOW.strftime('%Y%m%d-%H%M%S')+'.json')).write_bytes(raw)
    for f in sorted(keep.glob('*.json'))[:-30]:f.unlink()
    if (APP/DATA).read_bytes()!=raw:raise RuntimeError('確認中にアプリのデータが変わったので、反映しませんでした')
    for f in (APP/DATA,PROJECT/DATA,PROJECT/'zipよう'/DATA):
        if not f.exists():continue
        if hashlib.sha256(f.read_bytes()).digest()!=old:note('check','times','反映していない場所があります',str(f)+' の中身がほかと違ったので、触りませんでした。');continue
        t=f.with_suffix('.tmp');t.write_bytes(new);os.replace(t,f);written.append(str(f))
    z=PROJECT/'carshare-github-pages.zip'
    if z.exists():
        with zipfile.ZipFile(z) as a:same=hashlib.sha256(a.read(DATA)).digest()==old
        if same:
            t=z.with_suffix('.tmp')
            with zipfile.ZipFile(z) as a,zipfile.ZipFile(t,'w',zipfile.ZIP_DEFLATED) as b:
                for i in a.infolist():b.writestr(i,new if i.filename==DATA else a.read(i.filename),zipfile.ZIP_DEFLATED)
            with zipfile.ZipFile(t) as b:assert b.testzip() is None and b.read(DATA)==new
            os.replace(t,z);written.append(str(z))
        else:note('check','times','反映していない場所があります',str(z)+' の中身がほかと違ったので、触りませんでした。')
    return written
def cloud_report(summary,written,new,fresh):
    esc=lambda t:re.sub(r'([\\`*_\[\]#|])',r'\\\1',html.escape(t,quote=False)).replace('@','＠').replace('\n','<br>')
    link=lambda i:f' [公式ページ]({i["url"]})' if re.match(r'https://[\w./?=&%-]+$',i['url'] or '') else ''
    def block(title,rows):return f'## {title}（{len(rows)}件）\n\n'+(''.join(f'- **{esc(NAMES[i["company"]])}：{esc(i["title"])}**<br>{esc(i["detail"])}{link(i)}\n' for i in rows) or 'ありません。\n')+'\n'
    done=[i for i in items if i['level']=='done'];info=[i for i in items if i['level']=='info'];err=[i for i in items if i['level']=='error'];tell=fresh+TELL
    page=f'# カーシェア 更新チェック\n\n{NOW.year}年{NOW.month}月{NOW.day}日 {NOW:%H:%M} に確認。貸出場所 {len(stations)}か所。\n\n'+block('自動で直したこと',done)+block('見てほしいこと',[i for i in state['open'] if i['level']=='check'])+(block('読めなかった所（次の日にもう一度確認します）',err) if err else '')+block('参考',info)+'## 確認した範囲\n\n'+''.join(f'- {NAMES[c]}：{esc("、".join(o))}\n' for c,o in summary)
    (HOME/'README.md').write_text(page,encoding='utf-8')
    n=collections.Counter('追加' if '追加しました' in i['title'] else '削除' if '外しました' in i['title'] else '料金' if '料金' in i['title'] else '車' for i in done)
    (HOME/'commit.txt').write_text(f'自動更新 {TODAY}：'+('・'.join(f'{k}{v}件' for k,v in n.items()) or '確認日のみ')+'\n\n'+'\n'.join('- '+NAMES[i['company']]+'：'+i['title'] for i in done).replace('@','＠')+'\n',encoding='utf-8')
    for f in ('issue-title.txt','issue.md'):(HOME/f).unlink(missing_ok=True)
    if tell:
        (HOME/'issue-title.txt').write_text((tell[0]['title'] if len(tell)==1 else f'お知らせ {len(tell)}件')[:120].replace('@','＠')+f'（{NOW.month}/{NOW.day}）',encoding='utf-8')
        (HOME/'issue.md').write_text(block('自動で直したこと',TELL)*bool(TELL)+block('見てほしいこと',fresh)*bool(fresh)+'---\nこのままでもアプリは動き続けます。直したい時は、この内容を Claude に見せてください。確認が済んだら「Close issue」を押すと片付きます。\n',encoding='utf-8')
    return len(new),len(done),len(err),fresh,done
def report(summary,written):
    REPORT.mkdir(parents=True,exist_ok=True);e=lambda s:html.escape(s).replace('\n','<br>')
    keep=[o for o in state['open'] if (NOW.date()-dt.date.fromisoformat(o['day'])).days<14 and not (o['title'].startswith(('料金がアプリと違います','距離料金','一度に大きく')) or o['level']=='error')]
    keys={(i['company'],i['title'],i['url']) for i in items};old=[o for o in keep if (o['company'],o['title'],o['url']) not in keys]
    seen={(o['company'],o['title'],o['url']):o['day'] for o in state['open']}
    new=[{**i,'day':seen.get((i['company'],i['title'],i['url']),TODAY)} for i in items if i['level']=='check' or i['level']=='error' and (not CLOUD or max([len(v) for k,v in state['fails'].items() if k.startswith(i['company'])],default=0)>=DAYS)] # クラウドでは、一時的な失敗は知らせない
    fresh=[i for i in new if (i['company'],i['title'],i['url']) not in seen]
    state['open']=new+old
    if CLOUD:return cloud_report(summary,written,new,fresh)
    def block(title,rows,cls,empty):
        body=''.join(f'<li><b>{e(NAMES[r["company"]])}</b><h3>{e(r["title"])}</h3><p>{e(r["detail"])}</p>'+(f'<a href="{html.escape(r["url"])}">公式ページを開く</a>' if r['url'] else '')+(f'<small>{r["day"]}から</small>' if r.get('day') and r['day']!=TODAY else '')+'</li>' for r in rows)
        return f'<section class="{cls}"><h2>{title}<span>{len(rows)}件</span></h2>'+(f'<ul>{body}</ul>' if rows else f'<p class="none">{empty}</p>')+'</section>'
    check=[i for i in new if i['level']=='check']+old;err=[i for i in new if i['level']=='error'];done=[i for i in items if i['level']=='done'];info=[i for i in items if i['level']=='info']
    page=f'''<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>カーシェア 更新チェック</title><style>
:root{{color-scheme:light}}body{{margin:0;background:#f4f6f9;color:#1b2736;font:16px/1.7 "Yu Gothic UI","Hiragino Sans",sans-serif}}main{{max-width:760px;margin:auto;padding:24px 16px 60px}}h1{{font-size:24px;margin:0}}header p{{margin:4px 0 20px;color:#566}}section{{background:#fff;border-radius:14px;padding:16px 18px;margin:0 0 16px;border-left:6px solid #c3ccd6}}h2{{font-size:18px;margin:0 0 6px;display:flex;justify-content:space-between}}h2 span{{color:#566;font-weight:400}}ul{{list-style:none;margin:0;padding:0}}li{{border-top:1px solid #e6eaef;padding:12px 0}}li b{{font-size:13px;color:#566}}h3{{font-size:16px;margin:2px 0}}p{{margin:2px 0;overflow-wrap:anywhere}}a{{color:#0a55b5}}small{{color:#566;margin-left:12px}}.none{{color:#566}}.check{{border-color:#d9822b}}.error{{border-color:#c03a2b}}.done{{border-color:#2c8a57}}
</style><main><header><h1>カーシェア 更新チェック</h1><p>{NOW.year}年{NOW.month}月{NOW.day}日 {NOW:%H:%M} に確認</p></header>
{block('確認してほしいこと',check,'check','ありません。')}{block('確認できなかったこと',err,'error','ありません。') if err else ''}{block('手元のアプリに反映したこと',done,'done','変更はありませんでした。')}{block('お知らせ（参考）',info,'info','新しいお知らせはありません。')}
<section><h2>確認した範囲</h2>{''.join(f'<p><b>{NAMES[c]}</b>　{e("、".join(o))}</p>' for c,o in summary)}<p>アプリの貸出場所：{len(stations)}か所。{'手元のアプリとGitHub用の一式に反映しました。公開サイトは、公開するまで変わりません。' if written else ''}</p></section></main></html>'''
    (REPORT/'お知らせ.html').write_text(page,encoding='utf-8');log=REPORT/'履歴';log.mkdir(exist_ok=True);(log/(NOW.strftime('%Y-%m-%d_%H%M')+'.html')).write_text(page,encoding='utf-8')
    for f in sorted(log.glob('*.html'))[:-60]:f.unlink()
    return len(check),len(done),len(err),fresh,done
def toast(title,body):
    x=f'<toast activationType="protocol" launch="{(REPORT/"お知らせ.html").as_uri()}"><visual><binding template="ToastGeneric"><text>{html.escape(title)}</text><text>{html.escape(body)}</text></binding></visual></toast>'
    ps="$ErrorActionPreference='Stop';[void][Windows.UI.Notifications.ToastNotificationManager,Windows.UI.Notifications,ContentType=WindowsRuntime];[void][Windows.Data.Xml.Dom.XmlDocument,Windows.Data.Xml.Dom.XmlDocument,ContentType=WindowsRuntime];$x=New-Object Windows.Data.Xml.Dom.XmlDocument;$x.LoadXml('"+x.replace("'","''")+"');[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier('{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\\WindowsPowerShell\\v1.0\\powershell.exe').Show([Windows.UI.Notifications.ToastNotification]::new($x))"
    r=subprocess.run(['powershell','-NoProfile','-NonInteractive','-EncodedCommand',base64.b64encode(ps.encode('utf-16le')).decode()],capture_output=True,timeout=40,creationflags=0x08000000)
    return r.returncode==0
def main():
    HOME.mkdir(parents=True,exist_ok=True);busy=HOME/'running'
    if busy.exists() and time.time()-busy.stat().st_mtime<3600:print('ほかの確認が動いています');return 2
    busy.write_text(str(os.getpid()))
    try:
        t=time.time()
        with cf.ThreadPoolExecutor(3) as ex:summary=list(ex.map(run,('times','mitsui','orix')))
        written=[];done=0;keep={f:f.read_bytes() for f in (APP/DATA,APP/'index.html',APP/'carshare.html',APP/'sw.js')} if CLOUD else {}
        if A.no_apply:note('info','times',f'反映しない設定で確認しました',f'なくなった場所 {len(REMOVE)}・新しい場所 {len(ADD)}・車の変更 {len(CARS)}')
        else:
            try:
                edits,pending=settle_prices()
                if HEAL:note('done','times','古いデータに戻っていたので、最新の内容に直しました')
                done=apply();written=save(done)
                if CLOUD:written+=edit_index(edits,pending)
            except Exception as e:
                if CLOUD: # 元に戻して失敗で終わる。記録も残さないので、次の日に最初からやり直す
                    for f,b in keep.items():f.write_bytes(b)
                    raise
                items[:]=[i for i in items if i['level']!='done'];note('error','times','反映できませんでした',f'{type(e).__name__}: {e}');stations.clear();stations.update({s['id']:s for s in json.loads(raw)['stations']});state.pop('times_codes',None)
        if CLOUD:
            state['hokkaido']=sorted(k[6:] for k,v in stations.items() if v['company']=='times');now=(APP/DATA).read_bytes()
            if not SEEN or SEEN[-1]!=digest(now):SEEN.append(digest(now));del SEEN[:-400]
            if not A.no_apply:LAST.write_bytes(now)
        nc,nd,ne,fresh,_=report(summary,written);state['last']=NOW.isoformat(timespec='seconds')
        if not A.no_apply:
            s=STATE.with_suffix('.tmp');s.write_text(json.dumps(state,ensure_ascii=False),encoding='utf-8');os.replace(s,STATE)
        for i in items:print(f"[{i['level']}] {NAMES[i['company']]}: {i['title']} {i['detail'][:160]!r}")
        if CLOUD: # 読めなかった所を、GitHub の実行結果の画面に出す
            for i in items:
                if i['level']=='error':print('::warning title='+NAMES[i['company']]+'：'+i['title']+'::'+i['detail'].replace('%','%25').replace('\r','').replace('\n','%0A'))
        for c,o in summary:print(NAMES[c],'／'.join(o))
        print(f'確認 {nc}件 反映 {nd}件 失敗 {ne}件 場所 {len(stations)} 時間 {time.time()-t:.0f}秒');print('書いた場所',written)
        if (fresh or nd) and not A.no_toast and not CLOUD:
            title=f'カーシェア：確認してほしいことが{len(fresh)}件' if fresh else f'カーシェア：{nd}件を反映しました';print('通知',toast(title,'、'.join([i['title'] for i in fresh][:2]) or 'クリックすると内容を見られます。'))
        if A.open:os.startfile(REPORT/'お知らせ.html')
        return 0
    finally:busy.unlink(missing_ok=True)
if __name__=='__main__':sys.exit(main())
