const entry=new URL('https://evercrafting.github.io/evercraft-prototype/');
const legacy=new URL('https://evercraft.evercraft-app.workers.dev/friends/add');
const inviteRoot='/account-friends';
export function formatFriendCode(value){
  if(typeof value!=='string'||value.length>30)return null;
  const normalized=value.trim().replace(/[ -]/g,'').toUpperCase();
  return /^[A-F0-9]{12}$/.test(normalized)?normalized:null;
}
function onlyCode(parameters){
  if([...parameters].length!==1||!parameters.has('friend'))return null;
  return formatFriendCode(parameters.get('friend'));
}
export function friendInviteLink(value) {
  const code=formatFriendCode(value);
  if(!code)return null;
  const invite=new URL('https://joinevercraft.com/invite/');
  invite.hash=inviteRoot+'?friend='+code;
  return invite.href;
}
export function parseFriendInvite(value){
  const direct=formatFriendCode(value);
  if(direct||typeof value!=='string'||value.length>350)return direct;
  // Accept only exact branded links. Never navigate to scanned input.
  const branded=/^https:\/\/joinevercraft\.com\/(?:invite\/|join\/)?#\/account-friends\?friend=([A-F0-9]{12})$/.exec(value.trim());
  if(branded)return branded[1];
  try{
    const url=new URL(value.trim());
    if(url.username||url.password||url.protocol!=='https:')return null;
    if(url.origin===entry.origin&&url.pathname===entry.pathname&&!url.search&&url.hash.startsWith('#'+inviteRoot+'?')){
      return onlyCode(new URLSearchParams(url.hash.slice(inviteRoot.length+2)));
    }
    if(url.origin===legacy.origin&&url.pathname===legacy.pathname&&!url.hash)return onlyCode(url.searchParams);
  }catch{}
  return null;
}

/** Camera only enters this function after the user explicitly taps Scan. */
export async function scanFriendCamera({video,signal,found,failed,delay=225, media=navigator.mediaDevices, loadDecoder=()=>import('../vendor/jsqr.mjs')}){
  let stream,timer,didStop=false;
  const stop=()=>{
    if(didStop)return;
    didStop=true;
    clearInterval(timer);
    stream?.getTracks().forEach(track=>track.stop());
    video.srcObject=null;
  };
  if(signal.aborted)return stop;
  signal.addEventListener('abort',stop,{once:true});
  try {
    if(typeof media?.getUserMedia!=='function')throw Error('no camera');
    stream=await media.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});
    if(didStop){stream.getTracks().forEach(track=>track.stop());return stop;}
    video.srcObject=stream;
    await video.play();
    const {default:decode}=await loadDecoder();
    if(didStop)return stop;
    const canvas=document.createElement('canvas');
    const target=canvas.getContext('2d',{willReadFrequently:true});
    if(!target)throw Error('no decoder');
    const started=Date.now();
    timer=setInterval(()=>{
      if(didStop)return;
      if(Date.now()-started>30000){stop();failed('No code found. Try again or enter it below.');return;}
      if(!video.videoWidth||!video.videoHeight)return;
      try{
        const scale=Math.min(1,640/video.videoWidth);
        canvas.width=Math.round(video.videoWidth*scale);
        canvas.height=Math.round(video.videoHeight*scale);
        target.drawImage(video,0,0,canvas.width,canvas.height);
        const frame=target.getImageData(0,0,canvas.width,canvas.height);
        const result=decode(frame.data,frame.width,frame.height,{inversionAttempts:'dontInvert'});
        if(!result)return;
        const code=parseFriendInvite(result.data);
        stop();
        if(code)found(code);
        else failed('That isn’t an Evercraft friend code or link. Enter a code below.');
      }catch{stop();failed('The camera couldn’t read the code. Enter it below.');}
    },delay);
  }catch{
    if(!didStop){stop();failed('Camera unavailable or permission denied. Enter a friend code below.');}
  }
  return stop;
}
