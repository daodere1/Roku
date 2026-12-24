'use strict';
const fs = require('node:fs');
const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const manifest=require('./app/appinfo.json');
const {id,version}=manifest;
assert.equal(id,'cc.oriemplx.speshtv');
assert.equal(manifest.type,'web');
assert.equal(manifest.resolution,'1920x1080');
assert.deepEqual(manifest.requiredACG,[], 'Review Luna calls before updating the ACG baseline');
assert.ok(fs.existsSync('app/'+manifest.main));
for(const [file,size] of [['app/'+manifest.icon,80],['app/'+manifest.largeIcon,130],['release/icon-400.png',400]]){
  const png=fs.readFileSync(file);
  assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a',file);
  assert.equal(png.readUInt32BE(16),size,file);
  assert.equal(png.readUInt32BE(20),size,file);
}
const html=fs.readFileSync('app/'+manifest.main,'utf8');
// Chromium 68 on LG does not include packaged file URLs in 'self'.
const policy=html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/);
assert.ok(policy,'Missing content policy');
for(const directive of ['script-src','style-src','img-src']){
  const rule=policy[1].split(';').map(r=>r.trim().split(/\s+/)).find(r=>r[0]===directive);
  assert.ok(rule && rule.includes('file:'),'LG packaged files blocked by '+directive);
  if(directive==='script-src')assert.deepEqual(rule.slice(1).sort(),["'self'",'file:']);
}
for(const [,src] of html.matchAll(/(?:href|src)="([^"]+)"/g))assert.ok(fs.existsSync('app/'+src),src);
assert.ok(fs.readFileSync('app/api.js','utf8').includes("const version='"+version+"'"),'Stale client version');
assert.equal(version,require('./package.json').version);
const ipk = 'out/'+id+'_'+version+'_all.ipk';
const tar = (args,input) => execFileSync(process.env.TAR || 'tar',args,{input,maxBuffer:16*1024*1024});
const archive = tar(['-xOf',ipk,'data.tar.gz']);
const files = tar(['-tzf','-'],archive).toString().split(/\r?\n/).map(p=>p.replace(/^\.\//,''));
const prefix = 'usr/palm/applications/'+id+'/';
const sources = fs.readdirSync('app',{recursive:true}).filter(p=>fs.statSync('app/'+p).isFile());
const staged='out/verified-'+version;
fs.mkdirSync(staged,{recursive:true});
for (const source of sources) {
  const file = source.replaceAll('\\','/');
  assert(file==="appinfo.json" || /^[\w./-]+\.(js|html|css|png)$/.test(file),'Unexpected file '+file);
  if(file.endsWith('.js')) {
    const source=fs.readFileSync('app/'+file,'utf8');
    new (require('node:vm').Script)(source,{filename:file});
    assert.ok(!/luna:\/\/|PalmServiceBridge|webOS\.service\.request/.test(source),'Review ACG for '+file);
  }
  const packed=tar(['-xOf','-',prefix+file],archive);
  if(file.endsWith('.js')){
    assert.ok(packed.length,file);
    new (require('node:vm').Script)(packed.toString(),{filename:file});
    if(file==='api.js')assert.ok(packed.includes(version),'Client version mismatch');
  }else assert.ok(packed.equals(fs.readFileSync('app/'+file)),'Stale package entry '+file);
  fs.mkdirSync(require('node:path').dirname(staged+'/'+file),{recursive:true});
  fs.writeFileSync(staged+'/'+file,packed);
  assert(files.includes(prefix+file),'Missing packaged asset '+file);
}
assert.equal(files.filter(f=>f.startsWith(prefix) && !f.endsWith('/')).length,sources.length,'Unexpected extra package entries');
console.log('Verified '+sources.length+' files in '+ipk);
