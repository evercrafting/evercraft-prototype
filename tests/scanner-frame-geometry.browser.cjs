const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const baseline=process.env.EVERCRAFT_QA_BASELINE==="1";
(async()=>{
  const host=await serveHomeScreen(()=>process.cwd());
  const origin=new URL(host.base).origin;
  const browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  try{
    const context=await browser.newContext({...devices[process.env.EVERCRAFT_SCANNER_PROFILE||"iPhone 13"],serviceWorkers:"block"});
    await useLocalLibrary(context,"Camera frame geometry QA");
    await context.route(url=>url.origin!==origin,route=>route.abort());
    await context.addInitScript(()=>{
      window.frameQA={reads:0,draws:0,last:[],active:0};
      for(const key of ["clientWidth","clientHeight"]){
        const get=Object.getOwnPropertyDescriptor(Element.prototype,key).get;
        Object.defineProperty(Element.prototype,key,{configurable:true,get(){
          if(this.classList?.contains("sc-surface"))frameQA.reads++;
          return get.call(this);
        }});
      }
      const draw=CanvasRenderingContext2D.prototype.drawImage;
      CanvasRenderingContext2D.prototype.drawImage=function(...args){
        const result=draw.apply(this,args);
        if(this.canvas.classList?.contains("sc-surface")){
          frameQA.draws++;
          frameQA.last=[this.canvas.width,this.canvas.height,...args.slice(1,5)];
        }
        return result;
      };
      window.Tesseract={createWorker:async()=>({setParameters:async()=>{},recognize:async()=>({data:{text:"",confidence:0}})})};
      Object.defineProperty(navigator,"mediaDevices",{value:{
        enumerateDevices:async()=>[{kind:"videoinput",deviceId:"wide",label:"Back Camera"}],
        getUserMedia:async()=>{
          const source=document.createElement("canvas");source.width=1280;source.height=720;
          const painter=source.getContext("2d");
          const render=()=>{painter.fillStyle="#43695d";painter.fillRect(0,0,source.width,source.height);painter.fillStyle="#ddd";painter.fillText(String(performance.now()),20,30)};
          render();
          const stream=source.captureStream(30),track=stream.getVideoTracks()[0];
          const stop=track.stop.bind(track);
          frameQA.active++;
          const pump=setInterval(render,34);
          track.stop=()=>{clearInterval(pump);if(track.readyState!=="ended")frameQA.active--;stop();};
          window.changeCameraSource=()=>{source.width=640;source.height=480;render();};
          track.getSettings=()=>({deviceId:"wide"});track.getCapabilities=()=>({});
          return stream;
        }
      }});
    });
    const page=await context.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
    await page.goto(host.base+"#/scan");
    const ready=page.locator(".scan-preview-ready");
    const probe=()=>page.evaluate(()=>({...frameQA}));
    for(let repeat=0;repeat<2;repeat++){
      await page.getByRole("button",{name:"Open camera"}).tap();
      await ready.waitFor({state:"visible"});
      const start=await probe();
      await page.waitForFunction(draws=>frameQA.draws>=draws+28,start.draws);
      const end=await probe();
      assert(end.last[0]>0&&end.last[1]>0);
      console.log(JSON.stringify({mode:baseline?"baseline":"candidate",engine:wk?"webkit":"chromium",cycle:repeat+1,painted:end.draws-start.draws,layoutReads:end.reads-start.reads,canvas:end.last.slice(0,2)}));
      if(!baseline)assert.equal(end.reads-start.reads,0,"steady camera frames must not read the page layout");
      const size=repeat?{width:390,height:660}:{width:610,height:380};
      await page.setViewportSize(size);
      await page.waitForFunction(({width,height,old})=>frameQA.draws>old&&Math.abs(frameQA.last[0]/frameQA.last[1]-width/height)<.01,{...size,old:end.draws});
      assert(await ready.isVisible());
      // Linux WPE's canvas-capture track does not consistently advertise a
      // mid-stream resolution change. Keep viewport resizing mandatory in
      // both engines; run the source-switch assertion by default in Chromium.
      if(!wk||process.env.EVERCRAFT_QA_WPE_SOURCE_RESIZE==="1"){
        await page.evaluate(()=>changeCameraSource());
        await page.waitForFunction(()=>document.querySelector(".sc-cam video")?.videoWidth===640&&frameQA.last[2]+frameQA.last[4]<=640.1);
      }
      const afterResize=await probe();
      assert(afterResize.last[0]*afterResize.last[1]<505000,"the existing camera backing-store cap remains bounded");
      await page.getByRole("button",{name:"Close scanner"}).tap();
      await page.locator(".sc-surface").waitFor({state:"detached"});
      const closed=await probe();
      assert.equal(closed.active,0,"the camera track is stopped on dismissal");
      await page.waitForTimeout(180);
      assert.deepEqual(await probe(),closed,"dismissed scanner retains no drawing or layout reads");
      if(!repeat)await page.goto(host.base+"#/scan");
    }
    assert.deepEqual(errors,[]);
    console.log("Camera preview: two start/resize/close cycles, capped buffer, no retained draws; source format: "+(!wk||process.env.EVERCRAFT_QA_WPE_SOURCE_RESIZE==="1"?"checked":"needs real-device verification"));
    await context.close();
  }finally{await browser.close();await host.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
