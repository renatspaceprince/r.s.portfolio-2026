import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createContext, runInContext } from 'node:vm';

const source = dirname(fileURLToPath(import.meta.url));
const output = process.argv[2];
if (!output) throw new Error('Usage: node site/build-static.mjs OUTPUT [CONTENT_FILE]');
const contentFile = process.argv[3] || join(source,'content.js');
const context = createContext({template:await readFile(join(source,'index.html'),'utf8')});
for (const file of ['slugs.js','pages.js','render.js','seo.js','static-pages.js']) {
  runInContext(await readFile(join(source,file),'utf8'),context,{filename:file});
}
runInContext(await readFile(contentFile,'utf8'),context,{filename:contentFile});
const pages = runInContext('buildStaticPages(template,portfolioContent)',context);
for (const [file,html] of pages) {
  const target=resolve(output,file);
  await mkdir(dirname(target),{recursive:true});
  await writeFile(target,html);
}
console.log(`Generated ${pages.size-2} HTML pages, sitemap.xml and robots.txt in ${resolve(output)}`);
