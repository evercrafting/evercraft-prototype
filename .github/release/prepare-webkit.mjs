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

// Only change the official Ubuntu Azure mirror, in disposable copies of APT
// sources. Preserve suites, Signed-By, third-party URLs, and trust options.
export function makeFallbackSources(sourceRoot, targetRoot) {
  const sourceList = join(targetRoot, 'sources.list');
  const sourceParts = join(targetRoot, 'sources.list.d');
  mkdirSync(sourceParts, {recursive:true});
  let changed = false;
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
  return ['-o', 'Dir::Etc::sourcelist='+sourceList, '-o', 'Dir::Etc::sourceparts='+sourceParts];
}

function execute(command, args, {capture=false}={}) {
  const result = spawnSync(command, args, {encoding:'utf8', stdio:capture?['ignore','pipe','inherit']:'inherit'});
  if (result.error) throw result.error;
  if (result.status !== 0) throw Error(command+' exited '+(result.status ?? result.signal ?? 'unknown'));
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
      source = makeFallbackSources(sourceRoot, work);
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
