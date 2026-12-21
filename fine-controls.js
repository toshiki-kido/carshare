(() => {
  'use strict';
  const specs = {hours:[1,'1時間'],minutes:[1,'1分'],distance:[1,'1km'],mapStay:[.25,'15分'],mapBuffer:[5,'5分']};
  const refreshers = [];
  for (const input of document.querySelectorAll('input[type="number"],input[type="time"],input[type="date"]')) {
    const spec = input.type === 'time' ? [1,'1分'] : input.type === 'date' ? [1,'1日'] : specs[input.id];
    if (!spec) continue;
    const label = document.querySelector('label[for="'+input.id+'"]')?.textContent || '時刻';
    const row = document.createElement('div'); row.className = 'fine-adjust';
    const minus = document.createElement('button'), plus = document.createElement('button'), hint = document.createElement('span');
    for (const [button,sign,text] of [[minus,-1,'−'],[plus,1,'＋']]) {
      button.type='button';button.textContent=text;button.setAttribute('aria-label',label+'を'+spec[1]+(sign<0?'減らす':'増やす'));
      button.addEventListener('click',()=>{
        if(input.type==='number') {
          const low=input.min!==''?Number(input.min):0,high=input.max!==''?Number(input.max):Infinity;
          input.value=String(Math.round(Math.max(low,Math.min(high,(Number(input.value)||0)+sign*spec[0]))*1000)/1000);
        } else if(input.type==='date') {
          const day=Date.parse((input.value||japanClock().date)+'T12:00:00Z');
          input.value=new Date(day+sign*86400000).toISOString().slice(0,10);
        } else {
          let minute=clockMinute(input.value||'00:00')+sign;
          const dateId={startClock:'startDate',endClock:'endDate'}[input.id];
          if(dateId&&(minute<0||minute>=1440)){
            const date=document.getElementById(dateId);
            date.value=new Date(Date.parse((date.value||japanClock().date)+'T12:00:00Z')+(minute<0?-1:1)*86400000).toISOString().slice(0,10);
            date.dispatchEvent(new Event('input',{bubbles:true}));
          }
          input.value=hhmm((minute+1440)%1440);
        }
        input.dispatchEvent(new Event('input',{bubbles:true}));
        input.dispatchEvent(new Event('change',{bubbles:true}));
        sync();
      });
    }
    if(input.id==='mapStay')input.step='0.25';if(input.id==='mapBuffer')input.step='5';
    hint.textContent=spec[1]+'ずつ';row.append(minus,hint,plus);
    const anchor=input.parentElement.classList.contains('unit')?input.parentElement:input;
    anchor.insertAdjacentElement('afterend',row);
    function sync(){if(input.type!=='number')return;const n=Number(input.value);minus.disabled=input.min!==''&&n<=Number(input.min);plus.disabled=input.max!==''&&n>=Number(input.max);}
    input.addEventListener('input',sync);input.addEventListener('change',sync);refreshers.push(sync);sync();
  }
  const oldSync=window.syncConditionControls;
  window.syncConditionControls=()=>{oldSync?.();refreshers.forEach(sync=>sync());};
})();
