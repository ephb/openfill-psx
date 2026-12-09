// Verify actual ZIP entries, not strings in compressed bytes.
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..'),dist=path.join(root,'dist');
const manifest=JSON.parse(fs.readFileSync(path.join(root,'plugin/manifest.json')));
function entries(bytes){
 const result=new Map();let at=0;
 while(bytes.readUInt32LE(at)===0x04034b50){
  const method=bytes.readUInt16LE(at+8),size=bytes.readUInt32LE(at+18),nl=bytes.readUInt16LE(at+26),el=bytes.readUInt16LE(at+28);
  const name=bytes.toString('utf8',at+30,at+30+nl),start=at+30+nl+el;
  const data=bytes.subarray(start,start+size);
  if(method!==0&&method!==8)throw Error('Unsupported ZIP compression');
  result.set(name,method===8?zlib.inflateRawSync(data):data);at=start+size;
 }
 return result;
}
const base=`openfill-psx-${manifest.version}`;
const ccx=entries(fs.readFileSync(path.join(dist,base+'.ccx')));
if(ccx.has('src/selftest.js'))throw Error('Self-test leaked into release');
const packed=JSON.parse(ccx.get('manifest.json'));
if(packed.id!=='io.github.ephb.openfillpsx'||packed.version!==manifest.version)throw Error('Wrong plugin identity/version');
for(const name of ['main.js','src/providers/gemini.js','src/quality.js','src/pricing.js'])if(!ccx.has(name))throw Error('Missing '+name);
const win=entries(fs.readFileSync(path.join(dist,base+'-windows.zip')));
for(const name of ['OpenFill/plugin/manifest.json','OpenFill/Install OpenFill.bat','OpenFill/installer/install.ps1'])if(!win.has(name))throw Error('Missing Windows '+name);
const names=[base+'.ccx',base+'-windows.zip'];
fs.writeFileSync(path.join(dist,'SHA256SUMS.txt'),names.map(n=>crypto.createHash('sha256').update(fs.readFileSync(path.join(dist,n))).digest('hex')+'  '+n).join('\n')+'\n');
console.log('Verified '+ccx.size+' plugin entries, Windows installer, and SHA256 checksums.');
