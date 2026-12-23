(() => {
  'use strict';
  const $ = id => document.getElementById(id), planner = $('mapPlanner');
  if (!planner) return;
  const summary = planner.querySelector('summary');
  summary.textContent = '地図で距離・時間を自動入力';
  const launcher = $('openMapButton');
  launcher?.addEventListener('click', () => { planner.open = true; show(); });
  const dialog = document.createElement('div');
  dialog.className = 'map-app'; dialog.setAttribute('role', 'dialog'); dialog.setAttribute('aria-modal', 'true'); dialog.setAttribute('aria-labelledby', 'mapDialogTitle');
  const toolbar = document.createElement('div'); toolbar.className = 'map-toolbar';
  toolbar.innerHTML = '<div><small>PLAN YOUR JOURNEY</small><h2 id="mapDialogTitle">どこへ出かける？</h2></div><button type="button" id="mapClose" aria-label="地図を閉じる">閉じる ×</button>';
  const itinerary = document.createElement('div'); itinerary.className = 'map-itinerary';
  for (const [key, title] of [['Start', '出発地'], ['Goal', '目的地']]) {
    const button = $('map' + key + 'Tab'), label = $('map' + key + 'Label');
    button.replaceChildren();
    const small = document.createElement('small'); small.textContent = title;
    button.append(small, label); itinerary.append(button);
  }
  planner.querySelectorAll('.map-point,.segments').forEach(node => node.remove());
  const stage = document.createElement('div'); stage.className = 'map-stage';
  const pin = document.createElement('div'); pin.id = 'mapCenterPin'; pin.className = 'map-center-pin'; pin.setAttribute('aria-hidden', 'true');
  const confirm = document.createElement('button'); confirm.id = 'mapConfirmPoint'; confirm.className = 'map-confirm'; confirm.type = 'button'; confirm.textContent = '中央のピンを目的地にする';
  const cancel = document.createElement('button'); cancel.id = 'mapCancelPoint'; cancel.className = 'map-cancel'; cancel.type = 'button'; cancel.textContent = '← やめて戻る'; cancel.hidden = true;
  const retry = document.createElement('button'); retry.id = 'mapRetry'; retry.type = 'button'; retry.className = 'map-retry'; retry.textContent = '地図を再読み込み'; retry.hidden = true;
  const tileStatus = document.createElement('div'); tileStatus.id = 'mapTileStatus'; tileStatus.className = 'map-tile-status'; tileStatus.textContent = '地図を読み込み中…';
  stage.append($('tripMap'), pin, $('mapHint'), $('mapLocate'), confirm, cancel, retry, tileStatus);
  const baseSelect=document.createElement('select');baseSelect.id='mapBasemap';baseSelect.setAttribute('aria-label','背景地図を切り替え');baseSelect.innerHTML='<option value="osm">通常地図（OSM）</option><option value="photo">写真地図（航空写真）</option>';stage.append(baseSelect);
  const mapExpand=document.createElement('button');mapExpand.id='mapExpandPreview';mapExpand.type='button';mapExpand.textContent='地図を確認・変更 ↗';stage.append(mapExpand);
  stage.querySelector('#mapLocate').textContent = '◎ 現在地';
  $('mapSearchText').placeholder = '施設名・住所・温泉などを検索';
  $('mapSearchText').setAttribute('autocomplete', 'off'); $('mapSearchText').setAttribute('enterkeyhint', 'search');
  const sheet = document.createElement('div'); sheet.className = 'map-sheet';
  const searchHeader=document.createElement('div');searchHeader.className='map-search-header';searchHeader.append(planner.querySelector('.map-search'),$('mapSearchResults'));
  const genres=document.createElement('div');genres.className='map-genres';genres.setAttribute('aria-label','ジャンルから近い場所を探す');for(const word of ['観光','温泉','ラーメン','カフェ','道の駅','ガソリンスタンド','コンビニ','スキー場','ショッピングモール','公園','ホテル']){const chip=document.createElement('button');chip.type='button';chip.dataset.placeGenre=word;chip.textContent=word;genres.append(chip);}
  const shortcuts = $('mapOtaru').parentElement;
  $('mapOtaru').textContent = '小樽駅'; $('mapChitose').textContent = '新千歳空港';
  itinerary.querySelector('#mapGoalLabel').textContent = '検索・地図で選ぶ';
  sheet.append(genres,shortcuts);
  const intro = document.createElement('div'); intro.className = 'map-sheet-intro'; intro.textContent = '行き先が決まると、往復の距離・時間を自動計算'; sheet.append(intro);
  const contents = [...planner.children].filter(node => node !== summary && node !== dialog);
  for (const node of contents) sheet.append(node);
  const staySuggestion=sheet.querySelector('.stay-suggestion'),timeRow=sheet.querySelector('#mapStay').closest('.row');
  const tripSettings=document.createElement('section');tripSettings.id='mapTripSettings';tripSettings.className='map-trip-settings';tripSettings.tabIndex=-1;tripSettings.setAttribute('aria-labelledby','mapTripSettingsTitle');
  const settingsHeading=document.createElement('div');settingsHeading.className='map-trip-settings-heading';settingsHeading.innerHTML='<span aria-hidden="true">③</span><div><h3 id="mapTripSettingsTitle">滞在・休憩時間を調整</h3><p>運転時間に足す時間です。予定に合わせて変更できます。</p></div>';
  staySuggestion.before(tripSettings);const stopsBox=document.createElement('section');stopsBox.id='mapStops';stopsBox.className='map-stops';stopsBox.setAttribute('aria-label','行き先と経由地');tripSettings.before(stopsBox);tripSettings.append(settingsHeading,timeRow,staySuggestion);
  const carSettings=document.createElement('section');carSettings.className='map-car-settings';carSettings.id='mapCarSettings';carSettings.setAttribute('aria-labelledby','mapCarSettingsTitle');
  carSettings.innerHTML='<div class="map-trip-settings-heading"><span aria-hidden="true">④</span><div><h3 id="mapCarSettingsTitle">車種・料金プランを選ぶ</h3><p>選んだ内容は、下の料金にすぐ反映されます。</p></div></div><div class="field"><label for="mapCompany">見積もりする会社</label><select id="mapCompany"><option value="compare">3社を比較</option><option value="mitsui">三井のカーシェアーズ</option><option value="times">タイムズカー</option><option value="orix">オリックスカーシェア</option></select></div><p class="map-vehicle-title" id="mapVehicleTitle">車種（写真を押して選ぶ）</p><select id="mapVehicle" hidden></select><div id="mapVehiclePhotos" class="car-grid" role="group" aria-labelledby="mapVehicleTitle"></div><p id="mapVehicleNote" class="muted hint"></p><details class="map-car-advanced"><summary>料金クラス・会員プランを細かく設定</summary><div id="mapCarAdvancedFields"></div></details>';
  tripSettings.after(carSettings);
  const footer = document.createElement('div'); footer.className = 'map-live-footer'; footer.hidden = true;
  footer.innerHTML = '<div><small id="mapLiveLabel"></small><strong id="mapLiveTotal"></strong><span id="mapLiveConditions"></span></div><button type="button" id="mapLiveResults">往復ルートの料金を見る</button>';
  dialog.append(toolbar,itinerary,stage.querySelector('#mapHint'),stage,sheet,footer);planner.append(dialog);
  const sheetHandle=document.createElement('button');sheetHandle.type='button';sheetHandle.id='mapSheetHandle';sheetHandle.className='map-sheet-handle';sheetHandle.setAttribute('aria-expanded','false');sheetHandle.innerHTML='<span aria-hidden="true"></span><strong>貸出場所を検索・入力欄を開く ↑</strong>';
  const sheetTop=document.createElement('div');sheetTop.className='map-sheet-top';sheetTop.append(sheetHandle,searchHeader);sheet.prepend(sheetTop);
  searchHeader.addEventListener('focusin',event=>{if(event.target.matches('input'))foldSheet(false);});
  const companyNames={mitsui:'三井',times:'タイムズ',orix:'オリックス'};
  const mapCompany=$('mapCompany'),mapVehicle=$('mapVehicle'),mapVehiclePhotos=$('mapVehiclePhotos'),mapVehicleNote=$('mapVehicleNote');
  const otherCars=document.createElement('button');otherCars.type='button';otherCars.id='mapOtherCars';otherCars.className='map-other-cars';otherCars.textContent='乗りたい車がない時：車種から貸出場所を探す';otherCars.hidden=true;mapVehicleNote.after(otherCars);
  const advancedFields=[];let vehicleSignature='';
  for(const [sourceId,label,brand] of [['mitsuiClass','三井の車両クラス','mitsui'],['timesClass','タイムズの車両クラス','times'],['orixClass','オリックスの車両クラス','orix'],['plan','三井の会員プラン','mitsui'],['orixPlan','オリックスの会員プラン','orix']]){
    const source=$(sourceId),field=document.createElement('div');field.className='field';
    const labelNode=document.createElement('label');labelNode.htmlFor='mapCopy-'+sourceId;labelNode.textContent=label;
    const select=document.createElement('select');select.id=labelNode.htmlFor;select.innerHTML=source.innerHTML;field.append(labelNode,select);$('mapCarAdvancedFields').append(field);advancedFields.push({source,field,select,brand});
    select.addEventListener('change',()=>{if(sourceId.endsWith('Class'))setQuick(false);source.value=select.value;source.dispatchEvent(new Event('input',{bubbles:true}));syncMapPlans();});
  }
  function drawVehicleCards(options,single){
    mapVehiclePhotos.classList.toggle('wide',!single);
    mapVehiclePhotos.replaceChildren(...options.map(option=>{
      const card=document.createElement('button'),row=document.createElement('span'),strong=document.createElement('strong'),small=document.createElement('small');card.type='button';card.className='car-card';card.dataset.value=option.value;row.className='car-card-photos';
      if(option.photos.length)for(const src of option.photos){const img=document.createElement('img');img.src=src;img.alt='';img.loading='lazy';row.append(img);}else{const none=document.createElement('span');none.className='car-photo-none';none.textContent='写真なし';row.append(none);}
      strong.textContent=option.name;small.textContent=option.detail;card.append(row,strong,small);
      card.addEventListener('click',()=>{mapVehicle.value=option.value;mapVehicle.dispatchEvent(new Event('change',{bubbles:true}));});return card;
    }));
  }
  function syncMapPlans(){
    mapCompany.value=view;
    const cards=[...document.querySelectorAll('[data-vehicle]')].filter(button=>!button.hidden);
    const options=cards.map(button=>({value:button.dataset.vehicle,label:button.querySelector('strong')?.textContent||button.textContent,name:button.querySelector('strong')?.textContent||button.textContent,detail:[...button.children].filter(node=>node.tagName==='SPAN').map(node=>node.textContent).join(' '),photos:[...button.querySelectorAll('img[src*="assets/cars/"]')].map(img=>img.getAttribute('src')).slice(0,2),selected:button.getAttribute('aria-pressed')==='true'}));
    const cars=window.StationCars?.active()?window.StationCars.lock:null;
    if(cars)options.splice(0,options.length,...cars.models.map((model,index)=>({value:'car:'+index,label:model.name+' · '+window.StationCars.className(cars.company,model),name:model.name,detail:window.StationCars.className(cars.company,model),photos:[window.StationCars.photo(cars.company,model)?.src].filter(Boolean),selected:model===cars.model})));
    else if(!quickMode||!options.some(option=>option.selected))options.unshift({value:'custom',label:'料金クラスを個別に設定中',selected:true});
    const signature=JSON.stringify(options.map(({value,label,detail,photos})=>({value,label,detail,photos})));
    if(signature!==vehicleSignature){vehicleSignature=signature;mapVehicle.replaceChildren(...options.map(option=>new Option(option.label,option.value)));drawVehicleCards(options.filter(option=>option.value!=='custom'),Boolean(cars));}
    mapVehicle.value=options.find(option=>option.selected)?.value||'custom';
    for(const card of mapVehiclePhotos.children)card.setAttribute('aria-pressed',String(card.dataset.value===mapVehicle.value));
    for(const item of advancedFields){item.field.hidden=view!=='compare'&&view!==item.brand;item.select.value=item.source.value;[...item.select.options].forEach((option,index)=>{option.disabled=item.source.options[index]?.disabled||false;});}
    const brands=view==='compare'?['mitsui','times','orix']:[view];
    mapVehicleNote.textContent=brands.map(brand=>companyNames[brand]+'：'+$(brand+'Class').selectedOptions[0].textContent.split('｜')[0]).join(' ／ ')+(view==='compare'&&quickMode&&vehicle!=='compact'?'。オリックスは別車種の参考料金です。':'');
    const start=window.getJourneyStation?.();otherCars.hidden=!start;
    if(mapVehicle.value==='custom')mapVehicleNote.textContent='料金クラスを個別に設定中。'+mapVehicleNote.textContent;
    if(cars)mapVehicleNote.textContent='「'+cars.name+'」にある'+cars.models.length+'車種だけを表示しています（'+cars.checked+'に公式で確認）。';
    else if(start&&view===start.company)mapVehicleNote.textContent+='。この貸出場所の車種は公式の一覧で確認できないため、全車種から選べます。';
  }
  mapCompany.addEventListener('change',()=>{setView(mapCompany.value);syncMapPlans();});
  mapVehicle.addEventListener('change',()=>{if(mapVehicle.value==='custom')return;if(mapVehicle.value.startsWith('car:')){window.StationCars.pick(window.StationCars.lock.models[+mapVehicle.value.slice(4)]);syncMapPlans();return;}const key=mapVehicle.value;if(!quickMode)setQuick(true);chooseVehicle(key);syncMapPlans();});
  document.addEventListener('input',event=>{if(planner.open&&!carSettings.contains(event.target))syncMapPlans();});
  document.addEventListener('click',()=>{if(planner.open)syncMapPlans();});
  let folded=true,returnToQuote=false;
  function foldSheet(value){
    if(value&&sheet.contains(document.activeElement)&&!sheetTop.contains(document.activeElement))sheetHandle.focus({preventScroll:true});
    folded=value;dialog.classList.toggle('sheet-collapsed',value);sheetHandle.setAttribute('aria-expanded',String(!value));
    sheetHandle.querySelector('strong').textContent=value?(returnToQuote?'料金に戻る ↑':dialog.dataset.mapPhase==='start'?'貸出場所を検索 ↑':'時間・補償などを入力 ↑'):'地図を大きく表示 ↓';
    for(const child of sheet.children)if(child!==sheetTop)child.inert=value;
    if(value)sheet.scrollTop=0;
    else if(returnToQuote){returnToQuote=false;window.showJourneyQuote();}
    window.dispatchEvent(new Event('resize'));
    if(dialog.classList.contains('settings-ready'))window.fitJourneyRoute?.();
  }
  window.setJourneySheetExpanded=expanded=>foldSheet(!expanded);
  window.setJourneyMapPhase=()=>{quoteRequested=false;returnToQuote=false;quoteCardBox.hidden=true;if(dialog.classList.contains('settings-ready')){dialog.classList.remove('settings-ready');foldSheet(true);}};
  mapExpand.addEventListener('click',()=>foldSheet(true));
  window.showJourneyTripSettings=()=>{
    if(!planner.open)return;
    quoteRequested=false;quoteCardBox.hidden=true;
    if(searchHeader.contains(document.activeElement))document.activeElement.blur();
    $('mapSearchResults').replaceChildren();
    sheet.querySelectorAll('.station-detail,.station-local-results').forEach(node=>node.hidden=true);
    dialog.classList.add('settings-ready');foldSheet(false);
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
      if(!planner.open||folded||dialog.dataset.mapPhase==='start')return;
      const top=sheet.scrollTop+stopsBox.getBoundingClientRect().top-sheet.getBoundingClientRect().top-sheetTop.getBoundingClientRect().height-10;
      sheet.scrollTo({top:Math.max(0,top),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
      tripSettings.focus({preventScroll:true});
    }));
  };
  sheetHandle.addEventListener('click',()=>foldSheet(!folded));
  // ③時間 → ④車種・料金 → 往復ルートの計算ボタンの順に、入力欄の中ほどまで上がってきたものを強調する。
  // 境目での点滅を防ぐため、戻る位置は少し下にする。
  let sectionFrame=0,currentStep=0;
  const steps=[tripSettings,carSettings,$('mapCalculate')];
  function highlightSection(){
    sectionFrame=0;
    const view=sheet.getBoundingClientRect(),top=view.top+sheetTop.getBoundingClientRect().height;
    if(!carSettings.getBoundingClientRect().height||view.bottom<=top)return;
    let next=0;
    steps.forEach((step,index)=>{const box=step.getBoundingClientRect();if(index&&box.height&&box.top<top+(view.bottom-top)*(currentStep>=index?.68:.58))next=index;});
    // 下に余白がなくボタンが中ほどまで上がれない時は、一番下まで来たら強調する。
    if(sheet.scrollTop>0&&sheet.scrollTop+sheet.clientHeight>=sheet.scrollHeight-4)next=steps.findLastIndex?steps.findLastIndex(step=>step.getClientRects().length):2;
    currentStep=next;steps.forEach((step,index)=>step.classList.toggle('is-current',index===next));
  }
  const queueHighlight=()=>{if(!sectionFrame)sectionFrame=requestAnimationFrame(highlightSection);};
  tripSettings.classList.add('is-current');
  sheet.addEventListener('scroll',queueHighlight,{passive:true});window.addEventListener('resize',queueHighlight);
  let gesture=null,suppressClick=false;
  sheetHandle.style.touchAction='none';
  sheetHandle.addEventListener('pointerdown',event=>{gesture={id:event.pointerId,y:event.clientY};sheetHandle.setPointerCapture(event.pointerId);});
  sheetHandle.addEventListener('pointerup',event=>{if(!gesture)return;const delta=event.clientY-gesture.y;if(Math.abs(delta)>25){suppressClick=true;foldSheet(delta>0);}gesture=null;});
  sheetHandle.addEventListener('pointercancel',()=>gesture=null);
  sheetHandle.addEventListener('click',event=>{if(suppressClick){event.stopImmediatePropagation();suppressClick=false;}},true);
  let touchStart=null;
  sheet.addEventListener('touchstart',event=>{if(event.target.closest('input,button,select,summary,a')||event.touches.length!==1)return;touchStart={x:event.touches[0].clientX,y:event.touches[0].clientY,top:sheet.scrollTop};},{passive:true});
  sheet.addEventListener('touchend',event=>{if(!touchStart)return;const t=event.changedTouches[0],dy=t.clientY-touchStart.y,dx=t.clientX-touchStart.x;if(Math.abs(dy)>60&&Math.abs(dy)>Math.abs(dx)*1.5){if(dy>0&&touchStart.top<=1)foldSheet(true);else if(dy<0&&folded)foldSheet(false);}touchStart=null;},{passive:true});
  dialog.dataset.mapPhase='start';foldSheet(true);
  $('mapCalculate').textContent = '往復ルートを計算して料金を見る';
  // 計算ボタンを押したら、ボタンのすぐ下に料金を出す。以後は時間・車種・補償の変更に合わせて更新する。
  const quoteCardBox=document.createElement('section');quoteCardBox.id='mapQuote';quoteCardBox.className='map-quote';quoteCardBox.tabIndex=-1;quoteCardBox.hidden=true;quoteCardBox.setAttribute('aria-label','往復の料金');
  $('mapCalculate').after(quoteCardBox);steps.push(quoteCardBox);
  // 料金の内訳は、地図の画面を離れずにこの下へ開く（通常画面の料金欄を一時的に借りる）。
  const breakdown=document.createElement('section');breakdown.id='mapBreakdown';breakdown.className='map-breakdown';breakdown.hidden=true;breakdown.setAttribute('aria-label','料金の内訳');quoteCardBox.after(breakdown);
  let resultsHome=null,appliedKey='';
  const syncBreakdown=()=>{if(breakdown.hidden)return;const key=window.journeyTotals?.()||'';if(key&&key!==appliedKey){appliedKey=key;window.applyJourney?.(false);}};
  function setBreakdown(open){
    const results=$('results');if(!results)return;
    if(open){if(!resultsHome){resultsHome=document.createComment('results');results.before(resultsHome);}breakdown.append(results);breakdown.hidden=false;appliedKey='';syncBreakdown();}
    else{breakdown.hidden=true;if(resultsHome){resultsHome.replaceWith(results);resultsHome=null;}}
    const more=quoteCardBox.querySelector('.map-quote-more');if(more){more.textContent=open?'内訳を閉じる ↑':'料金の内訳を見る ↓';more.setAttribute('aria-expanded',String(open));}
  }
  let quoteRequested=false;
  function renderQuote(){
    quoteCardBox.hidden=!quoteRequested||$('mapApply').hidden;if(quoteCardBox.hidden){setBreakdown(false);return;}syncBreakdown();
    try{
      const c=conditions(),line=(tag,className,text)=>{const node=document.createElement(tag);node.className=className;node.textContent=text;return node;};
      const insured=$('insurance').checked?' · 追加補償込み':' · 追加補償なし',offers=window.getJourneyOffers?.(),nodes=[];
      const row=(brand,price,note,className='')=>{const item=document.createElement('li');item.className=className;item.append(line('b','',companyNames[brand]),line('span','map-quote-price',price),line('small','',note));return item;};
      if(offers&&view===offers.company){
        // 選んだ貸出場所の会社を中心に、近くの他社を並べる。
        const own=quoteAt(c,view,c.startMinute),list=document.createElement('ul');
        nodes.push(line('p','map-quote-head',companyNames[view]+'の料金'),line('p','map-quote-station',offers.name),line('strong','map-quote-total',yen(own.total)),line('p','map-quote-conditions',$('dockConditions').textContent+' · '+(window.StationCars?.active()?window.StationCars.lock.model.name+'（'+own.cls+'）':own.cls)+insured));
        const near=offers.others.filter(other=>other.station),far=offers.others.filter(other=>!other.station);
        if(near.length){
          nodes.push(line('h4','map-quote-sub','近くの他社で借りる場合'));
          const found=near.map(other=>{const base=matchingClass(view,other.company),match=window.StationCars?window.StationCars.match(other.company,other.station.models||[],base):base;return {...other,match,quote:other.minutes>10080?null:quoteWithClass({...c,minutes:other.minutes,distance:other.km},other.company,match.value)};}).sort((x,y)=>(x.quote?.total??Infinity)-(y.quote?.total??Infinity));
          for(const {company,station,meters,state,match,quote} of found){
            const walk='徒歩約'+Math.max(1,Math.round(meters*1.3/80))+'分',delta=quote?quote.total-own.total:0;
            const item=row(company,!quote||state==='loading'?'計算中…':yen(quote.total),station.name+' · '+walk,quote&&state!=='loading'&&delta<0&&match.same?'lowest':'');
            if(quote&&state!=='loading')item.append(line('small','map-quote-delta',(delta<0?yen(-delta)+'安い':delta>0?yen(delta)+'高い':'同じ金額')+' · '+(match.car?match.car+'（'+quote.cls+'）':quote.cls)+(match.same?'':'（別クラスの参考料金）')+(state==='failed'?' · 距離は選んだ場所と同じとして計算':'')));
            list.append(item);
          }
          for(const other of far)list.append(row(other.company,'','近くにステーションがありません','far'));
          nodes.push(list,line('h4','map-quote-sub','貸出場所の位置関係'),miniBox);showMiniMap(offers,found);
        }else nodes.push(line('p','map-quote-none','近くに他社のステーションがありません。'+companyNames[view]+'の料金のみ表示しています。'));
      }else{
        const brands=view==='compare'?comparisonBrands():[view],rows=brands.map(brand=>({brand,quote:quoteAt(c,brand,c.startMinute),reference:view==='compare'&&isReferenceQuote(brand)})).sort((x,y)=>x.reference-y.reference||x.quote.total-y.quote.total),best=rows[0].quote.total,ties=rows.filter(item=>!item.reference&&item.quote.total===best);
        nodes.push(line('p','map-quote-head',view==='compare'?(ties.length>1?ties.map(item=>companyNames[item.brand]).join('・')+'が同額で最安':companyNames[rows[0].brand]+'が最安'):companyNames[view]+'の料金'),line('strong','map-quote-total',yen(best)),line('p','map-quote-conditions',$('dockConditions').textContent+insured));
        if(offers)nodes.push(line('p','map-quote-none','選んだ貸出場所は'+companyNames[offers.company]+'です。'+(view==='compare'?'各社とも同じ距離として比較しています。':companyNames[view]+'で借りる時は、貸出場所も選び直してください。')));
        if(rows.length>1){const list=document.createElement('ul');for(const {brand,quote,reference} of rows){const delta=quote.total-best;list.append(row(brand,yen(quote.total),reference?'別車種の参考料金':delta?'最安より +'+yen(delta):'最安',!reference&&!delta?'lowest':''));}nodes.push(list);}
      }
      // かしこい借り方（同じ料金で延ばせる時間・少し短くすると安くなる時間）
      if(typeof smartTips==='function'){
        const brands=view==='compare'?['mitsui','times','orix'].filter(b=>!isReferenceQuote(b)):[view],totals={};for(const b of brands)totals[b]=quoteAt(c,b,c.startMinute);
        const brand=brands.sort((a,b)=>totals[a].total-totals[b].total)[0],smart=document.createElement('div');smart.className='map-smart';
        smart.append(line('h4','map-quote-sub','かしこい借り方'+(view==='compare'?'（'+companyNames[brand]+'）':'')));const list=document.createElement('div');list.className='map-smart-list';
        for(const tip of smartTipLines(c,smartTips(c,brand)))list.append(line('p','map-smart-tip '+tip.kind,tip.text));smart.append(list);nodes.push(smart);
      }
      const trip=window.getJourneyRoute?.();
      if(trip){
        const box=document.createElement('div'),legend=line('p','map-route-legend','');box.className='map-route-block';
        legend.append(line('span','out','往路 約'+trip.out+(trip.vias.length?'（経由'+trip.vias.length+'か所）':'')),line('span','back','復路 約'+trip.back),line('span','','往復 '+trip.km+'km'));
        box.append(line('h4','map-quote-sub','往復ルート'),routeBox,legend);nodes.splice(nodes.findIndex(node=>node.className==='map-quote-conditions')+1,0,box);showRouteMap(trip);
      }
      const more=line('button','map-quote-more',breakdown.hidden?'料金の内訳を見る ↓':'内訳を閉じる ↑');more.type='button';more.setAttribute('aria-controls','mapBreakdown');more.setAttribute('aria-expanded',String(!breakdown.hidden));more.addEventListener('click',()=>{const opening=breakdown.hidden;setBreakdown(opening);if(opening)requestAnimationFrame(()=>breakdown.scrollIntoView({block:'start',behavior:'smooth'}));});nodes.push(more);
      quoteCardBox.replaceChildren(...nodes);
    }catch(error){quoteCardBox.hidden=true;}
  }
  // 往復ルートの見本。動かない小さな地図で、押すと大きな地図に切り替わる。
  const routeBox=document.createElement('div'),routeCanvas=document.createElement('div'),routeOpen=document.createElement('button');routeBox.className='map-route-preview';routeCanvas.className='map-route-canvas';routeCanvas.setAttribute('role','img');
  routeOpen.type='button';routeOpen.id='mapRouteOpen';routeOpen.textContent='大きな地図で見る ⤢';routeBox.append(routeCanvas,routeOpen);
  const enlargeRoute=()=>{returnToQuote=true;foldSheet(true);window.fitJourneyRoute?.();};
  routeOpen.addEventListener('click',enlargeRoute);routeCanvas.addEventListener('click',event=>{if(!event.target.closest('a'))enlargeRoute();});
  let routeMap,routeLayer,routeKey='';
  function showRouteMap(trip){
    routeCanvas.setAttribute('aria-label',(trip.start.stationName||trip.start.name)+'から'+trip.goal.name+'までの往復ルート'+(trip.vias.length?'（経由：'+trip.vias.map(p=>p.name).join('、')+'）':''));
    if(!window.L){routeBox.hidden=true;return;}
    requestAnimationFrame(()=>{
      if(!routeBox.isConnected||quoteCardBox.hidden)return;
      if(!routeMap){
        routeMap=L.map(routeCanvas,{dragging:false,scrollWheelZoom:false,touchZoom:false,doubleClickZoom:false,boxZoom:false,keyboard:false,zoomControl:false,zoomSnap:.25,fadeAnimation:false}).setView([trip.start.lat,trip.start.lng],10);routeLayer=L.layerGroup().addTo(routeMap);routeMap.attributionControl.setPrefix(false);
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'}).addTo(routeMap);
      }
      routeMap.invalidateSize({animate:false});
      const key=JSON.stringify([trip.start.lat,trip.start.lng,trip.goal.lat,trip.goal.lng,trip.vias.map(p=>[p.lat,p.lng]),trip.km,trip.line.length,routeCanvas.clientWidth]);if(key===routeKey)return;routeKey=key;routeLayer.clearLayers();
      // 目的地に一番近い点で、行きと帰りに分ける。同じ道を通る所は、橙の上に青が重なる。
      const line=trip.line.map(([lng,lat])=>[lat,lng]),scale=Math.cos(trip.goal.lat*Math.PI/180);let turn=0,least=Infinity;
      line.forEach(([lat,lng],index)=>{const gap=((lng-trip.goal.lng)*scale)**2+(lat-trip.goal.lat)**2;if(gap<least){least=gap;turn=index;}});
      const draw=(points,color,weight)=>{if(points.length>1)L.polyline(points,{color,weight,opacity:1,interactive:false}).addTo(routeLayer);};
      draw(line,'#ffffff',12);draw(line.slice(turn),'#f08a24',9);draw(line.slice(0,turn+1),'#075bd8',4);
      for(const [kind,text,point] of [...trip.vias.map((p,i)=>['via',i+1,p]),['goal','着',trip.goal],['start','出',trip.start]])L.marker([point.lat,point.lng],{icon:L.divIcon({className:'map-pin '+kind,html:text,iconSize:[28,28],iconAnchor:[14,14]}),interactive:false,keyboard:false}).addTo(routeLayer);
      routeMap.fitBounds(L.latLngBounds([...line,[trip.start.lat,trip.start.lng],[trip.goal.lat,trip.goal.lng]]),{paddingTopLeft:[26,26],paddingBottomRight:[26,44],animate:false});
    });
  }
  // 料金カードの最後の地図。カードを描き直しても同じ地図を使い回し、場所が変わった時だけ描き直す。
  const miniBox=document.createElement('div');miniBox.className='map-quote-mini';miniBox.setAttribute('role','region');miniBox.setAttribute('aria-label','選んだ貸出場所と近くの他社の位置');
  let miniMap,miniLayer,miniKey='';
  function showMiniMap(own,others){
    if(!window.L){miniBox.hidden=true;return;}
    requestAnimationFrame(async()=>{
      if(!miniBox.isConnected||quoteCardBox.hidden)return;
      const places=[{...own,own:true},...others.map(o=>({company:o.company,name:o.station.name,lat:o.station.lat,lng:o.station.lng,meters:o.meters}))];
      if(!miniMap){
        // シートのスクロールを妨げないよう、指1本では動かさない。
        miniMap=L.map(miniBox,{dragging:false,scrollWheelZoom:false,touchZoom:true,doubleClickZoom:true,zoomControl:true,zoomSnap:.25,fadeAnimation:false}).setView([own.lat,own.lng],15);miniLayer=L.layerGroup().addTo(miniMap);
        miniMap.attributionControl.setPrefix(false);
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'}).addTo(miniMap);
      }
      miniMap.invalidateSize();
      const nextKey=JSON.stringify(places.map(p=>[p.company,p.lat,p.lng]));if(nextKey===miniKey)return;miniKey=nextKey;miniLayer.clearLayers();
      const TALL=1.42,pinIcon=(place,size,move)=>L.divIcon({className:'mini-pin brand-pin '+place.company+(place.own?' own':''),html:'',iconSize:[size,Math.round(size/TALL)],iconAnchor:[size/2-move[0],size/TALL/2-move[1]]});
      const placed=[],shift={top:[0,-1],bottom:[0,1],right:[1,0],left:[-1,0],topRight:[.8,-1],topLeft:[-.8,-1],bottomRight:[.8,1],bottomLeft:[-.8,1]};
      // ピンの中心から名札の中心までのずれ
      const away=(direction,size,w,h)=>{const [x,y]=shift[direction];return [x*(y?w/2:size/2+w/2+5),y*(size/TALL/2+h/2+5)];};
      for(const place of places){
        if(!place.own)L.polyline([[own.lat,own.lng],[place.lat,place.lng]],{color:'#0b63c5',weight:3,opacity:.75,dashArray:'5 7',interactive:false}).addTo(miniLayer);
        const size=place.own?52:43,label=document.createElement('span');label.textContent=companyNames[place.company]+(place.own?'（選択中）':' 徒歩約'+Math.max(1,Math.round(place.meters*1.3/80))+'分');
        const name=document.createElement('span');name.textContent=companyNames[place.company]+' · '+place.name;
        const marker=L.marker([place.lat,place.lng],{icon:pinIcon(place,size,[0,0]),title:companyNames[place.company]+' '+place.name,zIndexOffset:place.own?200:0}).addTo(miniLayer).bindPopup(name,{maxWidth:220});
        const tag=(direction,move=[0,0],w=0,h=0)=>marker.setIcon(pinIcon(place,size,move)).unbindTooltip().bindTooltip(label,{permanent:true,direction:'center',offset:away(direction,size,w,h).map((n,i)=>n+move[i]),className:'mini-label'+(place.own?' own':'')});
        tag('top');const box=marker.getTooltip().getElement().getBoundingClientRect();placed.push({place,size,tag,w:box.width,h:box.height});
      }
      miniMap.fitBounds(L.latLngBounds(places.map(p=>[p.lat,p.lng])),{padding:[58,52],maxZoom:17,animate:false});
      // 名札の向きをすべて試し、はみ出しも重なりもない配置を選ぶ。なければ少し引いて試す。
      // ロゴは横長なので、縦を伸ばして四角どうしの重なりとして計算する。
      const apart=(x,y)=>Math.pow(Math.pow(Math.abs(x),8)+Math.pow(Math.abs(y),8),1/8);
      const directions=Object.keys(shift),frame=miniMap.getSize(),start=miniMap.getZoom();let best={cost:Infinity};const area=miniBox.getBoundingClientRect(),blocked=[...miniBox.querySelectorAll('.leaflet-control')].map(node=>node.getBoundingClientRect()).filter(b=>b.width).map(b=>({l:b.left-area.left-miniBox.clientLeft,r:b.right-area.left,t:b.top-area.top-miniBox.clientTop,b:b.bottom-area.top}));
      const hit=(a,b)=>Math.max(0,Math.min(a.r,b.r)-Math.max(a.l,b.l)+3)*Math.max(0,Math.min(a.b,b.b)-Math.max(a.t,b.t)+3);
      for(let step=0;step<8&&best.cost>0;step++){
        miniMap.setZoom(start-step*.25,{animate:false});
        const real=placed.map(p=>miniMap.latLngToContainerPoint([p.place.lat,p.place.lng])),points=real.map(p=>({x:p.x,y:p.y*TALL}));
        // すぐ近くのピンは隠れないよう、選択中のピンを動かさずに少しだけ離して置く。
        for(let round=0;round<12;round++)for(let i=1;i<points.length;i++)for(let j=0;j<i;j++){
          const need=(placed[i].size+placed[j].size)/2+7;let dx=points[i].x-points[j].x,dy=points[i].y-points[j].y,gap=apart(dx,dy);if(gap>=need)continue;
          if(gap<1){dx=i%2?1:-1;dy=.3;gap=apart(dx,dy);}
          points[i].x=points[j].x+dx/gap*need;points[i].y=points[j].y+dy/gap*need;
        }
        for(const point of points)point.y/=TALL;
        const pins=placed.map((p,i)=>({l:points[i].x-p.size/2,r:points[i].x+p.size/2,t:points[i].y-p.size/TALL/2,b:points[i].y+p.size/TALL/2}));
        for(let n=0;n<directions.length**placed.length;n++){
          const chosen=placed.map((_,i)=>directions[Math.floor(n/directions.length**i)%directions.length]);
          const boxes=placed.map((p,i)=>{const [dx,dy]=away(chosen[i],p.size,p.w,p.h),x=points[i].x+dx,y=points[i].y+dy;return {l:x-p.w/2,r:x+p.w/2,t:y-p.h/2,b:y+p.h/2};});
          let cost=0;for(const spot of blocked)for(const pin of pins)cost+=hit(pin,spot)*2;boxes.forEach((box,i)=>{for(const spot of blocked)cost+=hit(box,spot)*2;cost+=(Math.max(0,4-box.l)+Math.max(0,box.r-frame.x+4)+Math.max(0,4-box.t)+Math.max(0,box.b-frame.y+4))*40;pins.forEach((pin,j)=>{if(i!==j)cost+=hit(box,pin);});for(let j=0;j<i;j++)cost+=hit(box,boxes[j])*2;});
          if(cost<best.cost)best={cost,chosen,zoom:miniMap.getZoom(),moves:points.map((p,i)=>[Math.round(p.x-real[i].x),Math.round(p.y-real[i].y)])};
        }
      }
      if(best.chosen){miniMap.setZoom(best.zoom,{animate:false});placed.forEach((p,i)=>p.tag(best.chosen[i],best.moves[i],p.w,p.h));}
    });
  }
  // 他社では、選んだ車と同等のクラスで見積もる。北海道で同等車種を確認できない時は参考料金にする。
  function matchingClass(from,to){
    const keys={mitsui:mitsuiVehicle,times:timesVehicle},own=+$(from+'Class').value,preset=quickMode&&presets[keys[from]];
    if(preset&&preset[brandKeys[from]]===own&&preset[brandKeys[to]]!==undefined)return {value:preset[brandKeys[to]],same:true};
    if(to==='orix')return {value:0,same:own===0};
    return {value:Math.min(own,2),same:own<=2};
  }
  function quoteWithClass(c,brand,cls){
    const insured=$('insurance').checked;
    return brand==='orix'?orixQuote(c.minutes,c.startMinute,c.distance,cls,$('orixPlan').value,insured):brand==='mitsui'?mitsuiQuote(c.minutes,c.startMinute,c.distance,cls,$('plan').value,insured):timesQuote(c.minutes,c.startMinute,c.distance,cls,insured,'auto');
  }
  window.refreshJourneyQuote=()=>renderQuote();
  window.setJourneyCompany=(company,point)=>{setView(company);window.StationCars?.set(point?.models?{company,id:point.stationId,name:point.stationName||point.name,models:point.models,checked:point.checked||''}:null,point?.car);syncMapPlans();};
  otherCars.addEventListener('click',()=>{$('mapStartTab').click();foldSheet(false);window.StationMap?.openCars?.();});
  window.showJourneyQuote=()=>{
    if(!planner.open)return;quoteRequested=true;renderQuote();if(quoteCardBox.hidden)return;
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
      if(quoteCardBox.hidden||folded)return;
      const top=sheet.scrollTop+quoteCardBox.getBoundingClientRect().top-sheet.getBoundingClientRect().top-sheetTop.getBoundingClientRect().height-14;
      sheet.scrollTo({top:Math.max(0,top),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
      quoteCardBox.focus({preventScroll:true});
    }));
  };
  $('mapApply').textContent = 'このプランの料金を見る →';
  const syncQuote = () => {
    syncMapPlans();renderQuote();
    footer.hidden = $('mapApply').hidden;
    $('mapLiveLabel').textContent = $('dockLabel').textContent;
    $('mapLiveTotal').textContent = $('dockTotal').textContent;
    $('mapLiveConditions').textContent = $('dockConditions').textContent;
  };
  const quoteObserver = new MutationObserver(syncQuote);
  quoteObserver.observe($('mapApply'), { attributes: true, attributeFilter: ['hidden'] });
  quoteObserver.observe(document.querySelector('.dock'), { subtree: true, childList: true, characterData: true });
  // 右下のボタン：地図の画面のまま、往復ルートの料金カードへ移る。
  $('mapLiveResults').addEventListener('click', () => { returnToQuote=false; if(folded)foldSheet(false); window.showJourneyQuote(); });
  let previousFocus, scrollY = 0, savedOverflow = '', open = false, inertNodes = [];
  function show() {
    if (open) return; open = true; launcher?.setAttribute('aria-expanded', 'true'); previousFocus = document.activeElement; scrollY = window.scrollY; savedOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden'; document.body.classList.add('map-active');
    // Make only this nested dialog interactive; restore every prior inert value when closing.
    let branch = dialog;
    while (branch.parentElement && branch !== document.body) {
      for (const sibling of branch.parentElement.children) if (sibling !== branch) { inertNodes.push([sibling, sibling.inert]); sibling.inert = true; }
      branch = branch.parentElement;
    }
    $('mapClose').focus({ preventScroll: true });
    syncMapPlans();foldSheet(true);
    if(!history.state?.carshareMap)history.pushState({carshareMap:true},'');
  }
  function close() {
    if (!open) return; open = false; launcher?.setAttribute('aria-expanded', 'false'); setBreakdown(false);
    planner.open = false; document.body.classList.remove('map-active'); document.body.style.overflow = savedOverflow;
    for (const [node, inert] of inertNodes) node.inert = inert;
    inertNodes = [];
    window.scrollTo(0, scrollY); (previousFocus?.isConnected ? previousFocus : summary).focus({ preventScroll: true });
    if(!closingByBack&&history.state?.carshareMap){skipPop=true;history.back();}
  }
  window.closeJourneyMap = close;
  // スマホの戻るボタン（ブラウザの戻る）：地図の中で開いている物から順に閉じ、最後に地図を閉じる。
  let skipPop=false,closingByBack=false;
  if(history.state?.carshareMap)history.replaceState(null,'');  // 地図を開いたまま再読み込みした時
  function stepBack(){
    if(window.StationMap?.back?.())return true;
    if(!cancel.hidden){cancel.click();return true;}
    if(!breakdown.hidden){setBreakdown(false);window.showJourneyQuote();return true;}
    if(folded&&returnToQuote){foldSheet(false);return true;}
    if(!folded){foldSheet(true);return true;}
    return false;
  }
  window.addEventListener('popstate',()=>{
    if(skipPop){skipPop=false;return;}
    if(!open)return;
    if(stepBack()){history.pushState({carshareMap:true},'');return;}
    closingByBack=true;close();closingByBack=false;
  });
  planner.addEventListener('toggle', () => planner.open ? show() : close());
  $('mapClose').addEventListener('click', close);
  dialog.addEventListener('keydown', event => {
    if (event.key === 'Escape') { event.preventDefault(); close(); }
    if (event.key !== 'Tab') return;
    const focusable = [...dialog.querySelectorAll('button,input,select,a[href],summary,[tabindex="0"]')].filter(node => !node.disabled && node.getClientRects().length && !node.closest('[hidden]'));
    if (!focusable.length) return;
    const first = focusable[0], last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  });
})();
