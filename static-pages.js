'use strict';

function buildStaticPages(template, content) {
  const renderer = createRenderer(content,'/');
  const files = new Map(), urls = [];
  const authored = /<!-- content:start -->[\s\S]*?<!-- content:end -->/;
  const head = /<!-- seo:start -->[\s\S]*?<!-- seo:end -->/;
  if (!authored.test(template) || !head.test(template)) throw Error('В HTML-шаблоне не найдены области для сборки.');
  const contentKey = JSON.stringify({...content,pages:readPages(content)});
  let version = 2166136261;
  for(let i=0;i<contentKey.length;i++)version=Math.imul(version^contentKey.charCodeAt(i),16777619);
  template=template.replace(/src="\.\/content\.js(?:\?v=[a-z0-9]+)?"/, 'src="./content.js?v='+(version>>>0).toString(36)+'"');
  for (const {page,category,id} of seoRoutes(content)) {
    const metadata = pageMetadata(content,page,category,id,renderer.slugs,renderer.categorySlugs);
    const {pathname,url} = metadata;
    const filename = pathname.slice(1)+'index.html';
    if (files.has(filename)) throw Error('Дублирующийся адрес страницы: '+pathname);
    const shoot = id && renderer.shoots.find(item => item.id === id);
    const body = renderer.desktopMarkup({page,category,shoot,fromAll:false})
      .replace(/(<[^>]+>)|[^<]+/g, (part, tag) => tag ? part : bindCopy(part));
    files.set(filename,template.replace(head,()=>`<!-- seo:start -->
  <meta name="application-name" content="spaceprince" data-seo-anchor>
  ${seoMarkup(metadata)}
  <!-- seo:end -->`).replace(authored,()=>`<!-- content:start -->
  <div id="site" data-static-page="${pathname}" data-metadata-page="${pathname}">${body}</div>
  <!-- content:end -->`));
    urls.push(url);
  }
  files.set('sitemap.xml','<?xml version="1.0" encoding="UTF-8"?>\n'+
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+
    urls.map(url=>'  <url><loc>'+escapeText(url)+'</loc></url>').join('\n')+'\n</urlset>\n');
  files.set('robots.txt','User-agent: *\nAllow: /\nSitemap: '+siteOrigin+'/sitemap.xml\n');
  return files;
}

function staticPageChanges(template, previous, next) {
  const before = buildStaticPages(template,previous);
  const after = buildStaticPages(template,next);
  const changes = [];
  for (const [path,content] of after) {
    if (before.get(path) !== content) changes.push({path,mode:'100644',type:'blob',content});
  }
  for (const path of before.keys()) {
    if (!after.has(path)) changes.push({path,mode:'100644',type:'blob',sha:null});
  }
  return changes;
}
