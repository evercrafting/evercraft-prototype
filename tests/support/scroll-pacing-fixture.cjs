// Only the known optional 30-day Home release search is a fixture outage.
function recentPrintingFeed(url){
  if(url.protocol!=="https:"||url.host!=="api.scryfall.com"||url.username||url.password||
    url.pathname!=="/cards/search"||url.hash)return false;
  const q=url.searchParams,keys=[...q.keys()].sort();
  if(keys.join(",")!=="dir,order,q,unique"||q.get("dir")!=="desc"||
    q.get("order")!=="released"||q.get("unique")!=="cards")return false;
  const dates=q.get("q")?.match(/^game:paper f:commander is:firstprint date>=([0-9]{4}-[0-9]{2}-[0-9]{2}) date<=([0-9]{4}-[0-9]{2}-[0-9]{2})$/);
  if(!dates)return false;
  const [first,last]=dates.slice(1).map(value=>Date.parse(value+"T00:00:00Z"));
  return Number.isFinite(first)&&Number.isFinite(last)&&last-first===30*86400000;
}
module.exports={recentPrintingFeed};
