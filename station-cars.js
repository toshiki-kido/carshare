// 貸出場所を選んだら、その場所にある車種だけを選べるようにする。車種データは stations/（各社の公式ページで確認）。
(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const classNames={mitsui:names,times:timesNames,orix:orixNames};
  // 画面の車種ボタンと料金クラスの対応
  const presetKeys={mitsui:['compact','suv','van',null,'alphard'],times:['compact','suv','van'],orix:['compact','suv']};
  Object.assign(carPhotos,{'t-fit':{name:'フィット',src:'./assets/cars/t-fit.jpg'},'t-roox':{name:'ルークス',src:'./assets/cars/t-roox.jpg'},'t-mazda2':{name:'MAZDA2',src:'./assets/cars/t-mazda2.jpg'},'t-nbox':{name:'N-BOX',src:'./assets/cars/t-nbox.jpg'},'t-wagonr_smile':{name:'ワゴンRスマイル',src:'./assets/cars/t-wagonr_smile.jpg'},'t-roomy':{name:'ルーミー',src:'./assets/cars/t-roomy.jpg'},'t-cx5':{name:'CX-5',src:'./assets/cars/t-cx5.jpg'},'t-leaf':{name:'リーフ',src:'./assets/cars/t-leaf.png'},'t-serena':{name:'セレナ',src:'./assets/cars/t-serena.jpg'},'m-forester-old':{name:'フォレスター（ミドル）',src:'./assets/cars/m-forester-old.jpg'}});
  const photos={
    mitsui:{'RAV4':'m-rav4','フォレスター':'m-forester','ヤリスクロス':'m-yaris','シエンタ':'m-sienta','アルファード':'m-alphard','ハリアー':'m-harrier','NX':'m-nx','ヴォクシー':'m-voxy','ヴェゼル':'m-vezel'},
    times:{'シエンタ':'t-sienta','CX-30':'t-cx30','C-HR':'t-chr','ヤリスクロス':'t-yariscross','ハスラー':'t-hustler','アクア':'t-aqua','ヤリス':'t-yaris','ソリオ':'t-solio','ノート e-POWER':'t-note_e-power','スイフト':'t-swift','ライズ':'t-raize','ノア':'t-noah','プリウス':'t-prius','フリード':'t-freed','フィット':'t-fit','ルークス':'t-roox','MAZDA2':'t-mazda2','N-BOX':'t-nbox','ワゴンRスマイル':'t-wagonr_smile','ルーミー':'t-roomy','CX-5':'t-cx5','リーフ':'t-leaf','セレナ':'t-serena'},
    orix:{'ノート e-POWER':'o-note','フィット':'o-fit','ロッキー':'o-rocky'}
  };
  let lock=null,busy=false;
  const active=()=>Boolean(lock&&lock.models.length&&view===lock.company);
  const className=(company,model)=>classNames[company][model.cls]+(model.unsure?'（未確認）':'');
  // 旧型のフォレスター（ミドル）には旧型の写真を出す。
  const more=window.CarPhotosMore?.by||{};
  const photo=(company,model)=>company==='mitsui'&&model.name==='フォレスター'&&model.cls===1?'m-forester-old':more[company]?.[model.name+'|'+model.cls]||photos[company][model.name]||more[company]?.[model.name]||null;
  const inClass=cls=>lock.models.filter(model=>model.cls===cls);
  function pick(model){
    if(!lock||!lock.models.includes(model))return;
    lock.model=model;const select=$(lock.company+'Class'),key=presetKeys[lock.company][model.cls];
    busy=true;
    try{
      if(!quickMode&&key)setQuick(true);
      select.value=String(model.cls);
      if(lock.company==='mitsui'&&key)mitsuiVehicle=key;if(lock.company==='times'&&key)timesVehicle=key;
    }finally{busy=false;}
    renderVehicles();update();
  }
  // ほかの操作でクラスが変わった時も、その場所にある車種へそろえる。
  function settle(){
    if(busy||!active())return;
    const cls=+$(lock.company+'Class').value;if(lock.model.cls===cls)return;
    const found=inClass(cls)[0];if(found)lock.model=found;else pick(lock.model);
  }
  const banner=document.createElement('div');banner.className='station-lock';banner.hidden=true;
  const bannerText=document.createElement('span'),release=document.createElement('button');release.type='button';release.id='stationLockRelease';release.textContent='全車種に戻す';
  release.onclick=()=>set(null);banner.append(bannerText,release);$('quickFields').before(banner);
  function decorate(){
    const on=active();banner.hidden=!on;
    for(const company of ['mitsui','times','orix'])for(const option of $(company+'Class').options)option.disabled=on&&company===lock.company&&!inClass(+option.value).length;
    if(!on)return;
    bannerText.textContent='「'+lock.name+'」にある車だけを表示中';
    document.querySelectorAll('[data-vehicle]').forEach(button=>{
      const cls=presetKeys[lock.company].indexOf(button.dataset.vehicle),list=cls<0?[]:inClass(cls);button.hidden=!list.length;
      if(!list.length){button.setAttribute('aria-pressed','false');return;}
      const keys=list.map(model=>photo(lock.company,model)).filter(Boolean),strong=document.createElement('strong'),small=document.createElement('span');
      strong.textContent=[...new Set(list.map(model=>model.name))].join('・');small.textContent=className(lock.company,list[0])+' · この場所にある車';
      button.innerHTML=keys.length?photoGallery(keys):'';button.append(strong,small);button.setAttribute('aria-pressed',String(cls===lock.model.cls));
    });
    $('vehicleNote').textContent='公式の設置情報（'+lock.checked+'確認）にある車種です。入れ替わることがあるため、予約画面でも確認してください。';
    $('quickHelp').textContent='選んだ貸出場所にある車種だけを表示しています。';
  }
  const baseView=setView;setView=value=>{baseView(value);if(active()&&!inClass(+$(lock.company+'Class').value).length)pick(lock.model);else{settle();decorate();}};
  const baseRender=renderVehicles;renderVehicles=()=>{baseRender();settle();decorate();};
  const basePhotos=selectionPhotos;selectionPhotos=brand=>active()&&brand===lock.company?[photo(brand,lock.model)].filter(Boolean):basePhotos(brand);
  for(const company of ['mitsui','times','orix'])$(company+'Class').addEventListener('input',()=>{settle();decorate();});
  function set(next,wanted){
    const before=lock?.model?.name;
    lock=next&&next.models.length?{...next,model:next.models.find(model=>model.name===wanted)||next.models.find(model=>model.name===before)||next.models[0]}:null;
    if(active())pick(lock.model);else{renderVehicles();update();}
  }
  // 近くの他社で借りる時の車。同じ車 → 同等クラスの車 → 一番近いクラスの車 の順に、その場所にある車から選ぶ。
  function match(company,models,fallback){
    const own=active()?lock.model:null,same=own&&models.find(model=>model.name===own.name);
    if(same)return {value:same.cls,same:!same.unsure,car:same.name};
    const known=own&&window.StationMap?.classOf?.(company,own.name),wanted=Number.isInteger(known)?{value:known,same:true}:fallback;
    if(!models.length)return wanted;
    const list=[...models].sort((a,b)=>Math.abs(a.cls-wanted.value)-Math.abs(b.cls-wanted.value)||a.cls-b.cls),cls=list[0].cls,cars=models.filter(model=>model.cls===cls);
    return {value:cls,same:wanted.same&&cls===wanted.value&&!cars[0].unsure,car:cars.slice(0,2).map(model=>model.name).join('・')+(cars.length>2?'など':'')};
  }
  window.StationCars={set,pick,match,className,active,photo(company,model){const key=photo(company,model);return key?carPhotos[key]:null;},get lock(){return lock;}};
})();
