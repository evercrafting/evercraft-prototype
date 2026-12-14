async function chooseUpgradeFilter(page,kind,value){
  await page.locator(kind==="focus"?"#upgoal":"#upbudget").click();
  const sheet=page.getByRole("dialog",{name:kind==="focus"?"Upgrade focus":"Card budget",exact:true});
  await sheet.locator('[data-a="upgrade-filter-value"][data-value="'+value+'"]').click();
  await sheet.waitFor({state:"detached"});
}
async function browseSynergies(page){
  await page.getByRole("button",{name:/Browse all synergies/}).click();
  const sheet=page.getByRole("dialog",{name:"Browse all synergies",exact:true});
  await sheet.waitFor();
  return sheet;
}
async function findSynergyOnPage(sheet,name){
  const row=sheet.locator('[data-synergy-name="'+name+'"]');
  const next=sheet.getByRole("button",{name:"Next results",exact:true});
  for(let i=0;i<100&&!await row.count()&&await next.count()&&await next.isEnabled();i++)await next.click();
  return row;
}
module.exports={chooseUpgradeFilter,browseSynergies,findSynergyOnPage};
