(() => {
  'use strict';
  const brands={mitsui:{name:'三井'},times:{name:'タイムズ'},orix:{name:'オリックス'}};
  // 地図の印は会社ロゴ（assets/pins。station-map.css の .brand-pin）。
  const PIN=[46,32];
  const pinIcon=(kind,company,[w,h]=PIN,number='',move=[0,0])=>L.divIcon({className:kind+' brand-pin '+company,html:number?'<b>'+number+'</b>':'',iconSize:[w,h],iconAnchor:[w/2-move[0],h/2-move[1]]});
  // 貸出場所は stations.js が都道府県ごとに読み込み、stations に足していく。
  const Data=window.StationData,stations=Data.list,big=n=>n.toLocaleString('ja-JP');
  let map,layer,actions,buttons={},note,detail,query='',frame,popupOpen=false,visible=true,toolbar,visibilityButton;
  const enabled=new Set(Object.keys(brands));
  let models=[],checked={},carFilter='',carButton,carClear,carRow,picker,pickerBody,results,showList,listButton,back=null,resume=null,focusLayer,focused=null,savedView=null,preCollapsed=false,mapReturn,groupAll=[],spotLayer,listRevision=0,onlineTimer;
  const shown=s=>enabled.has(s.company)&&(!carFilter||s.models.some(model=>model.name===carFilter));
  const carTypes=[['軽・コンパクト',['アクア','ヤリス','ノート e-POWER','フィット','スイフト','ソリオ','ルーミー','MAZDA2','MAZDA3','オーラ e-POWER','ハスラー','ワゴンRスマイル','ルークス','N-BOX','N-WGN','デリカミニ','スペーシア ギア','タント','サクラ','ノート']],['SUV',['ライズ','ロッキー','クロスビー','ヤリスクロス','ヴェゼル','WR-V','フロンクス','キックス','ジムニー','C-HR','CX-3','CX-30','CX-5','カローラクロス','クロストレック','エクストレイル','フォレスター','レイバック','RAV4','ハリアー','bZ4X','NX','クラウンスポーツ']],['ミニバン（6人以上）',['シエンタ','フリード','ノア','ヴォクシー','セレナ','ステップワゴン','エルグランド','アルファード','ハイエースワゴン']],['セダン・ワゴン・スポーツ',['プリウス','シビック','カローラツーリング','レヴォーグ','クラウンクロスオーバー','WRX S4','GR86','ロードスター']],['電気自動車',['リーフ']],['荷物を運ぶ車',['NV200バネット','NV350キャラバン','スーパーキャリイ']]];
  // 選べる車種は、地図に表示中の会社にある車だけ。
  const carModels=name=>models.filter(model=>model.name===name&&enabled.has(model.company)),carCount=name=>carModels(name).reduce((sum,model)=>sum+model.n,0);
  function carPhoto(name){for(const model of models.filter(model=>model.name===name&&enabled.has(model.company)).sort((a,b)=>b.cls-a.cls)){const found=window.StationCars?.photo(model.company,model);if(found)return found;}return null;}
  function carImage(name){const found=carPhoto(name);if(!found){const box=document.createElement('span');box.className='car-photo-none';box.textContent='写真なし';return box;}const img=document.createElement('img');img.src=found.src;img.alt='';img.loading='lazy';return img;}
  // 貸出場所にある車の写真。同じ車名でも、その場所の会社・クラスの写真を使う。
  function modelImage(company,model){const found=window.StationCars?.photo(company,model);if(!found){const box=document.createElement('span');box.className='car-photo-none';box.textContent='写真なし';return box;}const img=document.createElement('img');img.src=found.src;img.alt='';img.loading='lazy';img.decoding='async';return img;}
  // 一覧の行に出す「写真＋車名」。多い時は3車種と残りの数にし、探している車は必ず先頭に出す。
  function carChips(station,lead=''){
    const row=document.createElement('span');row.className='station-row-cars';
    if(lead){const far=document.createElement('em');far.textContent=lead;row.append(far);}
    const list=[...new Map(station.models.map(model=>[model.name,model]).reverse()).values()].reverse().sort((a,b)=>(b.name===carFilter)-(a.name===carFilter)),many=list.length>4;
    if(!list.length){const none=document.createElement('span');none.className='station-row-more';none.textContent='車種は未確認';row.append(none);}
    for(const model of many?list.slice(0,3):list){const chip=document.createElement('span'),name=document.createElement('span');chip.className='station-row-car';name.textContent=model.name;chip.append(modelImage(station.company,model),name);row.append(chip);}
    if(many){const more=document.createElement('span');more.className='station-row-more';more.textContent='ほか'+(list.length-3)+'車種';row.append(more);}
    return row;
  }
  function carGroups(){
    const known=new Set(carTypes.flatMap(type=>type[1])),rest=[...new Set(models.map(model=>model.name))].filter(name=>!known.has(name));
    return [...carTypes,['その他',rest]].map(([label,list])=>[label,list.map(name=>({name,count:carCount(name)})).filter(item=>item.count)]).filter(([,list])=>list.length);
  }
  function drawCarButton(){
    if(!carButton)return;carRow.classList.toggle('on',Boolean(carFilter));carClear.hidden=!carFilter;
    const text=document.createElement('span');text.textContent=carFilter?carFilter+'（全国'+big(carCount(carFilter))+'か所）':'写真から車種を選ぶ';carButton.replaceChildren(...(carFilter?[carImage(carFilter)]:[]),text);
  }
  function drawPicker(){
    const on=Object.keys(brands).filter(key=>enabled.has(key)).map(key=>brands[key].name),lead=document.createElement('p');lead.className='car-picker-lead';
    lead.textContent=!on.length?'地図に表示中の会社がありません。地図の上の会社ボタンを押して表示してください。':!models.length?'車種を読み込み中です。少し待ってから開き直してください。':on.length===3?'全国のステーションで確認できた車です。選ぶと、近い順に表示します。':'地図に表示中の'+on.join('・')+'にある車だけを出しています。';
    pickerBody.replaceChildren(lead);
    for(const [label,list] of carGroups()){
      const title=document.createElement('h4'),grid=document.createElement('div');title.textContent=label;grid.className='car-grid';
      for(const {name,count:places} of list){const button=document.createElement('button'),strong=document.createElement('strong'),small=document.createElement('small');button.type='button';button.className='car-card';button.dataset.car=name;button.setAttribute('aria-pressed',String(name===carFilter));strong.textContent=name;const count=document.createElement('span');count.textContent=big(places)+'か所';small.append([...new Set(carModels(name).map(model=>brands[model.company].name))].join('・')+' ',count);button.append(carImage(name),strong,small);button.onclick=()=>{closePicker();setCar(name);};grid.append(button);}
      pickerBody.append(title,grid);
    }
  }
  function openPicker(){if(!picker)return;drawPicker();picker.hidden=false;for(const node of picker.parentNode.children)if(node!==picker&&!node.inert){node.inert=true;node.dataset.pickerInert='';}pickerBody.scrollTop=0;(pickerBody.querySelector('[aria-pressed=true]')||picker.querySelector('button')).focus();}
  function closePicker(){if(picker.hidden)return;picker.hidden=true;for(const node of picker.parentNode.children)if('pickerInert' in node.dataset){node.inert=false;delete node.dataset.pickerInert;}carButton.focus({preventScroll:true});}
  function setCar(name){
    carFilter=name;drawCarButton();detail.hidden=true;map.closePopup();schedule();
    if(!carFilter){openList(false);return;}
    window.setJourneySheetExpanded?.(true);
    showList();
  }
  // 会社の表示を切り替えた時。選んでいた車が表示中の会社にない場合は解除して知らせる。
  function companiesChanged(){
    const lost=carFilter&&models.length&&!carCount(carFilter)?carFilter:'';
    if(lost){carFilter='';window.setJourneySheetExpanded?.(true);const text=document.createElement('small');text.setAttribute('role','status');text.textContent='「'+lost+'」は表示中の会社にないため、車種の選択を解除しました。';results.replaceChildren(text);openList(false);results.hidden=false;}
    else{
      // 拡大して表示している塊・場所にも、会社の表示を反映する。
      if(focused&&!detail.hidden){if(detail.querySelector('.station-group-list'))showGroup(groupAll);else if(!shown(focused[0])){if(back)back();else detail.hidden=true;}}
      if(!results.hidden)showList();
    }
    drawCarButton();schedule();
  }
  let waiting=0,failed=null,rough=false,retryButton=null;
  function drawNote(){
    const index=Data.index;if(!note||!index)return;
    retryButton.hidden=!failed||!visible;
    if(failed){const retry=document.createElement('button');retry.type='button';retry.textContent='再試行';retry.onclick=()=>fetchArea(failed);note.replaceChildren('この地域の貸出場所を読み込めませんでした。',retry);return;}
    note.textContent=waiting?'貸出場所を読み込み中…':(rough?'数字を押すと近づけます。':'')+index.checkedAt+'確認・全国'+big(Object.values(index.total).reduce((a,b)=>a+b,0))+'か所。空車は公式で確認。';
  }
  function load(){return Data.open().then(index=>{
    models=index.models;checked=index.carsCheckedAt||{};drawCarButton();
    for(const [key,button] of Object.entries(buttons))button.textContent=brands[key].name+' '+big(index.total[key]);
    drawNote();return index;
  });}
  function fetchArea(codes){waiting++;failed=null;drawNote();return Data.load(codes).catch(()=>{failed=codes;}).finally(()=>{waiting--;drawNote();});}
  // 地図に映っている都道府県の貸出場所を読み込む。広い範囲を見ている時は、数の多い地域は近づいてから読み込む。
  const NEAR_ZOOM=11,FEW=4000;
  function viewCodes(){const b=map.getBounds();return Data.inside(b.getSouth(),b.getWest(),b.getNorth(),b.getEast());}
  function loadView(){
    if(!map||!Data.index||!visible)return;const codes=viewCodes();
    if(map.getZoom()<NEAR_ZOOM&&Data.count(codes)>FEW)return;
    const want=codes.filter(code=>!Data.ready(code));if(want.length)fetchArea(want);
  }
  // 次に開いた時は、最後に見ていた所から始める。
  function keepView(){if(!visible||focused)return;const c=map.getCenter();try{localStorage.setItem('carshare-last-view',JSON.stringify([+c.lat.toFixed(4),+c.lng.toFixed(4),map.getZoom()]));}catch(e){}}
  const distance=(s,c)=>Math.pow((s.lng-c.lng)*Math.cos(c.lat*Math.PI/180),2)+Math.pow(s.lat-c.lat,2);
  const plainText=text=>text.normalize('NFKC').toLocaleLowerCase().replace(/\s/g,'');
  // 近い順に並べる。何万か所もあるので、画面に出る先頭の分だけを正しく並べる。
  function nearFirst(list,center,top=60){
    const all=list.map(s=>[distance(s,center),s]),order=(a,b)=>a[0]-b[0];if(all.length<=top*2)return all.sort(order).map(item=>item[1]);
    const limit=Float64Array.from(all,item=>item[0]).sort()[top],head=[],rest=[];for(const item of all)(item[0]<=limit?head:rest).push(item);
    return head.sort(order).concat(rest).map(item=>item[1]);
  }
  function search(q,center){const term=plainText(q);return nearFirst(stations.filter(s=>shown(s)&&(!term||(s.text||(s.text=plainText(s.name+' '+s.address))).includes(term))),center);}
  // 一覧を開いている間は、白い領域を広げて選びやすくする。
  function openList(open){if(!open){++listRevision;clearTimeout(onlineTimer);}  // 閉じた後に、遅れて届いた検索結果で開き直さない
    results.hidden=!open;document.querySelector('.map-app').classList.toggle('list-open',open);listButton.textContent=open?'一覧を閉じる':'近くの貸出場所';listButton.setAttribute('aria-expanded',String(open));}
  // 一覧から場所を選んだ後、同じ一覧・同じ位置・同じ地図へ戻す。
  function listReturn(){const rows=[...results.childNodes],scroll=results.scrollTop,center=map.getCenter(),zoom=map.getZoom();return ()=>{detail.hidden=true;results.replaceChildren(...rows);openList(true);window.setJourneySheetExpanded?.(true);document.querySelector('.map-sheet').scrollTop=0;results.scrollTop=scroll;map.stop();map.setView(center,zoom,{animate:false});results.querySelector('.picked')?.focus({preventScroll:true});};}
  // 詳細を開いたステーションを、名前付きの大きなピンで中央にアップで出す。閉じたら元の地図へ戻す。
  // 数字の塊を押した時（複数）は、全部が映る範囲まで拡大し、一覧と同じ番号のピンで出す。
  function focusOn(list,open){
    if(document.querySelector('.map-app').dataset.mapPhase!=='start')return;
    if(!focused)savedView={center:map.getCenter(),zoom:map.getZoom(),collapsed:preCollapsed};
    focused=list;focusLayer.clearLayers();map.stop();const single=list.length===1;
    const markers=list.map((station,index)=>{
      const marker=L.marker([station.lat,station.lng],{icon:pinIcon('station-focus'+(single?'':' numbered'),station.company,single?[62,43]:PIN,single?'':index+1),zIndexOffset:1000-index,interactive:!single,keyboard:!single,title:single?'':brands[station.company].name+' '+station.name,bubblingMouseEvents:false}).addTo(focusLayer);
      if(single){const label=document.createElement('span');label.textContent=station.name;marker.bindTooltip(label,{permanent:true,direction:'bottom',offset:[0,28],className:'station-focus-label'});}
      else marker.on('click',()=>open(station));return marker;
    });
    const place=()=>{
      // ほぼ同じ場所にあるピンは、重ならないように少しだけ離す。
      // ロゴは横長なので、縦を同じ比率に伸ばした上で、四角どうしの重なりとして計算する。
      const size=single?[62,43]:PIN,tall=size[0]/size[1],real=list.map(s=>map.latLngToContainerPoint([s.lat,s.lng])),points=real.map(q=>({x:q.x,y:q.y*tall})),apart=(x,y)=>Math.pow(Math.pow(Math.abs(x),8)+Math.pow(Math.abs(y),8),1/8);
      // 番号の丸まで地図の中に収める。
      const box=map.getSize(),keep=(n,low,high)=>Math.max(low,Math.min(high,n));
      for(let round=0;round<40;round++){if(!single)for(const q of points){q.x=keep(q.x,size[0]/2+6,box.x-size[0]/2-16);q.y=keep(q.y,(size[1]/2+16)*tall,(box.y-size[1]/2-6)*tall);}
      for(let i=1;i<points.length;i++)for(let j=0;j<i;j++){let dx=points[i].x-points[j].x,dy=points[i].y-points[j].y,gap=apart(dx,dy);const need=size[0]+6;if(gap>=need)continue;if(gap<1){dx=1;dy=.2*i;gap=apart(dx,dy);}const push=(need-gap)/2/gap;points[i].x+=dx*push;points[i].y+=dy*push;points[j].x-=dx*push;points[j].y-=dy*push;}}
      markers.forEach((marker,i)=>marker.setIcon(pinIcon('station-focus'+(single?'':' numbered'),list[i].company,size,single?'':i+1,[points[i].x-real[i].x,points[i].y/tall-real[i].y])));
    };
    // 下の白い領域の高さが決まってから拡大する（先に拡大すると、地図の大きさの変更で止まってしまう）。
    const zoomIn=()=>{
      if(focused!==list)return;map.invalidateSize({animate:false});
      if(single)map.setView([list[0].lat,list[0].lng],18,{animate:false});
      else map.fitBounds(L.latLngBounds(list.map(s=>[s.lat,s.lng])),{paddingTopLeft:[52,34],paddingBottomRight:[52,document.querySelector('.map-app').classList.contains('sheet-collapsed')?66:38],maxZoom:18,animate:false});
      place();
    };
    zoomIn();requestAnimationFrame(()=>requestAnimationFrame(zoomIn));schedule();if(mapReturn)mapReturn.hidden=false;
  }
  function unfocus(){if(!focused)return;focused=null;focusLayer.clearLayers();if(mapReturn)mapReturn.hidden=true;document.querySelector('.map-app').classList.remove('group-open');const view=savedView;savedView=null;if(view){const put=()=>{map.invalidateSize({animate:false});map.setView(view.center,view.zoom,{animate:false});};if(view.collapsed)window.setJourneySheetExpanded?.(false);put();requestAnimationFrame(()=>requestAnimationFrame(put));}schedule();}
  // 一番近い施設を目印として出す。同梱の施設データ（OpenStreetMap）を使う。
  async function landmark(station,node){
    try{
      const places=await window.PlaceSearch.around(station),near=[];
      for(const place of places){if(Math.abs(place.lat-station.lat)>.003||Math.abs(place.lng-station.lng)>.004)continue;const meters=Math.sqrt(distance(place,station))*111200;if(meters<=200)near.push({place,meters});}
      near.sort((a,b)=>a.meters-b.meters);const names=new Set(),list=near.filter(({place})=>!names.has(place.name)&&names.add(place.name)).slice(0,2);if(!list.length)return;
      const way=place=>['北','北東','東','南東','南','南西','西','北西'][Math.round(Math.atan2((station.lng-place.lng)*Math.cos(station.lat*Math.PI/180),station.lat-place.lat)/(Math.PI/4)+8)%8];
      node.textContent='近くの目印：'+list.map(({place,meters})=>place.name+(meters<15?'のすぐそば':'から'+way(place)+'へ約'+Math.round(meters/10)*10+'m')).join('、');node.hidden=false;
    }catch(e){}
  }
  function choose(station,kind){savedView=null;spotLayer.clearLayers();if(kind==='start')resume=back;detail.hidden=true;map.closePopup();actions[kind]({lat:station.lat,lng:station.lng,name:brands[station.company].name+' · '+station.name,stationId:station.id,company:station.company,stationName:station.name,models:station.models,checked:checked[station.company],car:carFilter});}
  const classOf=(company,name)=>models.find(model=>model.company===company&&model.name===name)?.cls;
  // 他社ごとに最寄りの1か所を探す。直線1.5km（徒歩約25分）より遠い時は station を null にする。
  const NEAR_METERS=1500;
  function nearest(company,point){return Object.keys(brands).filter(key=>key!==company).map(key=>{let found=null,best=Infinity;for(const s of stations)if(s.company===key){const far=distance(s,point);if(far<best){best=far;found=s;}}const meters=found?Math.sqrt(distance(found,point))*111200:Infinity;return {company:key,station:meters<=NEAR_METERS?found:null,meters};});}
  let nearby=[];
  function setNearby(list){nearby=list.filter(item=>item.station);schedule();}
  // ルート全体を映す引いた地図では、出発地の印に重なる他社のロゴを出さない（別の会社から出発するように見えるため）。
  function drawNearby(){const start=window.getJourneyStation?.(),home=start&&map.getZoom()<14&&map.latLngToContainerPoint([start.lat,start.lng]);for(const {company,station} of nearby){if(home&&map.latLngToContainerPoint([station.lat,station.lng]).distanceTo(home)<30)continue;const icon=pinIcon('nearby-pin',company);L.marker([station.lat,station.lng],{icon,keyboard:true,title:'近くの'+brands[company].name+' '+station.name,zIndexOffset:90,bubblingMouseEvents:false}).addTo(layer).on('click',()=>showDetails(popup(station),null,station));}}
  function popup(station){
    const box=document.createElement('div');box.className='station-popup';
    const brand=document.createElement('small');brand.textContent=brands[station.company].name+' · 貸出ステーション';
    const name=document.createElement('strong');name.textContent=station.name;
    const address=document.createElement('p');address.className='station-popup-address';address.textContent=station.address?'住所：'+station.address+(station.approx?'（地図の位置は'+(station.approx===2?'町名から出しためやすです。数百mずれることがあります）':'住所から出しためやすです。100mほどずれることがあります）'):''):station.area?'所在地：'+station.area+'（番地は公式で確認）':'位置は公式地図の座標です。住所は公式で確認できます。';
    const mark=document.createElement('p');mark.className='station-popup-mark';mark.hidden=true;if(!station.approx)landmark(station,mark);
    box.append(brand,name,address,mark);
    const cars=document.createElement('div'),carsTitle=document.createElement('p');cars.className='station-popup-cars';carsTitle.textContent=station.models?.length?'ここにある車':'ある車：公式の一覧に掲載がなく未確認です。';cars.append(carsTitle);
    if(station.models?.length){const grid=document.createElement('div');grid.className='car-grid';for(const model of station.models){const card=document.createElement('div'),strong=document.createElement('strong'),small=document.createElement('small');card.className='car-card';strong.textContent=model.name;small.textContent=window.StationCars?window.StationCars.className(station.company,model):'';card.append(modelImage(station.company,model),strong,small);grid.append(card);}cars.append(grid);}
    const row=document.createElement('div');row.className='station-popup-actions';
    for(const [kind,label] of [['start','ここから借りる'],['goal','目的地にする']]){const button=document.createElement('button');button.type='button';button.textContent=label;button.addEventListener('click',()=>choose(station,kind));row.append(button);}
    const google=document.createElement('a');google.className='station-popup-google';google.href='https://www.google.com/maps/search/?api=1&query='+station.lat+','+station.lng;google.target='_blank';google.rel='noopener noreferrer';google.textContent='Googleマップで見る ↗';row.append(google);
    const link=document.createElement('a');link.href=station.url;link.target='_blank';link.rel='noopener noreferrer';link.textContent='公式で空車・車種・利用条件を確認 ↗';
    box.append(row,cars,link);return box;
  }
  const collapsedNow=()=>document.querySelector('.map-app').classList.contains('sheet-collapsed');
  function showDetails(content,goBack=null,station=null){if(!focused)preCollapsed=collapsedNow();back=goBack;openList(false);if(!station)unfocus();if(window.setJourneySheetExpanded)window.setJourneySheetExpanded(true);detail.replaceChildren(content);const close=document.createElement('button');close.type='button';close.className='station-detail-close';close.textContent='閉じる ×';close.onclick=()=>detail.hidden=true;const bar=document.createElement('div');bar.className='station-detail-bar';if(goBack){const button=document.createElement('button');button.type='button';button.className='station-detail-back';button.textContent='← 一覧に戻って選び直す';button.onclick=goBack;bar.append(button);}bar.append(close);detail.prepend(bar);detail.hidden=false;document.querySelector('.map-app').classList.toggle('detail-open',true);if(station)focusOn([station]);document.querySelector('.map-sheet').scrollTo({top:0,behavior:'smooth'});}
  function groupPopup(group){
    const box=document.createElement('div'),lead=document.createElement('strong');box.className='station-group-list';lead.textContent='この付近の'+group.length+'か所（番号は地図のピン）';box.append(lead);
    group.forEach((station,index)=>{
      const button=document.createElement('button'),mark=document.createElement('i'),number=document.createElement('u'),name=document.createElement('b');button.type='button';mark.className='station-mark brand-pin '+station.company;number.textContent=index+1;mark.append(number);name.textContent=brands[station.company].name+' · '+station.name;button.append(mark,name,carChips(station));button.onclick=()=>openMember(group,station);box.append(button);
    });return box;
  }
  function openMember(group,station){showDetails(popup(station),()=>showGroup(groupAll),station);const button=detail.querySelector('.station-detail-back');if(button)button.textContent='← '+group.length+'か所の一覧に戻る';}
  function showGroup(group){groupAll=group;const was=focused?preCollapsed:collapsedNow();const list=group.filter(shown);if(!list.length){detail.hidden=true;return;}window.setJourneySheetExpanded?.(true);const view=savedView;if(focused){focused=null;focusLayer.clearLayers();}showDetails(groupPopup(list),()=>{detail.hidden=true;});const button=detail.querySelector('.station-detail-back');if(button)button.textContent='← 元の地図に戻る';detail.querySelector('.station-detail-close')?.remove();preCollapsed=was;document.querySelector('.map-app').classList.add('group-open');focusOn(list,station=>openMember(list,station));if(view)savedView=view;}
  function schedule(){if(!frame)frame=requestAnimationFrame(()=>{frame=null;render();});}
  function setVisible(value){
    visible=Boolean(value);
    if(toolbar)toolbar.hidden=!visible;
    if(visibilityButton){visibilityButton.textContent=visible?'貸出場所を非表示':'貸出場所を表示';visibilityButton.setAttribute('aria-pressed',String(visible));}
    if(!visible){if(layer)layer.clearLayers();if(detail)detail.hidden=true;}
    if(map){map.closePopup();requestAnimationFrame(()=>map.invalidateSize());schedule();}
  }
  function render(){
    if(!map||!layer||popupOpen)return;
    layer.clearLayers();if(!visible){drawNearby();return;}if(!Data.index)return;
    const bounds=map.getBounds().pad(.15),zoom=map.getZoom(),groups=new Map(),codes=viewCodes(),was=rough;
    // まだ読み込んでいない地域がある時や、広い範囲を見ている時は、地域ごとの数だけを出す（車種で絞った時は、読み込めた場所を出す）。
    rough=!carFilter&&(codes.some(code=>!Data.ready(code))||zoom<9&&Data.count(codes)>FEW);if(rough!==was){drawNote();window.refreshMapHint?.();}
    if(rough){drawCells(bounds,zoom);return;}
    const south=bounds.getSouth(),north=bounds.getNorth(),west=bounds.getWest(),east=bounds.getEast(),scale=Math.pow(2,zoom),cell=zoom>=17?52:zoom>=15?64:96;
    for(const s of stations){if(s.lat<south||s.lat>north||s.lng<west||s.lng>east||!shown(s)||focused?.includes(s))continue;const key=Math.floor(s.x*scale/cell)+':'+Math.floor(s.y*scale/cell);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(s);}
    for(const group of groups.values()){
      const first=group[0],single=group.length===1,lat=group.reduce((n,s)=>n+s.lat,0)/group.length,lng=group.reduce((n,s)=>n+s.lng,0)/group.length;
      const types=[...new Set(group.map(s=>s.company))];
      const icon=single?pinIcon('station-pin',first.company):countIcon(group.length,types);
      const marker=L.marker([lat,lng],{icon,keyboard:true,title:single?brands[first.company].name+' '+first.name:group.length+'か所の貸出場所',zIndexOffset:single?100:50,bubblingMouseEvents:false}).addTo(layer);
      if(single){marker.on('click',()=>showDetails(popup(first),null,first));}
      else marker.on('click',()=>{if(group.length>10&&zoom<17)map.fitBounds(L.latLngBounds(group.map(s=>[s.lat,s.lng])),{padding:[40,40],maxZoom:17});else showGroup(group);});
    }
  }
  const countText=n=>n<10000?big(n):(n/10000).toFixed(1)+'万';
  function countIcon(n,types){const size=n<1000?38:n<10000?48:56;return L.divIcon({className:'station-pin station-cluster '+(types.length===1?types[0]:'mixed'),html:'<b>'+countText(n)+'</b>',iconSize:[size,size],iconAnchor:[size/2,size/2]});}
  // 地域ごとの数。押すと、その地域が見える所まで近づく。
  function drawCells(bounds,zoom){
    const groups=new Map(),on=Object.keys(brands).filter(key=>enabled.has(key));
    for(const cell of Data.index.cells){const n=on.reduce((sum,key)=>sum+cell.n[key],0);if(!n||!bounds.contains([cell.lat,cell.lng]))continue;const pixel=map.project([cell.lat,cell.lng],zoom),key=Math.floor(pixel.x/76)+':'+Math.floor(pixel.y/76),group=groups.get(key)||{n:0,lat:0,lng:0,cells:[],types:new Set()};group.n+=n;group.lat+=cell.lat*n;group.lng+=cell.lng*n;group.cells.push(cell);for(const type of on)if(cell.n[type])group.types.add(type);groups.set(key,group);}
    // 丸どうしが重なる時は、大きい方へまとめる。
    const shownGroups=[];for(const group of [...groups.values()].sort((a,b)=>b.n-a.n)){
      const at=map.project([group.lat/group.n,group.lng/group.n],zoom),host=shownGroups.find(other=>other.at.distanceTo(at)<50);
      if(!host){group.at=at;shownGroups.push(group);continue;}
      host.n+=group.n;host.lat+=group.lat;host.lng+=group.lng;host.cells.push(...group.cells);for(const type of group.types)host.types.add(type);
    }
    for(const group of shownGroups){
      const spot=[group.lat/group.n,group.lng/group.n];
      L.marker(spot,{icon:countIcon(group.n,[...group.types]),keyboard:true,title:'この辺りの貸出場所 '+big(group.n)+'か所',zIndexOffset:50+Math.min(900,group.n/20),bubblingMouseEvents:false}).addTo(layer).on('click',()=>{
        const area=L.latLngBounds(group.cells.map(cell=>[cell.lat,cell.lng])).pad(.1),next=Math.max(zoom+2,Math.min(NEAR_ZOOM,map.getBoundsZoom(area)));
        map.setView(group.cells.length>1&&next<NEAR_ZOOM?area.getCenter():spot,Math.min(next,13));
      });
    }
  }
  const JAPAN=[[26,127],[45.6,146]];
  async function mount(theMap,callbacks){
    map=theMap;actions=callbacks;{const box=document.createElement('div');box.className='station-map-return';box.hidden=true;const button=document.createElement('button');button.type='button';button.textContent='← 元の地図に戻る';button.onclick=()=>{detail.hidden=true;};box.append(button);document.querySelector('.map-stage')?.append(box);mapReturn=box;}layer=L.layerGroup().addTo(map);focusLayer=L.layerGroup().addTo(map);spotLayer=L.layerGroup().addTo(map);
    const stage=document.querySelector('.map-stage');toolbar=document.createElement('div');toolbar.className='station-filters';toolbar.setAttribute('aria-label','表示するカーシェア会社');
    retryButton=document.createElement('button');retryButton.type='button';retryButton.className='station-retry';retryButton.hidden=true;retryButton.textContent='貸出場所を読み込めませんでした。もう一度読み込む';retryButton.onclick=()=>{if(failed)fetchArea(failed);};window.addEventListener('online',()=>{if(failed)fetchArea(failed);});stage.append(retryButton);
    visibilityButton=document.createElement('button');visibilityButton.id='stationVisibility';visibilityButton.type='button';visibilityButton.onclick=()=>setVisible(!visible);stage.append(visibilityButton);setVisible(visible);
    for(const [key,brand] of Object.entries(brands)){
      const button=document.createElement('button');button.type='button';button.className=key;button.textContent=brand.name;button.setAttribute('aria-pressed','true');buttons[key]=button;
      button.onclick=()=>{if(enabled.has(key))enabled.delete(key);else enabled.add(key);button.setAttribute('aria-pressed',String(enabled.has(key)));map.closePopup();companiesChanged();};toolbar.append(button);
    }
    const all=document.createElement('button');all.type='button';all.textContent='全国';all.setAttribute('aria-label','日本全体を表示');all.onclick=()=>{map.closePopup();map.fitBounds(JAPAN,{padding:[4,4]});};toolbar.append(all);stage.before(toolbar);
    note=document.createElement('div');note.className='station-source-note';note.setAttribute('role','status');note.textContent='貸出場所を読み込み中…';
    const searchRow=document.createElement('div');searchRow.className='station-local-search';
    const input=document.createElement('input');input.type='search';input.enterKeyHint='search';input.autocomplete='off';input.placeholder='駅・建物・住所・名前で探す';input.setAttribute('aria-label','全国の貸出場所を検索');
    results=document.createElement('div');results.className='station-local-results';results.hidden=true;
    listButton=document.createElement('button');listButton.type='button';listButton.textContent='近くの貸出場所';
    // 駅・建物・住所で探した時は、その場所へ地図を動かし、近い順に貸出場所を並べる。
    let from=null;const plain=text=>window.PlaceSearch.key(text).replace(/駅$/,'');
    showList=async function(online=false){
      const id=++listRevision,q=query,current=()=>id===listRevision;clearTimeout(onlineTimer);
      if(!q){
        from=null;spotLayer.clearLayers();const c=map.getCenter(),lost='貸出場所を読み込めませんでした。通信を確認して、もう一度試してください。';
        // 地図の中心の周りを先に読み、車種で絞って数が足りない時だけ全国を読む。
        try{
          if(Data.near(c).some(code=>!Data.ready(code))){drawList([],{origin:c,note:'貸出場所を読み込み中…'});await Data.around(c);if(!current())return;}
          if(carFilter&&!Data.complete){if(search('',c).length<30){drawList([],{origin:c,note:carFilter+'がある場所を全国から探しています…'});await Data.everything();if(!current())return;}else Data.everything().catch(()=>{});}
        }catch(e){if(current())drawList([],{origin:c,note:lost});return;}
        drawList(search('',c),{origin:c,fit:Boolean(carFilter)});return;
      }
      if(!from){const c=map.getCenter();from={lat:c.lat,lng:c.lng};}
      // 名前や住所は全国から探す。読み込みに時間がかかる時は、先に場所の検索結果を出す。
      if(!Data.complete){drawList([],{origin:from,note:'「'+q+'」を探しています…'});const rest=Data.everything().then(()=>true,()=>false),done=await Promise.race([rest,new Promise(resolve=>setTimeout(resolve,2500,null))]);if(!current())return;if(done===null)rest.then(ok=>{if(ok&&current())showList(online);});}
      const named=search(q,from);if(named.length)drawList(named,{origin:from});else drawList([],{origin:from,note:'「'+q+'」を探しています…'});
      if(!window.PlaceSearch){if(!named.length)drawList([],{origin:from});return;}
      let found={places:[],strong:false},failed=false;
      try{found=await window.PlaceSearch.suggest(q,from);}catch(e){}
      if(!current())return;
      if(online){try{const more=await window.PlaceSearch.search(await window.MapServices.config(),q,from);found={places:more.places,strong:more.places.length>0};failed=more.offline;}catch(e){failed=true;}if(!current())return;}
      else if(!named.length&&(!found.strong||(found.places[0]?.score||0)<80))onlineTimer=setTimeout(()=>{if(current())showList(true);},600);
      const places=found.places.slice(0,6).map(place=>place.type==='駅'&&!/駅$/.test(place.name)?{...place,name:place.name+'駅'}:place);if(!places.length){drawList(named,{origin:from,fit:true,note:named.length?'':online||found.strong?(failed?'インターネットで探せませんでした。通信を確認して、もう一度試してください。':'「'+q+'」は見つかりません。別の名前や市町村名で試してください。'):'「'+q+'」をインターネットでも探しています…'});return;}
      const exact=plain(places[0].name)===plain(q);
      if(exact||named.length<3)drawAround(places[0],places,named,q);else drawList(named,{origin:from,places,named,q,fit:true});
    };
    // 選んだ場所の周辺。名前がぴったり同じ貸出場所だけは一番上に置く。
    async function drawAround(spot,places,named,q){
      if(Data.near(spot).some(code=>!Data.ready(code))){const id=listRevision;try{await Data.around(spot);}catch(e){}if(id!==listRevision)return;}
      const exact=plain(spot.name)===plain(q),first=named.filter(s=>plain(s.name)===plain(q)||!exact&&spot===places[0]),used=new Set(first);
      const list=first.concat(nearFirst(stations.filter(s=>shown(s)&&!used.has(s)),spot));drawList(list,{origin:spot,spot,places,named,q,fit:true});
    }
    function drawList(list,{origin,note='',spot=null,places=[],named=[],q='',fit=false}){
      results.replaceChildren();spotLayer.clearLayers();
      if(places.length){
        const row=document.createElement('div');row.className='station-spots';row.setAttribute('role','group');row.setAttribute('aria-label','周辺を表示する場所');
        for(const place of places){const chip=document.createElement('button');chip.type='button';chip.setAttribute('aria-pressed',String(place===spot));chip.textContent=place.name;if(place.area){const area=document.createElement('small');area.textContent=place.area;chip.append(area);}chip.onclick=()=>{++listRevision;drawAround(place,places,named,q);};row.append(chip);}
        results.append(row);
      }
      const count=document.createElement('small'),what=carFilter?carFilter+'がある貸出場所':'貸出場所',closest=spot&&list.length?Math.min(...list.slice(0,10).map(s=>Math.sqrt(distance(s,spot))*111.2)):0;
      count.textContent=note||(!list.length?(carFilter?carFilter+'がある貸出場所は見つかりません。会社の表示や検索の言葉を確認してください。':'該当する貸出場所はありません。会社の表示や検索の言葉を確認してください。'):spot?(closest>3?'「'+spot.name+'」から3km以内に'+what+'はありません。近い順に表示します。':'「'+spot.name+'」に近い'+what+'（近い順）'):(carFilter?what+(q?' '+big(list.length)+'か所・':' 全国'+big(carCount(carFilter))+'か所・'):q?'該当 '+big(list.length)+'か所・':'')+(q?'':'地図の中心に')+'近い順（先頭30件）');results.append(count);
      if(spot){const label=document.createElement('span');label.textContent=spot.name;L.marker([spot.lat,spot.lng],{icon:L.divIcon({className:'search-spot',iconSize:[22,22],iconAnchor:[11,11]}),interactive:false,keyboard:false,zIndexOffset:900}).addTo(spotLayer).bindTooltip(label,{permanent:true,direction:'top',offset:[0,-12],className:'station-focus-label search-spot-label'});}
for(const s of list.slice(0,30)){
      const button=document.createElement('button'),mark=document.createElement('i'),name=document.createElement('b');button.type='button';mark.className='station-mark brand-pin '+s.company;mark.setAttribute('aria-hidden','true');
      name.textContent=brands[s.company].name+' · '+s.name;button.append(mark,name,carChips(s,farText(s,origin)));
      button.onclick=()=>{results.querySelector('.picked')?.classList.remove('picked');button.classList.add('picked');showDetails(popup(s),listReturn(),s);};results.append(button);
    }results.scrollTop=0;openList(true);
      if(fit&&list.length){
        const id=listRevision,near=spot?nearFirst(list,spot).slice(0,3):list.slice(0,3).filter(s=>Math.sqrt(distance(s,list[0]))*111.2<3),center=map.getCenter(),points=[...(spot?[spot]:[]),...near];
        const move=()=>{if(id!==listRevision||results.hidden)return;map.stop();map.invalidateSize({animate:false});
          // 車種だけで絞った時は、今の地図に1か所もない時だけ、一番近い場所まで広げる。
          if(!q){if(list.slice(0,3).some(s=>map.getBounds().contains([s.lat,s.lng])))return;points.splice(0,points.length,center,list[0]);}
          const tall=map.getSize().y>=130;map.fitBounds(L.latLngBounds(points.map(s=>[s.lat,s.lng])),{paddingTopLeft:[40,tall?44:18],paddingBottomRight:[40,tall?24:12],maxZoom:tall?16:15,animate:false});};
        requestAnimationFrame(()=>requestAnimationFrame(move));
      }
    }
    input.addEventListener('focus',()=>{Data.everything().catch(()=>{});window.PlaceSearch?.prepare?.(map.getCenter()).catch(()=>{});});
    input.addEventListener('input',()=>{query=input.value.trim();showList();});input.addEventListener('keydown',event=>{if(event.key==='Enter'&&!event.isComposing&&event.keyCode!==229&&query){event.preventDefault();input.blur();showList(true);}});listButton.onclick=()=>{if(!results.hidden){openList(false);return;}window.setJourneySheetExpanded?.(true);showList();};searchRow.append(input,listButton);
    // 車種から探す：選んだ車がある貸出場所だけを、地図と一覧に出す。
    const farText=(s,from)=>{const km=Math.sqrt(distance(s,from))*111.2;return km<1?Math.max(1,Math.round(km*10))*100+'m':km.toFixed(1)+'km';};
    carRow=document.createElement('div');carRow.className='station-car-filter';const carLabel=document.createElement('span');carLabel.className='station-car-label';carLabel.textContent='車種から探す';
    carButton=document.createElement('button');carButton.type='button';carButton.id='stationCarFilter';carButton.setAttribute('aria-haspopup','dialog');carButton.onclick=openPicker;
    carClear=document.createElement('button');carClear.type='button';carClear.id='stationCarClear';carClear.textContent='解除';carClear.setAttribute('aria-label','車種の選択を解除');carClear.onclick=()=>{setCar('');carButton.focus({preventScroll:true});};carRow.append(carLabel,carButton,carClear);
    picker=document.createElement('div');picker.className='car-picker';picker.id='carPicker';picker.hidden=true;picker.setAttribute('role','dialog');picker.setAttribute('aria-modal','true');picker.setAttribute('aria-labelledby','carPickerTitle');
    picker.innerHTML='<div class="car-picker-head"><h3 id="carPickerTitle">車種を選ぶ</h3><button type="button" aria-label="車種の選択を閉じる">閉じる ×</button></div><div class="car-picker-body"></div>';picker.querySelector('button').onclick=closePicker;pickerBody=picker.querySelector('.car-picker-body');
    picker.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();closePicker();}});document.querySelector('.map-app').append(picker);drawCarButton();
    const sheet=document.querySelector('.map-sheet');detail=document.createElement('div');detail.className='station-detail';detail.hidden=true;new MutationObserver(()=>document.querySelector('.map-app').classList.toggle('detail-open',!detail.hidden)||unfocus()).observe(detail,{attributes:true,attributeFilter:['hidden']});const handle=sheet.querySelector('.map-sheet-top');if(handle)handle.after(detail,note);else sheet.prepend(detail,note);document.querySelector('.map-search-header').prepend(carRow,searchRow,results);
    // 貸出場所を決めた後に選び直す時は、直前の一覧から続ける。
    document.getElementById('mapStartTab').addEventListener('click',()=>{if(resume){const again=resume;resume=null;again();}});
    Data.onload(schedule);map.on('moveend zoomend',()=>{schedule();loadView();keepView();});map.on('popupopen',()=>{popupOpen=true;});map.on('popupclose',()=>{popupOpen=false;schedule();});
    const begin=async()=>{await load();schedule();loadView();};
    try{await begin();}catch(error){note.textContent=error.message+' ';const retry=document.createElement('button');retry.type='button';retry.textContent='再試行';retry.onclick=async()=>{try{await begin();}catch(e){note.firstChild.textContent=e.message+' ';}};note.append(retry);}
  }
  // スマホの戻るボタン：開いている物を1段だけ閉じる。閉じる物がなければ false。
  function goBack(){
    if(picker&&!picker.hidden){closePicker();return true;}
    if(detail&&!detail.hidden){const button=detail.querySelector('.station-detail-back');if(button)button.click();else detail.hidden=true;return true;}
    if(results&&!results.hidden){openList(false);return true;}
    return false;
  }
  window.StationMap={mount,get wide(){return rough;},ready:point=>Data.around(point),back:goBack,search,setVisible,nearest,setNearby,classOf,openCars:openPicker};
})();
