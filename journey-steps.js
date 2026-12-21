(() => {
  'use strict';
  const $=id=>document.getElementById(id),main=document.querySelector('main'),nav=document.querySelector('.nav');
  const quick=main.querySelector('.quick-card'),settings=$('detailSettings'),conditionsCard=$('mapPlanner').closest('section'),result=$('results');
  const pages=['入力','料金'].map((name,n)=>{const page=document.createElement('div');page.className='journey-page';page.id='journeyPage'+n;page.tabIndex=-1;page.setAttribute('role','region');page.setAttribute('aria-label',name);return page;});
  const extras=[];let sibling=result.nextElementSibling;while(sibling){extras.push(sibling);sibling=sibling.nextElementSibling;}
  quick.before(pages[0]);pages[0].after(pages[1]);pages[0].append(quick,settings,conditionsCard);pages[1].append(result,...extras);
  conditionsCard.querySelector('h2').textContent='時間・距離と追加補償';settings.querySelector('h2').textContent='車両クラスと料金プラン';
  const tabs=document.createElement('div');tabs.className='journey-progress';tabs.setAttribute('aria-label','画面の切り替え');
  ['条件を入力','料金を見る'].forEach((name,n)=>{const button=document.createElement('button');button.type='button';button.textContent=name;button.onclick=()=>go(n);tabs.append(button);});nav.append(tabs);
  const error=document.createElement('div');error.id='journeyError';error.className='error';error.hidden=true;error.setAttribute('role','alert');conditionsCard.prepend(error);
  const next=$('showResult');let step=0,inputScroll=0,returnToCar=false;
  function valid(){try{conditions();error.hidden=true;return true;}catch(e){error.textContent=e.message;error.hidden=false;const field=$(e.message.includes('距離')?'distance':mode==='date'?'endDate':'hours');field.closest('.field').before(error);return false;}}
  function show(n,{restore=true}={}){
    if(window.closeJourneyMap)window.closeJourneyMap();
    if(step===0&&n===1)inputScroll=window.scrollY;
    step=n;document.body.dataset.journeyStep=String(n);pages.forEach((page,i)=>page.hidden=i!==n);
    [...tabs.children].forEach((button,i)=>{button.setAttribute('aria-pressed',String(i===n));});
    next.textContent=n===0?'料金を見る →':'条件を変更';
    window.dispatchEvent(new Event('journeystepchange'));
    if(n===1){window.scrollTo({top:0,behavior:'instant'});result.focus({preventScroll:true});}
    else if(returnToCar){returnToCar=false;quick.scrollIntoView({block:'start',behavior:'instant'});pages[0].focus({preventScroll:true});}
    else if(restore){window.scrollTo({top:inputScroll,behavior:'instant'});pages[0].focus({preventScroll:true});}
  }
  function go(n){
    if(n===1&&!valid()){
      if(step!==0)show(0);error.scrollIntoView({block:'center'});error.tabIndex=-1;error.focus({preventScroll:true});return false;
    }
    if(n===step)return true;
    if(n===0&&history.state?.journeyStep===1){history.back();return true;}
    if(n===1)history.pushState({...history.state,journeyStep:1},'');show(n);return true;
  }
  window.goJourneyStep=go;
  window.returnToVehicle=()=>{returnToCar=true;if(step===0)show(0);else go(0);};
  const revalidate=()=>{if(!error.hidden)requestAnimationFrame(valid);};document.addEventListener('input',revalidate);document.addEventListener('click',revalidate);
  showResults=()=>go(1);next.onclick=()=>go(step===0?1:0);
  // Company tabs keep the current screen and shared trip inputs. Their existing handlers update all quotes.
  window.addEventListener('popstate',event=>show(event.state?.journeyStep===1?1:0));
  history.replaceState({...history.state,journeyStep:0},'');show(0,{restore:false});
})();
