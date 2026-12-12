// Build a separate static site. Never write into the installed Pages tree.
import {readFileSync,writeFileSync,mkdirSync,copyFileSync,realpathSync} from 'node:fs';
import {resolve,dirname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const out=resolve(process.argv[2]||'');
if(!process.argv[2]||(realpathSync(dirname(out))+sep).startsWith(root))throw Error('Choose a new directory outside this repository');
mkdirSync(out);
const site='https://joinevercraft.com/';
const app='https://evercrafting.github.io/evercraft-prototype/';
const hosted='https://evercraft.evercraft-app.workers.dev/';
const read=file=>readFileSync(resolve(root,file),'utf8');
function write(file,data){
  const dest=resolve(out,file);
  mkdirSync(dirname(dest),{recursive:true});
  if(data===undefined)copyFileSync(resolve(root,file),dest);
  else writeFileSync(dest,data);
}
for(const file of ['invite/social-v2.jpg','brand/evercraft-icon-small-red.svg','brand/evercraft-wordmark-ivory.svg',
  'img/decks-cloud-canyon.webp','fonts/inter.css','fonts/Inter-LICENSE.txt','fonts/InterVariable.woff2',
  'fonts/InterVariable-Italic.woff2','fonts/InterVariable-latin.woff2','fonts/InterVariable-Italic-latin.woff2'])write(file);
const template=read('join/index.html');
for(const path of ['','join/','invite/']){
  let html=template.replaceAll(app+'join/',site+path).replaceAll(app,site)
    .replaceAll('../','/').replace('href="/#/signin"','href="'+app+'#/signin"')
    .replace('</head>','<meta name="referrer" content="no-referrer">\n<script defer src="/entry.js"></script>\n</head>')
    .replace('</style>','.helper a { color: inherit; }\n</style>')
    .replace('</section>','<p class="helper"><a href="/privacy/">Privacy</a> · <a href="/terms/">Terms of use</a></p></section>');
  if(!path)html=html.replaceAll('Join EverCraft','EverCraft').replaceAll("You're invited to join EverCraft",'EverCraft · Commander Deck Builder')
    .replace('You’re invited to join EverCraft','Build your Commander deck')
    .replace('      EverCraft\n','      Open EverCraft\n')
    .replace('Already a member? Use the same button to open EverCraft or sign in.','Already installed? Open your existing Home Screen app to keep using your saved decks.');
  if(!html.includes('href="'+app+'#/signin"')||!html.includes('rel="canonical" href="'+site+path+'"'))throw Error('Review changed landing template');
  write(path+'index.html',html);
}
// Friend codes stay in fragments. Never forward arbitrary routes, tokens, queries or return URLs.
write('entry.js',`'use strict';
const link=document.querySelector('a.join');
const original=link.firstChild.textContent;
function updateInvitation(){
  link.href='${app}#/signin';
  link.firstChild.textContent=original;
  const match=/^#\\/account-friends\\?friend=([A-F0-9]{12})$/.exec(location.hash);
  if(!match || location.search)return;
  link.href='${app}#/account-friends?friend='+match[1];
  link.firstChild.textContent='Open friend invitation';
}
updateInvitation();
addEventListener('hashchange',updateInvitation);
`);
write('privacy/index.html',read('privacy.html').replace('./#/settings',app+'#/settings')
  .replace('<h1>Privacy when you analyze a deck</h1>','<h1>EverCraft privacy</h1><p>This page links to the existing EverCraft app. Friend codes stay in the link fragment and pass to the app when you open an invitation.</p><h2>Privacy when you analyze a deck</h2>'));
write('terms/index.html',`<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Terms of use · EverCraft</title><style>body{color-scheme:dark;background:#101216;color:white;font:1rem/1.6 system-ui;margin:3rem auto;max-width:36rem;padding:1rem}a{color:inherit}</style>
</head><body><main><h1>EverCraft terms of use</h1><p><a href="${hosted}terms">Read the current EverCraft terms of use</a></p>
<p><a href="/privacy/">Privacy</a> · <a href="/">Back to EverCraft</a></p></main></body></html>`);
write('404.html','<!doctype html><title>EverCraft</title><h1>Page not found</h1><a href="/">Open EverCraft</a>');
write('_headers',`/*
  Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'
  Referrer-Policy: no-referrer
  X-Content-Type-Options: nosniff
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  Cache-Control: no-cache
`);
