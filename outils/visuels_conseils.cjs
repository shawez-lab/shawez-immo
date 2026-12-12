/* Génère hors ligne les images de partage publiques. Utilise uniquement les photos
   4:5 sélectionnées et les polices locales du site. npm: playwright, sharp.
   node outils/visuels_conseils.cjs [slug ...] puis python3 outils/photos_shawez.py
   CHROME_BIN permet de choisir le navigateur local. */
'use strict';
const fs = require('node:fs'), path = require('node:path');
const {chromium} = require('playwright');
const sharp = require('sharp');
const root = path.join(__dirname,'..');
const manifest = require('./journal.json');
const args = process.argv.slice(2);
const articles = Object.entries(manifest.articles).filter(([slug])=>!args.length||args.includes(slug));
const dir = path.join(root,'assets','journal','editions');
const formats = {lien:[1200,630],post:[1080,1350],story:[1080,1920]};
const styles = '<link rel="stylesheet" href="/assets/maison/identite.css"><canvas id="carte"></canvas>';
async function dessiner({src,titre,rubrique,formats}){
  const image = async src => {
    const img = new Image();
    img.src=src;
    await img.decode();
    return img;
  };
  const [photo,clair,fonce,ville] = await Promise.all([
    image(src),image('/assets/maison/shawez-ivoire.svg'),image('/assets/maison/shawez-encre.svg'), image('/assets/maison/saint-michel.svg'),
    document.fonts.load('400 96px Newsreader'), document.fonts.load('italic 400 96px Newsreader'), document.fonts.load('650 24px Manrope')
  ]);
  if (photo.width*5!==photo.height*4) throw Error('Format du portrait incorrect '+src);
  const c=document.querySelector('canvas'), ctx=c.getContext('2d',{alpha:false});
  const vin='#52172a', lait='#fcf8f0', or='#f9d5a9';
  const traces={};
  function ecrire(s,x,y,font,color,inter=0,align='left'){
    ctx.fillStyle=color;ctx.font=font;ctx.textAlign=align;ctx.letterSpacing=inter+'px';
    ctx.fillText(s,x,y);ctx.letterSpacing='0px';ctx.textAlign='left';
  }
  function trait(x,y,w,color){
    ctx.fillStyle=color;ctx.fillRect(x,y,w,1.8);
  }
  function arche(x,y,w,h){
    ctx.beginPath();ctx.moveTo(x,y+h);ctx.lineTo(x,y+w/2);
    ctx.arc(x+w/2,y+w/2,w/2,Math.PI,0);ctx.lineTo(x+w,y+h);ctx.closePath();
  }
  function titrer(chaine,largeur,taille,maxHauteur){
    const mots = chaine.replace(/\s+/g,' ').replace(/ ([:?!;])/g,'\u00a0$1').split(' ');
    const compose=(m,italique,px)=>{
      const font=(italique?'italic ':'')+'390 '+px+'px Newsreader';
      ctx.font=font;ctx.letterSpacing=(-.032*px)+'px';
      const box=ctx.measureText(m);
      return {text:m,font,width:Math.max(box.width,box.actualBoundingBoxRight)};
    };
    // Équilibrer les lignes entières en accordant une place aux dernières syllabes.
    for(let px=taille;px>30;px-=2){
      const h=Math.round(px*1.04);
      const n=mots.length,dp=new Array(n+1);dp[n]={score:0,lines:[]};
      for(let i=n-1;i>=0;i--){
        for(let j=i+1;j<=n;j++){
          const line=compose(mots.slice(i,j).join(' '),j===n,px);
          if(line.width>largeur)break;
          if(!dp[j] || (dp[j].lines.length+1)*h>maxHauteur)continue;
          const cout=dp[j].score+Math.pow(1-line.width/largeur,2)+(j<n&&/^(à|du|un|la|le|et|de|les|des|pour|en|son|une|au|sa|sur|par|dans|l’)$/i.test(mots[j-1])?.9:0);
          if(!dp[i] || cout<dp[i].score)dp[i]={score:cout,lines:[line,...dp[j].lines]};
        }
      }
      if(dp[0])return {px,h,lines:dp[0].lines};
    }
    throw Error('Titre trop long '+chaine);
  }
  for(const [type,[w,h]] of Object.entries(formats)){
    c.width=w;c.height=h;
    const lien=type==='lien', story=type==='story';
    ctx.imageSmoothingQuality='high';
    ctx.fillStyle=lien?'#faf6ee':vin;ctx.fillRect(0,0,w,h);
    const titreCourt=titrer(titre,lien?606:916,lien?77:109,lien?290:362);
    const {px,lines}=titreCourt;
    let base;
    if(lien){
      ctx.save();ctx.globalAlpha=.64;ctx.drawImage(ville,41,510,551,123);ctx.restore();
      ctx.drawImage(fonce,64,42,312,64.25);
      arche(701,30,450,582);ctx.strokeStyle='#ad8865';ctx.lineWidth=1.6;ctx.stroke();
      ctx.save();arche(711,40,430,562);ctx.clip();ctx.drawImage(photo,701,40,450,562.5);ctx.restore();
      base=333-(lines.length-1)*titreCourt.h/2+px*.52;
      ecrire(rubrique.toLocaleUpperCase('fr-FR'),65,base-px-18,'650 17px Manrope',vin,3.2);
    }else{
      const haut=story?223:0;
      ctx.drawImage(photo,0,haut,1080,1350);
      if(story){
        const ciel=ctx.createLinearGradient(0,haut,0,haut+100);
        ciel.addColorStop(0,vin);ciel.addColorStop(1,'rgba(82,23,42,0)');
        ctx.fillStyle=ciel;ctx.fillRect(0,haut,1080,101);
      }
      const bas=story?1510:1300;
      const gl=ctx.createLinearGradient(0,bas-753,0,bas);
      gl.addColorStop(0,'rgba(39,7,17,0)');gl.addColorStop(.24,'rgba(39,7,17,.65)');
      gl.addColorStop(.53,'rgba(39,7,17,.88)');gl.addColorStop(1,'#300e1a');
      ctx.fillStyle=gl;ctx.fillRect(0,bas-753,w,h-bas+753);
      base=bas-161-(lines.length-1)*titreCourt.h;
      const y=base-px-23;
      trait(73,y-9,66,or);
      ecrire(rubrique.toLocaleUpperCase('fr-FR'),161,y,'670 24px Manrope',or,4.35);
      trait(74,bas-102,932,'#efd2bc99');
      ctx.drawImage(clair,74,bas-61,353,72.7);
      ecrire('shawez-immo.com',1006,bas-12,'580 30px Manrope',lait,.9,'right');
      if(story){
        ctx.save();ctx.globalAlpha=.62;ctx.drawImage(ville,57,1692,966,216);ctx.restore();
      }
    }
    lines.forEach((l,i)=>ecrire(l.text,lien?60:69,base+i*titreCourt.h,l.font,lien?vin:i===lines.length-1?or:lait,-.032*px));
    traces[type]={px,lines:lines.map(l=>l.text),photo:c.toDataURL('image/jpeg',.965).split(',')[1]};
  }
  return traces;
}
(async()=>{
  fs.mkdirSync(dir,{recursive:true});
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined});
  let courants=0;
  try{
    const contexte=await browser.newContext({serviceWorkers:'block'});
    await contexte.route('**/*',r=>{
      const u=new URL(r.request().url()), file=path.resolve(root,'.'+u.pathname);
      if (u.origin!=='https://atelier.test') return r.abort();
      if (u.pathname==='/')return r.fulfill({contentType:'text/html',body:styles});
      if(!file.startsWith(path.join(root,'assets')+path.sep))return r.abort();
      return r.fulfill({path:file});
    });
    let pos=0;
    async function serie(){
      const page=await contexte.newPage();
      await page.goto('https://atelier.test/');
      while(pos<articles.length){
        const [slug,fiche]=articles[pos++];
        const outputs=await page.evaluate(dessiner,{...fiche,src:'/assets/journal/portraits/'+fiche.photo+'.webp',formats});
        const qualite={};
        for(const [type,{px,lines,photo}] of Object.entries(outputs)){
          const cible=path.join(dir,fiche.edition+'-'+type+'.jpg');
          const im=await sharp(Buffer.from(photo,'base64')).jpeg({quality:type==='lien'?83:84,mozjpeg:true,chromaSubsampling:'4:2:0'}).toFile(cible);
          if(px<(type==='lien'?40:52)||im.width!==formats[type][0]||im.height!==formats[type][1])throw Error('Vérifier '+cible);
          qualite[type]=[px,lines,im.size];
        }
        courants++;
        console.log(JSON.stringify({slug,...qualite}));
      }
    }
    await Promise.all([serie(),serie(),serie()]);
    console.error(courants+' articles traités');
  }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
