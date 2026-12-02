import { readFile, writeFile } from 'node:fs/promises';

const api = 'https://api.scryfall.com/bulk-data/default_cards';
const file = new URL('../feed5.json', import.meta.url);
const feed = JSON.parse(await readFile(file, 'utf8'));
const headers = { Accept: 'application/json', 'User-Agent': 'EvercraftFeed/1.0 (evercrafting.github.io)' };

async function json(url) {
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(120_000) });
  if (!response.ok) throw new Error('Scryfall returned HTTP '+response.status);
  return response.json();
}

const metadata = await json(api);
const download = new URL(metadata.download_uri);
if (download.protocol !== 'https:' || !download.hostname.endsWith('.scryfall.io')) {
  throw new Error('Unexpected Scryfall bulk download host');
}
const cards = await json(download);
if (!Array.isArray(cards) || cards.length < 1000) throw new Error('Incomplete Scryfall bulk data');

const byId = new Map(cards.map(card => [card.id, card]));
const byPrinting = new Map(cards.filter(card => card.games?.includes('paper')).map(card => [
  card.set+'/'+card.collector_number, card
]));
const knownSets = new Set(Object.keys(feed.sets));
const seen = new Set(feed.previews.map(entry => entry.card.oid).filter(Boolean));
const today = new Date().toISOString().slice(0, 10);

function syncPrinting(entry, card) {
  if (!card) return;
  const image = card.image_uris || card.card_faces?.[0]?.image_uris;
  entry.sid = card.id;
  if (image && card.image_status !== 'missing' && card.image_status !== 'placeholder') entry.image = image;
  entry.imageStatus = card.image_status;
}

for (const entry of feed.previews) {
  const card = byId.get(entry.card.sid) ?? byPrinting.get(entry.set.code+'/'+entry.card.cn);
  syncPrinting(entry.card, card);
  if (card) {
    entry.card.legal = card.legalities?.commander ?? entry.card.legal;
    if (entry.released && entry.released <= today && entry.status === 'revealed') entry.status = 'released';
  }
}
for (const drop of feed.sl) {
  for (const entry of drop.cards) syncPrinting(entry, byPrinting.get(entry.set+'/'+entry.cn));
}
for (const card of cards) {
  if (!knownSets.has(card.set) || !card.oracle_id || seen.has(card.oracle_id) ||
      !card.games?.includes('paper') || card.reprint || card.promo || card.lang !== 'en' ||
      /token|art_series|emblem|scheme|plane|vanguard/i.test(card.layout || '')) continue;
  seen.add(card.oracle_id);
  const entry = {
    n: card.name, s: card.name.toLowerCase().replace(/\/\/.*$/, '').replace(/[’']/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
    oid: card.oracle_id, tl: card.type_line, mc: card.mana_cost || '', mv: card.cmc,
    ot: card.oracle_text || card.card_faces?.map(face => face.oracle_text).join('\n') || '',
    ci: card.color_identity, kw: card.keywords, gc: !!card.game_changer,
    uri: card.scryfall_uri, cn: card.collector_number, legal: card.legalities?.commander, reprint: false
  };
  syncPrinting(entry, card);
  feed.previews.push({
    id: 'preview:'+card.oracle_id, status: card.released_at <= today ? 'released' : 'revealed',
    set: {code: card.set, name: card.set_name}, released: card.released_at,
    rel_state: 'confirmed', source: card.scryfall_uri,
    pv: card.preview, card: entry
  });
}
feed.as_of = today;
feed.generated = new Date().toISOString();
await writeFile(file, JSON.stringify(feed, null, 2)+'\n');
console.log('Refreshed '+feed.previews.length+' cards against Scryfall bulk data from '+metadata.updated_at);
