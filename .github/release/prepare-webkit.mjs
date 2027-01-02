// Keep the hosted Ubuntu renderer and the pinned Playwright package unchanged.
// Only the signed APT acquisition is retried; never interrupt/retry a dpkg install.
import {spawnSync} from 'node:child_process';
import {existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const aptNetwork = [
  '-o', 'Acquire::http::Timeout=15',
  '-o', 'Acquire::https::Timeout=15',
  '-o', 'Acquire::Retries=1',
  // Translation indexes are not used by dependency resolution or rendering.
  '-o', 'Acquire::Languages=none',
  '-o', 'APT::Update::Error-Mode=any',
];
const azureURI = /https?:\/\/azure\.archive\.ubuntu\.com\/ubuntu(?=\/|\s|$)/g;

// Read the exact package list from the installed, pinned Playwright CLI.
// Never evaluate its shell command. Reject unknown output formats and flags.
export function parseWebKitPlan(stdout) {
  const lines = stdout.trim().split(/\r?\n/).filter(line => line.includes('apt-get install'));
  if (lines.length !== 1) throw Error('Expected exactly one Playwright APT plan');
  const match = /apt-get update\s*&&\s*apt-get install -y --no-install-recommends ((?:[a-z0-9][a-z0-9+.-]* )*[a-z0-9][a-z0-9+.-]*)(?:["'])?\s*$/.exec(lines[0]);
  if (!match) throw Error('Unrecognized Playwright APT plan; refusing to guess dependencies');
  const packages = match[1].split(' ');
  if (packages.length < 10 || new Set(packages).size !== packages.length) throw Error('Invalid Playwright APT package list');
  return packages;
}

// The hosted image includes a Microsoft product feed unrelated to the pinned
// Playwright WebKit dependency plan. APT's strict update fails even if every
// Ubuntu index succeeded when that exact feed returns HTTP 429. Only diagnose
// the explicit APT error, not arbitrary text or another provider's failure.
export function microsoftFeedRateLimited(error) {
  return typeof error?.aptUpdateOutput === 'string' &&
    /^E: Failed to fetch https:\/\/packages\.microsoft\.com\/ubuntu\/24\.04\/prod\/dists\/noble\/InRelease[ \t]+429(?:[ \t]|$)/m.test(error.aptUpdateOutput);
}
function withoutRateLimitedMicrosoftFeed(text, name) {
  let count=0;
  const uri='https://packages.microsoft.com/ubuntu/24.04/prod';
  const listLine=/^[ \t]*deb[ \t]+(?:\[[^\]\r\n]+\][ \t]+)?https:\/\/packages\.microsoft\.com\/ubuntu\/24\.04\/prod\/?[ \t]+noble[ \t]+main[ \t]*(?:#.*)?$/;
  const keep = part => {
    if (name.endsWith('.sources')) {
      if (/^[ \t]+\S/m.test(part)) return part; // unknown/multiline stanza: leave intact
      const field = key => {
        const values=[...part.matchAll(new RegExp('^'+key+':[ \t]*([^\r\n]*)$', 'gm'))].map(x=>x[1].trim());
        return values.length===1?values[0]:'';
      };
      if (field('Types')!=='deb' || ![uri,uri+'/'].includes(field('URIs')) ||
          field('Suites')!=='noble' || field('Components')!=='main') return part;
    } else if (!listLine.test(part.replace(/\r?\n$/,''))) return part;
    count++;return '';
  };
  const parts=name.endsWith('.sources')?text.split(/(\r?\n[ \t]*\r?\n)/):text.split(/(?<=\n)/);
  const value=parts.map((part,i)=>name.endsWith('.sources')&&i%2?part:keep(part)).join('');
  return {value,count};
}

// Only change the official Ubuntu Azure mirror, in disposable copies of APT
// sources. Preserve suites, Signed-By, and trust options. When specifically
// rate-limited, exclude just the unrelated Microsoft feed for this one APT
// transaction; never edit the runner's original sources or retry a dpkg install.
export function makeFallbackSources(sourceRoot, targetRoot, {omitRateLimitedMicrosoftFeed=false}={}) {
  const sourceList = join(targetRoot, 'sources.list');
  const sourceParts = join(targetRoot, 'sources.list.d');
  mkdirSync(sourceParts, {recursive:true});
  let changed = false, omitted = 0;
  // GitHub Ubuntu runners may use a local APT mirror list instead of a
  // literal Azure URI. Only recognize that exact runner-managed list, and
  // only if it actually contains the official Azure Ubuntu archive.
  const mirrorList = join(sourceRoot, 'apt-mirrors.txt');
  const hasAzureMirror = existsSync(mirrorList) &&
    /^\s*https?:\/\/azure\.archive\.ubuntu\.com\/ubuntu\/?(?:[ \t]+[^\r\n]*)?\s*$/m.test(readFileSync(mirrorList, 'utf8'));
  const runnerMirrorURI = /mirror\+file:\/{1,3}etc\/apt\/apt-mirrors\.txt(?=\s|$)/g;
  const copy = (src, dest) => {
    const before = existsSync(src) ? readFileSync(src, 'utf8') : '';
    let after = before.replace(azureURI, 'https://archive.ubuntu.com/ubuntu');
    if (hasAzureMirror) after = after.replace(runnerMirrorURI, 'https://archive.ubuntu.com/ubuntu');
    if (before !== after) changed = true;
    if (omitRateLimitedMicrosoftFeed) {
      const filtered=withoutRateLimitedMicrosoftFeed(after, dest);
      after=filtered.value;omitted+=filtered.count;
    }
    writeFileSync(dest, after, {mode:0o644});
  };
  copy(join(sourceRoot, 'sources.list'), sourceList);
  const parts = join(sourceRoot, 'sources.list.d');
  if (existsSync(parts)) {
    for (const name of readdirSync(parts).sort()) {
      if (/^[\w.-]+\.(?:list|sources)$/.test(name)) copy(join(parts,name), join(sourceParts,name));
    }
  }
  if (!changed) throw Error('No official Azure Ubuntu source found; no arbitrary mirror substitution');
  if (omitRateLimitedMicrosoftFeed && !omitted) throw Error('Rate-limited Microsoft feed source could not be identified exactly');
  return ['-o', 'Dir::Etc::sourcelist='+sourceList, '-o', 'Dir::Etc::sourceparts='+sourceParts];
}

function execute(command, args, {capture=false}={}) {
  const aptUpdate = command==='sudo' && args.includes('apt-get') && args.at(-1)==='update';
  const stdio = aptUpdate?['ignore','pipe','pipe']:capture?['ignore','pipe','inherit']:'inherit';
  const result = spawnSync(command, args, {encoding:'utf8', stdio, ...(aptUpdate?{maxBuffer:16*1024*1024}:{})});
  if (aptUpdate) { if(result.stdout)process.stdout.write(result.stdout);if(result.stderr)process.stderr.write(result.stderr); }
  if (result.error) throw result.error;
  if (result.status !== 0) {
    const error=Error(command+' exited '+(result.status ?? result.signal ?? 'unknown'));
    if(aptUpdate)error.aptUpdateOutput=(result.stdout||'')+'\n'+(result.stderr||'');
    throw error;
  }
  return result.stdout || '';
}

// Dependency download has no dpkg side effects: a stalled mirror can be killed
// and safely retried once. Package installation remains a mandatory single
// transaction and is forbidden from silently fetching missing archives.
export function prepareWebKit({cli, temp, sourceRoot='/etc/apt', run=execute, log=console.log}) {
  const dryRun = run(cli, ['install-deps','--dry-run','webkit'], {capture:true});
  const packages = parseWebKitPlan(dryRun);
  const work = mkdtempSync(join(temp, 'evercraft-webkit-apt-'));
  const apt = (seconds, source, args) => run('sudo', [
    'timeout','--kill-after=5s',seconds+'s','apt-get',...aptNetwork,...source,...args,
  ]);
  const fetch = source => {
    apt(45,source,['update']);
    apt(120,source,['--download-only','install','-y','--no-install-recommends',...packages]);
  };
  try {
    let source = [];
    try {
      log('WebKit setup: acquiring signed Ubuntu packages (primary mirror)');
      fetch(source);
    } catch(error) {
      log('WebKit setup: primary APT acquisition failed: '+error.message+'; trying official alternate once');
      const omitRateLimitedMicrosoftFeed=microsoftFeedRateLimited(error);
      if(omitRateLimitedMicrosoftFeed)log('WebKit setup: isolate the rate-limited unrelated Microsoft feed in disposable APT sources; keep strict Ubuntu signature and download checks');
      source = makeFallbackSources(sourceRoot, work, {omitRateLimitedMicrosoftFeed});
      fetch(source);
    }
    log('WebKit setup: archives ready; installing without network downloads');
    // No timeout wrapper here: do not kill dpkg mid-transaction. The original
    // job timeout remains the outer bound; an install failure stops the job.
    run('sudo',['apt-get',...aptNetwork,...source,'--no-download','install','-y','--no-install-recommends',...packages]);
    log('WebKit setup: installing pinned browser binary');
    run('timeout',['--kill-after=5s','120s',cli,'install','webkit']);
    log('WebKit setup: complete; mandatory browser journeys may begin');
  } finally {
    rmSync(work,{recursive:true,force:true});
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  if (!process.argv[2] || !process.env.RUNNER_TEMP) throw Error('Usage: prepare-webkit.mjs <pinned Playwright CLI> with RUNNER_TEMP');
  prepareWebKit({cli:resolve(process.argv[2]),temp:process.env.RUNNER_TEMP});
}
