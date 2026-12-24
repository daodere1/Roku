'use strict';
const fs = require('node:fs');
const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const {id,version} = require('./app/appinfo.json');
assert.equal(version,require('./package.json').version);
const ipk = 'out/'+id+'_'+version+'_all.ipk';
const tar = (args,input) => execFileSync(process.env.TAR || 'tar',args,{input,maxBuffer:16*1024*1024});
const archive = tar(['-xOf',ipk,'data.tar.gz']);
const files = tar(['-tzf','-'],archive).toString().split(/\r?\n/).map(p=>p.replace(/^\.\//,''));
const prefix = 'usr/palm/applications/'+id+'/';
const sources = fs.readdirSync('app',{recursive:true}).filter(p=>fs.statSync('app/'+p).isFile());
for (const source of sources) {
  const file = source.replaceAll('\\','/');
  assert(files.includes(prefix+file),'Missing packaged asset '+file);
}
console.log('Verified '+sources.length+' files in '+ipk);
