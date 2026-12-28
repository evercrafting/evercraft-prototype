// Build a separate static site. Never write into the installed Pages tree.
import {readFileSync,writeFileSync,mkdirSync,copyFileSync,realpathSync} from 'node:fs';
import {resolve,dirname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const out=resolve(process.argv[2]||'');
if(!process.argv[2]||(realpathSync(dirname(out))+sep).startsWith(root))throw Error('Choose a new directory outside this repository');
mkdirSync(out);
const site='https://joinevercraft.com/';
// Public acquisition must never launch the legacy install origin.
const app=site;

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
const template=read('scripts/public-entry/invite-template.html');
for(const path of ['invite/']){
  let html=template.replaceAll(site+'join/',site+path)
    .replaceAll('../','/').replace('href="/#/signin"','href="'+app+'#/signin"')
    .replace('</head>','<meta name="referrer" content="no-referrer">\n<script defer src="/entry.js"></script>\n</head>')
    .replace('</style>','.helper a { color: inherit; }\n</style>')
    .replace('</section>','<p class="helper"><a href="/privacy/">Privacy Policy</a> · <a href="/terms/">Terms of Service</a></p></section>');
  if(!html.includes('href="'+app+'#/signin"')||!html.includes('rel="canonical" href="'+site+path+'"'))throw Error('Review changed landing template');
  write(path+'index.html',html);
}
// Friend codes stay in fragments. Never forward arbitrary routes, tokens, queries or return URLs.
write('entry.js',`'use strict';
const link=document.querySelector('a.join');
const label=link.querySelector('[data-entry-label]')||link.firstChild;
const original=label.textContent;
const standard=link.href;
function updateInvitation(){
  link.href=standard;
  label.textContent=original;
  const match=/^#\\/account-friends\\?friend=([A-F0-9]{12})$/.exec(location.hash);
  if(!match || location.search)return;
  link.href='${app}#/account-friends?friend='+match[1];
  label.textContent='Open friend invitation';
}
updateInvitation();
addEventListener('hashchange',updateInvitation);
`);
const footer=`<footer><div class="wrap"><nav aria-label="Footer"><a href="/">EverCraft</a><a href="${site}privacy/">Privacy Policy</a><a href="${site}terms/">Terms of Service</a><a href="/privacy/#contact">Contact</a></nav>
<p>EverCraft is unofficial Fan Content permitted under the <a href="https://company.wizards.com/en/legal/fancontentpolicy">Wizards of the Coast Fan Content Policy</a>. It is not approved or endorsed by Wizards of the Coast. Portions of the materials used are property of Wizards of the Coast. © Wizards of the Coast LLC.</p></div></footer>`;
function page(path,title,description,body){
  const home=path===''||path==='join/';
  const label=home?title:title+' · EverCraft';
  write(path+'index.html',`<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#101214">
<meta name="referrer" content="no-referrer">
<title>${label}</title>
<meta name="description" content="${description}">
<link rel="canonical" href="${site}${path}">
<link rel="icon" href="/brand/evercraft-icon-small-red.svg" type="image/svg+xml">
<meta property="og:type" content="website">
<meta property="og:site_name" content="EverCraft">
<meta property="og:title" content="${label}">
<meta property="og:description" content="${description}">
<meta property="og:url" content="${site}${path}">
<meta property="og:image" content="${site}invite/social-v2.jpg">
<meta property="og:image:alt" content="EverCraft, a Commander deck builder for your playgroup">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${label}">
<meta name="twitter:description" content="${description}">
<meta name="twitter:image" content="${site}invite/social-v2.jpg">
<link rel="stylesheet" href="/fonts/inter.css">
<link rel="stylesheet" href="/site.css">
${home?'<script defer src="/entry.js"></script>':''}
</head><body>
<header><div class="wrap"><a class="identity" href="/"><img src="/brand/evercraft-icon-small-red.svg" width="32" height="32" alt=""><img src="/brand/evercraft-wordmark-ivory.svg" width="122" height="24" alt="EverCraft"></a>
<nav aria-label="Main">${home?'<a href="#install">Install guide</a>':''}<a href="${site}privacy/">Privacy Policy</a><a href="${site}terms/">Terms of Service</a></nav></div></header>
${home?body:`<main class="wrap doc"><h1>${title}</h1><p class="date">Effective December 12, 2026</p>${body}</main>`}
${footer}</body></html>`.replaceAll('{{app}}',app));
}
// Preserve the previous image URLs for visitors with an older document.
for(const file of ['home-citadel','deck-sky-aqueduct','deck-library','magic-eclipse'])write('img/'+file+'.webp');
for(const width of [888,1290])write('img/primary-3x2/mountain-kingdom-'+width+'.webp');
write('site.css',read('scripts/public-entry/site.css'));
page('','EverCraft · Commander Deck Builder','Build and analyze Commander decks, explore card choices and connect with your playgroup.',read('scripts/public-entry/home.html'));
page('join/','EverCraft · Commander Deck Builder','Build and analyze Commander decks, explore card choices and connect with your playgroup.',read('scripts/public-entry/home.html'));
page('privacy/','Privacy Policy','How EverCraft handles Google data, accounts, local decks and messages, and how to request deletion.',read('scripts/public-entry/privacy.html'));
page('terms/','Terms of Service','Terms for building, analyzing and sharing decks and using EverCraft Social.',read('scripts/public-entry/terms.html'));
const notice=read('privacy.html').split('<h1>Privacy when you analyze a deck</h1>')[1]?.split('<p><a href=')[0];
if(!notice?.includes('Global Privacy Control'))throw Error('Review the current analysis disclosure');
page('analyze/','Privacy when you analyze a deck','What Analyze shares, how grouped reports work and what stays on your device.',notice+'<p><a href="/privacy/">Read the full EverCraft Privacy Policy</a></p>');
write('404.html','<!doctype html><title>EverCraft</title><h1>Page not found</h1><a href="/">Open EverCraft</a>');
write('_headers',`/*
  Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'
  Referrer-Policy: no-referrer
  X-Content-Type-Options: nosniff
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  Cache-Control: no-cache
`);
