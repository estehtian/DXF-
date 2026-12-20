import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const srcPath = path.join(root, 'src', 'studio.html');
const outPath = path.join(root, 'index.html');

const src = fs.readFileSync(srcPath, 'utf8');

const styleMatch = src.match(/<style>([\s\S]*?)<\/style>/);
const bodyMatch = src.match(/<body>([\s\S]*?)<script>([\s\S]*?)<\/script>\s*<\/body>/);
if (!styleMatch || !bodyMatch) {
  throw new Error('Failed to parse <style>, <body>, or <script> from src/studio.html');
}

const css = styleMatch[1];
const bodyHtml = bodyMatch[1].trim();
const js = bodyMatch[2];

// Validate JavaScript syntax before encrypting
new vm.Script(js);

const payloadJson = JSON.stringify({ css, bodyHtml, js });
const plainBuf = Buffer.from(payloadJson, 'utf8');

const key = crypto.randomBytes(32);
const mask = crypto.randomBytes(32);
const maskedKey = Buffer.alloc(32);
for (let i = 0; i < 32; i++) maskedKey[i] = key[i] ^ mask[i];
const salt = crypto.randomBytes(16);

function sha256Buf(buf) {
  return crypto.createHash('sha256').update(buf).digest();
}

// SHA-256-CTR encryption
const cipherBuf = Buffer.allocUnsafe(plainBuf.length);
const blockInput = Buffer.allocUnsafe(32 + 16 + 4);
key.copy(blockInput, 0);
salt.copy(blockInput, 32);

for (let off = 0, ctr = 0; off < plainBuf.length; off += 32, ctr++) {
  blockInput.writeUInt32LE(ctr >>> 0, 48);
  const ks = sha256Buf(blockInput);
  const end = Math.min(32, plainBuf.length - off);
  for (let i = 0; i < end; i++) {
    cipherBuf[off + i] = plainBuf[off + i] ^ ks[i];
  }
}

const macHex = sha256Buf(Buffer.concat([key, salt, cipherBuf])).toString('hex');
const ptHashHex = sha256Buf(Buffer.concat([Buffer.from('PDS2D-ESTEHTIAN:', 'utf8'), plainBuf])).toString('hex');

const b64Cipher = cipherBuf.toString('base64');
const b64Salt = salt.toString('base64');
const b64Mask = mask.toString('base64');
const b64MaskedKey = maskedKey.toString('base64');

const protectedHtml = `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>FASHION STYLE ESTEHTIAN · Studio Pola</title>
<style id="__pds_boot_css">
body{margin:0;background:#0f172a;color:#e2e8f0;font:14px/1.5 -apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif;display:grid;place-items:center;min-height:100vh}
.lock-box{max-width:440px;padding:24px;border-radius:12px;background:#1e293b;border:1px solid #334155;text-align:center;box-shadow:0 12px 40px #00000055}
.lock-box h1{margin:0 0 8px;font-size:18px;color:#f87171}.lock-box p{margin:0;color:#cbd5e1;font-size:13px}
</style>
</head>
<body>
<noscript><div class="lock-box"><h1>JavaScript Diperlukan</h1><p>Aktifkan JavaScript untuk membuka FASHION STYLE ESTEHTIAN.</p></div></noscript>
<script id="pds-vault" type="text/plain">${b64Cipher}</script>
<script>
(function(){
'use strict';
function b64(s){var r=atob(s),n=r.length,a=new Uint8Array(n);for(var i=0;i<n;i++)a[i]=r.charCodeAt(i);return a}
var K=new Uint32Array([1116352408,1899447441,3049323471,3921009573,961987163,1508970993,2453635748,2870763221,3624381080,310598401,607225278,1426881987,1925078388,2162078206,2614888103,3248222580,3835390401,4022224774,264347078,604807628,770255983,1249150122,1555081692,1996064986,2554220882,2821834349,2952996808,3210313671,3336571891,3584528711,113926993,338241895,666307205,773529912,1294757372,1396182291,1695183700,1986661051,2177026350,2456956037,2730485921,2820302411,3259730800,3345764771,3516065817,3600352804,4094571909,275423344,430227734,506948616,659060556,883997877,958139571,1322822218,1537002063,1747873779,1955562222,2024104815,2227730452,2361852424,2428436474,2756734187,3204031479,3329325298]);
var H0=new Uint32Array([1779033703,3144134277,1013904242,2773480762,1359893119,2600822924,528734635,1541459225]);
var W=new Uint32Array(64);
function sha(m){
 var n=m.length,bl=((n+9+63)>>6)<<4,p=new Uint32Array(bl),i,j;
 for(i=0;i<n;i++)p[i>>2]|=m[i]<<((3-(i&3))*8);
 p[n>>2]|=0x80<<((3-(n&3))*8);
 p[bl-2]=(n>>>29)>>>0;p[bl-1]=(n<<3)>>>0;
 var h0=H0[0],h1=H0[1],h2=H0[2],h3=H0[3],h4=H0[4],h5=H0[5],h6=H0[6],h7=H0[7];
 for(i=0;i<bl;i+=16){
  for(j=0;j<16;j++)W[j]=p[i+j];
  for(j=16;j<64;j++){
   var x=W[j-2],s1=((x>>>17)|(x<<15))^((x>>>19)|(x<<13))^(x>>>10);
   var y=W[j-15],s0=((y>>>7)|(y<<25))^((y>>>18)|(y<<14))^(y>>>3);
   W[j]=(W[j-16]+s0+W[j-7]+s1)|0;
  }
  var a=h0,b=h1,c=h2,d=h3,e=h4,f=h5,g=h6,h=h7;
  for(j=0;j<64;j++){
   var S1=((e>>>6)|(e<<26))^((e>>>11)|(e<<21))^((e>>>25)|(e<<7));
   var ch=(e&f)^((~e)&g),t1=(h+S1+ch+K[j]+W[j])|0;
   var S0=((a>>>2)|(a<<30))^((a>>>13)|(a<<19))^((a>>>22)|(a<<10));
   var maj=(a&b)^(a&c)^(b&c),t2=(S0+maj)|0;
   h=g;g=f;f=e;e=(d+t1)|0;d=c;c=b;b=a;a=(t1+t2)|0;
  }
  h0=(h0+a)|0;h1=(h1+b)|0;h2=(h2+c)|0;h3=(h3+d)|0;
  h4=(h4+e)|0;h5=(h5+f)|0;h6=(h6+g)|0;h7=(h7+h)|0;
 }
 var o=new Uint8Array(32),hs=[h0,h1,h2,h3,h4,h5,h6,h7];
 for(i=0;i<8;i++){o[i*4]=(hs[i]>>>24)&255;o[i*4+1]=(hs[i]>>>16)&255;o[i*4+2]=(hs[i]>>>8)&255;o[i*4+3]=hs[i]&255;}
 return o;
}
function hex(u){var s='';for(var i=0;i<u.length;i++)s+=(u[i]<16?'0':'')+u[i].toString(16);return s}
function cat(){var t=0,i,o=0,r;for(i=0;i<arguments.length;i++)t+=arguments[i].length;r=new Uint8Array(t);for(i=0;i<arguments.length;i++){r.set(arguments[i],o);o+=arguments[i].length}return r}
function fail(){
 document.body.innerHTML='<div class="lock-box"><h1>Integritas File Terkunci</h1><p>File HTML ini telah dimodifikasi atau rusak dan tidak dapat dijalankan.<br><small>Integrity check failed: file tampering detected.</small></p></div>';
}
try{
 var v=document.getElementById('pds-vault');
 if(!v)return fail();
 var c=b64(v.textContent.trim()),s=b64('${b64Salt}'),m=b64('${b64Mask}'),mk=b64('${b64MaskedKey}'),k=new Uint8Array(32),i;
 for(i=0;i<32;i++)k[i]=mk[i]^m[i];
 if(hex(sha(cat(k,s,c)))!=='${macHex}')return fail();
 var p=new Uint8Array(c.length),bi=new Uint8Array(52),off=0,ctr=0;
 bi.set(k,0);bi.set(s,32);
 for(;off<c.length;off+=32,ctr++){
  bi[48]=ctr&255;bi[49]=(ctr>>>8)&255;bi[50]=(ctr>>>16)&255;bi[51]=(ctr>>>24)&255;
  var ks=sha(bi),end=Math.min(32,c.length-off);
  for(i=0;i<end;i++)p[off+i]=c[off+i]^ks[i];
 }
 var pfx=new TextEncoder().encode('PDS2D-ESTEHTIAN:');
 if(hex(sha(cat(pfx,p)))!=='${ptHashHex}')return fail();
 var d=JSON.parse(new TextDecoder().decode(p));
 var bc=document.getElementById('__pds_boot_css');if(bc)bc.remove();
 var st=document.createElement('style');st.textContent=d.css;document.head.appendChild(st);
 document.body.innerHTML=d.bodyHtml;
 var sc=document.createElement('script');sc.textContent=d.js;document.body.appendChild(sc);
}catch(e){fail()}
})();
</script>
</body>
</html>
`;

fs.writeFileSync(outPath, protectedHtml, 'utf8');
console.log(`Protected HTML built: index.html (${protectedHtml.length} bytes, SHA-256 verified & encrypted)`);
