const assert = require("node:assert/strict");
const { chromium, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");
const coach = require("../game-night-coach.js");

const virtue = {
  s: "virtue-of-persistence", n: "Virtue of Persistence // Locthwain Scorn", layout: "adventure",
  tl: "Enchantment // Sorcery — Adventure", ci: ["B"], mv: 7, legal: "legal", kw: [],
  ot: "At the beginning of your upkeep, put target creature card from a graveyard onto the battlefield under your control. // Target creature gets -3/-3 until end of turn. You gain 2 life.",
  faces: [
    { n: "Virtue of Persistence", tl: "Enchantment", ot: "At the beginning of your upkeep, put target creature card from a graveyard onto the battlefield under your control." },
    { n: "Locthwain Scorn", tl: "Sorcery — Adventure", ot: "Target creature gets -3/-3 until end of turn. You gain 2 life." },
  ],
};
const mana = { lands: 36, mdfc: 2, eff: 38 };
const note = "Couldn’t protect my commander; kept getting hard targeted removal";
const defense = { s: "fixture-defense", n: "Fixture Defense", tl: "Instant", ot: "Target creature you control gains hexproof until end of turn." };

async function main() {
  assert.equal(coach.swapBudget("Under $5. Please."),5);
  assert.equal(coach.swapBudget("budget: $12.50"),12.50);
  assert.equal(coach.swapBudget("under $1,000"),null);
  assert.equal(coach.deckIntent("Under $5.",["What should I swap for draw?"]),"swaps");
  assert.equal(coach.deckIntent("What does Locthwain Scorn do?"),"card");
  const result = coach.review(note, [virtue, defense], mana);
  assert.deepEqual(result.topics, ["commander"]);
  assert.ok(result.advice.some(item => item.evidence.some(card => card.name === "Fixture Defense")));
  assert.ok(result.advice.some(item => item.title.includes("Timing check") && item.body.includes("upkeep")));
  assert.ok(coach.modesOf(virtue).every(mode => !mode.instant));
  assert.ok(!coach.modesOf({...defense,layout:"transform",faces:[virtue.faces[0],defense]}).some(coach.protectsTarget));
  assert.deepEqual(coach.review("Had a good night.",[],mana).topics,[]);
  assert.deepEqual(coach.review("I missed land drops and ran out of cards.",[],mana).topics,["mana","draw"]);

  const base = process.env.EVERCRAFT_TEST_URL || "http://127.0.0.1:8174/";
  const browser = await chromium.launch({ executablePath: process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"] });
  try {
    const context = await browser.newContext({...devices[process.env.EVERCRAFT_CAESAR_PROFILE||"iPhone 13"],viewport:{width:320,height:740},serviceWorkers:"block"});
    await context.route("**/*", route => {
      const url=new URL(route.request().url());
      return url.origin===new URL(base).origin && !url.pathname.endsWith("/auth/bootstrap.mjs") ? route.continue() : route.abort();
    });
    await context.addInitScript(() => {
      localStorage.ec5 ||= JSON.stringify({session:{name:"QA"}});
      window.EvercraftAccount={localAccess:()=>true};
    });
    const page=await context.newPage();
    page.setDefaultTimeout(8000);
    await page.goto(base+"#/deck/gisa");
    await page.getByRole("button",{name:/Ask Caesar/}).waitFor();
    await page.evaluate(({virtue,note})=>{
      const state=JSON.parse(localStorage.ec5);
      state.cardDB ||= {};
      state.cardDB[virtue.s]=virtue;
      const deck=state.decks.gisa;
      deck.cards.swamp--;
      deck.cards[virtue.s]=1;
      deck.notes=[{at:Date.now(),text:note,ver:"legacy",sugg:[{title:"Hold interaction",body:"Your instant-speed answers are Virtue of Persistence."}]}];
      localStorage.ec5=JSON.stringify(state);
    },{virtue,note});
    await page.reload();
    await page.getByText("Saved game night notes (1)",{exact:true}).tap();
    await page.locator(".note-history-entry summary").tap();
    await page.getByRole("button",{name:"Review with current deck"}).tap();
    await page.getByText("Saved game night notes (1)",{exact:true}).tap();
    await page.locator(".note-history-entry summary").tap();
    const review=page.locator(".note-history-entry");
    await review.getByText(/sorcery Adventure/).waitFor();
    assert.equal(await review.getByText(/Your instant-speed answers/).count(),0);
    await review.getByRole("button",{name:"Reply to review"}).tap();
    const reply=review.getByRole("textbox",{name:"Follow-up"});
    assert.equal(await reply.evaluate(el=>el===document.activeElement),true);
    assert.equal(await reply.evaluate(el=>getComputedStyle(el).fontSize),"16px");
    await reply.fill("It was exile.");
    await review.getByRole("button",{name:"Send reply"}).tap();
    await review.locator(".note-thread-turn").getByRole("heading",{name:"For exile removal"}).waitFor();
    await review.getByRole("button",{name:"Reply to review"}).tap();
    await reply.fill("All they did was bounce it the next turn.");
    await review.getByRole("button",{name:"Send reply"}).tap();
    assert.equal(await review.locator(".note-thread-turn").count(),2);
    await review.getByRole("heading",{name:"When your commander is bounced"}).waitFor();
    const launch=page.getByRole("button",{name:/Ask Caesar/});
    const chat=page.getByRole("dialog",{name:"Ask Caesar"});
    const composer=chat.getByRole("textbox",{name:"Ask Caesar"});
    const send=chat.getByRole("button",{name:"Send",exact:true});
    await launch.tap();
    await chat.getByRole("heading",{name:"Ask Caesar"}).waitFor();
    await composer.waitFor();
    assert.equal(await chat.locator(".caesar-prompts").count(),0);
    assert.equal(await chat.locator(".caesar-outgoing").count(),0);
    assert.equal(await chat.locator(".caesar-typing").count(),0);
    assert.equal(await chat.getByRole("heading",{name:"Ask Caesar"}).evaluate(el=>el===document.activeElement),true);
    assert.equal(await composer.evaluate(el=>getComputedStyle(el).fontSize),"16px");
    assert.equal(await chat.evaluate(el=>getComputedStyle(el).backgroundColor),"rgb(21, 22, 25)");
    assert.equal(await chat.locator(".caesar-form").evaluate(el=>getComputedStyle(el).backgroundColor),"rgb(9, 10, 15)");
    assert.equal(await send.evaluate(el=>getComputedStyle(el).width),"44px");
    assert.equal(await send.isDisabled(),true);
    await chat.locator(".caesar-form>.caesar-profile-avatar").waitFor();
    assert.equal(await chat.locator(".caesar-answer").first().evaluate(el=>getComputedStyle(el).backgroundColor),"rgb(36, 41, 54)");
    await composer.fill("Hi");
    assert.equal(await composer.evaluate(el=>getComputedStyle(el).outlineStyle),"none");
    assert.equal(await composer.evaluate(el=>el.matches(":focus-visible")),true);
    await page.waitForFunction(()=>getComputedStyle(document.querySelector(".caesar-form")).borderTopColor==="rgb(53, 56, 74)");
    await page.evaluate(()=>document.addEventListener("keydown",()=>{window.caesarSentAt=performance.now()},{capture:true,once:true}));
    await composer.press("Enter");
    await chat.getByText("Caesar is typing…",{exact:true}).waitFor({state:"attached"});
    await chat.locator(".caesar-status .caesar-avatar").waitFor();
    assert.match(await chat.locator(".caesar-outgoing .caesar-profile-avatar").innerText(),/^[A-Z]$/);
    assert.equal(await chat.getByText(/Hey! What are we working on today/).count(),0);
    assert.equal(await chat.locator(".caesar-typing i").count(),3);
    await chat.getByText(/Hey! What are we working on today/).waitFor();
    assert.ok(await page.evaluate(()=>performance.now()-window.caesarSentAt>=1150));
    await chat.locator(".caesar-row:has(.caesar-answer) > .caesar-avatar").waitFor();
    assert.equal(await composer.evaluate(el=>el===document.activeElement),true);
    await chat.getByRole("button",{name:"Start over"}).tap();
    await composer.fill("How do I protect my commander?");
    await send.tap();
    await chat.getByRole("heading",{name:"Identify what took your commander out"}).waitFor();
    await composer.fill("It was exile.");
    await send.tap();
    await chat.getByRole("heading",{name:"For exile removal"}).waitFor();
    await page.waitForFunction(()=>{
      const log=document.querySelector(".caesar-log");
      return log.scrollHeight-log.clientHeight-log.scrollTop<=2;
    });
    const contrast=await chat.evaluate(dialog=>{
      const luminance=color=>{
        const rgb=color.match(/[\d.]+/g).slice(0,3).map(Number).map(n=>n/255).map(n=>n<=0.04045?n/12.92:((n+0.055)/1.055)**2.4);
        return rgb[0]*0.2126+rgb[1]*0.7152+rgb[2]*0.0722;
      };
      return [
        ["h2",".caesar-header"],[".caesar-message",".caesar-message"],
        [".caesar-answer p",".caesar-answer"],[".caesar-answer h3",".caesar-answer"],
        [".caesar-answer b",".caesar-answer"],["textarea","textarea"],
      ].map(([foreground,background])=>{
        const levels=[luminance(getComputedStyle(dialog.querySelector(foreground)).color),
          luminance(getComputedStyle(dialog.querySelector(background)).backgroundColor)].sort((a,b)=>b-a);
        return (levels[0]+0.05)/(levels[1]+0.05);
      });
    });
    assert.ok(contrast.every(ratio=>ratio>=4.5),JSON.stringify(contrast));
    await page.setViewportSize({width:320,height:430});
    assert.ok(await send.evaluate(el=>el.getBoundingClientRect().right<=window.visualViewport.width));
    await page.waitForFunction(()=>document.querySelector(".caesar-form textarea").getBoundingClientRect().bottom<=window.visualViewport.offsetTop+window.visualViewport.height);
    await chat.getByRole("button",{name:"Close chat"}).tap();
    assert.equal(await chat.count(),0);
    assert.equal(await launch.evaluate(el=>el===document.activeElement),true);
    await launch.tap();
    assert.equal(await chat.locator(".caesar-message").count(),0);
    await composer.fill("I missed land drops and ran out of cards.");
    await send.tap();
    await chat.getByRole("heading",{name:"Find the first missed land drop"}).waitFor();
    await page.reload();
    await launch.tap();
    assert.equal(await chat.locator(".caesar-message").count(),0);
    await page.evaluate(()=>{
      const state=JSON.parse(localStorage.ec5);
      state.profile.avatar="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
      localStorage.ec5=JSON.stringify(state);
    });
    await page.reload();
    await launch.tap();
    await composer.fill("Hi");
    await send.tap();
    const profileAvatar=chat.locator(".caesar-outgoing .caesar-profile-avatar img");
    await profileAvatar.waitFor();
    assert.match(await profileAvatar.getAttribute("src"),/^data:image\/gif/);
    await chat.getByRole("button",{name:"Start over"}).tap();
    await composer.fill("What cards should I add or cut?");
    await send.tap();
    await chat.getByRole("heading",{name:"Analyze the saved deck first"}).waitFor();
    await composer.fill("What are my deck’s biggest weaknesses?");
    await send.tap();
    await chat.getByRole("heading",{name:"Your mana and early setup"}).waitFor();
    await chat.getByText(/land-face MDFCs = \d+ effective lands/).waitFor();
    await composer.fill("What does Locthwain Scorn do?");
    await send.tap();
    await chat.getByRole("heading",{name:/Virtue of Persistence/}).waitFor();
    const answer=chat.locator(".caesar-answer").last();
    await answer.getByText("Locthwain Scorn",{exact:true}).click();
    await answer.getByText(/Target creature gets -3\/-3/).waitFor();
    await answer.getByText("Report an answer",{exact:true}).click();
    await answer.getByRole("button",{name:"Open feedback form"}).click();
    await answer.getByText("Write a note first.").waitFor();
    await answer.getByRole("textbox",{name:"What should Caesar get right?"}).fill("Explain the Adventure face first.");
    await answer.getByRole("button",{name:"Open feedback form"}).click();
    const feedback=page.getByRole("dialog",{name:"Help & Feedback"});
    const reportText=await feedback.getByLabel("What should change?").inputValue();
    assert.match(reportText,/Answer category: card/);
    assert.match(reportText,/Explain the Adventure face first/);
    assert.doesNotMatch(reportText,/Locthwain Scorn|Virtue of Persistence/);
    assert.equal(await feedback.getByLabel("Category").inputValue(),"bug");
    assert.equal(context.pages().length,1);
    await feedback.getByRole("button",{name:"Close",exact:true}).click();
    await feedback.waitFor({state:"detached"});
    assert.equal(await answer.getByRole("textbox",{name:"What should Caesar get right?"}).inputValue(),"Explain the Adventure face first.");
    await composer.fill("What is commander tax?");
    await send.tap();
    await chat.getByRole("heading",{name:"CR 903.8"}).waitFor();
    await chat.getByRole("link",{name:"Wizards Comprehensive Rules"}).waitFor();
    await chat.getByRole("button",{name:"Close chat"}).click();
    await page.goto(base+"#/analysis/gisa");
    await page.getByRole("button",{name:"Analyze deck",exact:true}).click();
    await page.getByRole("status").filter({hasText:"Analysis ready"}).first().waitFor({timeout:60000});
    await page.goto(base+"#/deck/gisa");
    await launch.click();
    await composer.fill("What cards should I add or cut?");
    await send.tap();
    await chat.getByRole("heading",{name:/^Add .* Cut /}).first().waitFor({timeout:12000});
    await composer.fill("Under $5.");
    await send.click();
    const budgetReply=chat.locator(".caesar-answer").filter({hasText:/Estimated purchase price|No checked matches/}).last();
    await chat.locator(".caesar-answer").nth(1).waitFor();
    const prices=[...(await budgetReply.textContent()).matchAll(/Estimated purchase price: \$([0-9.]+)/g)];
    assert.ok(prices.length>0);
    assert.ok(prices.every(match=>Number(match[1].replace(/\.$/,""))<=5));
    const saved=await page.evaluate(()=>JSON.parse(localStorage.ec5).decks.gisa);
    assert.equal(saved.notes.length,1);
    assert.equal(saved.notes[0].replies.length,2);
    assert.equal(saved.cards["virtue-of-persistence"],1);
    console.log("Ask Caesar, contextual replies, typing, reset, and legacy notes passed at 320px.");
  } finally { await browser.close(); }
}
main().catch(error=>{console.error(error);process.exitCode=1});
