const {test}=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const app=fs.readFileSync("app.js","utf8");
const source=app.slice(app.indexOf("const directorySetIndexKey="),app.indexOf("function setIconMarkup("));
const plain=v=>JSON.parse(JSON.stringify(v));
const uuid=(p,n)=>p+"-1111-4111-8111-"+String(n).padStart(12,"0");
const scan=(id,face="front")=>({
  small:"https://cards.scryfall.io/small/"+face+"/"+id[0]+"/"+id[1]+"/"+id+".jpg",
  normal:"https://cards.scryfall.io/normal/"+face+"/"+id[0]+"/"+id[1]+"/"+id+".jpg",
  large:"https://cards.scryfall.io/large/"+face+"/"+id[0]+"/"+id[1]+"/"+id+".jpg"
});
function rawCard(idNum,opts={}){
  const id=uuid("aaaaaaaa",idNum);
  const base={
    id,oracle_id:uuid("bbbbbbbb",opts.oracle||1),name:opts.name||"Alphinaud Leveilleur",
    set:opts.set||"fic",collector_number:String(opts.cn||idNum),lang:opts.lang||"en",
    image_status:"image_status" in opts?opts.image_status:"highres_scan",
    released_at:opts.released_at||"2025-06-13",
    illustration_id:"illustration_id" in opts?opts.illustration_id:uuid("cccccccc",opts.art||1),
    image_uris:"image_uris" in opts?opts.image_uris:scan(id,"front")
  };
  if(opts.card_faces){
    delete base.illustration_id;
    base.card_faces=opts.card_faces;
  }
  return base;
}
function build(){
  const ctx={
    URL,URLSearchParams,Date:{now:()=>1000000000},
    localStorage:{getItem:()=>null,setItem:()=>{}},
    directoryMetadataText:x=>typeof x==="string"?x.trim():"",
    exactArtworkPrinting:s=>typeof s==="string"&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(s),
    Wt:r=>({sid:r.id,oid:r.oracle_id,n:r.name,lang:r.lang,cn:r.collector_number,set:r.set.toUpperCase()}),
    Ee:async()=>({object:"list",data:[],has_more:false})
  };
  vm.createContext(ctx);
  vm.runInContext(source+"\nObject.assign(globalThis,{directorySetSearchURL,directoryArtworkIdentity,englishFirstBrowsePrintings,directorySetCardRows,directorySetMergePrintings});",ctx);
  return ctx;
}

test("reported FIC examples: keeps all English editions (#33 and #140), suppresses translated duplicates",()=>{
  const x=build();
  const raw=[
    rawCard(1,{oracle:1,art:1,name:"Alphinaud Leveilleur",cn:"33",lang:"en"}),
    rawCard(2,{oracle:1,art:1,name:"Alphinaud Leveilleur",cn:"33",lang:"de"}),
    rawCard(3,{oracle:1,art:1,name:"Alphinaud Leveilleur",cn:"33",lang:"fr"}),
    rawCard(4,{oracle:1,art:1,name:"Alphinaud Leveilleur",cn:"33",lang:"ja"}),
    rawCard(5,{oracle:1,art:1,name:"Alphinaud Leveilleur",cn:"140",lang:"en"}),
    rawCard(6,{oracle:1,art:1,name:"Alphinaud Leveilleur",cn:"140",lang:"ja"}),
    rawCard(7,{oracle:2,art:2,name:"Altered Ego",cn:"317",lang:"en"}),
    rawCard(8,{oracle:2,art:2,name:"Altered Ego",cn:"317",lang:"fr"}),
    rawCard(9,{oracle:2,art:2,name:"Altered Ego",cn:"317",lang:"ja"}),
    rawCard(10,{oracle:3,art:3,name:"Angel of the Ruins",cn:"229",lang:"en"}),
    rawCard(11,{oracle:3,art:3,name:"Angel of the Ruins",cn:"229",lang:"de"}),
    rawCard(12,{oracle:3,art:3,name:"Angel of the Ruins",cn:"229",lang:"es"})
  ];
  const merged=x.directorySetMergePrintings([],x.directorySetCardRows({object:"list",data:raw},"fic"));
  assert.deepEqual(plain(merged).map(c=>[c.n,c.cn,c.lang]),[
    ["Alphinaud Leveilleur","33","en"],
    ["Alphinaud Leveilleur","140","en"],
    ["Altered Ego","317","en"],
    ["Angel of the Ruins","229","en"]
  ]);
});

test("language-exclusive artwork keeps one deterministic representative, never collapses distinct art",()=>{
  const x=build();
  const raw=[
    rawCard(20,{oracle:10,art:10,name:"Demonic Tutor",set:"sta",cn:"27",lang:"en"}),
    rawCard(21,{oracle:10,art:11,name:"Demonic Tutor",set:"sta",cn:"90",lang:"zhs",image_status:"lowres",released_at:"2021-04-23"}),
    rawCard(22,{oracle:10,art:11,name:"Demonic Tutor",set:"sta",cn:"90",lang:"ja",image_status:"highres_scan",released_at:"2021-04-23"}),
    rawCard(23,{oracle:10,art:11,name:"Demonic Tutor",set:"sta",cn:"90",lang:"de",image_status:"highres_scan",released_at:"2021-05-01"})
  ];
  const merged=x.directorySetMergePrintings([],x.directorySetCardRows({object:"list",data:raw},"sta"));
  assert.deepEqual(plain(merged).map(c=>[c.sid,c.lang]),[
    [uuid("aaaaaaaa",20),"en"],
    [uuid("aaaaaaaa",22),"ja"]
  ]);
});

test("multiface cards require verified illustration IDs for all faces; different back art or missing ID is retained",()=>{
  const x=build();
  const idEn=uuid("aaaaaaaa",30), idJaDup=uuid("aaaaaaaa",31), idJaUniqueBack=uuid("aaaaaaaa",32), idJaMissingBack=uuid("aaaaaaaa",33);
  const raw=[
    rawCard(30,{oracle:20,name:"Delver // Aberration",set:"isd",lang:"en",image_uris:null,card_faces:[
      {illustration_id:uuid("cccccccc",20),image_uris:scan(idEn,"front")},
      {illustration_id:uuid("cccccccc",21),image_uris:scan(idEn,"back")}
    ]}),
    rawCard(31,{oracle:20,name:"Delver // Aberration",set:"isd",lang:"ja",image_uris:null,card_faces:[
      {illustration_id:uuid("cccccccc",20),image_uris:scan(idJaDup,"front")},
      {illustration_id:uuid("cccccccc",21),image_uris:scan(idJaDup,"back")}
    ]}),
    rawCard(32,{oracle:20,name:"Delver // Aberration",set:"isd",lang:"ja",image_uris:null,card_faces:[
      {illustration_id:uuid("cccccccc",20),image_uris:scan(idJaUniqueBack,"front")},
      {illustration_id:uuid("cccccccc",99),image_uris:scan(idJaUniqueBack,"back")}
    ]}),
    rawCard(33,{oracle:20,name:"Delver // Aberration",set:"isd",lang:"ja",image_uris:null,card_faces:[
      {illustration_id:uuid("cccccccc",20),image_uris:scan(idJaMissingBack,"front")},
      {illustration_id:null,image_uris:scan(idJaMissingBack,"back")}
    ]})
  ];
  const merged=x.directorySetMergePrintings([],x.directorySetCardRows({object:"list",data:raw},"isd"));
  assert.deepEqual(plain(merged).map(c=>c.sid),[idEn,idJaUniqueBack,idJaMissingBack]);
});

test("missing illustration IDs or unverified scans fail open (unresolved, retained)",()=>{
  const x=build();
  const raw=[
    rawCard(40,{oracle:30,art:30,lang:"en"}),
    rawCard(41,{oracle:30,illustration_id:null,lang:"fr"}),
    rawCard(42,{oracle:30,art:30,lang:"ja",image_status:"placeholder"}),
    rawCard(43,{oracle:30,art:30,lang:"de",image_uris:{normal:"https://example.com/fake.jpg"}})
  ];
  const merged=x.directorySetMergePrintings([],x.directorySetCardRows({object:"list",data:raw},"fic"));
  assert.equal(merged.length,4);
});

test("pagination: English printing on a later page suppresses an earlier page translated duplicate",()=>{
  const x=build();
  const page1=x.directorySetCardRows({object:"list",data:[
    rawCard(50,{oracle:40,art:40,name:"Elesh Norn",set:"one",cn:"414",lang:"ph"}),
    rawCard(51,{oracle:41,art:41,name:"Unique JP Promo",set:"one",cn:"415",lang:"ja"})
  ]},"one");
  const afterPage1=x.directorySetMergePrintings([],page1);
  assert.deepEqual(plain(afterPage1).map(c=>c.sid),[uuid("aaaaaaaa",50),uuid("aaaaaaaa",51)]);
  const page2=x.directorySetCardRows({object:"list",data:[
    rawCard(52,{oracle:40,art:40,name:"Elesh Norn",set:"one",cn:"10",lang:"en"})
  ]},"one");
  const afterPage2=x.directorySetMergePrintings(afterPage1,page2);
  assert.deepEqual(plain(afterPage2).map(c=>[c.sid,c.lang]),[
    [uuid("aaaaaaaa",51),"ja"],
    [uuid("aaaaaaaa",52),"en"]
  ]);
});
