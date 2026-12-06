'use strict';

const siteOrigin = 'https://rsprince.ru';
const serviceSeo = {
  food: ['Фуд-фотограф в Архангельске', 'Фотосъёмка еды для меню, доставки и рекламы ресторанов. Примеры работ и стоимость съёмки от Рената Егорова.'],
  catalog: ['Каталожная и предметная фотосъёмка в Архангельске', 'Съёмка товаров, одежды на моделях и предметов для каталогов, интернет-магазинов и маркетплейсов. Примеры работ и условия.'],
  editorial: ['Имиджевая и рекламная съёмка для брендов в Архангельске', 'Фотосъёмка рекламных кампаний и лукбуков. Примеры брендовых серий, подготовка и условия работы с Ренатом Егоровым.'],
  personal: ['Индивидуальная фотосессия и контент для бизнеса в Архангельске', 'Персональные портреты и фотоконтент для соцсетей, сайта и презентации бизнеса. Примеры фотографий и условия съёмки.'],
  creative: ['Креатив и организация фотосъёмки в Архангельске', 'Разработка концепции, подбор команды, локации и реквизита для фотосъёмки. Условия подготовки проекта.']
};
const workKinds = {
  food:'Фуд-фотография', catalog:'Каталожная фотосъёмка', editorial:'Имиджевая фотосъёмка',
  personal:'Персональная и контентная фотосъёмка'
};

function seoRoutes(content) {
  return [
    {page:'home', label:'Главная'}, {page:'about', label:'Обо мне'},
    {page:'terms', label:'Все услуги'}, {page:'portfolio', label:'Всё портфолио'},
    ...Object.entries(content.conditions).map(([category, service]) =>
      ({page:'terms',category,label:'Услуга · '+service.title.join(' ')})),
    ...Object.entries(content.categories).map(([category,label]) =>
      ({page:'portfolio',category,label:'Портфолио · '+label})),
    ...content.shoots.map(shoot => ({page:'portfolio',category:shoot.category,id:shoot.id,label:'Съёмка · '+shoot.name}))
  ];
}

function seoText(value) {
  return String(value ?? '').replace(/\s+/g,' ').trim();
}

function pageMetadata(content, page, category, id, slugs = resolveSlugs(content.shoots), categorySlugs = resolveCategorySlugs(content)) {
  const pages = readPages(content);
  const name = seoText(pages.about.first+' '+pages.about.last);
  const shoot = id && content.shoots.find(item => item.id === id);
  const key = id ? 'shoot:'+id : [page,category].filter(Boolean).join(':');
  const section = page === 'portfolio' ? categorySlugs.get(category) : category;
  const segments = page === 'home' ? [] : [page,section,shoot && slugs.get(id)].filter(Boolean);
  const pathname = '/' + (segments.length ? segments.map(encodeURIComponent).join('/')+'/' : '');
  const url = siteOrigin+pathname;
  const kind = workKinds[category] || seoText(content.categories[category]) || 'Фотосъёмка';
  const service = page === 'terms' && category && content.conditions[category];
  const cover = shoot?.cover ||
    (service && servicePhotos(content.conditions,category)[0]) ||
    (page === 'portfolio' && content.shoots.find(item => !category || item.category === category)?.cover) ||
    (page === 'about' ? pages.about.image : pages.home.image);
  const image = siteOrigin+'/assets/'+encodeURIComponent(cover === 'hero-hd.jpg' ? 'hero-1280.jpg' : cover);

  let title = 'Фотограф в Архангельске — '+name;
  let description = 'Коммерческая и персональная фотосъёмка в Архангельске. Еда для ресторанов, каталоги, рекламные проекты и портреты. Портфолио и условия съёмки.';
  if (page === 'about') {
    title = name+' — фотограф в Архангельске';
    description = 'Опыт, клиенты и контакты фотографа '+name+'. Коммерческие и персональные съёмки в Архангельске, подготовка и организация проектов.';
  }
  if (page === 'terms') {
    [title,description] = service ? serviceSeo[category] ||
      [seoText(service.title.join(' '))+' — Архангельск', seoText([service.intro,...service.footer].join(' '))]
      : ['Услуги фотографа в Архангельске — '+name,'Виды фотосъёмки, стоимость и условия заказа. Фуд-фотография, каталоги, реклама и персональные фотосессии.'];
  }
  if (page === 'portfolio') {
    let caseName = seoText(shoot?.name);
    if (shoot) {
      const matching = content.shoots.filter(item => item.category === category && seoText(item.name) === caseName)
        .sort((a,b)=>slugs.get(a.id).localeCompare(slugs.get(b.id),'ru',{numeric:true}));
      const series = matching.findIndex(item=>item.id===id)+1;
      if (series>1) caseName += ' · серия '+series;
    }
    title = shoot ? caseName+' — '+kind : (category ? kind+' — портфолио' : 'Портфолио фотографа в Архангельске')+' — '+name;
    description = shoot ? seoText(shoot.description) || caseName+'. '+kind+' в портфолио фотографа '+name+'. Галерея кадров и похожие проекты.'
      : category ? kind+'. Избранные серии и примеры работ фотографа '+name+'.'
        : 'Избранные коммерческие и персональные фотосъёмки '+name+'. Каталоги, рекламные серии, еда и портреты.';
  }
  const fields = content.seo?.[key];
  title = seoText(fields?.title) || title;
  description = seoText(fields?.description) || description;

  const person = {'@type':'Person','@id':siteOrigin+'/#photographer',name,url:siteOrigin+'/about/',
    jobTitle:'Фотограф',email:'renatspaceprince@gmail.com',sameAs:['https://t.me/renatspaceprince','https://instagram.com/renatspaceprince__']};
  const graph = [];
  if (page === 'home' || page === 'about') graph.push(person);
  if (service) graph.push({'@type':'Service',name:seoText(service.title.join(' ')),description,url,image,
    provider:{'@id':person['@id']},areaServed:{'@type':'City',name:'Архангельск'}},person);
  if (segments.length) {
    const labels = [page === 'about' ? 'Обо мне' : page === 'terms' ? 'Услуги' : 'Портфолио',
      service ? seoText(service.title.join(' ')) : seoText(content.categories[category]),seoText(shoot?.name)];
    graph.push({'@type':'BreadcrumbList',itemListElement:[
      {'@type':'ListItem',position:1,name:'Главная',item:siteOrigin+'/'},
      ...segments.map((_,index)=>({'@type':'ListItem',position:index+2,name:labels[index],
        item:siteOrigin+'/'+segments.slice(0,index+1).map(encodeURIComponent).join('/')+'/'}))
    ]});
  }
  return {key,pathname,url,title,description,image,graph};
}

function seoMarkup({title,description,url,image,graph}) {
  const tag = (attribute,key,value) => `<meta data-page-seo ${attribute}="${key}" content="${escapeText(value)}">`;
  return [
    `<title data-page-seo>${escapeText(title)}</title>`,
    tag('name','description',description),
    `<link data-page-seo rel="canonical" href="${escapeText(url)}">`,
    ...Object.entries({type:'website',locale:'ru_RU',site_name:'spaceprince',title,description,url,image})
      .map(([key,value])=>tag('property','og:'+key,value)),
    `<script data-page-seo type="application/ld+json">${JSON.stringify({'@context':'https://schema.org','@graph':graph}).replace(/</g,'\\u003c')}</script>`
  ].join('\n');
}
