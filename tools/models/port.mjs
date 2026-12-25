// Pictures of the characters with a clear background: busts for the players round a table, whole poses for results
import {chromium} from 'playwright'; import http from 'http'; import fs from 'fs'; import path from 'path'; import sharp from 'sharp';
const root=process.cwd(); const srv=http.createServer((q,res)=>{const f=path.join(root,'..',decodeURIComponent(q.url.split('?')[0]));fs.readFile(f,(e,b)=>{if(e){res.writeHead(404);res.end();return;}res.writeHead(200,{'content-type':{'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript'}[path.extname(f)]||'application/octet-stream'});res.end(b);});}).listen(0);
const port=srv.address().port; const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
fs.mkdirSync('../port',{recursive:true});
const bust={ollie:[1.18,2.05],zip:[.98,2.0],pip:[.86,1.85],coral:[1.17,2.5],moe:[1.2,1.85]};
const only=process.argv[2]?.split(',');
for(const n of ['ollie','zip','pip','coral','moe']){ if(only&&!only.includes(n)) continue;
 const pg=await b.newPage({viewport:{width:512,height:512}}); pg.on('pageerror',e=>console.log('ERR',e.message));
 await pg.goto(`http://localhost:${port}/view/view2.html?m=${n}&bg=none&w=512&h=512&env=.75`); await pg.waitForFunction('window.ready',null,{timeout:60000});
 const [cy,z]=bust[n]; const co=n==='coral';
 const shots=[['bust','idle',1,12,4,z,cy],co?['glad','victory',2.2,-22,4,2.35,1.15]:['glad','cheer',.35,8,2,z*.98,cy],['hmm','think',3,10,4,z,cy],['wave','wave',2.2,8,4,1.12],['cheer','victory',2.2,-18,4,1.1],['shrug','shrug',.9,6,4,1.15]];
 for(const [name,...a] of shots){ const d=await pg.evaluate(a=>shot(0,...a),a); await sharp(Buffer.from(d.split(',')[1],'base64')).webp({quality:88,alphaQuality:90}).toFile(`../port/${n}-${name}.webp`);} await pg.close(); }
await b.close(); srv.close();
