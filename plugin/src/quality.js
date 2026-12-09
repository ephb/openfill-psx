const { resample } = require("./image");
const { inputSize } = require("./geometry");
function padJob(job, maxSide = 2048, hardMask = false) {
  const c = job.geo.crop, t = job.geo.target;
  const w = c.right-c.left, h = c.bottom-c.top;
  const ratio = t.width/t.height;
  const W = Math.max(w,h*ratio), H = Math.max(h,w/ratio);
  const sourceSize = job.inp;
  let size = inputSize(t, hardMask ? Math.min(2048,maxSide) : maxSide);
  if(hardMask) {
    const k=Math.max(1,512/Math.min(size.width,size.height));
    size={width:Math.round(size.width*k),height:Math.round(size.height*k)};
  }
  const iw = Math.max(1,Math.round(size.width*w/W));
  const ih = Math.max(1,Math.round(size.height*h/H));
  const ox = Math.floor((size.width-iw)/2), oy = Math.floor((size.height-ih)/2);
  const rgb = resample(job.rgb,sourceSize.width,sourceSize.height,3,iw,ih);
  const mask = resample(job.mask,sourceSize.width,sourceSize.height,1,iw,ih);
  const out = new Uint8Array(size.width*size.height*3);
  const m = new Uint8Array(size.width*size.height);
  // Edge replication supplies neutral context; padding is never an editable area.
  for(let y=0;y<size.height;y++) for(let x=0;x<size.width;x++) {
    const sx=Math.max(0,Math.min(iw-1,x-ox)), sy=Math.max(0,Math.min(ih-1,y-oy));
    out.set(rgb.subarray((sy*iw+sx)*3,(sy*iw+sx)*3+3),(y*size.width+x)*3);
    if(x>=ox&&x<ox+iw&&y>=oy&&y<oy+ih) m[y*size.width+x]=mask[(y-oy)*iw+x-ox];
  }
  // Use actual rounded pixel placement, so input and output use identical coordinates.
  const dx=w/iw,dy=h/ih;
  job.geo.crop={left:c.left-ox*dx,top:c.top-oy*dy,right:c.left+(size.width-ox)*dx,bottom:c.top+(size.height-oy)*dy};
  job.rgb=out;job.mask=m;job.inp=size;
  return job;
}
module.exports={padJob};
