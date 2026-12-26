// Protected expectation loader. Only the two bounded visual values are configurable.
// No selectors, keyframes, tolerances, test selection or permission settings.
const fs=require("node:fs");
const path=require("node:path");
const fixture=path.join(__dirname,"../fixtures/cinematic-visual-targets.json");
function validateTargets(value){
 if(!value||typeof value!=="object"||Array.isArray(value)||Object.getPrototypeOf(value)!==Object.prototype)throw Error("Cinematic targets must be a JSON object");
 const keys=Object.keys(value);
 if(keys.length!==2||!Object.hasOwn(value,"champagne")||!Object.hasOwn(value,"homeNameStaggerMs"))throw Error("Cinematic targets must contain exactly the two approved keys");
 const {champagne,homeNameStaggerMs}=value;
 if(typeof champagne!=="string"||!/^#[0-9A-F]{6}$/.test(champagne))throw Error("Expected canonical uppercase RGB champagne");
 const [r,g,b]=champagne.slice(1).match(/../g).map(x=>parseInt(x,16));
 if(r<190||r>245||g<170||g>235||b<125||b>225||r<=g||g<=b||r-g>40||g-b>45||r-b>85)throw Error("Champagne is outside the reviewed pale warm color envelope");
 if(!Number.isSafeInteger(homeNameStaggerMs)||homeNameStaggerMs<50||homeNameStaggerMs>200)throw Error("Name stagger must be an integer in the 50..200 ms envelope");
 return Object.freeze({champagne,homeNameStaggerMs,champagneRgb:`rgb(${r}, ${g}, ${b})`});
}
function loadTargets(){
 if(!fs.lstatSync(fixture).isFile())throw Error("Cinematic targets must be a regular file");
 return validateTargets(JSON.parse(fs.readFileSync(fixture,"utf8")));
}
module.exports={loadTargets,validateTargets};
