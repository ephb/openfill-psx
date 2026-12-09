const test=require('node:test'),assert=require('node:assert/strict');
const gemini=require('../plugin/src/providers/gemini');
const {taskFor}=require('../plugin/src/prompts');
const size={aspectRatio:'1:1',imageSize:'2K'};
const build=req=>gemini._buildBody('edit','source','mask',size,'imageConfig',req);
test('references have explicit roles; system instructions occupy their own field',()=>{
 const b=build({model:'gemini-3-pro-image',systemInstruction:'Preserve camera',references:[{data:'reference',mime:'image/jpeg',role:'material only'}]});
 assert.deepEqual(b.systemInstruction,{parts:[{text:'Preserve camera'}]});
 assert.equal(b.contents[0].parts[3].text,'Reference 1: material only');
 assert.equal(b.contents[0].parts[4].inline_data.data,'reference');
});
test('thinking configuration sent only to verified models; no temperature override',()=>{
 assert.deepEqual(build({model:'gemini-3.1-flash-image',thinking:'high'}).generationConfig.thinkingConfig,{thinkingLevel:'HIGH'});
 for(const model of ['gemini-3-pro-image','custom-model'])assert.equal(build({model,thinking:'high'}).generationConfig.thinkingConfig,undefined);
 assert.equal(build({model:'gemini-3-pro-image'}).generationConfig.temperature,undefined);
 assert.equal(build({model:'gemini-2.5-flash-image',systemInstruction:'test'}).systemInstruction,undefined);
});
test('refinement preserves ALL model parts and thought signatures; original system remains',()=>{
 const parts=[{text:'thinking',thought:true,thoughtSignature:'signature'},{inlineData:{mimeType:'image/png',data:'output'},thoughtSignature:'image-signature'}];
 const contents=[{role:'user',parts:[{text:'original'}]},{role:'model',parts}];
 const c={model:'gemini-3-pro-image',contents,systemInstruction:{parts:[{text:'original rules'}]}};
 const b=build({model:c.model,task:'make brick darker',systemInstruction:'new ignored',continuation:c});
 assert.strictEqual(b.contents[1].parts,parts);assert.deepEqual(b.contents[2],{role:'user',parts:[{text:'make brick darker'}]});
 assert.deepEqual(b.systemInstruction,c.systemInstruction);assert.equal(contents.length,2);
 assert.throws(()=>build({model:'other',continuation:c}),/same Gemini model/);
});
test('preservation is explicit and prompt-only still honors requested preservation',()=>{
 assert.match(taskFor('fill','Brick',{promptMode:'raw',preserveDetails:'six window openings'}),/six window openings/);
});
test('provider retains conversation and usage; inspector excludes credential and pixel payloads',async()=>{
 let preview;
 const result=await gemini.generate({model:'gemini-3-pro-image',apiKey:'secret-key',n:1,image:{width:2,height:2,rgb:new Uint8Array(12)},mask:new Uint8Array(4),task:'edit',target:{...size,width:2048,height:2048},onRequest:r=>preview=r,
 fetch:async()=>({ok:true,json:()=>{},text:async()=>JSON.stringify({usageMetadata:{totalTokenCount:99},candidates:[{content:{role:'model',parts:[{inlineData:{mimeType:'image/png',data:'aGk='},thoughtSignature:'keep-this'}]}}]})})});
 assert.equal(result[0].usage.totalTokenCount,99);
 assert.equal(result[0].continuation.contents[1].parts[0].thoughtSignature,'keep-this');
 assert.ok(!preview.summary.includes('secret-key'));assert.ok(preview.summary.includes('[image bytes omitted]'));
});
const {runGeneration}=require('../plugin/src/pipeline');
function host(){
 const h={reads:0,commits:0,doc:{id:1,width:20,height:20},modal:async(n,f)=>f(),getDocument:async()=>({...h.doc}),getSelectionBounds:async()=>({left:5,top:5,right:10,bottom:10}),
 readComposite:async(id,b,s)=>{h.reads++;return {width:s.width,height:s.height,components:3,data:new Uint8Array(s.width*s.height*3)};},
 readSelection:async(id,b,s)=>{const width=s?s.width:b.right-b.left,height=s?s.height:b.bottom-b.top;return {width,height,data:new Uint8Array(width*height).fill(255)};},
 commit:async()=>{h.commits++;return {};}};return h;
}
function provider(){return {id:'gemini',name:'Fake',fitSize:()=>({width:32,height:32,aspectRatio:'1:1',imageSize:'1K'}),generate:async r=>{return [{bytes:new Uint8Array(),mime:'image/png',seen:r}];}};}
test('refine reuses captured crop and selection without reading changed visible composite',async()=>{
 const ps=host(),p=provider(),base={ps,provider:p,model:'m',mode:'fill',prompt:'brick',maskGrow:0};
 const first=await runGeneration(base);const reads=ps.reads;
 const next=await runGeneration({...base,anchor:first.anchor,continuation:{model:'m',contents:[]},prompt:'darker'});
 assert.equal(ps.reads,reads);assert.deepEqual(next.crop,first.crop);assert.ok(next.results[0].seen.continuation);
 ps.doc.width=21;
 await assert.rejects(runGeneration({...base,anchor:first.anchor}),/original dimensions/);
});
test('canvas size changed during network call never commits stale geometry',async()=>{
 const ps=host(),p=provider();p.generate=async()=>{ps.doc.width=99;return [{}];};
 await assert.rejects(runGeneration({ps,provider:p,model:'m',mode:'fill'}),/Source document dimensions changed/);
 assert.equal(ps.commits,0);
});
test('Nano Banana 3 has native mask metadata and supports medium thinking',()=>{
 const b=build({model:'gemini-nano-banana-3',hardMask:true,thinking:'medium',systemInstruction:'Preserve geometry'});
 assert.equal(b.contents[0].parts[1].imageMetadata.referenceType,'BASE_IMAGE');
 assert.equal(b.contents[0].parts[2].imageMetadata.referenceType,'MASK');
 assert.equal(b.generationConfig.thinkingConfig.thinkingLevel,'MEDIUM');
 assert.ok(b.systemInstruction);
 assert.equal(build({model:'gemini-3-pro-image',hardMask:true}).contents[0].parts[2].imageMetadata,undefined);
});
test('Nano Banana 3 selects 8K accurately while older models cap at 4K',()=>{
 const n=gemini.fitSize('gemini-nano-banana-3',160000,90000,'8K');
 assert.equal(n.imageSize,'8K');assert.equal(n.width,10880);assert.equal(n.height,6120);
 assert.equal(gemini.fitSize('gemini-3-pro-image',160000,90000,'8K').imageSize,'4K');
});
test('native masks reject undersized inputs before charging an API call',async()=>{
 await assert.rejects(gemini.generate({model:'gemini-nano-banana-3',hardMask:true,apiKey:'test',image:{width:2,height:2,rgb:new Uint8Array(12)},mask:new Uint8Array(4).fill(255),target:size}),/at least 512/);
});
