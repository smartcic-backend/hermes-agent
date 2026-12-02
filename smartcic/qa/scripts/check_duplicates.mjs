import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';

function walk(dir) {
  let results = [];
  const list = fs.readdirSync(dir);
  list.forEach(file => {
    const fullPath = path.join(dir, file);
    const stat = fs.statSync(fullPath);
    if (stat && stat.isDirectory()) {
      results = results.concat(walk(fullPath));
    } else {
      results.push(fullPath);
    }
  });
  return results;
}

const pngs = walk('./員工/文件員/docs-capture/資產管理').filter(f => f.endsWith('.png'));
const hashMap = {};

pngs.forEach(p => {
  const buf = fs.readFileSync(p);
  const hash = crypto.createHash('md5').update(buf).digest('hex');
  if (!hashMap[hash]) hashMap[hash] = [];
  hashMap[hash].push(p);
});

console.log('Unique images:', Object.keys(hashMap).length, 'Total images:', pngs.length);
for (const [h, files] of Object.entries(hashMap)) {
  if (files.length > 1) {
    console.log(`\nDuplicate Hash ${h} (${files.length} files):`);
    files.forEach(f => console.log('  ', f));
  }
}
