import {chromium} from 'playwright';
import {mkdir,readdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';

const [base,candidate,out]=process.argv.slice(2);
if(!base||!candidate||!out)throw Error('Usage: node scripts/visual-delta.mjs BASE CANDIDATE OUTPUT');
const files=(await readdir(candidate)).filter(name=>name.endsWith('.png')).sort();
const reference=(await readdir(base)).filter(name=>name.endsWith('.png')).sort();
if(!files.length||JSON.stringify(files)!==JSON.stringify(reference))throw Error('Visual evidence is missing or mismatched');
await mkdir(out,{recursive:true});
const browser=await chromium.launch(process.env.VISUAL_CHROMIUM_PATH?{executablePath:process.env.VISUAL_CHROMIUM_PATH,args:['--no-sandbox']}:{});
try{
 const page=await browser.newPage();
 const report=[];
 for(const file of files){
  const data=await Promise.all([base,candidate].map(async dir=>(await readFile(join(dir,file))).toString('base64')));
  const result=await page.evaluate(async ([before,after])=>{
   async function decode(bytes){
    const image=new Image();
    image.src='data:image/png;base64,'+bytes;
    await image.decode();
    const canvas=document.createElement('canvas');
    canvas.width=image.width;canvas.height=image.height;
    const ctx=canvas.getContext('2d');
    ctx.drawImage(image,0,0);
    return {width:image.width,height:image.height,canvas,ctx,pixels:ctx.getImageData(0,0,image.width,image.height)};
   }
   const a=await decode(before),b=await decode(after);
   if(a.width!==b.width||a.height!==b.height)throw Error('Visual evidence dimensions differ');
   let changed=0;
   for(let i=0;i<a.pixels.data.length;i+=4){
    const delta=Math.max(Math.abs(a.pixels.data[i]-b.pixels.data[i]),Math.abs(a.pixels.data[i+1]-b.pixels.data[i+1]),Math.abs(a.pixels.data[i+2]-b.pixels.data[i+2]));
    if(delta>12){changed++;b.pixels.data[i]=255;b.pixels.data[i+1]=45;b.pixels.data[i+2]=125;}
    else for(let j=0;j<3;j++)b.pixels.data[i+j]=Math.round(b.pixels.data[i+j]*.55);
   }
   b.ctx.putImageData(b.pixels,0,0);
   return {width:b.width,height:b.height,changedPixels:changed,changedPercent:100*changed/(b.width*b.height),diff:b.canvas.toDataURL('image/png').split(',')[1]};
  },data);
  const {diff,...stats}=result;
  await writeFile(join(out,file),Buffer.from(diff,'base64'));
  report.push({file,...stats});
 }
 await writeFile(join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
 console.log('Visual delta (advisory; review intentional changes):');
 for(const r of report)console.log(r.file+': '+r.changedPercent.toFixed(3)+'% changed pixels');
}finally{await browser.close();}
