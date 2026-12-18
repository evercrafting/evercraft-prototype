const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const test=require("node:test");
const vm=require("node:vm");
const source=fs.readFileSync(path.join(__dirname,"..","app.js"),"utf8");

function boot() {
  class Element {
    constructor() {
      this.children=[]; this.isConnected=true; this.className="";
      this.style={setProperty(){},removeProperty(){}};
      this.classList={
        add:(...values)=>{this.className=[this.className,...values].filter(Boolean).join(" ");},
        contains:value=>this.className.split(/\s+/).includes(value),
      };
      this.attributes=new Map();this.dataset={};this.textContent="";this.innerHTML="";
    }
    append(...children){this.children.push(...children);}
    addEventListener(){}
    setAttribute(name,value){this.attributes.set(name,value);}
    removeAttribute(name){this.attributes.delete(name);}
    hasAttribute(name){return this.attributes.has(name);}
    matches(){return false;}
  }
  const body=new Element();
  const sandbox=vm.createContext({
    document:{body,activeElement:body,createElement:()=>new Element(),querySelector:()=>null,querySelectorAll:()=>[],getElementById:()=>null},
    window:{},M:{base:"list",id:"fixture"},
    requestAnimationFrame:()=>1,cancelAnimationFrame(){},setTimeout:()=>1,clearTimeout(){},
  });
  const icons=source.indexOf("var D=");
  const iconsEnd=source.indexOf("},cl=",icons);
  assert(icons>=0&&iconsEnd>icons,"use the actual shared icon set");
  vm.runInContext(source.slice(icons,iconsEnd+1)+";",sandbox);
  const a=source.indexOf("const floatingNotices=new Map()");
  const b=source.indexOf("function xn()",a);
  assert(a>=0&&b>a,"test must load the real shared notice");
  vm.runInContext(source.slice(a,b),sandbox);
  sandbox.trackFloatingNotice=()=>{};
  sandbox.closeFloatingNotice=()=>{};
  return {sandbox,last:()=>body.children.at(-1)};
}

test("real shared success uses an emerald check and always takes the normal dock placement",()=>{
  const {sandbox,last}=boot();
  sandbox.confirmSuccess("Decklist copied",{placement:"top"});
  const toast=last();
  assert(toast.classList.contains("success-toast"));
  assert(toast.classList.contains("ec-notice-compact-success"));
  assert(!toast.classList.contains("ec-notice-top"));
  assert(toast.innerHTML.includes(sandbox.m.check));
  assert(!toast.innerHTML.includes(sandbox.m.noticeInfo));
  assert.equal(toast.children[0].children[0].textContent,"Decklist copied");
  assert.equal(toast.children[0].children[0].innerHTML,"","confirmed labels are text, never HTML");
});

test("real retry path keeps warning semantics and never looks like success",()=>{
  const {sandbox,last}=boot();
  sandbox.A({title:"Couldn’t save",detail:"Unsaved changes are still here."},"retry");
  const toast=last();
  assert(toast.classList.contains("ec-notice-important"));
  assert(!toast.classList.contains("success-toast"));
  assert(!toast.classList.contains("ec-notice-compact-success"));
  assert(toast.innerHTML.includes(sandbox.m.warn));
  assert(toast.children.at(-1).innerHTML.includes("Retry"));
});

test("normal notice does not get an emerald check merely because the message sounds positive",()=>{
  const {sandbox,last}=boot();
  sandbox.A("Check again after reconnecting.",false);
  const toast=last();
  assert(!toast.classList.contains("success-toast"));
  assert(sandbox.m.noticeInfo&&toast.innerHTML.includes(sandbox.m.noticeInfo));
  assert(!toast.innerHTML.includes(sandbox.m.check));
});
