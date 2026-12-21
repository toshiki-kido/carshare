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
  const retry = document.createElement('button'); retry.id = 'mapRetry'; retry.type = 'button'; retry.className = 'map-retry'; retry.textContent = '地図を再読み込み'; retry.hidden = true;
  const tileStatus = document.createElement('div'); tileStatus.id = 'mapTileStatus'; tileStatus.className = 'map-tile-status'; tileStatus.textContent = '地図を読み込み中…';
  stage.append($('tripMap'), pin, $('mapHint'), $('mapLocate'), confirm, retry, tileStatus);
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
  staySuggestion.before(tripSettings);tripSettings.append(settingsHeading,timeRow,staySuggestion);
  const carSettings=document.createElement('section');carSettings.className='map-car-settings';carSettings.id='mapCarSettings';carSettings.setAttribute('aria-labelledby','mapCarSettingsTitle');
  carSettings.innerHTML='<div class="map-trip-settings-heading"><span aria-hidden="true">④</span><div><h3 id="mapCarSettingsTitle">車種・料金プランを選ぶ</h3><p>選んだ内容は、下の料金にすぐ反映されます。</p></div></div><div class="field"><label for="mapCompany">見積もりする会社</label><select id="mapCompany"><option value="compare">3社を比較</option><option value="mitsui">三井のカーシェアーズ</option><option value="times">タイムズカー</option><option value="orix">オリックスカーシェア</option></select></div><div class="field"><label for="mapVehicle">車種・プラン</label><select id="mapVehicle"></select></div><div id="mapVehiclePhotos" class="map-vehicle-photos"></div><p id="mapVehicleNote" class="muted hint"></p><details class="map-car-advanced"><summary>料金クラス・会員プランを細かく設定</summary><div id="mapCarAdvancedFields"></div></details>';
  tripSettings.after(carSettings);
  const footer = document.createElement('div'); footer.className = 'map-live-footer'; footer.hidden = true;
  footer.innerHTML = '<div><small id="mapLiveLabel"></small><strong id="mapLiveTotal"></strong><span id="mapLiveConditions"></span></div><button type="button" id="mapLiveResults">料金の内訳 →</button>';
  dialog.append(toolbar,itinerary,stage.querySelector('#mapHint'),stage,sheet,footer);planner.append(dialog);
  const sheetHandle=document.createElement('button');sheetHandle.type='button';sheetHandle.id='mapSheetHandle';sheetHandle.className='map-sheet-handle';sheetHandle.setAttribute('aria-expanded','false');sheetHandle.innerHTML='<span aria-hidden="true"></span><strong>貸出場所を検索・入力欄を開く ↑</strong>';
  const sheetTop=document.createElement('div');sheetTop.className='map-sheet-top';sheetTop.append(sheetHandle,searchHeader);sheet.prepend(sheetTop);
  searchHeader.addEventListener('focusin',event=>{if(event.target.matches('input'))foldSheet(false);});
  const companyNames={mitsui:'三井',times:'タイムズ',orix:'オリックス'};
  const mapCompany=$('mapCompany'),mapVehicle=$('mapVehicle'),mapVehiclePhotos=$('mapVehiclePhotos'),mapVehicleNote=$('mapVehicleNote');
  const advancedFields=[];let vehicleSignature='',photoSignature='';
  for(const [sourceId,label,brand] of [['mitsuiClass','三井の車両クラス','mitsui'],['timesClass','タイムズの車両クラス','times'],['orixClass','オリックスの車両クラス','orix'],['plan','三井の会員プラン','mitsui'],['orixPlan','オリックスの会員プラン','orix']]){
    const source=$(sourceId),field=document.createElement('div');field.className='field';
    const labelNode=document.createElement('label');labelNode.htmlFor='mapCopy-'+sourceId;labelNode.textContent=label;
    const select=document.createElement('select');select.id=labelNode.htmlFor;select.innerHTML=source.innerHTML;field.append(labelNode,select);$('mapCarAdvancedFields').append(field);advancedFields.push({source,field,select,brand});
    select.addEventListener('change',()=>{if(sourceId.endsWith('Class'))setQuick(false);source.value=select.value;source.dispatchEvent(new Event('input',{bubbles:true}));syncMapPlans();});
  }
  function syncMapPlans(){
    mapCompany.value=view;
    const cards=[...document.querySelectorAll('[data-vehicle]')].filter(button=>!button.hidden);
    const options=cards.map(button=>({value:button.dataset.vehicle,label:button.querySelector('strong')?.textContent||button.textContent,selected:button.getAttribute('aria-pressed')==='true'}));
    if(!quickMode||!options.some(option=>option.selected))options.unshift({value:'custom',label:'料金クラスを個別に設定中',selected:true});
    const signature=JSON.stringify(options.map(({value,label})=>({value,label})));
    if(signature!==vehicleSignature){vehicleSignature=signature;mapVehicle.replaceChildren(...options.map(option=>new Option(option.label,option.value)));}
    mapVehicle.value=options.find(option=>option.selected)?.value||'custom';
    for(const item of advancedFields){item.field.hidden=view!=='compare'&&view!==item.brand;item.select.value=item.source.value;}
    const brands=view==='compare'?['mitsui','times','orix']:[view];
    mapVehicleNote.textContent=brands.map(brand=>companyNames[brand]+'：'+$(brand+'Class').selectedOptions[0].textContent.split('｜')[0]).join(' ／ ')+(view==='compare'&&quickMode&&vehicle!=='compact'?'。オリックスは別車種の参考料金です。':'');
    const photos=brands.flatMap(brand=>(selectionPhotos(brand)||[]).map(key=>({key,...carPhotos[key]}))).filter(photo=>photo.src);
    const nextPhotos=JSON.stringify(photos.map(photo=>photo.key));
    if(nextPhotos!==photoSignature){photoSignature=nextPhotos;mapVehiclePhotos.replaceChildren(...[...new Map(photos.map(photo=>[photo.key,photo])).values()].slice(0,4).map(photo=>{const figure=document.createElement('figure'),img=document.createElement('img'),caption=document.createElement('figcaption');img.src=photo.src;img.alt=photo.name;img.loading='lazy';caption.textContent=photo.name;figure.append(img,caption);return figure;}));}
  }
  mapCompany.addEventListener('change',()=>{setView(mapCompany.value);syncMapPlans();});
  mapVehicle.addEventListener('change',()=>{if(mapVehicle.value==='custom')return;const key=mapVehicle.value;if(!quickMode)setQuick(true);chooseVehicle(key);syncMapPlans();});
  document.addEventListener('input',event=>{if(planner.open&&!carSettings.contains(event.target))syncMapPlans();});
  document.addEventListener('click',()=>{if(planner.open)syncMapPlans();});
  let folded=true;
  function foldSheet(value){
    if(value&&sheet.contains(document.activeElement)&&!sheetTop.contains(document.activeElement))sheetHandle.focus({preventScroll:true});
    folded=value;dialog.classList.toggle('sheet-collapsed',value);sheetHandle.setAttribute('aria-expanded',String(!value));
    sheetHandle.querySelector('strong').textContent=value?(dialog.dataset.mapPhase==='start'?'貸出場所を検索 ↑':'時間・補償などを入力 ↑'):'地図を大きく表示 ↓';
    for(const child of sheet.children)if(child!==sheetTop)child.inert=value;
    if(value)sheet.scrollTop=0;
    window.dispatchEvent(new Event('resize'));
  }
  window.setJourneySheetExpanded=expanded=>foldSheet(!expanded);
  window.setJourneyMapPhase=()=>{quoteRequested=false;quoteCardBox.hidden=true;if(dialog.classList.contains('settings-ready')){dialog.classList.remove('settings-ready');foldSheet(true);}};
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
      const top=sheet.scrollTop+tripSettings.getBoundingClientRect().top-sheet.getBoundingClientRect().top-sheetTop.getBoundingClientRect().height-10;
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
  let quoteRequested=false;
  function renderQuote(){
    quoteCardBox.hidden=!quoteRequested||$('mapApply').hidden;if(quoteCardBox.hidden)return;
    try{
      const c=conditions(),line=(tag,className,text)=>{const node=document.createElement(tag);node.className=className;node.textContent=text;return node;};
      const insured=$('insurance').checked?' · 追加補償込み':' · 追加補償なし',offers=window.getJourneyOffers?.(),nodes=[];
      const row=(brand,price,note,className='')=>{const item=document.createElement('li');item.className=className;item.append(line('b','',companyNames[brand]),line('span','map-quote-price',price),line('small','',note));return item;};
      if(offers&&view===offers.company){
        // 選んだ貸出場所の会社を中心に、近くの他社を並べる。
        const own=quoteAt(c,view,c.startMinute),list=document.createElement('ul');
        nodes.push(line('p','map-quote-head',companyNames[view]+'の料金'),line('p','map-quote-station',offers.name),line('strong','map-quote-total',yen(own.total)),line('p','map-quote-conditions',$('dockConditions').textContent+' · '+own.cls+insured));
        const near=offers.others.filter(other=>other.station),far=offers.others.filter(other=>!other.station);
        if(near.length){
          nodes.push(line('h4','map-quote-sub','近くの他社で借りる場合'));
          const found=near.map(other=>{const match=matchingClass(view,other.company);return {...other,match,quote:other.minutes>10080?null:quoteWithClass({...c,minutes:other.minutes,distance:other.km},other.company,match.value)};}).sort((x,y)=>(x.quote?.total??Infinity)-(y.quote?.total??Infinity));
          for(const {company,station,meters,state,match,quote} of found){
            const walk='徒歩約'+Math.max(1,Math.round(meters*1.3/80))+'分',delta=quote?quote.total-own.total:0;
            const item=row(company,!quote||state==='loading'?'計算中…':yen(quote.total),station.name+' · '+walk,quote&&state!=='loading'&&delta<0&&match.same?'lowest':'');
            if(quote&&state!=='loading')item.append(line('small','map-quote-delta',(delta<0?yen(-delta)+'安い':delta>0?yen(delta)+'高い':'同じ金額')+' · '+quote.cls+(match.same?'':'（別クラスの参考料金）')+(state==='failed'?' · 距離は選んだ場所と同じとして計算':'')));
            list.append(item);
          }
          for(const other of far)list.append(row(other.company,'','近くにステーションがありません','far'));
          nodes.push(list);
        }else nodes.push(line('p','map-quote-none','近くに他社のステーションがありません。'+companyNames[view]+'の料金のみ表示しています。'));
      }else{
        const brands=view==='compare'?comparisonBrands():[view],rows=brands.map(brand=>({brand,quote:quoteAt(c,brand,c.startMinute),reference:view==='compare'&&isReferenceQuote(brand)})).sort((x,y)=>x.reference-y.reference||x.quote.total-y.quote.total),best=rows[0].quote.total,ties=rows.filter(item=>!item.reference&&item.quote.total===best);
        nodes.push(line('p','map-quote-head',view==='compare'?(ties.length>1?ties.map(item=>companyNames[item.brand]).join('・')+'が同額で最安':companyNames[rows[0].brand]+'が最安'):companyNames[view]+'の料金'),line('strong','map-quote-total',yen(best)),line('p','map-quote-conditions',$('dockConditions').textContent+insured));
        if(offers)nodes.push(line('p','map-quote-none','選んだ貸出場所は'+companyNames[offers.company]+'です。'+(view==='compare'?'各社とも同じ距離として比較しています。':companyNames[view]+'で借りる時は、貸出場所も選び直してください。')));
        if(rows.length>1){const list=document.createElement('ul');for(const {brand,quote,reference} of rows){const delta=quote.total-best;list.append(row(brand,yen(quote.total),reference?'別車種の参考料金':delta?'最安より +'+yen(delta):'最安',!reference&&!delta?'lowest':''));}nodes.push(list);}
      }
      const more=line('button','map-quote-more','料金の内訳を見る →');more.type='button';more.addEventListener('click',()=>$('mapApply').click());nodes.push(more);
      quoteCardBox.replaceChildren(...nodes);
    }catch(error){quoteCardBox.hidden=true;}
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
  window.setJourneyCompany=company=>{setView(company);syncMapPlans();};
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
  $('mapLiveResults').addEventListener('click', () => $('mapApply').click());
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
  }
  function close() {
    if (!open) return; open = false; launcher?.setAttribute('aria-expanded', 'false');
    planner.open = false; document.body.classList.remove('map-active'); document.body.style.overflow = savedOverflow;
    for (const [node, inert] of inertNodes) node.inert = inert;
    inertNodes = [];
    window.scrollTo(0, scrollY); (previousFocus?.isConnected ? previousFocus : summary).focus({ preventScroll: true });
  }
  window.closeJourneyMap = close;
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
