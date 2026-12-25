import {chromium} from 'playwright'; import http from 'http'; import fs from 'fs'; import path from 'path';
const [,,model,out,spec]=process.argv; const root=process.cwd();
const srv=http.createServer((q,res)=>{const f=path.join(root,'..',decodeURIComponent(q.url.split('?')[0]));fs.readFile(f,(e,b)=>{if(e){res.writeHead(404);res.end();return;}res.writeHead(200,{'content-type':{'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript'}[path.extname(f)]||'application/octet-stream'});res.end(b);});}).listen(0);
const port=srv.address().port; const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']}); const pg=await b.newPage({viewport:{width:360,height:480}});
pg.on('console',m=>console.log('>',m.text())); pg.on('pageerror',e=>console.log('ERR',e.message));
const S=JSON.parse(spec); await pg.goto(`http://localhost:${port}/view/view2.html?m=${model}&${S.q||""}&w=${S.w||360}&h=${S.h||480}`); await pg.waitForFunction('window.ready',null,{timeout:60000}); console.log('dur',await pg.evaluate('info'));
let i=0; for(const a of S.shots){const d=await pg.evaluate(a=>shot(...a),a); fs.writeFileSync(`${out}-${String(i++).padStart(2,'0')}.jpg`,Buffer.from(d.split(',')[1],'base64'));}
await b.close(); srv.close();
