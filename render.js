'use strict';

// Text from the editor is escaped before insertion into HTML.
const escapeText = value => value.replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);
const heroVariants = {
  'hero-hd.jpg': {width:2048,height:2560,files:[['hero-480.jpg',480],['hero-800.jpg',800],['hero-1280.jpg',1280]]}
};

function createRenderer(contentData, rootPath, images = {}) {
  const { categories, shoots, conditions, allOrder } = JSON.parse(
    JSON.stringify(contentData), (_, value) => typeof value === 'string' ? escapeText(value) : value
  );
  const pages = JSON.parse(JSON.stringify(readPages(contentData)), (_, v) => typeof v === 'string' ? escapeText(v) : v);
  const lineBreaks = text => text.replace(/\n/g, '<br>');
  const shootsById = new Map(shoots.map(shoot => [shoot.id, shoot]));
  const orderedIds = new Set([...allOrder, ...shootsById.keys()]);
  const allWorks = Array.from(orderedIds, id => shootsById.get(id)).filter(Boolean);



  const selection = [
    ['personal', 'Заказать съёмку для себя / своего блога', 'Персональная съёмка'],
    ['catalog', 'Заполнить карточки товаров на сайте', 'Каталог товаров / МП'],
    ['editorial', 'Представить коллекцию или запустить рекламу', 'Имиджевая съёмка'],
    ['food', 'Обновить меню или снять рекламу ресторана', 'Фуд-фотография'],
  ].filter(([id]) => Object.hasOwn(conditions, id));

  const mainPages = [
    ['about', 'обо мне'],
    ['portfolio', 'портфолио'],
    ['terms', 'условия'],
  ];

  const slugs = resolveSlugs(contentData.shoots);
  const categorySlugs = resolveCategorySlugs(contentData);
  const path = (page, group, id) => rootPath + [page,page === 'portfolio' ? categorySlugs.get(group) : group,id && slugs.get(id)].filter(Boolean).map(encodeURIComponent).join('/') + (page ? '/' : '');
  const current = (active) => active ? ' aria-current="page"' : '';
  const list = (label, className, body) => `<nav class="${className}" aria-label="${label}">${body}</nav>`;
  const link = (href, label, active = false) => `<a href="${href}"${current(active)}>${label}</a>`;
  const lines = (items) => items.map(line => `<span>${line}</span>`).join(' ');
  const photo = (file, alt = '', lazy = false, hero = false) => {
    const asset = name => images[name] || rootPath+'assets/'+encodeURIComponent(name);
    const variants = hero && !images[file] && (contentData.imageVariants?.[file] || heroVariants[file]);
    const responsive = variants ? ` width="${variants.width}" height="${variants.height}" srcset="${variants.files.map(([name,width])=>asset(name)+' '+width+'w').join(', ')}" sizes="(max-width: 840px) 100vw, 50vw"` : '';
    return `<img class="photo" draggable="false" src="${asset(variants ? variants.files.at(-1)[0] : file)}" alt="${escapeText(contentData.imageAlt?.[file] || '') || alt}"${lazy ? ' loading="lazy"' : ''}${hero ? ' fetchpriority="high"' : ''}${responsive}>`;
  };

  const contactLinks = `<span class="contact-links">
    <a href="https://t.me/renatspaceprince" target="_blank" rel="noopener noreferrer">telegram</a>
    <a href="https://instagram.com/spaceprince__" target="_blank" rel="noopener noreferrer">Instagram</a>
    <a href="mailto:renatspaceprince@gmail.com">e-mail</a>
    </span>`;

  const contacts = `<address class="upper contacts">
    ${link(path(), pages.about.last+' '+pages.about.first)}
    ${contactLinks}
  </address>`;

  function mainNav(page) {
    return list('Главное меню', 'primary', mainPages.map(([id, label]) =>
      link(path(id), label, id === page)).join(''));
  }

  function categoryNav(page, category) {
    const terms = page === 'terms';
    const entries = terms ? Object.entries(conditions).filter(([id]) => id !== 'creative').map(([id,s]) => [id, categories[id] || s.title.join(' ')]) : Object.entries(categories);
    if (terms && conditions.creative) entries.unshift(['creative', 'креатив / организация']);
    return list('Разделы', 'upper categories', entries.map(([id, label]) =>
      link(path(page, id), label, id === category)).join(''));
  }

  function shootNav(category, shoot, works) {
    const links = [['', 'все'], ...works.map(({ id, name }) => [id, name])];
    const active = shoot ? shoot.id : '';
    return list('Съёмки в разделе', 'shoot-links', links.map(([id, name]) =>
      link(path('portfolio', category, id), name, id === active)).join(''));
  }

  function previewStrip(category) {
    const files=servicePhotos(conditions,category);
    if(!files.length)return '';
    const destination=path('portfolio',categories[category] ? category : '');
    return `<div class="more"><div class="strip">${files.map((file,i)=>link(destination,photo(file,'Открыть портфолио · '+conditions[category].title.join(' ')+', фото '+(i+1)))).join('')}</div>
      ${link(destination,'см. больше')}</div>`;

  }

  function photos(category, shoot, works, fromAll) {
    const all = !category || fromAll;
    const sections = Object.entries(categories).filter(([id]) => all || id !== category);
    if (!all) sections.unshift(['', 'все работы']);
    const termsPath = path('terms', Object.hasOwn(conditions,category) ? category : '');
    const nav = list('Разделы портфолио', 'portfolio-footer',
      sections.map(([id, label]) => link(path('portfolio', id), label)).join('') +
      '<a class="portfolio-terms m-action" href="'+termsPath+'">перейти к&nbsp;условиям</a>');
    const covers = items => items.map((item, index) => `<a class="cover" href="${path('portfolio', item.category, item.id)}" ${all ? 'data-from-all' : ''}
      aria-label="${categories[item.category]} · ${item.name}">${photo(item.cover, '', index > 1)}<span class="cover-name">${item.name}</span></a>`).join('');
    if (shoot) {
      const relatedTitles = { catalog: 'другие каталожные съёмки', editorial: 'другие имиджевые съёмки', food: 'другие фуд-съёмки', personal: 'другие персональные / контент съёмки' };
      const relatedTitle = all ? 'другие съёмки' : relatedTitles[category] || 'другие съёмки';
      const others = (all ? allWorks : works).filter(item => item.id !== shoot.id);
      return `<h1 class="visually-hidden">${shoot.name}</h1>
        <div class="photos shoot-grid" data-shoot="${shoot.id}">
          ${(shoot.frames || [shoot.cover]).map((file, index) => `<button type="button" class="frame-open" aria-haspopup="dialog">${photo(file, shoot.name + ', кадр ' + (index + 1), index > 1)}</button>`).join('')}
        </div>
        ${others.length ? '<section class="related-work"><h2>'+relatedTitle+'</h2><div class="photos all-grid">'+covers(others)+'</div></section>' : ''}${nav}`;
    }
    return `<h1 class="visually-hidden">${category ? categories[category] : 'все работы'}</h1>
      <div class="photos ${category ? 'category-grid' : 'all-grid'}">${covers(works)}</div>${nav}`;
  }

  function termsOverview() {
    return `<div class="terms-overview">
      <h1 class="serif">${lines(['Какую съёмку', 'выбрать?'])}</h1>
      <div class="term-options">
        ${selection.map(([id, title, type], index) => `<a href="${path('terms', id)}">
          <img class="arrow" src="./assets/terms-arrow-${index + 1}.svg" alt="">
          <span>${title}<small>${type}</small></span>
        </a>`).join('')}
      </div>
      <aside class="terms-contact">
        <h2>Не нашли подходящий формат?</h2>
        <p>${lines(['Свяжитесь со мной, я предложу формат под вашу задачу', 'и индивидуально рассчитаю стоимость.'])}</p>
      </aside>
    </div>`;
  }

  function serviceDescription(category, text) {
    return category === 'food' ? text.replace(/[,][ \t]*(?:\n[ \t]*)?(команда или модели)/i, ',<br>$1') : text;
  }
  function termsDetail(category) {
    const service = conditions[category];
    return `<article class="terms-detail" data-category="${category}">
      <header><a class="terms-back" href="${path('terms')}">назад к условиям</a><h1 class="serif">${lines(service.title)}</h1><p>${service.intro}</p></header>
      <div class="service-sections">
        ${service.sections.map(([title, description]) => `<section>
          <h2>${title}</h2><p>${serviceDescription(category,description)}</p>
        </section>`).join('')}
      </div>
      <footer>${service.footerTitle ? `<h2>${service.footerTitle}</h2>` : ''}${service.footer.map(text => `<p>${text}</p>`).join('')}</footer>
    </article>`;
  }

  const bookingButton = '<button class="booking-button" type="button" aria-haspopup="dialog" aria-controls="booking">заказать съемку</button>';

  const bio = pages.about;
  const servicesCopy = `<p>${lineBreaks(bio.services)}</p><p class="muted">${lineBreaks(bio.formats)}<span class="services-end">${bio.ending}</span></p>`;

  function about() {
    return `<div class="about-portrait">${photo(bio.image, bio.first+' '+bio.last)}</div>
      <div class="about-services">${servicesCopy}</div>
      <h1 class="about-name">${bio.first} <em>${bio.last}</em></h1>
      <div class="about-bottom"><div class="about-clients">
        <p>${lines(bio.experience.split('\n'))}</p>
        <p class="muted">${bio.clients}</p>
      </div>${bookingButton}</div>`;
  }

  function galleryTools(category, shoot) {
    const fallback = shoot ? path('portfolio', category) : category ? path('portfolio') : path();
    return '<div class="gallery-tools"><a class="back" href="'+fallback+'">назад</a><button type="button" class="view">вид</button></div>';
  }
  function desktopMarkup({page, category, shoot, fromAll}) {
    const works = category ? shoots.filter(item => item.category === category) : allWorks;
    let upper = contacts;
    let lower = '';
    let body = '';

    if (page === 'home') body = `<div class="hero">${photo(pages.home.image, '', false, true)}<h1>${pages.home.title}<span class="visually-hidden"> — фотограф в Архангельске</span></h1></div>`;
    if (page === 'about') body = about();
    if (page === 'portfolio') {
      upper = categoryNav(page, category);
      if (category) lower = shootNav(category, shoot, works);
      body = galleryTools(category, shoot) + photos(category, shoot, works, fromAll);
    }
    if (page === 'terms') {
      upper = categoryNav(page, category);
      if (category) lower = previewStrip(category);
      body = (category ? termsDetail(category) : termsOverview()) + bookingButton;
    }


    return `<div class="layout page-${page}">
      <aside class="sidebar">${mainNav(page)}${upper}${lower}${page === 'home' ? bookingButton : ''}</aside>
      <main id="content" class="content" tabindex="-1">${body}</main>
    </div>`;
  }
  return {categories, shoots, conditions, allWorks, pages, slugs, categorySlugs, path, photo, lineBreaks, selection,
    contactLinks, bio, servicesCopy, serviceDescription, photos, desktopMarkup};
}
