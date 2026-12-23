export const routes=Object.freeze({
  '#/home':'home','#/account-profile':'profile','#/profile/account':'profile','#/account-friends':'friends',
  '#/account-messages':'messages','#/account-inbox':'inbox',
});
const guestKey='evercraft:installed-pilot:v1:local-use';
const validId=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
export function createAppAccount({client,storage,localByDefault=false,notify=()=>{},navigate=()=>{}}){
  let generation=0,viewer=null,epoch=0,checking,starting,local=false,profileFence=null,profileSettings=null;
  let state={state:'checking',generation};
  try{local=storage.getItem(guestKey)==='1';}catch{}
  function set(next,id=null,proof=null,self=null){
    const binding=next.state==='signed-in'&&typeof proof==='function'&&proof()?proof:null;
    // A new grant for the same subject is a new generation too. Ordinary
    // refresh of the same renewable grant must not invalidate queued work.
    if(viewer!==id||id!==null&&binding&&!profileFence?.()){++generation;}
    viewer=id;profileFence=binding;
    // Reuse the actual verified self read for the editor. No private settings
    // are persisted, and unknown values must never be guessed.
    profileSettings=next.state==='signed-in'&&self&&typeof self.discoverable==='boolean'&&typeof self.accepts_requests==='boolean'
      ?Object.freeze({relationship:'self',id:self.id,handle:self.handle,discoverable:self.discoverable,accepts_requests:self.accepts_requests})
      :null;
    next={...next,generation};
    if(state.state===next.state&&state.name===next.name&&state.handle===next.handle&&state.discoverable===next.discoverable&&state.needsUsername===next.needsUsername&&state.issue===next.issue&&state.reason===next.reason&&state.generation===next.generation)return;
    state=next;
    notify(state);
  }
  async function verify(){
    if(checking)return checking;
    const rev=epoch;
    const p=(async()=>{
      try{
        // The existing account client may provide an opaque fence bound to
        // the exact successful profile read. Older clients remain valid for
        // ordinary profile/sign-in UI but cannot authorize cloud storage.
        const checked=typeof client.verifiedProfile==='function'?await client.verifiedProfile():null;
        const profiles=checked?checked.data:await client.action('profile.read');
        const self=Array.isArray(profiles)?profiles.find(x=>x?.relationship==='self'&&validId.test(x.id||'')):null;
        if(rev!==epoch)return state;
        if(!self){set({state:'unavailable',issue:'Account could not be verified.'});return state;}
        const name=typeof self.display_name==='string'?self.display_name.trim().slice(0,80):'';
        set({state:'signed-in',name:name&&!name.includes('@')?name:'Player',handle:self.handle,
          discoverable:typeof self.discoverable==='boolean'?self.discoverable:undefined,
          needsUsername:self.handle===null||self.handle===''},self.id,checked&&profiles.filter(x=>x?.relationship==='self').length===1?checked.isCurrent:null,self);
      }catch(error){
        if(rev!==epoch)return state;
        // A transient refresh failure should not close an already rendered session.
        if(error?.status!==401&&state.state==='signed-in')return state;
        set(error?.status===401?{state:'signed-out',reason:error?.reason||state.reason}:{state:'unavailable',issue:'Account verification is unavailable. Your decks are still on this device.'});
      }
      return state;
    })();
    checking=p;
    try{return await p;}finally{if(checking===p)checking=undefined;}
  }
  async function signIn(route='#/home',provider='google'){
    if(!Object.hasOwn(routes,route))throw Error('Unsupported return screen');
    if(starting)return starting;
    const rev=epoch;
    const p=(async()=>{
      const status=await verify();
      if(rev!==epoch)return state;
      if(status.state==='signed-in'){navigate(route);return status;}
      if(status.state!=='signed-out')return status;
      try{await client.login(routes[route],provider);return{state:'redirecting'};}
      catch{set({state:'unavailable',issue:'EverCraft sign-in could not start.'});return state;}
    })();
    starting=p;
    try{return await p;}finally{if(starting===p)starting=undefined;}
  }
  return {
    snapshot:()=>state,
    profileSettings:()=>state.state==='signed-in'?profileSettings:null,
    syncScope:()=>state.state==='signed-in'&&viewer&&profileFence?.()
      ?{subject:viewer.toLowerCase(),generation}:null,
    localAccess:()=>localByDefault||local||state.state==='signed-in',
    getStatus:({force=false}={})=>force||state.state==='checking'?verify():Promise.resolve(state),
    signIn,
    useLocal(){local=true;try{storage.setItem(guestKey,'1');}catch{}navigate('#/home');notify(state);},
    invalidate({checking:retry=false,reason}={}){++epoch;checking=undefined;set(retry?{state:'checking'}:{state:'signed-out',reason});},
    async signOut(){
      ++epoch;checking=undefined;starting=undefined;local=false;set({state:'signed-out'});
      try{storage.removeItem(guestKey);}catch{}
      // Explicit sign-out returns to the main sign-in on installed phones too.
      // Changing the route does not remove local decks or disable offline boot.
      navigate('#/signin');
      try{await client.logout();set({state:'signed-out'});}
      catch{set({state:'signed-out',issue:'Signed out on this device. The server could not confirm revocation yet.'});}
      notify(state);return state;
    },
  };
}
