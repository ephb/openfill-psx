const test=require('node:test'),assert=require('node:assert/strict');
const {estimate}=require('../plugin/src/pricing');
const gemini=require('../plugin/src/providers/gemini');
const doc={width:4000,height:3000},sel={left:100,top:100,right:500,bottom:500};
test('Pro 4K counts all parallel variations',()=>{
 const e=estimate({maxTier:'4K',forceResolution:true,n:4,inputDetail:4096},'gemini-3-pro-image',gemini,doc,sel);
 assert.equal(e.outputUsd,0.96);assert.equal(e.tier,'4K');assert.equal(e.input.width,4096);
});
test('auto resolution uses actual geometry and lite stays at 1K',()=>{
 const p={maxTier:'4K',forceResolution:false,n:2};
 assert.equal(estimate(p,'gemini-3-pro-image',gemini,doc,sel).tier,'1K');
 const e=estimate({...p,forceResolution:true},'gemini-3.1-flash-lite-image',gemini,doc,sel);
 assert.equal(e.tier,'1K');assert.equal(e.outputUsd,0.0672);
});
test('unknown prices are unavailable; expansion works without selection',()=>{
 assert.equal(estimate({},'custom-model',gemini,doc,sel),null);
 assert.throws(()=>estimate({},'gemini-3-pro-image',gemini,doc,null),/selection/);
 assert.ok(estimate({mode:'expand',expandPercent:25,expandSides:{right:true},maxTier:'2K'},'gemini-3-pro-image',gemini,doc,null).outputUsd>0);
});
test('Nano Banana 3 8K estimate counts all variations',()=>{
 const e=estimate({maxTier:'8K',forceResolution:true,n:4},'gemini-nano-banana-3',gemini,doc,sel);
 assert.equal(e.tier,'8K');assert.equal(e.outputUsd,0.3402*4);
});
