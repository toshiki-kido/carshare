(() => {
 const $=id=>document.getElementById(id),points={start:{lat:35.6812,lng:139.7671,name:'東京駅'},goal:null};
 window.setJourneyDeparture=p=>setPoint('start',p);
 let map,layer,markers={},target='start',originSelected=false,route=null,revision=0,requestId=0,searchBusy=false,config,initPromise,autoTimer,searchRevision=0,resizeObserver;
 const cache=new Map(),routeCache=new Map();
 const getConfig=()=>window.MapServices?window.MapServices.config():config||(config=fetch('./map-config.json').then(r=>{if(!r.ok)throw Error('地図の設定を読み込めませんでした。');return r.json();}).catch(e=>{config=null;throw e;}));
 const format=m=>(m>=60?Math.floor(m/60)+'時間':'')+(m%60||m<60?m%60+'分':'');
 function status(s){$('mapStatus').textContent=s;}
 function autoCalculate(){clearTimeout(autoTimer);if(originSelected&&points.goal&&$('mapPlanner').open)autoTimer=setTimeout(calculate,1100);}
 function validPoint(p){return Number.isFinite(p.lat)&&Number.isFinite(p.lng)&&Math.abs(p.lat)<=85&&Math.abs(p.lng)<=180;}
 // 選んだ貸出場所の近くにある他社の貸出場所。経路は会社ごとに計算する。
 let others=[];
 // 行き先は訪れる順。最後が目的地、それより前が経由地。
 let vias=[],viaMarkers=[],placing=null;
 const MAX_VIAS=5,stops=()=>[...vias,points.goal].filter(Boolean);
 const roundTrip=a=>[a,...stops(),a].map(p=>p.lng+','+p.lat).join(';');
 const drive=(legs)=>legs.reduce((sum,leg)=>sum+Math.ceil(leg.duration/60),0);
 const escape=text=>String(text).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
 const goodRoute=r=>r&&Number.isFinite(r.distance)&&r.distance>=0&&r.legs?.length===stops().length+1&&r.legs.every(leg=>Number.isFinite(leg.duration)&&leg.duration>=0);
 async function calculateOthers(ver){
  for(const other of others){
   if(!other.station||other.route||ver!==revision)continue;other.state='loading';window.refreshJourneyQuote?.();
   try{const coords=roundTrip(other.station);let data=routeCache.get(coords);if(!data){data=await window.MapServices.route(await getConfig(),coords);routeCache.set(coords,data);}if(ver!==revision)return;if(!goodRoute(data.routes?.[0]))throw Error('route');other.route=data.routes[0];other.state='ready';}
   catch(e){if(ver!==revision)return;other.state='failed';}
   window.refreshJourneyQuote?.();
  }
 }
 window.getJourneyStation=()=>originSelected&&points.start.company?points.start:null;
 window.getJourneyRoute=()=>route?.geometry?.coordinates?.length>1&&points.goal?{line:route.geometry.coordinates,start:points.start,goal:points.goal,vias:[...vias],out:format(drive(route.legs.slice(0,-1))),back:format(drive(route.legs.slice(-1))),km:Math.ceil(route.distance/100)/10}:null;
 // 地図の高さに合わせて余白を変える（小さなプレビューで引きすぎないようにする）。
 const fitRoute=()=>{if(!map||!layer||placing||target==='start')return;map.stop();map.invalidateSize({animate:false});const tall=map.getSize().y>200;map.fitBounds(layer.getBounds(),{paddingTopLeft:tall?[45,45]:[20,8],paddingBottomRight:tall?[45,45]:[20,4],animate:false});};
 window.fitJourneyRoute=()=>requestAnimationFrame(()=>requestAnimationFrame(fitRoute));
 window.getJourneyOffers=()=>{
  const start=points.start;if(!originSelected||!start.company||!route)return null;const x=extras();
  return {company:start.company,name:start.stationName||start.name,lat:start.lat,lng:start.lng,others:others.map(o=>{const r=o.route||route,driving=r.legs.reduce((sum,leg)=>sum+Math.ceil(leg.duration/60),0);return {company:o.company,station:o.station,meters:o.meters,state:o.state,minutes:driving+x.stay+x.buffer,km:Math.ceil(r.distance/100)/10};})};
 };
 function invalidate(){revision++;route=null;for(const other of others){other.route=null;other.state='';}$('mapApply').hidden=true;$('mapInsuranceField').hidden=true;$('mapRouteSummary').hidden=true;if(layer){map.removeLayer(layer);layer=null;}status('場所を選んだら「往復ルートを計算」を押してください。');}
 function picking(on){if(!originSelected||target==='start'){if($('mapCenterPin'))$('mapCenterPin').hidden=true;if($('mapConfirmPoint'))$('mapConfirmPoint').hidden=true;$('mapHint').textContent=window.StationMap?.wide?'数字を押すと近づきます。下の「貸出場所を検索」や「現在地」からも探せます。':'まず会社のピンを押して、出発するステーションを選んでください。';return;}on=Boolean(on&&placing);markers.goal?.dragging?.[placing?'disable':'enable']();if($('mapCenterPin'))$('mapCenterPin').hidden=!on;if($('mapConfirmPoint'))$('mapConfirmPoint').hidden=!on;if($('mapCancelPoint'))$('mapCancelPoint').hidden=!on||!points.goal;$('mapHint').textContent=on?'地図を動かして、中央のピンを'+placeName()+'に合わせてください。':route?'往復ルートを表示中。目的地を変えるには、上の「目的地」を押してください。':'目的地を変えるには、上の「目的地」を押してください。';}
 window.refreshMapHint=()=>{if(target==='start')picking(true);};
 const placeName=()=>placing==='via'?'経由地':'目的地';
 function goalTitle(){if($('mapDialogTitle'))$('mapDialogTitle').textContent=target==='start'?'① 借りるステーションを選ぶ':placing==='via'?'② 経由地を選ぶ':placing?'② ピンを行き先に合わせる':'② 行き先と条件を確認';}
 function select(key,mode='goal'){target=originSelected?key:'start';key=target;placing=key==='goal'?mode:null;$('mapSearchText').value='';window.setJourneyMapPhase?.();window.StationMap?.setVisible?.(key==='start');if(document.querySelector?.('.map-app'))document.querySelector('.map-app').dataset.mapPhase=key==='start'?'start':'goal';goalTitle();picking(true);searchRevision++;searchBusy=false;$('mapSearchButton').disabled=false;$('mapSearchResults').replaceChildren();for(const k of ['start','goal'])$('map'+(k==='start'?'Start':'Goal')+'Tab').setAttribute('aria-pressed',k===key);if($('mapConfirmPoint'))$('mapConfirmPoint').textContent='中央のピンを'+(key==='start'?'出発地':placeName())+'にする';$('mapSearchText').placeholder=(key==='start'?'出発地':placeName())+'・住所・温泉などを検索';if(map&&points[key]&&(key==='goal'||originSelected)){const zoom=map.getZoom(),near=placing==='via'?11:13;if(key==='goal'||zoom<13){map.stop();map.setView([points[key].lat,points[key].lng],key==='goal'?near:15,{animate:false});}else map.panTo([points[key].lat,points[key].lng]);}if(key==='start')picking(true);}
 function showMarkers(){for(const key of ['start','goal']){const p=key==='start'&&!originSelected?null:points[key];if(markers[key])map.removeLayer(markers[key]);if(!p)continue;const icon=L.divIcon({className:'map-pin '+key,html:key==='start'?'出':'着',iconSize:[28,28],iconAnchor:[14,14]});markers[key]=L.marker([p.lat,p.lng],{icon,draggable:key==='goal',zIndexOffset:500}).addTo(map).bindTooltip(p.name);markers[key].on('dragend',e=>{const ll=e.target.getLatLng();setPoint(key,{lat:ll.lat,lng:ll.lng,name:'地図で選んだ地点'},false);});}
  for(const marker of viaMarkers)map.removeLayer(marker);viaMarkers=vias.map((p,i)=>{const label=document.createElement('span');label.textContent='経由'+(i+1)+'：'+p.name;return L.marker([p.lat,p.lng],{icon:L.divIcon({className:'map-pin via',html:String(i+1),iconSize:[28,28],iconAnchor:[14,14]}),zIndexOffset:400}).addTo(map).bindTooltip(label);});}
 // 県境の近くなどで、隣の県のデータが後から届いた時に、近くの他社を選び直す。
 function nearbyArrived(p){
  if(points.start!==p||!p.company)return;const next=window.StationMap.nearest(p.company,p);
  if(next.every((o,i)=>o.station===others[i]?.station))return;others=next;window.StationMap.setNearby?.(others);if(route){invalidate();autoCalculate();}
 }
 function setPoint(key,p,pan=true){if(key==='start'&&!p.stationId){status('出発地は地図のステーションから選んでください。');return;}if(key==='goal'&&!originSelected){select('start');status('先に出発ステーションを選んでください。');return;}if(!validPoint(p)){status('有効な場所を選んでください。');return;}if(key==='start')originSelected=true;points[key]=p;if(key==='start'){others=p.company&&window.StationMap?.nearest?window.StationMap.nearest(p.company,p):[];window.StationMap?.setNearby?.(others);window.StationMap?.ready?.(p).then(()=>nearbyArrived(p)).catch(()=>{});if(p.company)window.setJourneyCompany?.(p.company,p);}if(key==='goal'){placing=null;suggestStay();}if(key==='start')$('mapStartLabel').textContent=p.name;drawStops();invalidate();if(map){showMarkers();if(pan)map.setView([p.lat,p.lng],key==='start'?15:14);}if(key==='start'){select('goal');if(points.goal)settle();else if(window.setJourneySheetExpanded)window.setJourneySheetExpanded(false);}else settle();autoCalculate();}
 // 行き先が決まったら、中央のピンを消して条件の入力へ進む。
 function settle(){placing=null;goalTitle();picking(false);window.showJourneyTripSettings?.();}
 function choosePlace(p,pan=true){if(placing==='via')addVia(p);else setPoint('goal',p,pan);}
 function addVia(p){
  if(!validPoint(p)){status('有効な場所を選んでください。');return;}
  const near=stops().find(q=>Math.abs(q.lat-p.lat)<.0003&&Math.abs(q.lng-p.lng)<.0004);if(near){const text='「'+near.name+'」はすでに行き先に入っています。別の場所を選んでください。';$('mapHint').textContent=text;searchMessage(text);return;}
  changeStops([...vias,p,points.goal]);
 }
 function changeStops(list){vias=list.slice(0,-1);points.goal=list[list.length-1];suggestStay();drawStops();invalidate();if(map)showMarkers();settle();autoCalculate();}
 function drawStops(){
  if(points.goal)$('mapGoalLabel').textContent=points.goal.name+(vias.length?'（経由'+vias.length+'か所）':'');
  const box=$('mapStops');if(!box?.replaceChildren)return;const stay=document.querySelector('label[for="mapStay"]');if(stay)stay.textContent=vias.length?'滞在時間の合計':'目的地での滞在';const list=stops(),nodes=[];
  list.forEach((p,i)=>{
   const row=document.createElement('div'),mark=document.createElement('i'),name=document.createElement('span'),last=i===list.length-1;row.className='map-stop'+(last?' goal':'');mark.textContent=last?'着':i+1;name.textContent=p.name;row.append(mark,name);
   if(list.length>1)for(const [text,label,off,act] of [['↑','先に行く',i===0,()=>{const next=[...list];[next[i-1],next[i]]=[next[i],next[i-1]];return next;}],['↓','後に行く',last,()=>{const next=[...list];[next[i+1],next[i]]=[next[i],next[i+1]];return next;}],['✕','行き先から外す',false,()=>list.filter((_,n)=>n!==i)]]){
    const button=document.createElement('button');button.type='button';button.textContent=text;button.setAttribute('aria-label','「'+p.name+'」を'+label);button.disabled=off;button.onclick=()=>changeStops(act());row.append(button);
   }
   nodes.push(row);
  });
  const add=document.createElement('button');add.type='button';add.id='mapAddStop';add.textContent=vias.length>=MAX_VIAS?'経由地は'+MAX_VIAS+'か所までです':'＋ 経由地を追加';add.disabled=vias.length>=MAX_VIAS;
  add.onclick=()=>{select('goal','via');window.setJourneySheetExpanded?.(true);showHistory();};nodes.push(add);box.replaceChildren(...nodes);
 }
 // 前回見ていた所。初めての時は日本全体から始める。
 function lastView(){try{const v=JSON.parse(localStorage.getItem('carshare-last-view'));if(Array.isArray(v)&&validPoint({lat:v[0],lng:v[1]})&&v[2]>=4&&v[2]<=18)return v;}catch(e){}return null;}
 async function init(){if(map){requestAnimationFrame(()=>map.invalidateSize());return;}if(initPromise)return initPromise;initPromise=(async()=>{try{const c=await getConfig();if(!window.L)throw Error('地図を読み込めませんでした。オンラインで再読み込みしてください。');map=L.map('tripMap',{scrollWheelZoom:true,zoomControl:true,minZoom:4});const last=lastView();if(last)map.setView([last[0],last[1]],last[2],{animate:false});else map.fitBounds([[26,127],[45.6,146]],{padding:[4,4],animate:false});let baseAttribution=c.tilesAttribution||'&copy; OpenStreetMap contributors';const tiles=L.tileLayer(c.tiles,{maxZoom:20,maxNativeZoom:19,attribution:baseAttribution}).addTo(map);if($('mapBasemap'))$('mapBasemap').onchange=()=>{const mode=$('mapBasemap').value;const url=mode==='osm'?'https://tile.openstreetmap.org/{z}/{x}/{y}.png':'https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/{z}/{x}/{y}.jpg';map.attributionControl.removeAttribution(baseAttribution);baseAttribution=mode==='osm'?'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors':'<a href="https://maps.gsi.go.jp/development/ichiran.html">国土地理院</a>';map.attributionControl.addAttribution(baseAttribution);tiles.options.maxNativeZoom=mode==='osm'?19:18;tiles.setUrl(url);};let tileFailures=0;tiles.on('loading',()=>{tileFailures=0;if($('mapTileStatus')){$('mapTileStatus').hidden=false;$('mapTileStatus').textContent='地図を読み込み中…';}});tiles.on('tileerror',()=>{tileFailures++;$('mapHint').textContent=$('mapBasemap')?.value==='photo'?'写真を読み込めません。通常地図に戻すか、少し縮小してください。':'地図画像を読み込めません。通信を確認するか、施設名で検索してください。';if($('mapRetry'))$('mapRetry').hidden=false;if($('mapTileStatus')){$('mapTileStatus').hidden=false;$('mapTileStatus').textContent='地図画像の接続を確認してください';}});tiles.on('load',()=>{if($('mapRetry'))$('mapRetry').hidden=tileFailures===0;if($('mapTileStatus'))$('mapTileStatus').hidden=tileFailures===0;if(tileFailures===0)picking(!$('mapCenterPin')?.hidden);});map.on('click',e=>{if(target==='goal'&&!placing)return;picking(true);map.panTo(e.latlng);});map.on('dragstart',()=>picking(true));showMarkers();select(originSelected?'goal':'start');if(originSelected&&points.goal){placing=null;goalTitle();picking(false);}if(!originSelected)$('mapStartLabel').textContent='ステーションを選択';if(window.StationMap)window.StationMap.mount(map,{start:p=>setPoint('start',p),goal:p=>setPoint('goal',p)});if(window.ResizeObserver){resizeObserver=new ResizeObserver(()=>map.invalidateSize());resizeObserver.observe($('tripMap'));}requestAnimationFrame(()=>map.invalidateSize());if($('mapRetry'))$('mapRetry').onclick=()=>{tiles.redraw();map.invalidateSize();select(target);};}catch(e){status(e.message);if($('mapRetry')){$('mapRetry').hidden=false;$('mapRetry').onclick=init;}if(map){map.remove();map=null;}}finally{initPromise=null;}})();return initPromise;}
 async function fetchJson(url){if(window.MapServices)return window.MapServices.json(url);const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12000);try{const response=await fetch(url,{signal:controller.signal});if(!response.ok)throw Error('地図サービスに接続できませんでした。少し待って再試行してください。');return await response.json();}finally{clearTimeout(timer);}}
 function suggestStay(){if(!$('mapStayAuto').checked){$('mapStayReason').textContent='手動設定を優先しています。目的地を変えても滞在時間はそのままです。';return;}const list=stops(),hints=list.map(p=>estimateStay(p)),minutes=hints.reduce((sum,hint)=>sum+hint.minutes,0);$('mapStay').value=String(minutes/60);$('mapStayReason').textContent=list.length===1?hints[0].reason+'（滞在の目安 '+format(minutes)+'）。予定に合わせて調整してください。':list.map((p,i)=>p.name+' '+format(hints[i].minutes)).join('、')+'の合計（滞在の目安 '+format(minutes)+'）。予定に合わせて調整してください。';if(window.syncConditionControls)window.syncConditionControls();}
 function liveExtras(){if(!route)return;if(!render())return;if(apply(false))status('時間を変更したので、左下の料金も更新しました。');}
 function extras(){const stay=Number($('mapStay').value),buffer=Number($('mapBuffer').value);if($('mapStay').value===''||$('mapBuffer').value===''||!Number.isFinite(stay)||!Number.isFinite(buffer)||stay<0||buffer<0||stay>168||buffer>600)throw Error('滞在時間と余裕時間を正しく入力してください。');return {stay:Math.ceil(stay*60),buffer:Math.ceil(buffer)};}
 function totals(){const x=extras(),driving=route.legs.reduce((sum,leg)=>sum+Math.ceil(leg.duration/60),0),total=driving+x.stay+x.buffer;if(total>10080)throw Error('利用時間が7日を超えています。滞在時間を調整してください。');return {...x,total,km:Math.ceil(route.distance/100)/10,driving};}
 function render(){if(!route)return false;try{const t=totals();$('mapRouteSummary').innerHTML='<div class="map-metrics"><div class="map-metric"><span>往復の走行距離</span><strong>'+t.km+' km</strong></div><div class="map-metric"><span>往復の運転時間</span><strong>約'+format(t.driving)+'</strong></div></div><div class="map-breakdown">'+(vias.length?[points.start.stationName||points.start.name,...stops().map(p=>p.name)].map((name,i,all)=>escape(name)+' → '+escape(all[i+1]||'出発地')+' '+format(Math.ceil(route.legs[i].duration/60))).join('<br>'):'往路 '+format(Math.ceil(route.legs[0].duration/60))+' / 復路 '+format(Math.ceil(route.legs[1].duration/60)))+'</div><div class="map-time-total">車を借りる時間 <strong>'+format(t.total)+'</strong><div class="map-breakdown">運転 '+format(t.driving)+' ＋ 滞在 '+format(t.stay)+' ＋ 余裕 '+t.buffer+'分</div></div>';$('mapRouteSummary').hidden=false;$('mapApply').hidden=false;$('mapInsuranceField').hidden=false;$('mapInsurance').checked=$('insurance').checked;status('この往復距離・利用時間で料金を計算します。補償を選んで、下のボタンを押してください。');return true;}catch(e){$('mapRouteSummary').hidden=true;$('mapApply').hidden=true;$('mapInsuranceField').hidden=true;status(e.message);return false;}}
 async function calculate(){clearTimeout(autoTimer);if(!originSelected){status('先に出発ステーションを選んでください。');return;}if(!points.goal){status('目的地を選んでください。');return;}const ver=revision,id=++requestId;try{extras();$('mapCalculate').disabled=true;status(vias.length?'経由地を通る往復ルートを計算しています…':'往路・復路の道路ルートを計算しています…');const c=await getConfig(),coords=roundTrip(points.start);let data=routeCache.get(coords);if(!data){data=window.MapServices?await window.MapServices.route(c,coords):await fetchJson(c.route+coords+'?overview=simplified&geometries=geojson&steps=false');if(data.code!=='Ok'||!data.routes?.length)throw Error('往復できる道路ルートが見つかりませんでした。道路沿いの地点を選んでください。');routeCache.set(coords,data);}if(ver!==revision||id!==requestId)return;const r=data.routes[0];if(!Number.isFinite(r.distance)||r.distance<0||!Number.isFinite(r.duration)||r.duration<0||r.legs?.length!==stops().length+1||r.legs.some(leg=>!Number.isFinite(leg.duration)||leg.duration<0))throw Error('経路の情報を取得できませんでした。');if(data.waypoints?.some(p=>p.distance>1500))throw Error('選択地点から道路まで離れています。駐車場や道路に近い地点を選んでください。');route=r;if(map){if(layer)map.removeLayer(layer);layer=L.geoJSON(r.geometry,{style:{color:'#075bd8',weight:6,opacity:1,className:'journey-route'}}).addTo(map);if(!placing){picking(false);window.fitJourneyRoute();}}const priced=render()&&apply(false)===true;if(priced)calculateOthers(ver);if(!placing&&window.setJourneySheetExpanded)window.setJourneySheetExpanded(true);return priced;}catch(e){if(ver===revision&&id===requestId){route=null;$('mapApply').hidden=true;$('mapInsuranceField').hidden=true;$('mapRouteSummary').hidden=true;status(e.name==='TimeoutError'?'通信がタイムアウトしました。もう一度お試しください。':e.message);}}finally{if(id===requestId)$('mapCalculate').disabled=false;}}
 function apply(scroll=true){if(!route)return;try{const t=totals();if(mode==='date'){const start=dateMinute($('startDate').value,$('startClock').value),end=start+t.total;$('endDate').value=new Date(end*60000).toISOString().slice(0,10);$('endClock').value=hhmm(end%1440);}else{$('hours').value=Math.floor(t.total/60);$('minutes').value=t.total%60;}$('distance').value=t.km;update();status('往復 '+t.km+'km・利用 '+format(t.total)+' を反映しました。下の料金が更新されています。');if(scroll){if(window.closeJourneyMap)window.closeJourneyMap();showResults();}return true;}catch(e){status(e.message);return false;}}
 function searchMessage(text,retry){const list=$('mapSearchResults'),box=document.createElement('div');box.className='map-search-message';box.setAttribute('role','status');box.textContent=text;if(retry){const button=document.createElement('button');button.type='button';button.textContent='もう一度検索';button.onclick=search;box.appendChild(button);}list.replaceChildren(box);status(text);}
 const searchCenter=()=>{const p=map?map.getCenter():points.start;return {lat:p.lat,lng:p.lng};};
 const distanceText=d=>!Number.isFinite(d)?'':d<1?Math.max(1,Math.round(d*10))*100+'m':d<10?d.toFixed(1)+'km':Math.round(d)+'km';
 function showPlaces(found,note){
  const list=$('mapSearchResults');list.replaceChildren();
  if(found.label||note){const head=document.createElement('div');head.className='map-search-label';head.textContent=[found.label,note].filter(Boolean).join(' · ');list.appendChild(head);}
  for(const place of found.places){
   const button=document.createElement('button'),name=document.createElement('strong'),sub=document.createElement('small'),far=document.createElement('span');button.type='button';button.className='map-search-result';
   name.textContent=place.name;sub.textContent=[place.type,place.area].filter(Boolean).join(' · ');far.textContent=distanceText(place.distance);button.append(name,far,sub);
   button.onclick=()=>pick({lat:place.lat,lng:place.lng,name:place.name,kind:place.kind||'',area:[place.type,place.area].filter(Boolean).join(' · ')});list.appendChild(button);
  }
  list.scrollTop=0;
 }
 let suggestTimer;
 function pick(place){clearTimeout(suggestTimer);$('mapSearchText').value='';$('mapSearchResults').replaceChildren();remember({...place,lat:place.lat,lng:place.lng});choosePlace({lat:place.lat,lng:place.lng,name:place.name,kind:place.kind});}
 // 検索履歴。選んだ場所と検索した言葉を、この端末の中だけに保存する。
 const HISTORY='carshare-search-history',HISTORY_MAX=12;
 function readHistory(){try{const list=JSON.parse(localStorage.getItem(HISTORY)||'[]');return Array.isArray(list)?list.filter(x=>x&&typeof x.name==='string'&&x.name&&(x.word||validPoint(x))).slice(0,HISTORY_MAX):[];}catch(e){return [];}}
 function writeHistory(list){try{if(list.length)localStorage.setItem(HISTORY,JSON.stringify(list.slice(0,HISTORY_MAX)));else localStorage.removeItem(HISTORY);}catch(e){}}
 function remember(item){
  const key=text=>window.PlaceSearch?.key?window.PlaceSearch.key(text):text,same=x=>Boolean(x.word)===Boolean(item.word)&&x.name===item.name&&(item.word||Math.abs(x.lat-item.lat)<.001&&Math.abs(x.lng-item.lng)<.001);
  // 言葉で検索してすぐその場所を選んだ時は、場所だけを残す。
  let list=readHistory().filter(x=>!same(x));if(!item.word&&list[0]?.word&&key(item.name).includes(key(list[0].name)))list=list.slice(1);writeHistory([item,...list]);
 }
 function showHistory(){
  if(target!=='goal'||$('mapSearchText').value.trim())return;const box=$('mapSearchResults'),list=readHistory();box.replaceChildren();if(!list.length)return;
  const head=document.createElement('div'),title=document.createElement('span'),clear=document.createElement('button');head.className='map-search-label map-history-head';title.textContent='検索履歴';clear.type='button';clear.textContent='すべて消す';clear.onclick=()=>{writeHistory([]);box.replaceChildren();};head.append(title,clear);box.append(head);
  for(const item of list){
   const row=document.createElement('div'),go=document.createElement('button'),name=document.createElement('strong'),sub=document.createElement('small'),remove=document.createElement('button');row.className='map-history-row';go.type=remove.type='button';go.className='map-search-result';
   name.textContent=item.name;sub.textContent=item.word?'この言葉で検索':item.area||'選んだ場所';go.append(name,sub);go.onclick=()=>{if(item.word){$('mapSearchText').value=item.name;search();}else pick(item);};
   remove.className='map-history-remove';remove.textContent='✕';remove.setAttribute('aria-label','「'+item.name+'」を履歴から消す');remove.onclick=()=>{writeHistory(readHistory().filter(x=>!(x.name===item.name&&Boolean(x.word)===Boolean(item.word)&&x.lat===item.lat&&x.lng===item.lng)));showHistory();};row.append(go,remove);box.append(row);
  }
 }
 function suggest(){
  clearTimeout(suggestTimer);if(target!=='goal'||!window.PlaceSearch)return;const q=$('mapSearchText').value.trim();
  if(!q){searchRevision++;searchBusy=false;$('mapSearchButton').disabled=false;$('mapSearchResults').replaceChildren();showHistory();return;}
  suggestTimer=setTimeout(async()=>{const id=++searchRevision;searchBusy=false;$('mapSearchButton').disabled=false;try{const found=await window.PlaceSearch.suggest(q,searchCenter());if(id!==searchRevision||target!=='goal')return;if(found.places.length)showPlaces(found);else searchMessage('「検索」を押すと、住所やインターネット上の施設も探します。');}catch(e){}},120);
 }
 async function search(){
  if(target==='start'){if(window.setJourneySheetExpanded)window.setJourneySheetExpanded(true);document.querySelector('.station-local-search input')?.focus();return;}
  clearTimeout(suggestTimer);const input=$('mapSearchText'),q=input.value.trim();if(window.setJourneySheetExpanded)window.setJourneySheetExpanded(true);
  if(!q){searchMessage('行き先の名前・住所・ジャンル（温泉、ラーメンなど）を入力してください。');return;}
  input.blur();searchBusy=true;const searchId=++searchRevision;$('mapSearchButton').disabled=true;const current=()=>searchId===searchRevision&&target==='goal';
  try{
   searchMessage('「'+q+'」を検索しています…');const c=await getConfig(),center=searchCenter(),cacheKey=q+'|'+center.lat.toFixed(2)+'|'+center.lng.toFixed(2);
   let found=cache.get(cacheKey);if(!found){found=await window.PlaceSearch.search(c,q,center,early=>{if(current())showPlaces(early,'オンラインでも検索中…');});if(found.places.length&&!found.offline)cache.set(cacheKey,found);}
   if(!current())return;
   if(!found.places.length){if(found.offline)throw Error('offline');searchMessage('「'+q+'」は見つかりませんでした。別の名前や市町村名で試すか、地図を動かして中央のピンで選んでください。');return;}
   remember({word:true,name:q});showPlaces(found,found.offline?'オンライン検索につながらないため、保存済みの施設だけを表示':'');status('候補から目的地を選んでください。');
  }catch(e){if(current())searchMessage('検索サービスにつながりませんでした。通信を確認してもう一度検索するか、地図を動かして中央のピンで選んでください。',true);}
  finally{if(searchId===searchRevision){searchBusy=false;$('mapSearchButton').disabled=false;}}
 }
 $('mapSearchText').addEventListener('input',suggest);$('mapSearchText').addEventListener('focus',()=>{window.PlaceSearch?.prepare(searchCenter()).catch(()=>{});showHistory();});
 document.addEventListener?.('click',e=>{const chip=e.target.closest?.('[data-place-genre]');if(!chip)return;$('mapSearchText').value=chip.dataset.placeGenre;search();});
 $('mapPlanner').addEventListener('toggle',()=>{if($('mapPlanner').open)init();else{clearTimeout(autoTimer);searchRevision++;searchBusy=false;$('mapSearchButton').disabled=false;}});if($('mapConfirmPoint'))$('mapConfirmPoint').onclick=()=>{if(!map){status('地図の読み込みを待つか、施設名で検索してください。');return;}if(!originSelected||target==='start'){status('出発地はステーションのピンから選んでください。');return;}const p=map.getCenter();choosePlace({lat:p.lat,lng:p.lng,name:'地図で選んだ'+placeName()},false);};if($('mapCancelPoint'))$('mapCancelPoint').onclick=()=>{$('mapSearchText').value='';settle();if(!route)autoCalculate();};$('mapStartTab').onclick=()=>select('start');$('mapGoalTab').onclick=()=>select('goal');$('mapSearchButton').onclick=search;$('mapSearchText').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing&&e.keyCode!==229){e.preventDefault();search();}});
 $('mapInsurance').addEventListener('change',()=>{$('insurance').checked=$('mapInsurance').checked;update();});$('insurance').addEventListener('change',()=>{$('mapInsurance').checked=$('insurance').checked;});$('mapCalculate').onclick=async()=>{const done=await calculate();if(done)window.showJourneyQuote?.();return done;};$('mapApply').onclick=()=>apply(true);window.applyJourney=apply;window.journeyTotals=()=>{try{return route?JSON.stringify(totals()):'';}catch(e){return '';}};$('mapStay').addEventListener('input',()=>{$('mapStayAuto').checked=false;$('mapStayReason').textContent='手動で調整中。目的地を変えてもこの滞在時間を優先します。';liveExtras();});$('mapBuffer').addEventListener('input',liveExtras);$('mapStayAuto').addEventListener('change',()=>{suggestStay();liveExtras();});
 $('mapOtaru').onclick=()=>choosePlace({lat:43.1977,lng:140.9936,name:'小樽駅',kind:'sightseeing'});$('mapChitose').onclick=()=>choosePlace({lat:42.7875,lng:141.6809,name:'新千歳空港'});
 $('mapLocate').onclick=()=>{if(!navigator.geolocation){status('この端末では現在地を取得できません。');return;}status('現在地を確認しています…');navigator.geolocation.getCurrentPosition(p=>{if(map)map.setView([p.coords.latitude,p.coords.longitude],15);status('現在地の近くに移動しました。貸出ステーションを選んでください。');},()=>status('現在地を取得できませんでした。地図で出発地を選んでください。'),{enableHighAccuracy:false,timeout:15000,maximumAge:60000});};
})();
