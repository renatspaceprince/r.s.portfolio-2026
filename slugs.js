'use strict';
const translit = Object.fromEntries([...('абвгдеёжзийклмнопрстуфхцчшщъыьэюя')].map((c,i) =>
  [c,'a b v g d e yo zh z i y k l m n o p r s t u f kh ts ch sh shch _ y _ e yu ya'.split(' ')[i]]));
function shootSlug(text) {
  return text.toLowerCase().replace(/[а-яё]/g,c=>translit[c].replace('_','')).normalize('NFKD')
    .replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
}
function resolveSlugs(items) {
  const result=new Map(), used=new Set();
  for(const item of [...items].sort((a,b)=>Number(!!b.slug)-Number(!!a.slug))) {
    const stem=shootSlug(item.slug || item.name) || 'shoot';
    let slug=stem, n=2;
    while(used.has(item.category+'/'+slug))slug=stem+'-'+n++;
    used.add(item.category+'/'+slug);
    result.set(item.id,slug);
  }
  return result;
}

function resolveCategorySlugs(content) {
  const entries = Object.entries(content.categories);
  const stored = content.categorySlugs || {};
  const result = new Map(), used = new Set(entries.map(([id])=>id));
  for (const [id] of entries) if (!id.startsWith('cat-')) result.set(id,id);
  const custom = entries.filter(([id])=>!result.has(id))
    .sort(([a],[b])=>Number(Object.hasOwn(stored,b))-Number(Object.hasOwn(stored,a)));
  for (const [id,label] of custom) {
    const stem = shootSlug(stored[id] || label) || 'portfolio';
    let slug = stem, n = 2;
    while (used.has(slug)) slug = stem+'-'+n++;
    used.add(slug);
    result.set(id,slug);
  }
  return result;
}
