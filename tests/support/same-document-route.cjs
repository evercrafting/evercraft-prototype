const assert=require('node:assert/strict');

// page.goto() to the current URL reloads the document. If that cancels a
// background lookup, WebKit can report an uncaught page error. Repeated visits
// therefore stay in the same document; intentional reload tests use page.reload().
async function visitTestRoute(page,url,options){
  if(page.url()!==new URL(url).href)return page.goto(url,options);
  await page.evaluate(()=>{window.__sameDocumentRouteVisits=(window.__sameDocumentRouteVisits||0)+1});
  return null;
}

async function assertSameDocumentVisits(page,expected,label=''){
  const actual=await page.evaluate(()=>window.__sameDocumentRouteVisits||0);
  assert.equal(actual,expected,label+' repeated route visits must keep the same document');
}

module.exports={visitTestRoute,assertSameDocumentVisits};
