'use strict';
const owner = 'renatspaceprince';
const repo = '/repos/' + owner + '/r.s.portfolio-2026';
const branch = 'gh-pages';
const prefix = 'const portfolioContent = ';
const $ = id => document.getElementById(id);
let token = '', data, base, selected, service, mode = 'shoots', dirty = false;
let published, previewSnapshot;
let photos = {}, urls = {}, saved = Promise.resolve(), drag = null;
const db = new Promise((resolve,reject) => {
  const req = indexedDB.open('rs-portfolio-2026-editor',1);
  req.onupgradeneeded = () => req.result.createObjectStore('draft');
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});
async function storage(action, value) {
  const tx = (await db).transaction('draft',action === 'get' ? 'readonly' : 'readwrite');
  const store = tx.objectStore('draft');
  const req = action === 'get' ? store.get('current') : action === 'put' ? store.put(value,'current') : store.delete('current');
  return new Promise((resolve,reject) => {
    tx.oncomplete = () => resolve(req.result);
    tx.onabort = tx.onerror = () => reject(tx.error || Error('Ошибка сохранения черновика'));
  });
}
function status(text) { $('status').textContent = text; }
function change() {
  dirty = true;
  $('publish').disabled = false;
  status('Черновик · изменения ещё не опубликованы');
  saved = saved.catch(()=>{}).then(()=>storage('put',{data,base,photos}));
  saved.catch(()=>status('Браузеру не удалось сохранить черновик. Оставьте вкладку открытой до публикации.'));
}
async function api(path, method = 'GET', body) {
  const res = await fetch('https://api.github.com'+path,{method,cache:'no-store',
    headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','Content-Type':'application/json'},
    body:body === undefined ? undefined : JSON.stringify(body)});
  const result = await res.json();
  if (!res.ok) throw Error(res.status === 401 ? 'GitHub отклонил токен. Проверьте срок действия.' : 'GitHub '+res.status+' · '+result.message);
  return result;
}
function unbase64(s) { return new TextDecoder().decode(Uint8Array.from(atob(s),c=>c.charCodeAt(0))); }
function toBase64(bytes) {
  let s = '';
  for(let i=0;i<bytes.length;i+=8192) s+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(s);
}
const head = async () => (await api(repo+'/git/ref/heads/'+branch)).object.sha;
async function readContent(ref){
  const file=await api(repo+'/contents/content.js?ref='+encodeURIComponent(ref));
  const raw=unbase64(file.content);
  if(!raw.startsWith(prefix))throw Error('Не удалось прочитать данные сайта.');
  const content=JSON.parse(raw.slice(prefix.length).trim().replace(/;$/,''));
  content.pages=readPages(content);
  return content;
}
function mergeContent(old,local,remote,path=[]){
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  if(same(old,remote)||same(local,remote))return local;
  if(same(old,local))return remote;
  if(path.length===1 && path[0]==='shoots'){
    const keyed=list=>Object.fromEntries(list.map(s=>[s.id,s]));
    const items=mergeContent(keyed(old),keyed(local),keyed(remote),['Карточки съёмок']);
    const ids=list=>list.map(s=>s.id);
    return mergeContent(ids(old),ids(local),ids(remote),['Порядок съёмок']).map(id=>items[id]);
  }
  if([old,local,remote].every(v=>v && typeof v==='object' && !Array.isArray(v))){
    const result={};
    for(const key of new Set([...Object.keys(local),...Object.keys(remote)])){
      const value=mergeContent(old[key],local[key],remote[key],[...path,key]);
      if(value!==undefined)result[key]=value;
    }
    return result;
  }
  throw Error('Одно и то же поле изменено на сайте и в черновике («'+path.join(' / ')+'»). Черновик сохранён.');
}
$('auth').onsubmit = async e => {
  e.preventDefault();
  $('auth').querySelector('button').disabled=true;
  token=$('token').value.trim(); $('token').value='';
  try {
    const user=await api('/user');
    if(user.login.toLowerCase()!==owner) throw Error('Войдите как '+owner+'.');
    const info=await api(repo);
    if(!info.permissions?.push) throw Error('Для этого репозитория нужен доступ на запись.');
    const current=await head();
    data=await readContent(current);
    base=current;
    const draft=await storage('get');
    data.pages=readPages(data);
    published=structuredClone(data);
    if(draft){
      draft.data.pages=readPages(draft.data);
      const choice=await chooseDraft(draft);
      if(choice==='resume'){data=draft.data;photos=draft.photos;base=draft.base;dirty=true;}
    }
    data.pages=readPages(data);
    selected=data.shoots[0]?.id;service=Object.keys(data.conditions)[0];
    $('login').hidden=true;$('workspace').hidden=false;
    render();status(dirty?'Черновик восстановлен':'Открыта опубликованная версия');
  } catch(err){token='';status(err.message);}
  finally{$('auth').querySelector('button').disabled=false;}
};
$('logout').onclick=async()=>{try{await saved;location.reload();}catch{status('Не удалось сохранить черновик. Вкладка открыта.');}};
function describeChanges(target, before, after){
  target.replaceChildren();
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  function group(label,oldValues,newValues,name){
    for(const key of new Set([...Object.keys(oldValues),...Object.keys(newValues)])){
      const old=oldValues[key],now=newValues[key];
      if(same(old,now))continue;
      const heading=label+' · '+name(now??old);
      if(!old || !now || typeof now==='string'){
        el('p',heading+' — '+(old===undefined?'добавлено':now===undefined?'удалено':old+' → '+now),target);
        continue;
      }
      const details=el('details',null,target);
      el('summary',heading,details);
      const labels={category:'Категория',name:'Название',description:'Описание съёмки',slug:'Адрес',cover:'Обложка',frames:'Кадры',title:'Заголовок',intro:'Стоимость и вводный текст',sections:'Условия',footer:'Примечание',footerTitle:'Заголовок примечания',photos:'Фотографии'};
      for(const field of new Set([...Object.keys(old),...Object.keys(now)])){
        if(same(old[field],now[field]))continue;
        if(['photos','frames'].includes(field)){
          const fallback=field==='photos'?defaultServicePhotos[key]||[]:[old.cover];
          const a=old[field]||fallback,b=now[field]||[];
          el('p',labels[field]+' · '+a.length+' → '+b.length+' кадров'+(a.length===b.length?' (изменились состав или порядок)':''),details);
        }else if(field==='cover')el('p','Изменена обложка',details);
        else {
          const format=v=>Array.isArray(v)?v.flat().join(' · '):v||'—';
          el('p',(labels[field]||field)+' · '+format(old[field])+' → '+format(now[field]),details);
        }
      }
    }
  }
  group('Категория',before.categories,after.categories,v=>v);
  const keyed=items=>Object.fromEntries(items.map(item=>[item.id,item]));
  group('Съёмка',keyed(before.shoots),keyed(after.shoots),s=>s.name);
  group('Прайс',before.conditions,after.conditions,s=>s.title.join(' '));
  const seoLabels=Object.fromEntries(seoRoutes(after).map(route=>[
    pageMetadata(after,route.page,route.category,route.id).key,route.label
  ]));
  for(const key of new Set([...Object.keys(before.seo || {}),...Object.keys(after.seo || {})])){
    if(same(before.seo?.[key],after.seo?.[key]))continue;
    const details=el('details',null,target);
    el('summary','SEO · '+(seoLabels[key] || key),details);
    for(const [field,label] of [['title','Title'],['description','Description']]){
      const old=before.seo?.[key]?.[field],value=after.seo?.[key]?.[field];
      if(old!==value)el('p',label+' · '+(old || 'Автоматически')+' → '+(value || 'Автоматически'),details);
    }
  }
  for(const key of new Set([...Object.keys(before.imageAlt || {}),...Object.keys(after.imageAlt || {})])){
    if(before.imageAlt?.[key]!==after.imageAlt?.[key])el('p','Описание фото · '+(after.imageAlt?.[key] || 'сброшено'),target);
  }
  for(const [id,title] of [['home','Главная'],['about','Обо мне']]){
    for(const [key,value] of Object.entries(after.pages[id])){
      if(value===before.pages[id][key])continue;
      const label=pageFields[id].find(([k])=>k===key)?.[1] || 'Фотография';
      el('p',title+' · '+label+(key==='image'?' заменена':' — '+value),target);
    }
  }
  if(!same(before.allOrder,after.allOrder))el('p','Изменился список или порядок съёмок в портфолио',target);
  if(!target.children.length)el('p','Отличий от опубликованной версии нет.',target);
}
function chooseDraft(draft){
  const dialog=$('draftDialog');
  describeChanges($('draftList'),published,draft.data);
  $('draftNote').textContent=draft.base===base?'Изменения сохранены в этом браузере. Если открыть актуальную версию, прежний черновик сохранится до первой новой правки.':'Сайт обновился после создания черновика. Можно продолжить работу с черновиком. При публикации админка сравнит изменения.';
  $('draftPreview').onclick=()=>review(draft.data,draft.photos);
  return new Promise(resolve=>{
    dialog.oncancel=e=>e.preventDefault();
    for(const choice of ['resume','fresh'])$(choice).onclick=()=>{dialog.close();resolve(choice);};
    dialog.showModal();
  });
}
function review(content,blobs){
  describeChanges($('reviewList'),published,content);
  const images=Object.fromEntries(Object.entries(blobs).map(([key,blob])=>[key,URL.createObjectURL(blob)]));
  previewSnapshot={data:structuredClone(content),images};
  const page=mode==='seo' ? currentSeoRoute(content).pathname.slice(1) :
    mode==='price'?'terms/'+(service||''):mode==='about'?'about':mode==='home'?'':'portfolio';
  $('previewFrame').src='../?preview=draft'+(page?'&route='+encodeURIComponent(page):'');
  $('reviewDialog').showModal();
}
window.getPortfolioPreview=source=>source===$('previewFrame').contentWindow?previewSnapshot:null;
$('review').onclick=()=>review(data,photos);
$('closeReview').onclick=()=>$('reviewDialog').close();
$('reviewDialog').onclose=()=>{
  $('previewFrame').removeAttribute('src');
  for(const url of Object.values(previewSnapshot.images))URL.revokeObjectURL(url);
  previewSnapshot=null;
};
function el(tag,text,parent) {
  const n=document.createElement(tag);
  if(text!=null)n.textContent=text;
  if(parent)parent.append(n);
  return n;
}
function button(parent,text,fn,disabled=false) {
  const b=el('button',text,parent);b.type='button';b.onclick=fn;b.disabled=disabled;return b;
}
function field(parent,label,value,set,multi=false) {
  const l=el('label',label,parent),input=el(multi?'textarea':'input',null,l);
  input.value=value??'';input.oninput=()=>{set(input.value);change();};return input;
}
function controls(parent){const n=el('div',null,parent);n.className='controls';return n;}
function move(arr,from,to){if(to!==from && to>=0 && to<arr.length)arr.splice(to,0,arr.splice(from,1)[0]);}
function ordered(node,kind,index,onMove){
  node.draggable=true;
  node.ondragstart=e=>{drag={kind,index};e.dataTransfer.setData('text/plain',kind);};
  node.ondragend=()=>{drag=null;};
  node.ondragover=e=>{if(drag?.kind===kind)e.preventDefault();};
  node.ondrop=e=>{e.preventDefault();if(drag?.kind===kind)onMove(drag.index,index);drag=null;};
}
function reorderShoots(from,to){
  move(data.shoots,from,to);
  data.allOrder=data.shoots.map(s=>s.id);
  change();render();
}
let query = '';
const folded = new Set();
async function asWebP(file) {
  const bitmap = await createImageBitmap(file);
  try {
    const longSide = Math.max(bitmap.width, bitmap.height);
    const targetBytes = 600_000;
    if (file.type === 'image/webp' && longSide <= 2400 && file.size <= targetBytes) {
      const header = await file.slice(0, 12).text();
      if (header.startsWith('RIFF') && header.endsWith('WEBP')) return file;
    }
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (!context) throw Error('Недостаточно памяти для обработки фотографии.');
    let result;
    for (const limit of [2400, 1920, 1500]) {
      const scale = Math.min(1, limit / longSide);
      const width = Math.max(1, Math.round(bitmap.width * scale));
      const height = Math.max(1, Math.round(bitmap.height * scale));
      if (result && width === canvas.width && height === canvas.height) continue;
      canvas.width = width;
      canvas.height = height;
      context.imageSmoothingQuality = 'high';
      context.drawImage(bitmap, 0, 0, width, height);
      for (const quality of [0.88, 0.82]) {
        result = await new Promise(resolve => canvas.toBlob(resolve, 'image/webp', quality));
        if (result?.type !== 'image/webp') {
          throw Error('Браузер не смог создать WebP. Откройте панель в Arc или Chrome.');
        }
        if (result.size <= targetBytes) return result;
      }
    }
    return result;
  } finally {
    bitmap.close();
  }
}
function imageUrl(file) {
  if (photos[file] && !urls[file]) urls[file] = URL.createObjectURL(photos[file]);
  return urls[file] || '../assets/' + encodeURIComponent(file);
}
function openEditor() {
  render();
  if (matchMedia('(max-width: 760px)').matches) $('edit').scrollIntoView({block:'start'});
}
function frameDrag(card, handle, index, reorder) {
  handle.onpointerdown = event => {
    if (event.button !== 0) return;
    handle.setPointerCapture(event.pointerId);
    card.classList.add('moving');
    let target;
    function track(e) {
      if (e.clientY > innerHeight - 64) window.scrollBy(0, 24);
      if (e.clientY < 64) window.scrollBy(0, -24);
      target?.classList.remove('target');
      target = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-frame]');
      target?.classList.add('target');
    }
    function finish(e) {
      handle.onpointermove = handle.onpointerup = handle.onpointercancel = handle.onlostpointercapture = null;
      target?.classList.remove('target');card.classList.remove('moving');
      if (e.type === 'pointerup' && target && target !== card) reorder(index,Number(target.dataset.frame));
    }
    handle.onpointermove = track;
    handle.onpointerup = handle.onpointercancel = handle.onlostpointercapture = finish;
  };
  handle.onkeydown = e => {
    if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    const next=index+(['ArrowLeft','ArrowUp'].includes(e.key)?-1:1);
    if (!card.parentNode.children[next]) return;
    reorder(index,next);
    document.querySelector('[data-frame="'+next+'"] .grip')?.focus();
  };
}
const pageFields = {
  home: [['title','Заголовок на компьютере'],['mobileTitle','Заголовок на телефоне',true]],
  about: [['first','Имя'],['last','Фамилия'],['services','Описание деятельности',true],
    ['formats','Форматы съёмок',true],['ending','Заключительная строка'],['experience','Об опыте',true],['clients','Проекты и клиенты',true]]
};
function drawPage(panel) {
  const page=data.pages[mode];
  el('h2',mode==='home'?'Главная':'Обо мне',panel);
  for(const [key,label,multi] of pageFields[mode]) field(panel,label,page[key],v=>page[key]=v,multi);
  const label=el('label',mode==='home'?'Обложка главной':'Портрет',panel);
  const preview=el('img',null,label);preview.className='page-preview';preview.alt='';preview.src=imageUrl(page.image);
  const altField=el('div',null,panel);
  drawImageAlt(altField,page.image);
  const input=el('input',null,label);input.type='file';input.accept='image/jpeg,image/png,image/webp';
  input.onchange=async()=>{
    const file=input.files[0];if(!file)return;
    $('workspace').inert=true;
    try {
      if(file.size>25*1024*1024)throw Error('Выберите фотографию до 25 МБ.');
      const blob=await asWebP(file), key=crypto.randomUUID()+'.webp';
      if(mode==='home')await prepareHero(key,blob);
      photos[key]=blob;page.image=key;preview.src=imageUrl(key);change();
      altField.replaceChildren();drawImageAlt(altField,key);
    } catch(err){status(err.message);}finally{$('workspace').inert=false;input.value='';}
  };
}
async function prepareHero(key,blob){
  const bitmap=await createImageBitmap(blob);
  try{
    const canvas=document.createElement('canvas'), context=canvas.getContext('2d');
    if(!context)throw Error('Не удалось подготовить обложку для мобильных устройств.');
    const variants={width:bitmap.width,height:bitmap.height,files:[]};
    for(const width of [480,800,1280]){
      if(width>=bitmap.width)break;
      canvas.width=width;canvas.height=Math.round(bitmap.height*width/bitmap.width);
      context.drawImage(bitmap,0,0,canvas.width,canvas.height);
      const variant=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',0.8));
      if(variant?.type!=='image/webp')throw Error('Не удалось подготовить обложку для мобильных устройств.');
      const name=key.replace('.webp','-'+width+'.webp');
      photos[name]=variant;variants.files.push([name,width]);
    }
    if(!variants.files.length || bitmap.width<=1280)variants.files.push([key,bitmap.width]);
    (data.imageVariants ??= {})[key]=variants;
  }finally{bitmap.close();}
}
function drawImageAlt(parent,key){
  if(!key)return;
  field(parent,'ALT · что на фотографии',data.imageAlt?.[key] || '',value=>{
    const captions=data.imageAlt ??= {};
    if(value.trim())captions[key]=value;
    else delete captions[key];
  });
}
let selectedSeo='home';
function currentSeoRoute(content){
  const routes=seoRoutes(content).map(route=>({...pageMetadata(content,route.page,route.category,route.id),label:route.label}));
  return routes.find(route=>route.key===selectedSeo) || routes[0];
}
function drawSeo(panel){
  el('h2','SEO',panel);
  const label=el('label','Страница',panel), select=el('select',null,label);
  const metadata=currentSeoRoute(data);
  for(const route of seoRoutes(data)){
    const {key}=pageMetadata(data,route.page,route.category,route.id);
    el('option',route.label,select).value=key;
  }
  select.value=metadata.key;
  select.onchange=()=>{selectedSeo=select.value;render();};
  const overrides=data.seo?.[metadata.key] || {};
  const update=(key,value)=>{
    const values=data.seo ??= {};
    const fields=values[metadata.key] ??= {};
    if(value.trim())fields[key]=value;
    else delete fields[key];
    if(!Object.keys(fields).length)delete values[metadata.key];
    const updated=currentSeoRoute(data);
    snippetTitle.textContent=updated.title;
    snippetDescription.textContent=updated.description;
  };
  field(panel,'Title',overrides.title || '',value=>update('title',value)).placeholder=metadata.title;
  field(panel,'Description',overrides.description || '',value=>update('description',value),true).placeholder=metadata.description;
  el('h3','Пример сниппета',panel);
  const snippet=el('div',null,panel);snippet.className='seo-snippet';
  el('small',metadata.url,snippet);
  const snippetTitle=el('strong',metadata.title,snippet);
  const snippetDescription=el('p',metadata.description,snippet);
}
function addCategory() {
  if(createCategory()){change();render();}
}
function createCategory() {
  const name=prompt('Название новой категории')?.trim();
  if(!name)return;
  const id='cat-'+crypto.randomUUID();
  data.categories[id]=name;
  (data.categorySlugs ??= {})[id]=resolveCategorySlugs(data).get(id);
  return id;
}
function deleteCategory(id) {
  const count=data.shoots.filter(s=>s.category===id).length;
  if(!confirm('Удалить категорию «'+data.categories[id]+'» из портфолио? Съёмок в ней: '+count+'. Они также исчезнут после публикации.'))return;
  const removed=new Set(data.shoots.filter(s=>s.category===id).map(s=>s.id));
  data.shoots=data.shoots.filter(s=>!removed.has(s.id));
  data.allOrder=data.allOrder.filter(id=>!removed.has(id));
  delete data.categories[id];
  if(data.categorySlugs)delete data.categorySlugs[id];
  if(removed.has(selected))selected=data.shoots[0]?.id;
  change();render();
}
function drawMenu() {
  const menu=$('menu');menu.replaceChildren();
  menu.hidden=Object.hasOwn(pageFields,mode)||mode==='seo';
  menu.parentElement.classList.toggle('page-editor',menu.hidden);
  if(menu.hidden)return;
  if(mode==='price'){
    el('h2','Виды съёмок',menu);
    for(const [id,s] of Object.entries(data.conditions)){
      const b=button(menu,s.title.join(' '),()=>{service=id;openEditor();});
      b.setAttribute('aria-pressed',id===service);
    }
    return;
  }
  el('h2','Съёмки',menu);
  const search=el('input',null,menu); search.type='search';search.placeholder='Поиск съёмки или категории';search.ariaLabel=search.placeholder;search.value=query;
  button(menu,'+ Новая съёмка',()=>{
    const s={id:crypto.randomUUID(),category:Object.keys(data.categories)[0],name:'Новая съёмка',cover:'',frames:[]};
    data.shoots.push(s);data.allOrder.push(s.id);selected=s.id;query='';folded.delete(s.category);change();openEditor();
  },!Object.keys(data.categories).length);
  button(menu,'+ Категория',addCategory);
  const groups=el('div',null,menu);
  function filter() {
    groups.replaceChildren();
    const term=query.trim().toLocaleLowerCase('ru');
    for (const [id,label] of Object.entries(data.categories)) {
      const matches=data.shoots.filter(s=>s.category===id && (label+' '+s.name).toLocaleLowerCase('ru').includes(term));
      if (term && !matches.length && !label.toLowerCase().includes(term)) continue;
      const section=el('details',null,groups);section.open=!!term || !folded.has(id);
      section.ontoggle=()=>{if (!term && section.isConnected) section.open?folded.delete(id):folded.add(id);};
      const summary=el('summary',label,section);el('small',String(matches.length),summary);
      button(section,'Удалить категорию',()=>deleteCategory(id));
      for (const s of matches) {
        const b=button(section,'',()=>{selected=s.id;openEditor();});
        if(s.cover){const img=el('img',null,b);img.alt='';img.src=imageUrl(s.cover);}
        el('span',s.name||'Без названия',b);b.setAttribute('aria-pressed',s.id===selected);
        ordered(b,'shoot',data.shoots.indexOf(s),reorderShoots);
      }
    }
    if(!groups.children.length)el('p',term?'Съёмок по этому запросу нет.':'Добавьте первую съёмку.',groups);
  }
  search.oninput=()=>{query=search.value;filter();};
  filter();
}
function render() {
  drawMenu();const panel=$('edit');panel.replaceChildren();
  $('publish').disabled=!dirty;
  $('shootTab').setAttribute('aria-pressed',mode==='shoots');$('priceTab').setAttribute('aria-pressed',mode==='price');
  $('seoTab').setAttribute('aria-pressed',mode==='seo');
  for(const id of Object.keys(pageFields))$(id+'Tab').setAttribute('aria-pressed',mode===id);
  if(mode==='seo'){drawSeo(panel);return;}
  if(Object.hasOwn(pageFields,mode)){drawPage(panel);return;}
  if(mode==='price'){drawPrice(panel);return;}
  const index=data.shoots.findIndex(s=>s.id===selected),s=data.shoots[index];
  if(!s)return;
  const title=el('h2',s.name,panel);
  field(panel,'Название съёмки',s.name,v=>{
    if(!s.slug && published.shoots.some(shoot=>shoot.id===s.id))s.slug=resolveSlugs(data.shoots).get(s.id);
    s.name=v;title.textContent=v||'Без названия';updateSlug();drawMenu();
  });
  field(panel,'Описание съёмки',s.description,v=>{s.description=v;},true)
    .placeholder='Короткий текст над фотографиями';
  const slugInput=field(panel,'Адрес съёмки',s.slug || '',v=>{s.slug=v;updateSlug();});
  const slugPreview=el('small','',panel);
  function updateSlug(){
    const slug=resolveSlugs(data.shoots).get(s.id);
    slugInput.placeholder=slug;
    slugPreview.textContent='/portfolio/'+resolveCategorySlugs(data).get(s.category)+'/'+slug+'/';
  }
  updateSlug();
  const l=el('label','Категория',panel),select=el('select',null,l);
  for(const [key,label] of Object.entries(data.categories)){const o=el('option',label,select);o.value=key;}
  select.value=s.category;select.onchange=()=>{s.category=select.value;folded.delete(s.category);updateSlug();change();drawMenu();};
  const tools=controls(panel);
  button(tools,'+ Категория',()=>{const key=createCategory();if(!key)return;
    s.category=key;change();render();});
  button(tools,'Съёмку выше',()=>reorderShoots(index,index-1),index===0);
  button(tools,'Съёмку ниже',()=>reorderShoots(index,index+1),index===data.shoots.length-1);
  button(tools,'Удалить съёмку',()=>{if(!confirm('Убрать съёмку из портфолио при следующей публикации?'))return;
    data.shoots.splice(index,1);data.allOrder=data.allOrder.filter(id=>id!==s.id);selected=data.shoots[0]?.id;change();render();});
  const frames=s.frames??[s.cover];
  el('h3','Фотографии',panel);
  const drop=el('label',null,panel);drop.className='drop';el('strong','Добавить фотографии',drop);el('small','Перетащите файлы сюда или выберите на устройстве',drop);const upload=el('input',null,drop);upload.type='file';upload.multiple=true;upload.accept='image/jpeg,image/png,image/webp';upload.setAttribute('aria-label','Добавить фотографии');
  upload.onchange=()=>addFiles([...upload.files]);
  drop.ondragover=e=>{if(e.dataTransfer.types.includes('Files')){e.preventDefault();drop.classList.add('over');}};
  drop.ondragleave=()=>drop.classList.remove('over');
  drop.ondrop=e=>{e.preventDefault();drop.classList.remove('over');if(e.dataTransfer.files.length)addFiles([...e.dataTransfer.files]);};
  async function addFiles(files){$('workspace').inert=true;
    try{for(const f of files){
      const ext={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[f.type];
      if(!ext || f.size>25*1024*1024)throw Error('Выберите JPEG, PNG или WebP до 25 МБ на фотографию.');
      status('Подготовка WebP · '+f.name);
      const webp=await asWebP(f);
      const key=crypto.randomUUID()+'.webp';photos[key]=webp;frames.push(key);s.frames=frames;if(!s.cover)s.cover=key;change();
    }}catch(e){status(e.message);}finally{$('workspace').inert=false;render();}
  };
  const grid=el('div',null,panel);grid.className='grid';
  function reorder(from,to){move(frames,from,to);s.frames=frames;change();render();}
  frames.forEach((file,i)=>{
    const card=el('div',null,grid);card.className='card';card.dataset.frame=i;
    const img=el('img',null,card);img.draggable=false;img.alt='Кадр '+(i+1);
    img.src=imageUrl(file);
    el('small',(i+1)+(file===s.cover?' · Обложка':''),card);
    drawImageAlt(card,file);
    const c=controls(card);
    const handle=button(card,'⠿',()=>{});handle.className='grip';
    handle.ariaLabel='Перетащить кадр '+(i+1);handle.title='Перетащите кадр или используйте клавиши со стрелками';
    frameDrag(card,handle,i,reorder);
    ordered(img,'frame',i,reorder);
    button(c,'Обложка',()=>{s.cover=file;change();render();},file===s.cover);
    button(c,'Убрать',()=>{frames.splice(i,1);s.frames=frames;if(!frames.includes(s.cover))s.cover=frames[0]||'';change();render();});
  });
}
function drawServicePhotos(panel,serviceId,serviceData){
  const files=[...servicePhotos(data.conditions,serviceId)];
  const save=()=>{serviceData.photos=files;change();render();};
  el('h3','Фотографии в условиях',panel);
  const label=el('label','Добавить фотографии',panel);
  const upload=el('input',null,label);upload.type='file';upload.multiple=true;upload.accept='image/jpeg,image/png,image/webp';
  async function importFiles(batch,index){
    $('workspace').inert=true;
    try {
      const converted=[];
      for(const file of batch){
        if(!['image/jpeg','image/webp','image/png'].includes(file.type)||file.size>25*1024*1024)throw Error('Выберите JPEG, PNG или WebP до 25 МБ.');
        converted.push(await asWebP(file));
      }
      const names=converted.map(blob=>{const key=crypto.randomUUID()+'.webp';photos[key]=blob;return key;});
      files.splice(index,index===files.length?0:1,...names);
      save();
    }catch(err){status(err.message);}finally{$('workspace').inert=false;}
  }
  upload.onchange=()=>{if(upload.files.length)importFiles([...upload.files],files.length);};
  const grid=el('div',null,panel);grid.className='grid';
  files.forEach((name,index)=>{
    const card=el('div',null,grid);card.className='card';card.dataset.frame=index;
    const img=el('img',null,card);img.src=imageUrl(name);img.alt='Фото '+(index+1);img.draggable=false;
    drawImageAlt(card,name);
    const grip=button(card,'⠿',()=>{});grip.className='grip';grip.ariaLabel='Переместить фото '+(index+1);
    frameDrag(card,grip,index,(from,to)=>{move(files,from,to);save();});
    const actions=controls(card),replace=el('input',null,actions);
    replace.type='file';replace.accept=upload.accept;replace.hidden=true;
    replace.onchange=()=>{if(replace.files.length)importFiles([...replace.files],index);};
    button(actions,'Заменить',()=>replace.click());
    button(actions,'Убрать',()=>{files.splice(index,1);save();});
  });
}
function drawPrice(panel){
  const s=data.conditions[service];
  if(!s){el('p','В прайсе пока нет категорий.',panel);return;}
  el('h2',s.title.join(' '),panel);
  el('h3','Название и стоимость',panel);
  field(panel,'Заголовок · каждая строка отдельно',s.title.join('\n'),v=>{s.title=v.split('\n');drawMenu();},true);
  field(panel,'Стоимость и вводный текст',s.intro,v=>s.intro=v,true);
  el('h3','Условия съёмки',panel);
  s.sections.forEach((pair,i)=>{
    const n=el('details',null,panel);n.className='block';n.open=i===0||!pair[0];const heading=el('summary',pair[0]||'Новый блок',n);
    field(n,'Подзаголовок',pair[0],v=>{pair[0]=v;heading.textContent=v||'Новый блок';});
    field(n,'Описание',pair[1],v=>pair[1]=v,true);
    button(n,'Удалить блок',()=>{s.sections.splice(i,1);change();render();});
  });
  button(panel,'+ Блок прайса',()=>{s.sections.push(['','']);change();render();});
  el('h3','Примечание',panel);
  field(panel,'Заголовок примечания',s.footerTitle,v=>s.footerTitle=v||null);
  field(panel,'Примечание · пустая строка разделяет абзацы',s.footer.join('\n\n'),v=>s.footer=v.split('\n\n'),true);
  drawServicePhotos(panel,service,s);
  button(panel,'Удалить категорию прайса',()=>{
    if(!confirm('Удалить «'+s.title.join(' ')+'» из прайса при публикации?'))return;
    delete data.conditions[service];service=Object.keys(data.conditions)[0];change();render();
  });
}
for(const id of Object.keys(pageFields))$(id+'Tab').onclick=()=>{mode=id;render();};
$('shootTab').onclick=()=>{mode='shoots';render();};
$('priceTab').onclick=()=>{mode='price';render();};
$('seoTab').onclick=()=>{mode='seo';render();};
$('publish').onclick=async()=>{
  $('workspace').inert=true;
  try{
    for(const s of data.shoots)if(!s.name.trim()||!s.cover)throw Error('Добавьте название и фотографию для каждой съёмки.');
    if(Object.values(data.conditions).some(s=>!s.title.join('').trim()))throw Error('Заполните заголовок каждого раздела прайса.');
    await saved.catch(()=>{});
    const current=await head();
    let next=data, previous=published;
    if(current!==base){
      const [old,remote]=await Promise.all([readContent(base),readContent(current)]);
      previous=remote;
      next=mergeContent(old,data,remote);
      if(next.shoots.some(s=>!Object.hasOwn(next.categories,s.category)))
        throw Error('Категория одной из съёмок удалена в другой версии. Черновик сохранён.');
    }
    const [parent,template]=await Promise.all([
      api(repo+'/git/commits/'+current),api(repo+'/contents/index.html?ref='+current)
    ]);
    const entries=staticPageChanges(unbase64(template.content),previous,next);
    const used=new Set(next.shoots.flatMap(s=>[s.cover,...(s.frames||[])]));
    for(const service of Object.values(next.conditions))for(const file of service.photos || [])used.add(file);
    for(const page of Object.values(next.pages)){
      used.add(page.image);
      for(const [name] of next.imageVariants?.[page.image]?.files || [])used.add(name);
    }
    const files=Object.entries(photos).filter(([name])=>used.has(name));
    for(const [i,[name,file]] of files.entries()){
      status('Загрузка фотографии '+(i+1)+' из '+files.length);
      const blob=await api(repo+'/git/blobs','POST',{content:toBase64(new Uint8Array(await file.arrayBuffer())),encoding:'base64'});
      entries.push({path:'assets/'+name,type:'blob',mode:'100644',sha:blob.sha});
    }
    status('Сохранение версии в GitHub…');
    entries.push({path:'content.js',type:'blob',mode:'100644',content:prefix+JSON.stringify(next,null,2)+';\n'});
    const version=crypto.randomUUID();
    entries.push({path:'deployment.json',type:'blob',mode:'100644',content:JSON.stringify({version})+'\n'});
    const tree=await api(repo+'/git/trees','POST',{base_tree:parent.tree.sha,tree:entries});
    const commit=await api(repo+'/git/commits','POST',{message:'Обновить портфолио и прайс',tree:tree.sha,parents:[current]});
    await api(repo+'/git/refs/heads/'+branch,'PATCH',{sha:commit.sha,force:false});
    base=commit.sha;data=next;render();published=structuredClone(data);dirty=false;await storage('delete');
    // Keep object URLs available while Pages is building this version.
    photos={};$('publish').disabled=true;
    status('Версия сохранена в GitHub. Проверяем обновление сайта…');
    watchDeployment(commit.sha,version);
  }catch(err){status(err.message);}finally{$('workspace').inert=false;}
};
async function watchDeployment(commit,version){
  for(let attempt=0;attempt<24 && base===commit && !dirty;attempt++){
    await new Promise(resolve=>setTimeout(resolve,5000));
    try{
      const response=await fetch(siteOrigin+'/deployment.json?check='+Date.now(),{cache:'no-store'});
      if(response.ok && (await response.json()).version===version){
        if(base===commit && !dirty)status('Сайт обновлён.');
        return;
      }
    }catch{}
  }
  if(base===commit && !dirty)status('Версия сохранена в GitHub. Обновление сайта ещё не подтверждено.');
}
