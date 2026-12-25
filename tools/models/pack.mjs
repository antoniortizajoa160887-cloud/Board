import sharp from 'sharp'; import fs from 'fs'; import path from 'path';
process.chdir('/home/user/ll'); const O='pack'; fs.rmSync(O,{recursive:true,force:true}); const mk=d=>fs.mkdirSync(path.join(O,d),{recursive:true}); ['models','rooms','posters','cards','reels','who','raw'].forEach(mk);
const W=(i,o,w,h,q,opt={})=>sharp(i).resize(w,h,{fit:opt.fit??'cover',position:opt.pos??'centre'}).webp({quality:q,alphaQuality:90,effort:6,smartSubsample:true}).toFile(path.join(O,o));
for(const f of fs.readdirSync('out')) fs.copyFileSync('out/'+f,O+'/models/'+f);
for(const f of fs.readdirSync('port')) fs.copyFileSync('port/'+f,O+'/who/'+f);
const rooms=JSON.parse(process.argv[2]); for(const [n,f] of Object.entries(rooms)) await W(f,`rooms/${n}.webp`,1600,1600,80);
for(const f of fs.readdirSync('post/raw')) if(f.endsWith('.png')) await W('post/raw/'+f,'posters/'+f.replace('.png','.webp'),600,750,80);
for(const n of ['zip','storm']) await W(`w3/${n}.png`,`posters/${n}.webp`,600,750,80);
for(const f of fs.readdirSync('court')) if(f.endsWith('.png')) await W('court/'+f,'cards/'+f.replace('.png','.webp'),432,648,84);
const backs={otter:'w2/back1.png',palm:'w2/back2.png',shell:'w2/back3.png',neon:'w2/back4.png'};
for(const [n,f] of Object.entries(backs)){ const m=await sharp(f).metadata(); console.log(n,m.width,m.height); const S=m.width; await sharp(f).extract({left:Math.round(S*.178),top:Math.round(S*.05),width:Math.round(S*.644),height:Math.round(S*.9)}).resize(480,671,{fit:'fill'}).webp({quality:86,effort:6}).toFile(O+'/cards/back-'+n+'.webp'); }
// slot symbols: every sheet is 3 by 3
const names={nights:['seven','bar','bell','pearl','shell','star','wild','jackpot','moon'],classic:['seven','cherry','bell','bar1','bar2','bar3','diamond','anchor','melon'],reef:['shell','star','turtle','drop','crystal','horse','jelly','chest','orb']};
for(const [s,list] of Object.entries(names)){ mk('reels/'+s); const m=await sharp(`cut/${s}.png`).metadata(); const c=m.width/3;
 for(let i=0;i<9;i++){ const x=Math.round((i%3)*c),y=Math.round(Math.floor(i/3)*c); const cell=await sharp(`cut/${s}.png`).extract({left:x,top:y,width:Math.floor(c),height:Math.floor(c)}).png().toBuffer(); const t=await sharp(cell).trim({threshold:12}).png().toBuffer(); await sharp(t).resize(272,272,{fit:'contain',background:{r:0,g:0,b:0,alpha:0}}).extend({top:8,bottom:8,left:8,right:8,background:{r:0,g:0,b:0,alpha:0}}).webp({quality:86,alphaQuality:92,effort:6}).toFile(`${O}/reels/${s}/${list[i]}.webp`);} }
await sharp('w3/icon.png').resize(1024,1024).png({compressionLevel:9}).toFile(O+'/raw/icon.png');
