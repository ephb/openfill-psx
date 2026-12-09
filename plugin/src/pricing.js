// Standard synchronous Gemini Developer API list prices in USD, checked 2026-12-09.
// https://ai.google.dev/gemini-api/docs/pricing
const {computeCrop,planExpand,inputSize}=require('./geometry');
const {borderBounds}=require('./pipeline');
const RATES={
 'gemini-nano-banana-3':{'1K':0.0336,'2K':0.0504,'4K':0.1134,'8K':0.3402},
 'gemini-nano-banana-2.1':{'1K':0.0336,'2K':0.0504,'4K':0.113},
 'gemini-3-pro-image':{'1K':0.1344,'2K':0.1344,'4K':0.24},
 'gemini-3-pro-image-preview':{'1K':0.1344,'2K':0.1344,'4K':0.24},
 'gemini-3.1-flash-lite-image':{'1K':0.0336},
 'gemini-3.1-flash-image':{'1K':0.067,'2K':0.101,'4K':0.151},
 'gemini-3.1-flash-image-preview':{'1K':0.067,'2K':0.101,'4K':0.151},
 'gemini-2.5-flash-image':{'1K':0.039}
};
function estimate(prefs,model,provider,doc,selection){
 if(!RATES[model])return null;
 if(!doc)throw new Error('Open a document for an estimate.');
 let w=doc.width,h=doc.height;
 if(prefs.mode==='expand'){
  const plan=planExpand({docWidth:w,docHeight:h,percent:prefs.expandPercent,sides:prefs.expandSides});
  w=plan.newWidth;h=plan.newHeight;selection=borderBounds(w,h,plan.keep);
 }
 if(!selection)throw new Error('Make a selection for an estimate.');
 const fit=(w,h)=>provider.fitSize(model,prefs.forceResolution?w*1000:w,prefs.forceResolution?h*1000:h,prefs.maxTier||'2K');
 const geo=computeCrop({docWidth:w,docHeight:h,selection,fit,context:prefs.context===undefined?0.35:prefs.context});
 const tier=geo.target.imageSize||'1K',rate=RATES[model][tier];
 if(rate===undefined)return null;
 const count=Math.max(1,Math.min(4,prefs.n||1));
 return {tier,count,perImage:rate,outputUsd:rate*count,input:inputSize(geo.target,prefs.inputDetail||2048)};
}
module.exports={estimate,RATES};
