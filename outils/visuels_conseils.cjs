/* Génération locale à partir des pages terminées, des portraits et des polices du site.
   Node, playwright, sharp. CHROME_BIN peut indiquer un exécutable local de Chromium.
   node outils/visuels_conseils.cjs --verifier
   node outils/visuels_conseils.cjs article-a article-b  # ou --tous
   python3 outils/marque.py  # actualiser les tailles et les liens
   Les logos et photos d’origine ne sont jamais modifiés. */
'use strict';
const fs = require('node:fs'), path = require('node:path');
const {chromium} = require('playwright');
const sharp = require('sharp');
const root = path.resolve(process.env.BASE_CONSEILS||path.join(__dirname,'..'));
const sortie = path.resolve(process.env.SORTIE_CONSEILS||root);
const manifest = require(path.join(root,'outils/journal.json'));
const noms = require(path.join(root,'outils/seo/medias-site.json')).noms;
const args = new Set(process.argv.slice(2));
const controle = args.delete('--verifier');
const tous = args.delete('--tous') || (controle&&!args.size);
if((!tous&&!args.size) || [...args].some(slug=>!Object.hasOwn(manifest.articles,slug))){
  throw Error('Indiquer un ou plusieurs identifiants, --verifier ou --tous.');
}
const dir = path.join(sortie,'assets','journal','partages');
const formats = {lien:[1200,630],post:[1080,1350],story:[1080,1920]};
const styles = '<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/assets/maison/identite.css"><canvas id="carte"></canvas>';
const texte = s=>s.replace(/&(?:amp|nbsp|quot|apos|lt|gt|#\d+|#x[0-9a-f]+);/gi,x=>
  x.startsWith('&#')?String.fromCodePoint(Number(x.replace('&#x','0x').replace('&#','').slice(0,-1))):
  ({'&amp;':'&','&nbsp;':'\u00a0','&quot;':'"','&apos;':"'",'&lt;':'<','&gt;':'>'})[x]);
function article(slug,fiche){
  if(!/^[a-z0-9-]+$/.test(slug)) throw Error(slug);
  const html=fs.readFileSync(path.join(root,'conseils-vendeurs',slug,'index.html'),'utf8');
  function meta(cle){
    const re=new RegExp('<meta property="og:'+cle+'" content="([^"]+)"','g');
    const m=[...html.matchAll(re)];
    if(m.length!==1)throw Error('Métadonnée à vérifier '+slug+' '+cle);
    return texte(m[0][1]);
  }
  const titre=meta('title');
  const sansVersion = v=>v.replace(/(\.jpg)\?v=[0-9a-f]{12}(?="|$)/g,'$1');
  const cartes=sansVersion(html);
  const lien='https://shawez-immo.com/conseils-vendeurs/'+slug+'/';
  const prefixe='/assets/journal/partages/shawez-ali-'+slug+'-';
  if(meta('url')!==lien||sansVersion(meta('image'))!=='https://shawez-immo.com'+prefixe+'lien.jpg'||
    !cartes.includes('href="'+prefixe+'post.jpg"')||!cartes.includes('href="'+prefixe+'story.jpg"')){
    throw Error('Adresse inattendue '+slug);
  }
  const ancien='assets/journal/portraits/'+fiche.photo+'.webp';
  const src=fiche.tete?.src||'/'+(noms[ancien]||ancien);
  const partenaire=slug==='les-suites-indivio-conciergerie-dijon';
  if(!!fiche.tete!==partenaire || !src.startsWith('/assets/')||src.includes('..')||
    !html.includes(src)||!fs.existsSync(path.join(root,src)))throw Error('Photo à vérifier '+slug);
  // Le pays du lecteur ne correspond pas nécessairement à la situation du bien.
  let rubrique=fiche.rubrique;
  if(['Belgique','Royaume-Uni','États-Unis'].includes(rubrique))rubrique='Clientèle internationale';
  if(rubrique==='Mon parcours'&&titre.includes('en anglais'))rubrique='Visites';
  return {slug,titre,src,partenaire,rubrique};
}
const articles = Object.entries(manifest.articles).filter(([slug])=>tous||args.has(slug))
  .map(([slug,fiche])=>article(slug,fiche));
async function dessiner({src,titre,rubrique,formats,partenaire}){
  const image = async src => {
    const img = new Image();
    img.src=src;
    await img.decode();
    return img;
  };
  const [photo,clair,fonce,ville,logo,...polices] = await Promise.all([
    image(src),image('/assets/maison/shawez-ivoire.svg'),image('/assets/maison/shawez-encre.svg'), image('/assets/maison/saint-michel.svg'),
    partenaire?image('/assets/partenaires/les-suites-indivio-logo-conciergerie-dijon.svg'):null,
    document.fonts.load('400 96px Newsreader'), document.fonts.load('italic 400 96px Newsreader'), document.fonts.load('650 24px Manrope')
  ]);
  if(polices.some(p=>!p.length))throw Error('Polices non chargées');
  if (!partenaire&&photo.width*5!==photo.height*4) throw Error('Format du portrait incorrect '+src);
  const c=document.querySelector('canvas'), ctx=c.getContext('2d',{alpha:false});
  const vin='#641e32', lait='#fff9f0', or='#f0d7b6';
  const traces={};
  function ecrire(s,x,y,font,color,inter=0,align='left'){
    ctx.fillStyle=color;ctx.font=font;ctx.textAlign=align;ctx.letterSpacing=inter+'px';
    const m=ctx.measureText(s);
    if(x-m.actualBoundingBoxLeft<0||x+m.actualBoundingBoxRight>c.width||
       y-m.actualBoundingBoxAscent<0||y+m.actualBoundingBoxDescent>c.height)
      throw Error('Texte hors cadre '+s);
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
    ctx.fillStyle=lien?'#faf7f1':'#30151e';ctx.fillRect(0,0,w,h);
    const titreCourt=titrer(titre,lien?(partenaire?420:606):916,lien?(partenaire?68:77):109,lien?290:362);
    const {px,lines}=titreCourt;
    let base;
    if(lines.map(l=>l.text).join(' ').replace(/\s+/g,' ')!==titre.replace(/\s+/g,' '))throw Error('Titre incomplet '+titre);
    if(lien&&partenaire){
      const large=photo.width*h/photo.height;
      ctx.save();ctx.beginPath();ctx.rect(510,0,w-510,h);ctx.clip();
      ctx.drawImage(photo,510+(w-510-large)/2,0,large,h);ctx.restore();
      ctx.drawImage(logo,52,54,300,300*104.5/355.5);
      trait(54,180,380,'#ad8865');
      ctx.drawImage(fonce,54,516,286,59);
      base=341-(lines.length-1)*titreCourt.h/2+px*.43;
    }else if(lien){
      ctx.save();ctx.globalAlpha=.64;ctx.drawImage(ville,41,510,551,123);ctx.restore();
      ctx.drawImage(fonce,64,42,312,64.25);
      arche(701,30,450,582);ctx.strokeStyle='#ad8865';ctx.lineWidth=1.6;ctx.stroke();
      ctx.save();arche(711,40,430,562);ctx.clip();ctx.drawImage(photo,701,40,450,562.5);ctx.restore();
      base=333-(lines.length-1)*titreCourt.h/2+px*.52;
      ecrire(rubrique.toLocaleUpperCase('fr-FR'),65,base-px-18,'650 17px Manrope',vin,3.2);
    }else{
      const haut=story?223:0;
      const rapproche=/portrait-(?:sourire-)?veste-verte/.test(src);
      if(rapproche){
        // Sur les plans serrés, installer le portrait au-dessus du titre.
        const top=haut+32;
        arche(273,top,534,660);ctx.strokeStyle='#ad8865';ctx.lineWidth=2;ctx.stroke();
        ctx.save();arche(283,top+10,514,640);ctx.clip();
        ctx.drawImage(photo,283,top+10,514,642.5);ctx.restore();
      }else if(partenaire){
        const debut=story?361:140;
        ctx.fillStyle='#faf7f1';ctx.fillRect(0,0,w,debut);
        ctx.drawImage(logo,360,debut-123,360,360*104.5/355.5);
        ctx.drawImage(photo,0,debut,w,w*photo.height/photo.width);
      }else ctx.drawImage(photo,0,haut,1080,1350);
      if(story&&!partenaire&&!rapproche){
        const ciel=ctx.createLinearGradient(0,haut,0,haut+100);
        ciel.addColorStop(0,'#30151e');ciel.addColorStop(1,'rgba(82,23,42,0)');
        ctx.fillStyle=ciel;ctx.fillRect(0,haut,1080,101);
      }
      const bas=story?1510:1300;
      const gl=ctx.createLinearGradient(0,bas-753,0,partenaire?bas-407:bas);
      gl.addColorStop(0,'rgba(39,7,17,0)');gl.addColorStop(.24,'rgba(39,7,17,.77)');
      gl.addColorStop(.53,'rgba(39,7,17,.88)');gl.addColorStop(1,'#300e1a');
      if(!rapproche){ctx.fillStyle=gl;ctx.fillRect(0,bas-753,w,h-bas+753);}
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
  if(!controle)fs.mkdirSync(dir,{recursive:true});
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
        const fiche=articles[pos++], {slug,titre,src}=fiche;
        const outputs=await page.evaluate(dessiner,{...fiche,formats});
        const qualite={};
        for(const [type,{px,lines,photo}] of Object.entries(outputs)){
          const cible=path.join(dir,'shawez-ali-'+slug+'-'+type+'.jpg');
          const jpeg=await sharp(Buffer.from(photo,'base64')).jpeg({quality:type==='lien'?83:84,mozjpeg:true,chromaSubsampling:'4:2:0'}).toBuffer({resolveWithObject:true});
          const im=jpeg.info;
          if(px<(type==='lien'?40:52)||im.width!==formats[type][0]||im.height!==formats[type][1])throw Error('Vérifier '+cible);
          if(controle){
            if(!fs.existsSync(cible)||!fs.readFileSync(cible).equals(jpeg.data))
              throw Error('Visuel à régénérer '+cible);
          }else fs.writeFileSync(cible,jpeg.data);
          qualite[type]=[px,lines,im.size];
        }
        courants++;
        console.log(JSON.stringify({slug,titre,rubrique:fiche.rubrique,src,...qualite}));
      }
    }
    await Promise.all([serie(),serie(),serie()]);
    console.error(courants+' articles traités');
  }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
