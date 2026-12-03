(() => {
  'use strict';
  const monthNames=['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];
  const $ = id => document.getElementById(id);
  const nf = new Intl.NumberFormat('ru-RU');
  const num = n => n==null ? '' : nf.format(n).replace(/\u00a0|\u202f/g,' ');
  const esc = s => String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const mk = (el, html) => {el.innerHTML=html;return el;};
  const h = (tag,attrs={})=>Object.assign(document.createElement(tag),attrs);
  const state={data:null,month:8,year:2026,modal:null,modalKey:null,branch:'',app:'',lastMatrix:null,focusReturn:null,inlineReport:'report3',inlineMatrix:null,loading:false};
  const focusActions={receipt:['Просмотр квитанции'],charges:['Просмотр выставленных квитанций'],readings:['Получение истории показаний'],payments:['Получение истории платежей'],certificate:['Получение справки о задолженности','Получение фин.-лиц. счета'],callback:['Заказ обратного звонка']};
  function monthText(m,gram=false){const gen=['январе','феврале','марте','апреле','мае','июне','июле','августе','сентябре','октябре','ноябре','декабре'];return gram?gen[m-1]:monthNames[m-1];}
  function notice(message,kind='demo'){const node=$('modeNotice');node.className='notice'+(kind==='live'?' live':kind==='error'?' error':'');node.textContent=message;}
  let toastTimer;
  function toast(message){const el=$('toast');el.textContent=message;el.classList.remove('hidden');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.add('hidden'),4200);}
  function setLoading(flag){
    state.loading=flag;
    $('generate').disabled=flag;
    $('month').disabled=flag;
    $('year').disabled=flag;
    $('generate').textContent=flag?'Формируются SQL-отчёты…':'▥ Сформировать отчёт';
    $('exportSummary').disabled=flag||!state.data;
    $('exportActions').disabled=flag||!state.data;
  }
  function invalidate(){
    if(state.loading)return;
    state.data=null;
    state.inlineMatrix=null;
    $('results').hidden=true;
    setLoading(false);
    notice('Выберите месяц и год, затем нажмите «Сформировать отчёт». При нажатии сервер запустит запросы 1–4 и сформирует Report 3, 4, 5 за выбранный период.');
  }
  async function load(){
    if(state.loading)return;
    const month=Number($('month').value),year=Number($('year').value);
    state.month=month;state.year=year;state.data=null;
    $('results').hidden=true;
    setLoading(true);
    notice(`Получение данных за ${monthText(month,true)} ${year}: SQL-запросы 1–4 и отчёты Report 3, 4, 5 выполняются на сервере…`,'live');
    const localDemo=location.protocol==='file:'||((location.hostname==='localhost'||location.hostname==='127.0.0.1')&&location.port==='8765');
    try{
      if(location.protocol==='file:')state.data=window.LkDemo.getDemo(month,year);
      else{
        // Один HTTP-запрос создаёт все наборы данных. В детализации новых запросов нет.
        const response=await fetch(`/api/report?month=${month}&year=${year}`,{cache:'no-store',headers:{'Accept':'application/json'}});
        if(response.ok){
          const json=await response.json();
          state.data=json.mode==='crm'?json:window.LkDemo.getDemo(month,year);
        }else if(response.status===404&&localDemo)state.data=window.LkDemo.getDemo(month,year);
        else {
          let errorDetails='';
          try {
            const problem=await response.json();
            errorDetails=problem.detail||problem.title||problem.error||'';
          } catch (_) { /* сервер вернул не JSON */ }
          throw new Error(`Ошибка HTTP ${response.status}. ${errorDetails||'Проверьте журнал C#-сервера.'}`);
        }
      }
      applySavedDemoInputs();
      state.inlineReport='report3';
      render();
      $('results').hidden=false;
    }catch(error){
      if(localDemo&&error instanceof TypeError){
        state.data=window.LkDemo.getDemo(month,year);
        applySavedDemoInputs();state.inlineReport='report3';render();$('results').hidden=false;
      }else{
        state.data=null;
        notice('Не удалось сформировать отчёт. '+error.message,'error');
        toast('Ошибка загрузки SQL-отчётов');
      }
    }finally{setLoading(false);}
  }
  function storageKey(){return `lk-manual-${state.year}-${state.month}`;}
  function applySavedDemoInputs(){
    if(state.data.mode!=='demo')return;
    try{const raw=localStorage.getItem(storageKey());if(raw){const saved=JSON.parse(raw);state.data.summary.forEach(x=>{if(x.editable&&Object.prototype.hasOwnProperty.call(saved,x.key))x.value=saved[x.key];});state.data.total=state.data.summary.reduce((sum,x)=>sum+(x.value??0),0);state.data.activeUsers=state.data.total;state.data.modifiedDemo=true;}}
    catch(e){/* приватный режим может запрещать localStorage */}
  }
  function render(){
    const d=state.data;
    $('summaryTitle').textContent=`Что делали клиенты в ЛК в ${monthText(state.month,true)} ${state.year}`;
    $('periodKpi').textContent=`${monthNames[state.month-1]} ${state.year}`;
    $('modeCaption').textContent=d.mode==='demo'?'Демонстрационные данные':'Данные CRM';
    $('activeUsers').textContent=d.activeUsers==null?'—':num(d.activeUsers);
    $('activeCaption').textContent='Совпадает с «Итого» общей таблицы';
    $('actionsTotal').textContent=num(d.total);
    $('totalCaption').textContent=d.totalComplete?'Сумма всех строк':d.modifiedDemo?'Сумма заполненных строк':'Итог из образца / не все строки';
    $('summaryTotal').textContent=num(d.total);
    $('sumLabel').textContent=d.totalComplete?'Сумма значений строк':d.modifiedDemo?'Сумма заполненных значений':'Неполные данные — см. пояснение';
    const html=d.summary.map((x,i)=>{
      const clickable=!!x.detail;
      return `<tr ${clickable?`class="clickable" tabindex="0" role="button" aria-label="Открыть детализацию: ${esc(x.label)}" data-detail="${esc(x.detail)}" data-key="${esc(x.key)}"`:''}>
        <td>${i+1}</td><td><span class="row-action ${x.editable?'editable-action':''}">${esc(x.label)}${x.editable?`<button class="mini-pencil" type="button" data-edit="${esc(x.key)}" title="Ввести значение" aria-label="Изменить значение: ${esc(x.label)}">✎</button>`:''}</span></td>
        <td class="right" title="${esc(x.source)}">${x.value==null?'<span class="sr-only">Не задано</span>':num(x.value)}</td>
        <td class="row-arrow">${clickable?'›':''}</td></tr>`;
    }).join('');
    mk($('summaryBody'),html);
    $('summaryBody').querySelectorAll('tr[data-detail]').forEach(tr=>{
      tr.addEventListener('click',()=>openDetail(tr.dataset.detail,tr.dataset.key,tr));
      tr.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();openDetail(tr.dataset.detail,tr.dataset.key,tr);}});
    });
    $('summaryBody').querySelectorAll('[data-edit]').forEach(btn=>btn.addEventListener('click',e=>{e.stopPropagation();openEditor(btn.dataset.edit,btn);}));
    renderActions();
    renderInlineReport();
    const time=new Date(d.generatedAt||Date.now()).toLocaleString('ru-RU');
    $('generatedAt').textContent=`Сформировано: ${time}`;
    if(d.mode==='demo')notice(d.modifiedDemo?'Демонстрационный режим: используются примерные значения, ручной ввод сохранён в этом браузере. «Итого» пересчитано по заполненным строкам; две строки по образцу остаются пустыми.':'Демонстрационный режим: используются примерные значения. В строках «Скачали квитанцию» и «Написали обращение» количество оставлено пустым по исходному макету. «Итого» взято из образца и может не совпадать с суммой видимых строк.');
    else notice('Данные получены из CRM. По согласованному правилу «Активные пользователи» равны строке «Итого». Показатель отражает сумму действий, а не число уникальных пользователей.','live');
  }
  function renderActions(){
    const term=$('searchActions').value.trim().toLocaleLowerCase('ru-RU');
    const found=state.data.actions.filter(x=>x.name.toLocaleLowerCase('ru-RU').includes(term));
    mk($('actionsBody'),found.length?found.map(x=>`<tr><td>${esc(x.name)}</td><td class="right">${num(x.count)}</td></tr>`).join(''):'<tr><td class="empty" colspan="2">Ничего не найдено</td></tr>');
    $('actionsCount').textContent=`Показано действий: ${found.length} из ${state.data.actions.length}`;
  }
  function openShell(title,subtitle,eyebrow){
    state.focusReturn=document.activeElement;
    $('modalTitle').textContent=title;$('modalSubtitle').textContent=subtitle;$('modalEyebrow').textContent=eyebrow;
    $('modalControls').innerHTML='';$('modalContent').innerHTML='';$('overlay').classList.remove('hidden');document.body.style.overflow='hidden';$('closeModal').focus();
  }
  function closeModal(){state.modal=null;state.lastMatrix=null;$('overlay').classList.add('hidden');document.body.style.overflow='';state.focusReturn?.focus?.();}
  function openDetail(kind,key,node){
    state.modal=kind;state.modalKey=key;state.branch='';state.app='';
    state.focusReturn=node;
    const title=kind==='report4'?'Детализация действий — Report 4':'Заявления и электронная квитанция — Reports 3 + 5';
    openShell(title,`Данные за ${monthText(state.month,true)} ${state.year} года`,'ДЕТАЛИЗАЦИЯ ПО ФИЛИАЛАМ');
    state.focusReturn=node;
    renderModal();
  }
  function branchSelect(){
    const data=state.data;let source=state.modal==='report4'?data.report4:[...data.report3,...data.report5];
    const branches=[...new Set(source.map(x=>x.branch))].sort((a,b)=>a.localeCompare(b,'ru'));
    return `<label>Филиал: <select class="modal-filter" id="branchFilter"><option value="">Все филиалы</option>${branches.map(x=>`<option value="${esc(x)}" ${state.branch===x?'selected':''}>${esc(x)}</option>`).join('')}</select></label>`;
  }
  function renderModal(){
    if(state.modal==='report4')renderReport4();
    else if(state.modal==='reports35')renderReports35();
    const filter=$('branchFilter');if(filter)filter.addEventListener('change',()=>{state.branch=filter.value;renderModal();});
    const appFilter=$('appFilter');if(appFilter)appFilter.addEventListener('change',()=>{state.app=appFilter.value;renderModal();});
    const exportBtn=$('exportDetail');if(exportBtn)exportBtn.addEventListener('click',()=>exportCsv(state.lastMatrix,state.modal==='reports35'?'report3':'report4'));
    const exportBtn5=$('exportDetail5');if(exportBtn5)exportBtn5.addEventListener('click',()=>exportCsv(state.matrix5,'report5'));
  }
  function pivotRows(entries,measureList,opts={}){
    const keyOf=e=>[e.branch,e.oko,e.app||''].join('\u001f');
    const groups=new Map();
    entries.forEach(e=>{
      const k=keyOf(e);if(!groups.has(k))groups.set(k,{branch:e.branch,oko:e.oko,app:e.app||'',values:{}});
      const rec=groups.get(k);const metric=opts.metricOf?opts.metricOf(e):e.action;
      rec.values[metric]=(rec.values[metric]||0)+e.count;
    });
    const rows=[...groups.values()].sort((a,b)=>a.branch.localeCompare(b.branch,'ru')||a.oko.localeCompare(b.oko,'ru')||a.app.localeCompare(b.app,'ru'));
    const cellsOf=r=>measureList.map(m=>r.values[m]||0);
    const out=[];let currentBranch='',currentOko='',branchRows=[],okoRows=[];
    const sumGroup=(arr,level)=>{
      if(!arr.length)return;
      const values=measureList.map(m=>arr.reduce((s,r)=>s+(r.values[m]||0),0));
      out.push({branch:level==='branch'?currentBranch:'',oko:level==='oko'?currentOko:'',app:'Итого',values:Object.fromEntries(measureList.map((m,i)=>[m,values[i]])),type:'subtotal'});
    };
    rows.forEach((r,i)=>{
      if(currentBranch && r.branch!==currentBranch){sumGroup(okoRows,'oko');sumGroup(branchRows,'branch');okoRows=[];branchRows=[];currentOko='';}
      if(currentOko && r.oko!==currentOko){sumGroup(okoRows,'oko');okoRows=[];}
      currentBranch=r.branch;currentOko=r.oko;
      out.push({...r,type:''});branchRows.push(r);okoRows.push(r);
      if(i===rows.length-1){sumGroup(okoRows,'oko');sumGroup(branchRows,'branch');}
    });
    if(rows.length){const grand=Object.fromEntries(measureList.map(m=>[m,rows.reduce((s,r)=>s+(r.values[m]||0),0)]));out.push({branch:'ВСЕ ФИЛИАЛЫ',oko:'',app:'ИТОГО',values:grand,type:'grand'});}
    return out;
  }
  function categoryOf(action,source){return source.find(x=>x.action===action)?.category||'Прочее';}
  function sortActions(actions,records){
    const priority=['Ввод показаний ПУ','Вход в ЛК','Заказ обратного звонка','Отправка обращения','Оплата (без регистрации)','Оплата ЕПД по поставщикам услуг','Оплата ЕПД поставщикам услуг','Передача показаний (без регистрации)','Подача заявления на смену тарифа на ЭЭ','Создание обращения на изменение ЛС','Создание обращения на расторжение договора','Получение справки о задолженности','Получение фин.-лиц. счета','Получение истории платежей','Получение истории показаний','Просмотр выставленных квитанций','Просмотр квитанции','Регистрация в ЛК'];
    return actions.sort((a,b)=>{const ia=priority.indexOf(a),ib=priority.indexOf(b);return (ia<0?999:ia)-(ib<0?999:ib)||a.localeCompare(b,'ru');});
  }
  function buildReport4(branch='',app='',focusKey=null){
    const full=state.data.report4;
    const data=full.filter(e=>(!branch||e.branch===branch)&&(!app||e.app===app));
    const cols=sortActions([...new Set(full.map(e=>e.action))],full);
    const focus=new Set(focusActions[focusKey]||[]);
    const grouped=[];
    for(const col of cols){
      const c=categoryOf(col,full);
      if(grouped.at(-1)?.name===c)grouped.at(-1).cols.push(col);
      else grouped.push({name:c,cols:[col]});
    }
    const rawRows=pivotRows(data,cols);
    const headers=['Филиал','ОКО','Канал',...cols,'Сумма действий'];
    const rows=rawRows.map(r=>[r.branch,r.oko,r.app,...cols.map(c=>r.values[c]||0),cols.reduce((sum,c)=>sum+(r.values[c]||0),0)]);
    const headings=`<thead><tr class="group-head"><th rowspan="2" class="text-left">Филиал</th><th rowspan="2" class="text-left">ОКО</th><th rowspan="2">Канал</th>${grouped.map(g=>`<th colspan="${g.cols.length}">${esc(g.name)}</th>`).join('')}<th rowspan="2">Итого</th></tr><tr>${cols.map(c=>`<th class="${focus.has(c)?'focus-col':''}" title="${esc(c)}">${esc(c)}</th>`).join('')}</tr></thead>`;
    const body=rawRows.map(r=>`<tr class="${r.type||''}"><td>${esc(r.branch)}</td><td>${esc(r.oko)}</td><td>${esc(r.app)}</td>${cols.map(c=>{const n=r.values[c]||0;return `<td class="num ${focus.has(c)?'focus-col':''} ${!n?'muted':''}">${n?num(n):'—'}</td>`;}).join('')}<td class="num"><strong>${num(cols.reduce((sum,c)=>sum+(r.values[c]||0),0))}</strong></td></tr>`).join('');
    return {html:`<div class="detail-scroll" tabindex="0"><table class="detail-table">${headings}<tbody>${body}</tbody></table>${rawRows.length?'':'<div class="empty">Данных по выбранным фильтрам нет</div>'}</div>`,matrix:{headers,rows}};
  }
  function renderReport4(){
    $('modalControls').innerHTML=`<span class="tip">↔ Прокрутите таблицу по горизонтали для просмотра всех действий</span>${branchSelect()}<label>Приложение: <select class="modal-filter" id="appFilter"><option value="">ЛК + МП</option><option value="ЛК" ${state.app==='ЛК'?'selected':''}>ЛК</option><option value="МП" ${state.app==='МП'?'selected':''}>МП</option></select></label><button class="btn outline small" id="exportDetail">↓ CSV</button>`;
    const report=buildReport4(state.branch,state.app,state.modalKey);
    state.lastMatrix=report.matrix;
    $('modalContent').innerHTML=report.html;
  }
  function aggregatedByLocation(data,fields,metricOf){
    const map=new Map();data.forEach(r=>{
      const key=r.branch+'\u001f'+r.oko;if(!map.has(key))map.set(key,{branch:r.branch,oko:r.oko,values:{}});
      const name=metricOf(r);const v=map.get(key).values;v[name]=(v[name]||0)+r.count;
    });
    const rows=[...map.values()].sort((a,b)=>a.branch.localeCompare(b.branch,'ru')||a.oko.localeCompare(b.oko,'ru'));
    const withTotal=[];let branch='',group=[];
    const flush=()=>{if(!group.length)return;withTotal.push({branch:`${branch} · Итого`,oko:'',values:Object.fromEntries(fields.map(f=>[f,group.reduce((s,r)=>s+(r.values[f]||0),0)])),type:'subtotal'});};
    for(const r of rows){if(branch && r.branch!==branch){flush();group=[];}branch=r.branch;withTotal.push(r);group.push(r);}
    flush();if(rows.length)withTotal.push({branch:'ВСЕ ФИЛИАЛЫ',oko:'',values:Object.fromEntries(fields.map(f=>[f,rows.reduce((s,r)=>s+(r.values[f]||0),0)])),type:'grand'});
    return withTotal;
  }
  function paneTable(title,rows,fields,caption){
    const headers=['Филиал','ОКО',...fields,'Итого'];
    const body=rows.map(r=>`<tr class="${r.type||''}"><td>${esc(r.branch)}</td><td>${esc(r.oko)}</td>${fields.map(f=>{const count=r.values[f]||0;return `<td class="num ${count?'':'muted'}">${count?num(count):'—'}</td>`;}).join('')}<td class="num"><strong>${num(fields.reduce((s,f)=>s+(r.values[f]||0),0))}</strong></td></tr>`).join('');
    return `<section class="report-pane"><div class="report-pane-header">▤ ${esc(title)}</div><div class="detail-scroll" tabindex="0"><table class="detail-table"><thead><tr>${headers.map((s,i)=>`<th class="${i<2?'text-left':''}">${esc(s)}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table>${rows.length?'':'<div class="empty">Нет данных за период</div>'}</div></section>`;
  }
  function prepareReports35(branch=''){
    const data3=state.data.report3.filter(x=>!branch||x.branch===branch);
    const data5=state.data.report5.filter(x=>!branch||x.branch===branch);
    const fields3=['Внесение изменений в ЛС','Изменение данных о ПУ','Расторжение договора','Заключение договора','Переоформление ЛС','Кол-во ЛС с ЛК'];
    const fields5=['Отключение услуги "Электронная квитанция"','Подключение услуги "Электронная квитанция"'];
    const result3=aggregatedByLocation(data3,fields3,x=>x.metric);
    const result5=[];
    for(const src of [...new Set(data5.map(x=>x.source))].sort((a,b)=>a.localeCompare(b,'ru'))){
      result5.push({branch:`ИСТОЧНИК: ${src}`,oko:'',values:{},type:'subtotal'});
      result5.push(...aggregatedByLocation(data5.filter(x=>x.source===src),fields5,x=>x.theme));
    }
    const matrix=(rows,fields)=>({headers:['Филиал / источник','ОКО',...fields,'Итого'],rows:rows.map(r=>[r.branch,r.oko,...fields.map(f=>r.values[f]||0),fields.reduce((sum,f)=>sum+(r.values[f]||0),0)])});
    return {fields3,fields5,result3,result5,matrix3:matrix(result3,fields3),matrix5:matrix(result5,fields5)};
  }
  function renderReports35(){
    const x=prepareReports35(state.branch);
    $('modalControls').innerHTML=`<span class="tip">Report 3: изменения ЛС и договоров · Report 5: электронная квитанция</span>${branchSelect()}<button class="btn outline small" id="exportDetail">↓ CSV (Report 3)</button><button class="btn outline small" id="exportDetail5">↓ CSV (Report 5)</button>`;
    $('modalContent').innerHTML=`<div class="reports-split">${paneTable('Report 3 — Заявления и лицевые счета',x.result3,x.fields3)}${paneTable('Report 5 — Электронная квитанция',x.result5,x.fields5)}</div>`;
    state.lastMatrix=x.matrix3;
    state.matrix5=x.matrix5;
  }
  function renderInlineReport(){
    if(!state.data)return;
    $('countReport3').textContent=`(${state.data.report3.length})`;
    $('countReport4').textContent=`(${state.data.report4.length})`;
    $('countReport5').textContent=`(${state.data.report5.length})`;
    const r=state.inlineReport;
    for(const btn of document.querySelectorAll('[data-report-tab]')){
      const selected=btn.dataset.reportTab===r;
      btn.classList.toggle('selected',selected);
      btn.setAttribute('aria-selected',selected?'true':'false');
    }
    $('inlineReportContent').setAttribute('aria-labelledby',r==='report3'?'tabReport3':r==='report4'?'tabReport4':'tabReport5');
    if(r==='report4'){
      const v=buildReport4();
      state.inlineMatrix=v.matrix;
      $('inlineReportCaption').textContent='Report 4 · все действия по филиалам, ОКО и каналам ЛК/МП';
      $('inlineReportContent').innerHTML=v.html;
    }else{
      const x=prepareReports35();
      const isR3=r==='report3';
      const rows=isR3?x.result3:x.result5;
      const fields=isR3?x.fields3:x.fields5;
      state.inlineMatrix=isR3?x.matrix3:x.matrix5;
      $('inlineReportCaption').textContent=isR3?'Report 3 · заявления, договоры и лицевые счета':'Report 5 · электронные квитанции по источникам';
      $('inlineReportContent').innerHTML=paneTable(isR3?'Report 3':'Report 5',rows,fields);
    }
  }
  function openEditor(key,node){
    const row=state.data.summary.find(x=>x.key===key);if(!row||!row.editable)return;
    state.modal='editor';state.focusReturn=node;
    openShell('Ручной ввод показателя',`${monthNames[state.month-1]} ${state.year} · значение сохраняется отдельно для каждого месяца`,'НАСТРОЙКА ПОКАЗАТЕЛЯ');
    state.focusReturn=node;
    $('modalControls').innerHTML='<span class="tip">Ручные значения не рассчитываются SQL-запросами. В CRM-режиме сохраняются в отдельном файле на сервере приложения (не в БД).</span>';
    $('modalContent').innerHTML=`<form class="manual-form" id="manualForm"><h3>${esc(row.label)}</h3><p>${esc(row.source)}. Введите неотрицательное целое число или оставьте поле пустым, если информация пока отсутствует.</p><label for="manualValue">Количество</label><input id="manualValue" type="number" min="0" step="1" inputmode="numeric" placeholder="Не заполнено" value="${row.value??''}"><div class="manual-actions"><button class="btn outline" type="button" id="cancelManual">Отмена</button><button class="btn primary" type="submit" id="saveManual">Сохранить</button></div></form>`;
    $('cancelManual').addEventListener('click',closeModal);
    $('manualForm').addEventListener('submit',async e=>{
      e.preventDefault();const input=$('manualValue');const str=input.value.trim();
      if(str && (!/^\d+$/.test(str)||!Number.isSafeInteger(Number(str)))){toast('Введите целое число от 0');return;}
      const value=str===''?null:Number(str);$('saveManual').disabled=true;
      if(state.data.mode==='demo'){
        try{const saved=JSON.parse(localStorage.getItem(storageKey())||'{}');saved[key]=value;localStorage.setItem(storageKey(),JSON.stringify(saved));}catch(e){toast('Хранилище браузера недоступно; изменение не сохранится после обновления.');}
        row.value=value;state.data.total=state.data.summary.reduce((sum,x)=>sum+(x.value??0),0);state.data.activeUsers=state.data.total;state.data.modifiedDemo=true;closeModal();render();toast('Значение сохранено в браузере (демо)');
      }else{
        try{
          const response=await fetch('/api/manual',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({month:state.month,year:state.year,key,value})});
          if(!response.ok)throw new Error(`HTTP ${response.status}`);
          // SQL-отчёты уже загружены и не зависят от ручных значений.
          // После успешного PUT обновляем только текущий отчёт в памяти браузера,
          // без повторного GET /api/report и запросов к SQL Server.
          row.value=value;
          state.data.total=state.data.summary.reduce((sum,item)=>sum+(item.value??0),0);
          state.data.activeUsers=state.data.total;
          state.data.totalComplete=state.data.summary.every(item=>item.value!=null);
          closeModal();
          render();
          toast('Ручное значение сохранено без повторного запроса к CRM');
        }catch(error){toast('Не удалось сохранить: '+error.message);$('saveManual').disabled=false;}
      }
    });
    $('manualValue').focus();
  }
  function exportCsv(table,name){
    if(!table)return;
    const sanitizeCell=x=>{
      const text=String(x??'');const safe=/^\s*[=+\-@]/.test(text)?"'"+text:text;
      return '"'+safe.replace(/"/g,'""')+'"';
    };
    const contents='\uFEFF'+[table.headers,...table.rows].map(row=>row.map(sanitizeCell).join(';')).join('\r\n');
    const blob=new Blob([contents],{type:'text/csv;charset=utf-8'});
    const url=URL.createObjectURL(blob),link=h('a',{href:url,download:`lk-${name}-${state.year}-${String(state.month).padStart(2,'0')}.csv`});document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  function init(){
    mk($('month'),monthNames.map((x,i)=>`<option value="${i+1}" ${i===7?'selected':''}>${x}</option>`).join(''));
    const thisYear=new Date().getFullYear();const years=Array.from({length:Math.max(9,thisYear-2020+4)},(_,i)=>2020+i);
    mk($('year'),years.map(x=>`<option value="${x}" ${x===2026?'selected':''}>${x}</option>`).join(''));
    $('generate').addEventListener('click',load);
    $('month').addEventListener('change',invalidate);
    $('year').addEventListener('change',invalidate);
    $('month').addEventListener('keydown',e=>{if(e.key==='Enter')load();});$('year').addEventListener('keydown',e=>{if(e.key==='Enter')load();});
    $('searchActions').addEventListener('input',()=>{if(state.data)renderActions();});
    document.querySelectorAll('[data-report-tab]').forEach(btn=>btn.addEventListener('click',()=>{if(!state.data)return;state.inlineReport=btn.dataset.reportTab;renderInlineReport();}));
    $('openInlineModal').addEventListener('click',()=>{if(!state.data)return;openDetail(state.inlineReport==='report4'?'report4':'reports35',null,$('openInlineModal'));});
    $('exportInline').addEventListener('click',()=>{if(state.data)exportCsv(state.inlineMatrix,state.inlineReport);});
    $('exportSummary').addEventListener('click',()=>{if(!state.data)return;exportCsv({headers:['№','Действие','Кол-во','Источник'],rows:state.data.summary.map((x,i)=>[i+1,x.label,x.value??'',x.source])},'summary');});
    $('exportActions').addEventListener('click',()=>{if(!state.data)return;exportCsv({headers:['Действие','Количество'],rows:state.data.actions.map(x=>[x.name,x.count])},'actions');});
    $('closeModal').addEventListener('click',closeModal);$('closeModalBottom').addEventListener('click',closeModal);
    $('overlay').addEventListener('click',e=>{if(e.target===$('overlay'))closeModal();});
    window.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('overlay').classList.contains('hidden'))closeModal();if(e.key==='Tab'&&!$('overlay').classList.contains('hidden')){const nodes=[...$('overlay').querySelectorAll('button:not([disabled]),input:not([disabled]),select:not([disabled]),[tabindex="0"]')].filter(el=>el.offsetParent!==null);if(nodes.length){const first=nodes[0],last=nodes[nodes.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}}});
    invalidate();
  }
  document.addEventListener('DOMContentLoaded',init);
})();
