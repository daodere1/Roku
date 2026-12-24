'use strict';
// Compile the store mark at each LG target resolution without scaling a bitmap.
const {chromium}=require('playwright-core');
const fs=require('node:fs');
(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try{
    const page=await browser.newPage();
    await page.setContent('<style>body{margin:0}svg{display:block;width:100vw;height:100vh}</style>'+fs.readFileSync('release/speshtv.svg','utf8'));
    for(const size of [80,130,400]){
      await page.setViewportSize({width:size,height:size});
      await page.screenshot({path:(size===400?'release/':'app/')+'icon-'+size+'.png'});
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
