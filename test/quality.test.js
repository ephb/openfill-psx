const test=require('node:test');
const assert=require('node:assert/strict');
const {padJob}=require('../plugin/src/quality');
const {encodePng,tagSrgb}=require('../plugin/src/png');
const {taskFor}=require('../plugin/src/prompts');
test('portrait source on square model canvas keeps content and pads only outside edit mask',()=>{
 const job={geo:{crop:{left:10,top:20,right:12,bottom:24},target:{width:8,height:8}},inp:{width:2,height:4},rgb:new Uint8Array(24).fill(67),mask:new Uint8Array(8).fill(255)};
 padJob(job,8);
 assert.deepEqual(job.inp,{width:8,height:8});
 assert.deepEqual(job.geo.crop,{left:9,top:20,right:13,bottom:24});
 for(let y=0;y<8;y++)for(let x=0;x<8;x++){assert.equal(job.mask[y*8+x],x>=2&&x<6?255:0);assert.equal(job.rgb[(y*8+x)*3],67);}
});
test('sRGB tagging preserves pixel payload and is idempotent',()=>{
 const rgb=encodePng(new Uint8Array([20,40,60]),1,1,3);
 assert.deepEqual(tagSrgb(rgb),rgb);
 // Remove the sRGB chunk from encoder output to simulate an untagged provider result.
 const untagged=new Uint8Array(rgb.length-13);untagged.set(rgb.subarray(0,33));untagged.set(rgb.subarray(46),33);
 assert.deepEqual(tagSrgb(untagged),rgb);
});
test('prompt-only bypasses style wrapper, geometry and extra constraints are explicit',()=>{
 assert.equal(taskFor('fill','Change to moonlight',{promptMode:'raw'}),'Change to moonlight');
 assert.match(taskFor('fill','Brick',{promptMode:'geometry',extraInstructions:'Keep windows'}),/focal length/);
 assert.match(taskFor('fill','Brick',{extraInstructions:'Keep windows'}),/Keep windows/);
});
test('native-mask preparation fits narrow images to supported input dimensions',()=>{
 const job={geo:{crop:{left:0,top:0,right:80,bottom:10},target:{width:22528,height:2816}},inp:{width:80,height:10},rgb:new Uint8Array(2400),mask:new Uint8Array(800).fill(255)};
 padJob(job,4096,true);
 assert.ok(Math.min(job.inp.width,job.inp.height)>=512);
 assert.ok(Math.ceil(job.inp.width/32)*Math.ceil(job.inp.height/32)<=4096);
});
