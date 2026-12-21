(() => {
  'use strict';
  const brands={mitsui:{name:'三井',symbol:'三'},times:{name:'タイムズ',symbol:'T'},orix:{name:'オリックス',symbol:'O'}};
  let dataPromise,stations=[],map,layer,actions,buttons={},note,detail,query='',frame,popupOpen=false,visible=true,toolbar,visibilityButton;
  const enabled=new Set(Object.keys(brands));
  function load(){return dataPromise||(dataPromise=fetch('./hokkaido-stations.json').then(r=>{if(!r.ok)throw Error('貸出場所のデータを読み込めませんでした。');return r.json();}).then(data=>{
    stations=data.stations.filter(s=>brands[s.company]&&Number.isFinite(s.lat)&&Number.isFinite(s.lng));
    for(const [key,button] of Object.entries(buttons))button.textContent=brands[key].name+' '+stations.filter(s=>s.company===key).length;
    note.textContent=data.checkedAt+'確認・全'+stations.length+'か所。空車は公式で確認。';return data;
  }).catch(error=>{dataPromise=null;throw error;}));}
  const distance=(s,c)=>Math.pow((s.lng-c.lng)*Math.cos(c.lat*Math.PI/180),2)+Math.pow(s.lat-c.lat,2);
  function search(q,center){const term=q.normalize('NFKC').toLocaleLowerCase().replace(/\s/g,'');return stations.filter(s=>enabled.has(s.company)&&(!term||(s.name+' '+(s.address||'')).normalize('NFKC').toLocaleLowerCase().replace(/\s/g,'').includes(term))).sort((a,b)=>distance(a,center)-distance(b,center));}
  function choose(station,kind){detail.hidden=true;map.closePopup();actions[kind]({lat:station.lat,lng:station.lng,name:brands[station.company].name+' · '+station.name,stationId:station.id,company:station.company,stationName:station.name});}
  // 他社ごとに最寄りの1か所を探す。直線1.5km（徒歩約25分）より遠い時は station を null にする。
  const NEAR_METERS=1500;
  function nearest(company,point){return Object.keys(brands).filter(key=>key!==company).map(key=>{const found=stations.filter(s=>s.company===key).sort((a,b)=>distance(a,point)-distance(b,point))[0],meters=found?Math.sqrt(distance(found,point))*111200:Infinity;return {company:key,station:meters<=NEAR_METERS?found:null,meters};});}
  let nearby=[];
  function setNearby(list){nearby=list.filter(item=>item.station);schedule();}
  function drawNearby(){for(const {company,station} of nearby){const icon=L.divIcon({className:'nearby-pin '+company,html:brands[company].symbol,iconSize:[30,30],iconAnchor:[15,15]});L.marker([station.lat,station.lng],{icon,keyboard:true,title:'近くの'+brands[company].name+' '+station.name,zIndexOffset:90,bubblingMouseEvents:false}).addTo(layer).on('click',()=>showDetails(popup(station)));}}
  function popup(station){
    const box=document.createElement('div');box.className='station-popup';
    const brand=document.createElement('small');brand.textContent=brands[station.company].name+' · 貸出ステーション';
    const name=document.createElement('strong');name.textContent=station.name;
    const address=document.createElement('p');address.textContent=station.address||'位置は公式地図の座標です。住所・入出庫方法は公式で確認できます。';
    box.append(brand,name,address);
    if(station.cars){const cars=document.createElement('p');cars.textContent='掲載車種：'+station.cars;box.append(cars);}
    const row=document.createElement('div');row.className='station-popup-actions';
    for(const [kind,label] of [['start','ここから借りる'],['goal','目的地にする']]){const button=document.createElement('button');button.type='button';button.textContent=label;button.addEventListener('click',()=>choose(station,kind));row.append(button);}
    const link=document.createElement('a');link.href=station.url;link.target='_blank';link.rel='noopener noreferrer';link.textContent='公式で空車・車種・利用条件を確認 ↗';
    box.append(row,link);return box;
  }
  function showDetails(content){if(window.setJourneySheetExpanded)window.setJourneySheetExpanded(true);detail.replaceChildren(content);const close=document.createElement('button');close.type='button';close.className='station-detail-close';close.textContent='閉じる ×';close.onclick=()=>detail.hidden=true;detail.prepend(close);detail.hidden=false;document.querySelector('.map-sheet').scrollTo({top:0,behavior:'smooth'});}
  function groupPopup(group){const box=document.createElement('div');box.className='station-group-list';for(const station of group){const button=document.createElement('button');button.type='button';button.textContent=brands[station.company].name+' · '+station.name;button.onclick=()=>showDetails(popup(station));box.append(button);}return box;}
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
    layer.clearLayers();if(!visible){drawNearby();return;}const bounds=map.getBounds().pad(.15),zoom=map.getZoom(),groups=new Map();
    for(const s of stations){if(!enabled.has(s.company)||!bounds.contains([s.lat,s.lng]))continue;const pixel=map.project([s.lat,s.lng],zoom);const cell=zoom>=17?44:zoom>=15?64:96,key=Math.floor(pixel.x/cell)+':'+Math.floor(pixel.y/cell);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(s);}
    for(const group of groups.values()){
      const first=group[0],single=group.length===1,lat=group.reduce((n,s)=>n+s.lat,0)/group.length,lng=group.reduce((n,s)=>n+s.lng,0)/group.length;
      const types=[...new Set(group.map(s=>s.company))];
      const icon=L.divIcon({className:'station-pin '+(single?first.company:'station-cluster '+(types.length===1?types[0]:'mixed')),html:single?brands[first.company].symbol:'<b>'+group.length+'</b>',iconSize:single?[30,30]:[38,38],iconAnchor:single?[15,15]:[19,19]});
      const marker=L.marker([lat,lng],{icon,keyboard:true,title:single?brands[first.company].name+' '+first.name:group.length+'か所の貸出場所',zIndexOffset:single?100:50,bubblingMouseEvents:false}).addTo(layer);
      if(single){marker.on('click',()=>showDetails(popup(first)));}
      else marker.on('click',()=>{if(zoom<15){map.fitBounds(L.latLngBounds(group.map(s=>[s.lat,s.lng])),{padding:[40,40],maxZoom:16});}else showDetails(groupPopup(group));});
    }
  }
  async function mount(theMap,callbacks){
    map=theMap;actions=callbacks;layer=L.layerGroup().addTo(map);
    const stage=document.querySelector('.map-stage');toolbar=document.createElement('div');toolbar.className='station-filters';toolbar.setAttribute('aria-label','表示するカーシェア会社');
    visibilityButton=document.createElement('button');visibilityButton.id='stationVisibility';visibilityButton.type='button';visibilityButton.onclick=()=>setVisible(!visible);stage.append(visibilityButton);setVisible(visible);
    for(const [key,brand] of Object.entries(brands)){
      const button=document.createElement('button');button.type='button';button.className=key;button.textContent=brand.name;button.setAttribute('aria-pressed','true');buttons[key]=button;
      button.onclick=()=>{if(enabled.has(key))enabled.delete(key);else enabled.add(key);button.setAttribute('aria-pressed',String(enabled.has(key)));map.closePopup();schedule();};toolbar.append(button);
    }
    const all=document.createElement('button');all.type='button';all.textContent='北海道全体';all.onclick=()=>{map.closePopup();const visible=stations.filter(s=>enabled.has(s.company));if(visible.length)map.fitBounds(L.latLngBounds(visible.map(s=>[s.lat,s.lng])),{paddingTopLeft:[30,65],paddingBottomRight:[30,85]});};toolbar.append(all);stage.before(toolbar);
    note=document.createElement('div');note.className='station-source-note';note.setAttribute('role','status');note.textContent='北海道の貸出場所を読み込み中…';
    const searchRow=document.createElement('div');searchRow.className='station-local-search';
    const input=document.createElement('input');input.type='search';input.placeholder='貸出場所を名前・住所で探す';input.setAttribute('aria-label','北海道の貸出場所を検索');
    const results=document.createElement('div');results.className='station-local-results';results.hidden=true;
    const listButton=document.createElement('button');listButton.type='button';listButton.textContent='近くの貸出場所';
    let listRevision=0;async function showList(){const id=++listRevision;let list=search(query,map.getCenter()),near='';if(query&&list.length<3&&window.PlaceSearch){try{const place=(await window.PlaceSearch.suggest(query,map.getCenter())).places[0];if(id!==listRevision)return;if(place){near=place.name;const found=new Set(list);list=list.concat(stations.filter(s=>enabled.has(s.company)&&!found.has(s)).sort((a,b)=>distance(a,place)-distance(b,place)).slice(0,10));}}catch(e){}if(id!==listRevision)return;}results.replaceChildren();const count=document.createElement('small');count.textContent=near?'「'+near+'」に近い貸出場所':list.length?'該当 '+list.length+'か所・地図の中心に近い順（先頭30件）':'該当する貸出場所はありません。ここは借りる場所の検索です。行き先は、貸出場所を選んだ後に検索できます。';results.append(count);for(const s of list.slice(0,30)){const button=document.createElement('button');button.type='button';button.textContent=brands[s.company].name+' · '+s.name;button.onclick=()=>{results.hidden=true;map.setView([s.lat,s.lng],17);showDetails(popup(s));};results.append(button);}results.hidden=false;}
    input.addEventListener('input',()=>{query=input.value.trim();showList();});listButton.onclick=()=>{if(!results.hidden){results.hidden=true;return;}showList();};searchRow.append(input,listButton);
    const sheet=document.querySelector('.map-sheet');detail=document.createElement('div');detail.className='station-detail';detail.hidden=true;const handle=sheet.querySelector('.map-sheet-top');if(handle)handle.after(detail,note);else sheet.prepend(detail,note);document.querySelector('.map-search-header').prepend(searchRow,results);
    map.on('moveend zoomend',schedule);map.on('popupopen',()=>{popupOpen=true;});map.on('popupclose',()=>{popupOpen=false;schedule();});
    try{await load();schedule();}catch(error){note.textContent=error.message+' ';const retry=document.createElement('button');retry.type='button';retry.textContent='再試行';retry.onclick=async()=>{try{await load();schedule();}catch(e){note.firstChild.textContent=e.message+' ';}};note.append(retry);}
  }
  window.StationMap={mount,search,setVisible,nearest,setNearby};
})();
