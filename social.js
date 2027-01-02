/* ---------- accounts (Gmail / Google via Firebase), profiles & friends ---------- */
(function(){
  const FB_VER='10.14.1';
  const FB_CFG_KEY='is100_fb_cfg';
  const cleanTag=s=>String(s||'').toUpperCase().replace(/[^A-Z0-9_-]/g,'').slice(0,12);
  const cleanUname=s=>String(s||'').trim().toLowerCase().replace(/[^a-z0-9_.-]/g,'').slice(0,12);
  const cleanDisplay=s=>String(s||'').replace(/[^\p{L}\p{N} _.-]/gu,'').trim().slice(0,12);
  const genTag=()=>{const A='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';let s='IS-';for(let i=0;i<4;i++)s+=A[Math.random()*A.length|0];return s};

  save.ftag=cleanTag(save.ftag)||genTag();
  save.friends=Array.isArray(save.friends)?save.friends:[];
  save.pfp=typeof save.pfp==='string'?save.pfp:'';
  if(typeof persist==='function')persist();
  const myPhoto=()=>save.pfp||(fb.user&&fb.user.photoURL)||null;
  const safeImgUrl=u=>typeof u==='string'&&(/^(https?:\/\/)/i.test(u)||/^data:image\/(jpeg|webp|png);base64,/i.test(u))?u:'';

  function resizeImageToDataUrl(img,size=96,quality=0.78){
    const c=document.createElement('canvas');c.width=c.height=size;
    const g=c.getContext('2d');
    const sw=img.naturalWidth||img.width,sh=img.naturalHeight||img.height;
    const side=Math.min(sw,sh),sx=(sw-side)/2,sy=(sh-side)/2;
    g.fillStyle='#101824';g.fillRect(0,0,size,size);
    g.drawImage(img,sx,sy,side,side,0,0,size,size);
    let url=c.toDataURL('image/jpeg',quality);
    if(url.length>22000)url=c.toDataURL('image/jpeg',0.58);
    if(url.length>24000)url=c.toDataURL('image/jpeg',0.4);
    return url;
  }
  async function setCustomPhoto(dataUrl){
    const msg=$('accMsg');
    if(dataUrl&&dataUrl.length>25000){showToast(msg,'Image too large — try a simpler photo.',false);return}
    save.pfp=dataUrl||'';persist();renderAccount();
    if(fb.user&&fb.db){
      showToast(msg,'Saving avatar…',true);
      await pushCloudSave(false);
      if(fb.oldUname){
        try{await fb.modF.setDoc(fb.modF.doc(fb.db,'usernames',fb.oldUname),{
          uid:fb.user.uid,name:save.name,uname:fb.oldUname,tag:save.ftag,photoURL:myPhoto(),
        })}catch{}
      }
      showToast(msg,dataUrl?'Profile picture updated!':'Reset to default photo.',true);
    }else{
      showToast(msg,dataUrl?'Avatar saved!':'Reset to default photo.',true);
    }
  }
  function buildPresetAvatars(){
    const box=$('accPresets');if(!box)return;
    if(box.childElementCount)return;
    const srcs=(typeof PORTRAITS!=='undefined'&&PORTRAITS)?PORTRAITS:(typeof renderPortraits==='function'?(PORTRAITS=renderPortraits()):[]);
    srcs.forEach((src,idx)=>{
      const im=document.createElement('img');im.src=src;im.alt='Avatar '+(idx+1);
      im.onclick=()=>{
        const tmp=new Image();
        tmp.onload=()=>{setCustomPhoto(resizeImageToDataUrl(tmp,96,0.78));box.style.display='none'};
        tmp.src=src;
      };
      box.appendChild(im);
    });
  }

  let fb={app:null,auth:null,db:null,modA:null,modF:null,user:null,ready:false,busy:false,note:'',requests:[],sent:[],unsubs:[],cloudTimer:null,oldUname:null,profileDone:false,searchHit:null};
  window.socialState=fb;

  function activeFbConfig(){
    if(window.IRON_SIEGE_FIREBASE&&window.IRON_SIEGE_FIREBASE.apiKey)return window.IRON_SIEGE_FIREBASE;
    try{const c=JSON.parse(localStorage.getItem(FB_CFG_KEY)||'null');if(c&&c.apiKey&&c.projectId)return c}catch{}
    return null;
  }

  function showToast(el,msg,good){
    if(!el)return;el.textContent=msg;el.style.color=good?'#40e38c':'#ffbe5c';
  }

  function copyText(text,btn,doneLabel){
    const prev=btn?btn.textContent:'';
    const ok=()=>{if(btn){btn.textContent=doneLabel||'COPIED!';setTimeout(()=>btn.textContent=prev,1600)}};
    if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(text).then(ok,()=>{fallbackCopy(text);ok()});
    else{fallbackCopy(text);ok()}
  }
  function fallbackCopy(text){
    const ta=document.createElement('textarea');ta.value=text;ta.style.position='fixed';ta.style.opacity='0';
    document.body.appendChild(ta);ta.select();try{document.execCommand('copy')}catch{}ta.remove();
  }
  function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}

  /* ---- Account & Profile UI ---- */
  function renderAccount(){
    renderCareer();
    const btn=$('bAccount'),txtEl=$('accTag'),avEl=$('accAvatar');
    if(btn&&txtEl){
      if(fb.user){
        txtEl.textContent=(save.name||fb.user.displayName||'PLAYER').slice(0,10).toUpperCase();
        const curPic=safeImgUrl(myPhoto());
        if(avEl&&curPic){avEl.src=curPic;avEl.style.display='block'}else if(avEl)avEl.style.display='none';
        btn.classList.add('signed');
      }else{
        txtEl.textContent='SIGN IN';
        if(avEl)avEl.style.display='none';
        btn.classList.remove('signed');
      }
    }
    const scr=$('account');if(!scr)return;
    const cfg=activeFbConfig();
    $('accSignedOut').style.display=fb.user?'none':'flex';
    $('accSignedIn').style.display=fb.user?'flex':'none';
    $('accSetupBox').style.display=!fb.user&&!cfg?'flex':'none';
    $('accStatus').textContent=fb.note||(fb.user
      ?(fb.profileDone?'Profile active! Customize your photo, username or copy your Profile Code to add friends.':'Welcome! Choose your custom username & profile pic, then click SAVE PROFILE.')
      :cfg?'Sign in with your Google / Gmail account to create your profile, save progress & add friends.'
      :'Paste your free Firebase web config below (or add it to firebase-config.js) to enable Gmail Sign-In.');
    $('bGoogleIn').disabled=fb.busy||!cfg;
    $('bGoogleIn').textContent=fb.busy?'CONNECTING…':(cfg?'SIGN IN WITH GOOGLE (GMAIL)':'GOOGLE SIGN-IN (SETUP NEEDED)');
    if(fb.user){
      $('accName').textContent=save.name||fb.user.displayName||'PLAYER';
      $('accEmail').textContent=fb.user.email||'';
      $('accProfTag').textContent=save.ftag;
      const inp=$('accNameInput');
      if(inp&&document.activeElement!==inp)inp.value=save.name||'';
      const pic=$('accPic'),ph=$('accPicPlaceholder'),curPic=safeImgUrl(myPhoto());
      if(pic){if(curPic){pic.src=curPic;pic.style.display='block';if(ph)ph.style.display='none'}else{pic.style.display='none';if(ph){ph.style.display='flex';ph.textContent=(save.name||'P').slice(0,1).toUpperCase()}}}
    }
  }

  /* ---- Firebase Lazy Init ---- */
  async function initFirebase(){
    const cfg=activeFbConfig();if(!cfg){renderAccount();return false}
    if(fb.ready)return true;
    fb.busy=true;fb.note='Connecting to Google Auth…';renderAccount();
    try{
      const [modApp,modAuth,modFs]=await Promise.all([
        import(`https://www.gstatic.com/firebasejs/${FB_VER}/firebase-app.js`),
        import(`https://www.gstatic.com/firebasejs/${FB_VER}/firebase-auth.js`),
        import(`https://www.gstatic.com/firebasejs/${FB_VER}/firebase-firestore.js`),
      ]);
      fb.app=modApp.getApps().length?modApp.getApp():modApp.initializeApp(cfg);
      fb.auth=modAuth.getAuth(fb.app);
      fb.db=modFs.getFirestore(fb.app);
      fb.modA=modAuth;fb.modF=modFs;fb.ready=true;fb.busy=false;fb.note='';
      modAuth.onAuthStateChanged(fb.auth,async user=>{
        fb.user=user||null;
        if(user){
          fb.note='Loading your profile…';renderAccount();
          const isNew=await syncOnSignIn(user);
          fb.note='';
          renderAccount();renderFriends();
          // Open profile setup automatically right after first sign-in so they can pick a custom username!
          if(isNew&&state==='menu'){accFrom='menu';show('account');const inp=$('accNameInput');if(inp){inp.focus();inp.select()}}
        }else{
          if(fb.unsubs){fb.unsubs.forEach(fn=>{try{fn()}catch{}});fb.unsubs=[]}
          fb.requests=[];fb.sent=[];fb.oldUname=null;fb.profileDone=false;renderAccount();renderFriends();
        }
      });
      renderAccount();return true;
    }catch(e){
      fb.busy=false;fb.note='Firebase load failed: '+(e&&e.message||e);renderAccount();return false;
    }
  }

  async function googleSignIn(){
    if(!fb.ready){const ok=await initFirebase();if(!ok)return}
    fb.busy=true;fb.note='';renderAccount();
    try{
      const prov=new fb.modA.GoogleAuthProvider();
      prov.setCustomParameters({prompt:'select_account'});
      await fb.modA.signInWithPopup(fb.auth,prov);
    }catch(e){
      if(e&&e.code==='auth/popup-blocked'){try{await fb.modA.signInWithRedirect(fb.auth,new fb.modA.GoogleAuthProvider())}catch(e2){fb.note='Sign-in error: '+(e2.message||e2)}}
      else if(e&&e.code!=='auth/popup-closed-by-user')fb.note='Sign-in failed: '+(e.code||e.message||e);
    }finally{fb.busy=false;renderAccount()}
  }

  async function googleSignOut(){
    if(!fb.auth)return;
    try{await fb.modA.signOut(fb.auth);fb.note='Signed out.';renderAccount();renderFriends()}catch{}
  }

  /* ---- Cloud Save & Custom Profile ---- */
  function packSave(){
    return{
      unlocked:save.unlocked||1,score:save.score||0,cash:save.cash||0,
      frags:save.frags??3,plates:save.plates||0,
      owned:Array.isArray(save.owned)?save.owned:[0],
      ops:Array.isArray(save.ops)?save.ops:[0],op:save.op||0,
      skins:Array.isArray(save.skins)?save.skins:[0],skin:save.skin||0,
      weapon:save.weapon||0,up:save.up||{dmg:0,hp:0,reload:0},name:save.name||'PLAYER',
    };
  }
  async function pushCloudSave(markDone=false){
    if(!fb.user||!fb.db)return;
    const {doc,setDoc}=fb.modF;
    const u=fb.user;
    if(markDone)fb.profileDone=true;
    const disp=cleanDisplay(save.name||u.displayName||'PLAYER')||'PLAYER';
    try{
      await setDoc(doc(fb.db,'users',u.uid),{
        uid:u.uid,email:u.email||null,displayName:(u.displayName||disp).slice(0,40),
        photoURL:myPhoto(),tag:save.ftag,profileDone:!!fb.profileDone,updatedAt:Date.now(),save:packSave(),
      },{merge:true});
      await setDoc(doc(fb.db,'friendTags',save.ftag),{
        uid:u.uid,name:disp.slice(0,24),tag:save.ftag,photoURL:myPhoto(),
      },{merge:true});
    }catch(e){console.warn('cloud save error',e)}
  }
  async function saveCustomProfile(){
    const inp=$('accNameInput'),msg=$('accMsg');
    const desired=cleanDisplay(inp?inp.value:'');
    const uname=cleanUname(desired);
    if(!desired||uname.length<2){showToast(msg,'Username must be at least 2 letters or numbers.',false);return}
    if(!fb.user||!fb.db){
      save.name=desired;persist();if($('mpName'))$('mpName').value=save.name;
      showToast(msg,'Profile saved locally as '+desired+'!',true);renderAccount();return;
    }
    const {doc,getDoc,setDoc,deleteDoc}=fb.modF;
    showToast(msg,'Saving profile…',true);
    try{
      // Reserve unique lowercase username so friends can search by username!
      const uRef=doc(fb.db,'usernames',uname);
      const existing=await getDoc(uRef);
      if(existing.exists()&&existing.data().uid!==fb.user.uid){
        showToast(msg,'Username "'+desired+'" is already taken — try another!',false);return;
      }
      await setDoc(uRef,{
        uid:fb.user.uid,name:desired,uname,tag:save.ftag,photoURL:myPhoto(),
      });
      // Release old username if renamed
      if(fb.oldUname&&fb.oldUname!==uname){
        try{await deleteDoc(doc(fb.db,'usernames',fb.oldUname))}catch{}
      }
      fb.oldUname=uname;
      save.name=desired;persist();if($('mpName'))$('mpName').value=save.name;
      await pushCloudSave(true);
      if(net&&net.room&&net.transport!=='none')net.room.presence({n:save.name,ft:save.ftag,on:1}).catch(()=>{});
      showToast(msg,'Profile saved! Code: '+save.ftag,true);
      renderAccount();renderFriends();
    }catch(e){
      showToast(msg,'Could not save profile: '+(e.code||e.message||e),false);
    }
  }
  window.onGameSave=()=>{
    if(!fb.user)return;
    clearTimeout(fb.cloudTimer);fb.cloudTimer=setTimeout(()=>pushCloudSave(false),1800);
  };

  async function syncOnSignIn(user){
    const {doc,getDoc,collection,getDocs,onSnapshot}=fb.modF;
    let isNew=false;
    try{
      const snap=await getDoc(doc(fb.db,'users',user.uid));
      if(snap.exists()){
        const d=snap.data();
        if(d.tag)save.ftag=cleanTag(d.tag);
        if(d.photoURL&&safeImgUrl(d.photoURL)&&!save.pfp&&d.photoURL!==user.photoURL)save.pfp=d.photoURL;
        fb.profileDone=!!d.profileDone;
        isNew=!fb.profileDone;
        if(d.save&&typeof d.save==='object'){
          const s=d.save;
          save.unlocked=Math.max(save.unlocked||1,s.unlocked||1);
          save.score=Math.max(save.score||0,s.score||0);
          save.cash=Math.max(save.cash||0,s.cash||0);
          save.owned=[...new Set([...(save.owned||[0]),...(s.owned||[0])])];
          save.ops=[...new Set([...(save.ops||[0]),...(s.ops||[0])])];
          save.skins=[...new Set([...(save.skins||[0]),...(s.skins||[0])])];
          if(s.up)save.up={dmg:Math.max(save.up.dmg||0,s.up.dmg||0),hp:Math.max(save.up.hp||0,s.up.hp||0),reload:Math.max(save.up.reload||0,s.up.reload||0)};
          if(s.name){save.name=cleanDisplay(s.name)||save.name;fb.oldUname=cleanUname(save.name)}
        }
      }else{
        isNew=true;
        if(user.displayName&&/^PLAYER\d+$/.test(save.name))save.name=cleanDisplay(user.displayName.split(' ')[0])||save.name;
      }
      persist();if(typeof refreshMenu==='function')refreshMenu();
      await pushCloudSave(false);

      // Clean up any previous listeners before attaching fresh real-time listeners
      if(fb.unsubs){fb.unsubs.forEach(fn=>{try{fn()}catch{}});fb.unsubs=[]}

      // Live listener 1: mutual friends list (updates INSTANTLY when your friend accepts or unfriends!)
      fb.unsubs.push(onSnapshot(collection(fb.db,'users',user.uid,'friends'),q=>{
        const cloudFriends=[];
        q.forEach(docSnap=>{const f=docSnap.data();if(f&&f.tag)cloudFriends.push({tag:cleanTag(f.tag),name:cleanDisplay(f.name)||f.tag,uid:f.uid,photoURL:f.photoURL||null})});
        // Keep offline tag-only friends (no uid) + exact cloud mutual friends (so unfriends sync cleanly!)
        const localOnly=(save.friends||[]).filter(f=>!f.uid&&!cloudFriends.some(c=>c.tag===cleanTag(f.tag)));
        save.friends=[...cloudFriends,...localOnly];
        persist();frKey='';ffKey='';mpFrKey='';renderFriends();renderFfBar();renderMpSquadExtras();
        if(window.syncLobbySquad)window.syncLobbySquad();
      }));

      // Live listener 2: incoming friend requests (with Accept / Decline!)
      fb.unsubs.push(onSnapshot(collection(fb.db,'friendRequests',user.uid,'incoming'),q=>{
        fb.requests=[];q.forEach(d=>fb.requests.push(d.data()));frKey='';renderFriends();
      }));

      // Live listener 3: outgoing sent requests (PENDING until friend accepts/declines!)
      fb.unsubs.push(onSnapshot(collection(fb.db,'users',user.uid,'sentRequests'),q=>{
        fb.sent=[];q.forEach(d=>fb.sent.push(d.data()));frKey='';renderFriends();
      }));
    }catch(e){console.warn('sync failed',e)}
    return isNew;
  }

  /* ---- Friends UI, Search by Username or Profile Code, Live Status ---- */
  function liveStatusOf(tag){
    if(typeof others!=='function')return{state:'off',label:'OFFLINE',game:null};
    const p=others().find(x=>x.presence&&cleanTag(x.presence.ft)===tag);
    if(!p)return{state:'off',label:'OFFLINE',game:null};
    const d=p.presence;
    if(d.g){
      const mode=d.md==='dm'?'DM':'CO-OP';
      const n=others().filter(o=>o.presence&&o.presence.g===d.g).length;
      return{state:'game',label:`${d.st==='p'?'IN MATCH':'LOBBY'} · ${mode} (${n}/4)`,game:d.h===1&&n<4?txt(d.g):null,name:txt(d.n)};
    }
    return{state:'on',label:'ONLINE',game:null,name:txt(d.n)};
  }

  function renderSearchResult(){
    const box=$('frResult');if(!box)return;
    const hit=fb.searchHit;
    if(!hit){box.style.display='none';box.innerHTML='';return}
    box.style.display='flex';
    const st=liveStatusOf(cleanTag(hit.tag));
    const tg=cleanTag(hit.tag);
    const already=save.friends.some(f=>cleanTag(f.tag)===tg);
    const isPending=(fb.sent||[]).some(s=>cleanTag(s.toTag)===tg);
    const incoming=(fb.requests||[]).find(r=>cleanTag(r.fromTag)===tg);
    const row=document.createElement('div');row.className='frItem '+st.state;
    const dot=document.createElement('i');dot.className='frDot '+st.state;
    const info=document.createElement('div');info.className='frInfo';
    const nm=document.createElement('b');nm.textContent=hit.name;
    const sub=document.createElement('small');sub.textContent=hit.tag+' · '+st.label+(hit.src==='cloud'?' · PROFILE':'');
    info.append(nm,sub);
    const acts=document.createElement('div');acts.className='frActs';
    const add=document.createElement('button');
    if(already){add.textContent='FRIENDS';add.disabled=true}
    else if(incoming){add.textContent='ACCEPT';add.style.cssText='background:linear-gradient(125deg,#1ec273,#11804b);border-color:#6effb5';add.onclick=()=>acceptRequest(incoming)}
    else if(isPending){add.textContent='PENDING';add.disabled=true}
    else{add.textContent=hit.uid&&fb.user?'SEND REQUEST':'ADD TAG';add.onclick=()=>confirmAddFriend(hit)}
    acts.append(add);
    const hPic=safeImgUrl(hit.photoURL);
    if(hPic){const av=document.createElement('img');av.className='frAv';av.src=hPic;av.alt='';row.append(dot,av,info,acts)}
    else row.append(dot,info,acts);
    box.replaceChildren(row);
  }

  let frKey='',pendingInv=null,invTimer=null,mpFrKey='';
  function updateReqBadges(){
    const n=(fb.requests||[]).length;
    for(const id of['frBadge','frMpBadge']){
      const b=$(id);if(!b)continue;
      if(n>0){b.style.display=id==='frMpBadge'?'inline-block':'block';b.textContent=String(n)}
      else b.style.display='none';
    }
  }
  function renderMpSquadExtras(){
    if($('mpRoomCode'))$('mpRoomCode').textContent=(net&&net.game)||'----';
    const wrap=$('mpOnlineWrap'),box=$('mpOnlineFriends');
    if(!wrap||!box)return;
    if(!net||!net.game){wrap.style.display='none';return}
    const inRoom=new Set((typeof members==='function'?members():[]).map(p=>cleanTag(p.presence&&p.presence.ft)));
    const online=(save.friends||[]).map(f=>{
      const tg=cleanTag(f.tag),st=liveStatusOf(tg);
      return{tag:tg,name:st.name||cleanDisplay(f.name)||tg,photoURL:f.photoURL||null,st,already:inRoom.has(tg)};
    }).filter(f=>f.st.state!=='off'&&!f.already);
    const key=JSON.stringify([net.game,online]);if(key===mpFrKey)return;mpFrKey=key;
    wrap.style.display=online.length?'flex':'none';
    box.replaceChildren(...online.map(f=>{
      const row=document.createElement('div');row.className='frItem '+f.st.state;
      const dot=document.createElement('i');dot.className='frDot '+f.st.state;
      const info=document.createElement('div');info.className='frInfo';
      const nm=document.createElement('b');nm.textContent=f.name;
      const sub=document.createElement('small');sub.textContent=f.tag+' · '+f.st.label;
      info.append(nm,sub);
      const btn=document.createElement('button');btn.textContent='INVITE';
      btn.onclick=()=>{
        sendInviteReliable(f.tag,{from:save.name,fromTag:save.ftag,code:net.game,mode:net.mode||'dm',lv:net.lv||1,at:Date.now()});
        btn.textContent='INVITED!';btn.disabled=true;setTimeout(()=>{btn.textContent='INVITE';btn.disabled=false},3500);
      };
      const pic=safeImgUrl(f.photoURL);
      if(pic){const av=document.createElement('img');av.className='frAv';av.src=pic;av.alt='';row.append(dot,av,info,btn)}
      else row.append(dot,info,btn);
      return row;
    }));
  }
  let lastInvId='',ffKey='',invClearT=null,peerUiT=0;
  function sendInviteReliable(toTag,info){
    const tg=cleanTag(toTag);if(!tg||!info||!info.code)return;
    const id=Math.random().toString(36).slice(2,9)+Date.now().toString(36).slice(-3);
    const at=Date.now();
    const payload={...info,id,at,from:save.name,fromTag:save.ftag};
    // 1. Direct instant MQTT push with quick retries
    if(typeof window.sendLobbyInvite==='function'){
      window.sendLobbyInvite(tg,payload);
      setTimeout(()=>{if(typeof window.sendLobbyInvite==='function')window.sendLobbyInvite(tg,payload)},300);
      setTimeout(()=>{if(typeof window.sendLobbyInvite==='function')window.sendLobbyInvite(tg,payload)},1000);
    }
    // 2. Dual-channel fallback inside live presence (guarantees delivery even if broker dropped inv/ packet!)
    if(net&&net.room&&net.transport!=='none'){
      net.room.presence({inv:[tg,cleanTag(info.code),info.mode||'dm',info.lv||1,id,at]}).catch(()=>{});
      clearTimeout(invClearT);
      invClearT=setTimeout(()=>{if(net&&net.room&&net.transport!=='none')net.room.presence({inv:null}).catch(()=>{})},14000);
    }
  }
  window.onNetPeers=()=>{
    const now=performance.now();if(now-peerUiT<240)return;peerUiT=now;
    if($('menu')&&$('menu').classList.contains('on')){renderFfBar();if(window.syncLobbySquad)window.syncLobbySquad()}
    if($('friends')&&$('friends').classList.contains('on'))renderFriends();
    if($('mp')&&$('mp').classList.contains('on'))renderMpSquadExtras();
  };
  function renderFfBar(){
    const box=$('ffList');if(!box)return;
    const rows=(save.friends||[]).map(f=>{
      const tg=cleanTag(f.tag),st=liveStatusOf(tg);
      return{tag:tg,name:st.name||cleanDisplay(f.name)||tg,photoURL:f.photoURL||null,st};
    }).sort((a,b)=>({game:0,on:1,off:2}[a.st.state]-{game:0,on:1,off:2}[b.st.state])).slice(0,8);
    const key=JSON.stringify(rows);if(key===ffKey)return;ffKey=key;
    if(!rows.length){box.innerHTML='<div class="ffEmpty">Add friends to invite!</div>';return}
    box.replaceChildren(...rows.map(r=>{
      const row=document.createElement('div');row.className='ffRow '+r.st.state;
      const dot=document.createElement('i');dot.className='frDot '+r.st.state;
      const meta=document.createElement('div');meta.className='ffMeta';
      const nm=document.createElement('b');nm.textContent=r.name;
      const sb=document.createElement('small');sb.textContent=r.st.label;
      meta.append(nm,sb);
      const pic=safeImgUrl(r.photoURL);
      row.append(dot);
      if(pic){const av=document.createElement('img');av.src=pic;av.alt='';row.append(av)}
      row.append(meta);
      if(r.st.state!=='off'){
        const btn=document.createElement('button');btn.textContent=r.st.game?'JOIN':'+';btn.title=r.st.game?'Join friend':'Invite to lobby';
        btn.onclick=()=>{
          if(typeof initAudio==='function')initAudio();
          if(r.st.game){openMulti('Joining '+r.name+'…');joinGame(r.st.game);mpKey='';mpFrKey='';mpRender();renderMpSquadExtras();return}
          if(!net.game&&typeof hostGame==='function')hostGame('dm');
          show('mp');mpKey='';mpFrKey='';mpRender();renderMpSquadExtras();
          sendInviteReliable(r.tag,{from:save.name,fromTag:save.ftag,code:net.game,mode:net.mode||'dm',lv:net.lv||1,at:Date.now()});
          btn.textContent='✓';btn.disabled=true;setTimeout(()=>{btn.textContent='+';btn.disabled=false},3500);
        };
        row.append(btn);
      }
      return row;
    }));
  }
  window.onLobbyInvite=info=>{
    if(!info||!info.code)return;
    const myTag=cleanTag(save.ftag);
    if(info.fromTag&&cleanTag(info.fromTag)===myTag)return;
    if(info.id&&info.id===lastInvId)return;
    lastInvId=info.id||'';
    if(net&&net.game&&cleanTag(net.game)===cleanTag(info.code))return;
    pendingInv=info;
    $('invFrom').textContent=(cleanDisplay(info.from)||info.fromTag||'FRIEND')+' INVITED YOU';
    $('invMeta').textContent=(info.mode==='co'?'CO-OP':'DEATHMATCH')+' · ROOM '+cleanTag(info.code);
    $('inviteToast').style.display='flex';
    if(navigator.vibrate)try{navigator.vibrate([80,40,80])}catch{}
    if(typeof initAudio==='function'&&typeof sTone==='function'){try{sTone(660,990,.12,.2,'triangle')}catch{}}
    clearTimeout(invTimer);invTimer=setTimeout(()=>{$('inviteToast').style.display='none';pendingInv=null},25000);
  };
  function renderFriends(){
    updateReqBadges();
    const el=$('friends');if(!el)return;
    $('frMyTag').textContent=save.ftag;
    renderSearchResult();
    const reqs=fb.requests||[],sents=fb.sent||[];
    const rows=(save.friends||[]).map(f=>{
      const st=liveStatusOf(cleanTag(f.tag));
      return{tag:cleanTag(f.tag),name:st.name||cleanDisplay(f.name)||cleanTag(f.tag),uid:f.uid||null,photoURL:f.photoURL||null,st};
    });
    rows.sort((a,b)=>({game:0,on:1,off:2}[a.st.state]-{game:0,on:1,off:2}[b.st.state]));
    const key=JSON.stringify([save.ftag,!!fb.user,reqs.length,sents.length,rows]);if(key===frKey)return;frKey=key;

    const reqBox=$('frReqBox');
    reqBox.style.display=reqs.length?'flex':'none';
    $('frReqList').replaceChildren(...reqs.map(r=>{
      const row=document.createElement('div');row.className='frItem';
      const rPic=safeImgUrl(r.fromPhoto);
      const info=document.createElement('div');info.className='frInfo';
      info.innerHTML=`<b>${escapeHtml(r.fromName||r.fromTag)}</b><small>${escapeHtml(r.fromTag)} · Incoming Request</small>`;
      const acts=document.createElement('div');acts.className='frActs';
      const acc=document.createElement('button');acc.style.cssText='background:linear-gradient(125deg,#1ec273,#11804b);border-color:#6effb5';acc.textContent='ACCEPT';acc.onclick=()=>acceptRequest(r);
      const dec=document.createElement('button');dec.className='btnDecline';dec.textContent='DECLINE';dec.onclick=()=>declineRequest(r);
      acts.append(acc,dec);
      if(rPic){const av=document.createElement('img');av.className='frAv';av.src=rPic;av.alt='';row.append(av,info,acts)}
      else row.append(info,acts);
      return row;
    }));

    const sentBox=$('frSentBox'),sentList=$('frSentList');
    if(sentBox&&sentList){
      sentBox.style.display=sents.length?'flex':'none';
      sentList.replaceChildren(...sents.map(s=>{
        const row=document.createElement('div');row.className='frItem';
        const sPic=safeImgUrl(s.toPhoto);
        const info=document.createElement('div');info.className='frInfo';
        info.innerHTML=`<b>${escapeHtml(s.toName||s.toTag)}</b><small>${escapeHtml(s.toTag)} · Waiting to accept…</small>`;
        const acts=document.createElement('div');acts.className='frActs';
        const can=document.createElement('button');can.className='btnDecline';can.textContent='CANCEL';can.onclick=()=>cancelSentRequest(s);
        acts.append(can);
        if(sPic){const av=document.createElement('img');av.className='frAv';av.src=sPic;av.alt='';row.append(av,info,acts)}
        else row.append(info,acts);
        return row;
      }));
    }

    $('frList').replaceChildren(...(rows.length?rows.map(r=>{
      const row=document.createElement('div');row.className='frItem '+r.st.state;
      const dot=document.createElement('i');dot.className='frDot '+r.st.state;
      const info=document.createElement('div');info.className='frInfo';
      const nm=document.createElement('b');nm.textContent=r.name;
      const sub=document.createElement('small');sub.textContent=r.tag+' · '+r.st.label;
      info.append(nm,sub);
      const acts=document.createElement('div');acts.className='frActs';
      if(r.st.game){
        const j=document.createElement('button');j.textContent='JOIN';
        j.onclick=()=>{initAudio();if(typeof joinGame==='function'){joinGame(r.st.game);show('mp');mpKey='';mpRender()}};
        acts.append(j);
      }
      const dm=document.createElement('button');dm.className='alt';dm.textContent='MSG';dm.title='Message friend';
      dm.onclick=()=>openDm(r.tag,r.name);
      acts.append(dm);
      const rm=document.createElement('button');rm.className='alt';rm.textContent='✕';rm.title='Remove friend';
      rm.onclick=()=>removeFriend(r);
      acts.append(rm);
      const fPic=safeImgUrl(r.photoURL);
      if(fPic){const av=document.createElement('img');av.className='frAv';av.src=fPic;av.alt='';row.append(dot,av,info,acts)}
      else row.append(dot,info,acts);
      return row;
    }):[(()=>{const d=document.createElement('div');d.className='frEmpty';d.textContent='No friends added yet. Search by username or Profile Code above!';return d})()]));
  }

  async function searchFriend(){
    const inp=$('frInput'),msg=$('frMsg'),raw=(inp.value||'').trim();
    fb.searchHit=null;renderSearchResult();
    if(raw.length<2){showToast(msg,'Enter a username or Profile Code (e.g. IS-4K9M).',false);return}
    const asTag=cleanTag(raw);
    const asUname=cleanUname(raw);
    if(asTag===save.ftag||asUname===cleanUname(save.name)){showToast(msg,"That's your own profile!",false);return}

    showToast(msg,'Searching…',true);
    // 1. Check live online players first (works even without Google Sign-In!)
    if(typeof others==='function'){
      const live=others().find(x=>x.presence&&(cleanTag(x.presence.ft)===asTag||cleanUname(x.presence.n)===asUname));
      if(live&&live.presence.ft){
        fb.searchHit={tag:cleanTag(live.presence.ft),name:cleanDisplay(live.presence.n)||asTag,uid:null,photoURL:null,src:'live'};
        showToast(msg,'Player found online!',true);renderSearchResult();return;
      }
    }
    // 2. Check Firestore by Profile Code AND by Username!
    if(fb.user&&fb.db){
      const {doc,getDoc}=fb.modF;
      try{
        if(asTag.length>=4){
          const snap=await getDoc(doc(fb.db,'friendTags',asTag));
          if(snap.exists()){
            const d=snap.data();
            if(d.uid===fb.user.uid){showToast(msg,"That's your own profile!",false);return}
            fb.searchHit={tag:cleanTag(d.tag),name:cleanDisplay(d.name)||d.tag,uid:d.uid,photoURL:d.photoURL||null,src:'cloud'};
            showToast(msg,'Profile found!',true);renderSearchResult();return;
          }
        }
        if(asUname.length>=2){
          const uSnap=await getDoc(doc(fb.db,'usernames',asUname));
          if(uSnap.exists()){
            const d=uSnap.data();
            if(d.uid===fb.user.uid){showToast(msg,"That's your own profile!",false);return}
            fb.searchHit={tag:cleanTag(d.tag),name:cleanDisplay(d.name)||d.tag,uid:d.uid,photoURL:d.photoURL||null,src:'cloud'};
            showToast(msg,'Profile found!',true);renderSearchResult();return;
          }
        }
      }catch(e){
        showToast(msg,'Search error: '+(e.code||e.message),false);return;
      }
    }
    // 3. Fallback: allow saving an offline Profile Code directly (like IS-4K9M)
    if(/^IS-[A-Z0-9]{4}$/.test(asTag)){
      fb.searchHit={tag:asTag,name:asTag,uid:null,photoURL:null,src:'tag'};
      showToast(msg,'Offline tag — add now to see when they come online!',true);renderSearchResult();return;
    }
    showToast(msg,fb.user?'No player found with that username or Profile Code.':'Sign in with Google to search offline profiles (or enter a code like IS-4K9M).',false);
  }

  async function confirmAddFriend(hit){
    const msg=$('frMsg');
    if(!hit)return;
    const tg=cleanTag(hit.tag);
    if(save.friends.some(f=>cleanTag(f.tag)===tg)){showToast(msg,'Already friends!',false);return}
    // If they already sent us a request, accept it straight away so both become mutual friends!
    const existingIn=(fb.requests||[]).find(r=>cleanTag(r.fromTag)===tg);
    if(existingIn){await acceptRequest(existingIn);return}
    if((fb.sent||[]).some(s=>cleanTag(s.toTag)===tg)){showToast(msg,'Request already sent — waiting for '+hit.name+' to accept.',false);return}
    if(fb.user&&fb.db&&hit.uid&&hit.uid!==fb.user.uid){
      try{
        const {doc,setDoc}=fb.modF;const now=Date.now();
        // Double-sided flow: do NOT add to friends yet! Send incoming + track under sentRequests.
        await setDoc(doc(fb.db,'friendRequests',hit.uid,'incoming',fb.user.uid),{
          fromUid:fb.user.uid,fromName:save.name,fromTag:save.ftag,fromPhoto:myPhoto(),createdAt:now,
        });
        await setDoc(doc(fb.db,'users',fb.user.uid,'sentRequests',hit.uid),{
          toUid:hit.uid,toName:cleanDisplay(hit.name)||hit.tag,toTag:tg,toPhoto:hit.photoURL||null,createdAt:now,
        });
        showToast(msg,'Friend request sent to '+hit.name+'! Waiting for them to accept.',true);
        $('frInput').value='';fb.searchHit=null;frKey='';renderFriends();
      }catch(e){showToast(msg,'Could not send request: '+(e.code||e.message),false)}
      return;
    }
    // Offline/tag-only fallback when not signed in
    save.friends.push({tag:tg,name:hit.name,uid:null,photoURL:null});
    showToast(msg,'Saved offline tag '+hit.name+' ('+tg+'). Sign in with Google for real friend requests!',true);
    persist();$('frInput').value='';fb.searchHit=null;frKey='';renderFriends();if(window.syncLobbySquad)window.syncLobbySquad();
  }

  async function acceptRequest(r){
    if(!fb.user||!fb.db||!r||!r.fromUid)return;
    const {doc,setDoc,deleteDoc}=fb.modF;const now=Date.now();
    try{
      // 1. FIRST add ourselves to SENDER's friends list (while incoming request doc still exists for security rule exists() check!)
      await setDoc(doc(fb.db,'users',r.fromUid,'friends',fb.user.uid),{
        uid:fb.user.uid,name:cleanDisplay(save.name)||save.ftag,tag:cleanTag(save.ftag),photoURL:myPhoto(),addedAt:now,
      });
      // 2. Add sender to OUR friends list
      await setDoc(doc(fb.db,'users',fb.user.uid,'friends',r.fromUid),{
        uid:r.fromUid,name:cleanDisplay(r.fromName)||r.fromTag,tag:cleanTag(r.fromTag),photoURL:r.fromPhoto||null,addedAt:now,
      });
      // 3. Clear incoming request & sender's pending sent request
      await deleteDoc(doc(fb.db,'friendRequests',fb.user.uid,'incoming',r.fromUid));
      try{await deleteDoc(doc(fb.db,'users',r.fromUid,'sentRequests',fb.user.uid))}catch{}
      showToast($('frMsg'),'You and '+(cleanDisplay(r.fromName)||r.fromTag)+' are now friends!',true);
      fb.searchHit=null;frKey='';ffKey='';mpFrKey='';renderFriends();renderFfBar();renderMpSquadExtras();
      if(window.syncLobbySquad)window.syncLobbySquad();
    }catch(e){showToast($('frMsg'),'Could not accept: '+(e.code||e.message||e),false)}
  }

  async function declineRequest(r){
    if(!fb.user||!fb.db||!r||!r.fromUid)return;
    const {doc,deleteDoc}=fb.modF;
    try{
      await deleteDoc(doc(fb.db,'friendRequests',fb.user.uid,'incoming',r.fromUid));
      try{await deleteDoc(doc(fb.db,'users',r.fromUid,'sentRequests',fb.user.uid))}catch{}
      showToast($('frMsg'),'Request declined.',false);
    }catch{}
  }

  async function cancelSentRequest(s){
    if(!fb.user||!fb.db||!s||!s.toUid)return;
    const {doc,deleteDoc}=fb.modF;
    try{
      await deleteDoc(doc(fb.db,'users',fb.user.uid,'sentRequests',s.toUid));
      try{await deleteDoc(doc(fb.db,'friendRequests',s.toUid,'incoming',fb.user.uid))}catch{}
      showToast($('frMsg'),'Cancelled request to '+(cleanDisplay(s.toName)||s.toTag)+'.',false);
    }catch{}
  }

  async function removeFriend(r){
    save.friends=save.friends.filter(f=>cleanTag(f.tag)!==cleanTag(r.tag));persist();
    if(fb.user&&fb.db&&r.uid){
      const {doc,deleteDoc}=fb.modF;
      try{await deleteDoc(doc(fb.db,'users',fb.user.uid,'friends',r.uid))}catch{}
      try{await deleteDoc(doc(fb.db,'users',r.uid,'friends',fb.user.uid))}catch{}
    }
    frKey='';ffKey='';mpFrKey='';renderFriends();renderFfBar();renderMpSquadExtras();if(window.syncLobbySquad)window.syncLobbySquad();
  }

  /* ---- Invite Link (?join=ROOMCODE) ---- */
  function checkInviteLink(){
    const code=(new URLSearchParams(location.search).get('join')||'').toUpperCase().replace(/[^A-Z]/g,'').slice(0,6);
    if(!code)return;
    let tries=0;
    const timer=setInterval(()=>{
      tries++;
      if(net&&net.room&&typeof joinGame==='function'){
        clearInterval(timer);
        history.replaceState({},'',location.pathname);
        openMulti('Joining room '+code+'…');
        joinGame(code);
      }else if(tries>40)clearInterval(timer);
    },250);
  }

  /* ---- Wire DOM ---- */
  let accFrom='menu',frFrom='menu';
  if($('bAccount'))$('bAccount').onclick=()=>{accFrom=$('mp').classList.contains('on')?'mp':'menu';renderAccount();show('account')};
  if($('bAccBack'))$('bAccBack').onclick=()=>show(accFrom);
  if($('bAccFriends'))$('bAccFriends').onclick=()=>{frFrom='account';fb.searchHit=null;frKey='';renderFriends();show('friends')};
  if($('bGoogleIn'))$('bGoogleIn').onclick=googleSignIn;
  if($('bGoogleOut'))$('bGoogleOut').onclick=googleSignOut;
  if($('bSaveProfile'))$('bSaveProfile').onclick=saveCustomProfile;
  if($('accNameInput'))$('accNameInput').onkeydown=e=>{e.stopPropagation();if(e.key==='Enter')saveCustomProfile()};
  if($('bPickPic'))$('bPickPic').onclick=()=>{if($('accFile'))$('accFile').click()};
  if($('accFile'))$('accFile').onchange=e=>{
    const f=e.target.files&&e.target.files[0];if(!f)return;
    const reader=new FileReader();
    reader.onload=ev=>{const im=new Image();im.onload=()=>setCustomPhoto(resizeImageToDataUrl(im,96,0.78));im.src=ev.target.result};
    reader.readAsDataURL(f);e.target.value='';
  };
  if($('bPresetPic'))$('bPresetPic').onclick=()=>{
    const box=$('accPresets');if(!box)return;
    const open=box.style.display==='flex';
    if(!open)buildPresetAvatars();
    box.style.display=open?'none':'flex';
  };
  if($('bResetPic'))$('bResetPic').onclick=()=>setCustomPhoto('');
  if($('bCloudSync'))$('bCloudSync').onclick=async()=>{fb.note='Syncing…';renderAccount();await pushCloudSave(false);fb.note='Cloud save synced!';renderAccount()};
  if($('bSaveFbCfg'))$('bSaveFbCfg').onclick=async()=>{
    const raw=($('fbCfgInput').value||'').trim(),msg=$('accStatus');
    try{
      let parsed;
      if(raw.startsWith('{'))parsed=JSON.parse(raw);
      else{
        const m=raw.match(/\{[\s\S]*\}/);if(!m)throw new Error('Paste the firebaseConfig object.');
        const jsonLike=m[0].replace(/([a-zA-Z0-9_]+)\s*:/g,'"$1":').replace(/'/g,'"').replace(/,\s*}/g,'}');
        parsed=JSON.parse(jsonLike);
      }
      if(!parsed.apiKey||!parsed.projectId)throw new Error('Missing apiKey or projectId.');
      localStorage.setItem(FB_CFG_KEY,JSON.stringify(parsed));
      fb.ready=false;fb.note='Config saved — connecting…';renderAccount();
      await initFirebase();
    }catch(e){showToast(msg,'Invalid config: '+(e.message||e),false)}
  };

  if($('bFriends1'))$('bFriends1').onclick=()=>{frFrom='menu';fb.searchHit=null;frKey='';renderFriends();show('friends')};
  if($('bFriendsMp'))$('bFriendsMp').onclick=()=>{frFrom='mp';fb.searchHit=null;frKey='';renderFriends();show('friends')};
  if($('bFrBack'))$('bFrBack').onclick=()=>show(frFrom);
  if($('bFrAdd'))$('bFrAdd').onclick=searchFriend;
  if($('frInput'))$('frInput').onkeydown=e=>{e.stopPropagation();if(e.key==='Enter')searchFriend()};
  if($('bFrCopy'))$('bFrCopy').onclick=()=>copyText(save.ftag,$('bFrCopy'),'COPIED!');
  if($('bAccCopyTag'))$('bAccCopyTag').onclick=()=>copyText(save.ftag,$('bAccCopyTag'),'COPIED!');
  if($('bCopyCode'))$('bCopyCode').onclick=()=>{if(net&&net.game)copyText(net.game,$('bCopyCode'),'COPIED!')};
  if($('bCopyInvite'))$('bCopyInvite').onclick=()=>{
    if(!net||!net.game)return;
    const url=location.origin+location.pathname+'?join='+encodeURIComponent(net.game);
    copyText(url,$('bCopyInvite'),'COPIED!');
  };
  const joinByCode=()=>{
    const inp=$('mpCodeInput'),code=(inp&&inp.value||'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,6);
    if(code.length<3)return;
    if(typeof initAudio==='function')initAudio();
    if(net&&net.room&&typeof joinGame==='function'){inp.value='';joinGame(code);mpKey='';mpFrKey='';mpRender();renderMpSquadExtras()}
  };
  if($('bMpJoinCode'))$('bMpJoinCode').onclick=joinByCode;
  if($('mpCodeInput'))$('mpCodeInput').onkeydown=e=>{e.stopPropagation();if(e.key==='Enter')joinByCode()};
  if($('bInvJoin'))$('bInvJoin').onclick=()=>{
    const inv=pendingInv;pendingInv=null;clearTimeout(invTimer);$('inviteToast').style.display='none';
    if(!inv||!inv.code)return;
    if(typeof initAudio==='function')initAudio();
    if(net&&net.room&&typeof joinGame==='function'){openMulti('Joining '+cleanDisplay(inv.from||'friend')+'…');joinGame(cleanTag(inv.code));mpKey='';mpFrKey='';mpRender();renderMpSquadExtras()}
  };
  if($('bInvDecline'))$('bInvDecline').onclick=()=>{pendingInv=null;clearTimeout(invTimer);$('inviteToast').style.display='none'};

  /* ---- Chat / Messaging System + Abusive Language Filter (#) ---- */
  const BAD_WORDS=[
    'motherfucker','muthafucka','mofo','fucker','fuck','fuk','fck','phuck','shit','bullshit','bitch','bastard','asshole','dickhead','dick','pussy','cunt','whore','slut','cock','wanker','nigger','nigga','faggot','fag','retard','stfu','wtf','porn','porno','boobs','boob','tits','tit','blowjob','handjob','sex','sexy','sexx','nude','nudes','xxx','nsfw','hentai','anal','penis','vagina','dildo','rape','rapist','horny','ass',
    'madarchod','madharchod','maderchod','madarchodh','madharchodh','mc','mkc','tmkc','maakichut','makichut',
    'bhenchod','behenchod','bhanchod','behenchodd','bhenchodh','bc','bkl','bkm','behenkelode','bhenkelode','bklode',
    'bhosdike','bhosadike','bhosdi','bhosadi','bhosri','bsdk','bhosdiwale','bhosadiwala','bhosad',
    'chutiya','chutiye','chutia','chutiyapa','chutmarike','chut','choot','chooth',
    'gandu','gaandu','gand','gaand','gandwa','gandfat','gandmasti',
    'harami','haramkhor','haramzada','haramzadi','kamina','kamine','kaminey','kamini',
    'kutta','kutte','kutti','kutiya','kuttiya','randi','randwa','rand','raand','chinal','chinaal',
    'lund','lauda','laude','loda','lode','lodu','lawda','lawde','lavda','lavde',
    'bhadwa','bhadwe','bhadwi','dalla','dalle','suar','jhatu','jhant','jhantu','tatti','bakchod','bakchodi','chodu','chudai','chod','chodo','chodna','chakka','hijra','tharki','nalayak','pelo','pelna','mutthal','mutth','muth','tmkbf','lulli','jhantbaal'
  ];
  const BAD_PATTERNS=[
    /m+[\s.*_-]*[a@4]+[\s.*_-]*[dt]h?[\s.*_-]*[a@4e3]+[\s.*_-]*r+[\s.*_-]*c+h+[\s.*_-]*[o0u]+[\s.*_-]*[dt]h?/gi,
    /b+[\s.*_-]*[a@4e3]*h?[\s.*_-]*[a@4e3]*n+[\s.*_-]*c+h+[\s.*_-]*[o0u]+[\s.*_-]*[dt]h?/gi,
    /\bb+h?[\s.*_-]*[o0]+[\s.*_-]*[s$5]+[\s.*_-]*[a@4]*[dr]+[\s.*_-]*[i1e3]+(?:k+[e3]*|w+[a@4]+l+[a@4e3]*)\b/gi,
    /c+h+[\s.*_-]*[u0o]+[\s.*_-]*t+[\s.*_-]*[i1]+[\s.*_-]*y+[\s.*_-]*[a@4e3]/gi,
    /\bg+[\s.*_-]*[a@4]+[\s.*_-]*n+[\s.*_-]*d+(?:[u0o]+|w+[a@4]+)?\b/gi,
    /\br+[\s.*_-]*[a@4]+[\s.*_-]*n+[\s.*_-]*d+(?:[i1]+|w+[a@4]+)\b/gi,
    /\bl+[\s.*_-]*[a@4o0u]*[uvw]*d+[a@4e3u]+\b/gi,
    /\bs+[\s.*_-]*[e3]+[\s.*_-]*x+(?:y+|i+e+|e+s+)?\b/gi,
    /f+[\s.*_-]*[u*]+[\s.*_-]*c+[\s.*_-]*k+/gi,
    /(मादरचोद|मदरचोद|बहनचोद|भेनचोद|भोसड़ीके|भोसडीके|भोसड़ी|चूतिया|चुतिया|चूत|गांडू|गांड|रंडी|लंड|लौड़ा|हरामी|कमीना|कमीने|कुत्ता|कुत्ते|कुत्ती|सूअर|बकचोद|चोदू|चुदाई|चोद|झाटू|टट्टी|भड़वा|छक्का|हिजड़ा|सेक्सी|सेक्स)/g,
  ];
  const BAD_RE=new RegExp('\\b('+BAD_WORDS.map(w=>w.split('').map(c=>c+'+').join('[\\s.*_-]*')).join('|')+')\\b','gi');
  function censorText(raw){
    let s=String(raw||'').replace(BAD_RE,m=>m.replace(/[^\s]/g,'#'));
    for(const re of BAD_PATTERNS)s=s.replace(re,m=>m.replace(/[^\s]/g,'#'));
    return s;
  }

  let chat={open:false,ch:'world',dmTag:null,dmName:'',unread:0,world:[],squad:[],dms:{}};
  const mutedList=()=>Array.isArray(save.muted)?save.muted:(save.muted=[]);
  const muteKeyOf=m=>cleanTag(m&&m.fromTag)||String(m&&m.from||'').trim().toUpperCase();
  const isMutedMsg=m=>{const k=muteKeyOf(m);return !!k&&mutedList().includes(k)};
  function syncUnmuteBtn(){
    const b=$('bUnmute');if(!b)return;
    const n=mutedList().length;b.classList.toggle('on',n>0);b.textContent='MUTED ('+n+')';
  }
  function mutePlayer(key,label){
    if(!key)return;const arr=mutedList();if(!arr.includes(key)){arr.push(key);persist()}
    syncUnmuteBtn();renderChat();
    pushChat(activeChatList(),{from:'SYSTEM',text:'Muted '+(label||key)+'. Tap MUTED ('+arr.length+') to unmute.',time:fmtTime(),me:false,sys:true});
  }
  const getDmList=tag=>(chat.dms[tag]=chat.dms[tag]||[]);
  function activeChatList(){
    if(chat.ch==='dm'&&chat.dmTag)return getDmList(chat.dmTag);
    return chat.ch==='squad'?chat.squad:chat.world;
  }
  function updateChatBadge(){
    const b=$('chatBadge');if(!b)return;
    if(chat.unread>0&&!chat.open){b.style.display='inline-block';b.textContent=chat.unread>9?'9+':String(chat.unread)}
    else b.style.display='none';
  }
  function makeChatEl(m){
    const d=document.createElement('div');d.className='cMsg'+(m.me?' me':'');
    const sm=document.createElement('small');
    const who=document.createElement('b');who.textContent=m.from||'PLAYER';
    const meta=document.createElement('span');meta.className='cMeta';
    const tm=document.createElement('span');tm.textContent=m.time||'';
    meta.appendChild(tm);
    if(!m.me&&!m.sys){
      const mb=document.createElement('button');mb.type='button';mb.className='cMute';mb.title='Mute player';mb.textContent='🔇';
      mb.onclick=e=>{e.stopPropagation();mutePlayer(muteKeyOf(m),m.from||'PLAYER')};
      meta.appendChild(mb);
    }
    sm.append(who,meta);
    const tx=document.createElement('span');tx.textContent=censorText(m.text);
    d.append(sm,tx);return d;
  }
  function renderChat(){
    const box=$('chatBox'),listEl=$('chatMsgs'),title=$('chatTitle');
    if(!box||!listEl)return;
    box.classList.toggle('on',chat.open);syncUnmuteBtn();
    const tg=$('chatToggle');
    if(tg)tg.classList.toggle('inPlay',typeof state!=='undefined'&&state==='play');
    document.querySelectorAll('#chatHead button[data-ch]').forEach(btn=>btn.classList.toggle('on',btn.dataset.ch===chat.ch));
    if(title){
      title.textContent=chat.ch==='dm'&&chat.dmTag?'DM · '+chat.dmName:chat.ch==='squad'?(net&&net.game?'ROOM '+net.game:'NO ROOM'):'GLOBAL';
    }
    const items=activeChatList().filter(m=>m.me||m.sys||!isMutedMsg(m));
    if(!items.length){
      listEl.innerHTML=`<div class="cEmpty">${chat.ch==='squad'&&!(net&&net.game)?'Join or host a multiplayer room to use Squad chat.':'No messages yet. Say hi!'}</div>`;
      return;
    }
    listEl.replaceChildren(...items.slice(-60).map(makeChatEl));
    listEl.scrollTop=listEl.scrollHeight;
  }
  function fmtTime(){const d=new Date();return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')}
  function pushChat(arr,msg){
    arr.push(msg);if(arr.length>80)arr.shift();
    if(!chat.open&&!msg.me){chat.unread++;updateChatBadge()}
    if(chat.open&&arr===activeChatList()){
      const listEl=$('chatMsgs');
      if(listEl){
        const empty=listEl.querySelector('.cEmpty');if(empty)empty.remove();
        listEl.appendChild(makeChatEl(msg));
        while(listEl.childElementCount>60)listEl.firstChild.remove();
        listEl.scrollTop=listEl.scrollHeight;
      }
    }
  }
  function openChat(ch){
    chat.open=true;chat.unread=0;if(ch)chat.ch=ch;
    updateChatBadge();renderChat();
    if($('chatInput')&&typeof state!=='undefined'&&state!=='play')$('chatInput').focus();
  }
  function openDm(tag,name){
    chat.dmTag=cleanTag(tag);chat.dmName=cleanDisplay(name)||chat.dmTag;
    openChat('dm');
  }
  window.openDm=openDm;
  const sentChatIds=new Set();
  function sendCurrentChat(presetText){
    const inp=$('chatInput');
    const raw=presetText!==undefined?presetText:(inp?inp.value:'');
    const text=censorText(raw.trim().slice(0,160));
    if(!text)return;
    if(presetText===undefined&&inp)inp.value='';
    const id=Math.random().toString(36).slice(2,8)+Date.now().toString(36).slice(-3);
    sentChatIds.add(id);if(sentChatIds.size>120)sentChatIds.delete(sentChatIds.values().next().value);
    const msg={id,from:save.name||'PLAYER',fromTag:save.ftag,text,at:Date.now(),time:fmtTime()};
    if(chat.ch==='dm'&&chat.dmTag){
      pushChat(getDmList(chat.dmTag),{...msg,me:true});
      if(typeof window.sendChatMsg==='function')window.sendChatMsg('dm/'+chat.dmTag,msg);
    }else if(chat.ch==='squad'){
      if(!(net&&net.game)){pushChat(chat.squad,{from:'SYSTEM',text:'Join or create a room first!',time:fmtTime(),me:false});return}
      pushChat(chat.squad,{...msg,me:true});
      if(typeof window.sendChatMsg==='function')window.sendChatMsg('chat/r-'+cleanTag(net.game),msg);
    }else{
      pushChat(chat.world,{...msg,me:true});
      if(typeof window.sendChatMsg==='function')window.sendChatMsg('chat/world',msg);
    }
  }
  window.onChatMsg=(subTopic,data)=>{
    if(!data||typeof data.text!=='string')return;
    if(data.id&&sentChatIds.has(data.id))return;
    if(data.id){sentChatIds.add(data.id);if(sentChatIds.size>120)sentChatIds.delete(sentChatIds.values().next().value)}
    const fromTag=cleanTag(data.fromTag);
    if(fromTag&&fromTag===save.ftag)return;
    const item={
      from:censorText(cleanDisplay(data.from)||fromTag||'PLAYER'),
      fromTag,text:censorText(data.text.slice(0,160)),
      time:data.time||fmtTime(),me:false,
    };
    if(isMutedMsg(item))return;
    if(subTopic.startsWith('dm/')){
      const target=cleanTag(subTopic.slice(3));
      if(target!==save.ftag)return;
      if(fromTag)pushChat(getDmList(fromTag),item);
      if(chat.open&&chat.ch==='dm'&&chat.dmTag===fromTag)return;
      if(typeof sTone==='function'){try{sTone(540,780,.08,.12,'triangle')}catch{}}
      return;
    }
    if(subTopic==='chat/world'){pushChat(chat.world,item);return}
    if(net&&net.game&&subTopic==='chat/r-'+cleanTag(net.game)){pushChat(chat.squad,item)}
  };

  if($('chatToggle'))$('chatToggle').onclick=()=>{if(chat.open){chat.open=false;renderChat()}else openChat()};
  if($('bChatClose'))$('bChatClose').onclick=()=>{chat.open=false;renderChat()};
  if($('bUnmute'))$('bUnmute').onclick=()=>{save.muted=[];persist();syncUnmuteBtn();renderChat()};
  document.querySelectorAll('#chatHead button[data-ch]').forEach(btn=>btn.onclick=()=>{chat.ch=btn.dataset.ch;chat.dmTag=null;renderChat()});
  document.querySelectorAll('#chatQuick button[data-q]').forEach(btn=>btn.onclick=()=>sendCurrentChat(btn.dataset.q));
  if($('bChatSend'))$('bChatSend').onclick=()=>sendCurrentChat();
  if($('chatInput'))$('chatInput').onkeydown=e=>{
    e.stopPropagation();
    if(e.key==='Enter')sendCurrentChat();
    else if(e.key==='Escape'){chat.open=false;renderChat()}
  };

  if($('bFfAdd'))$('bFfAdd').onclick=()=>{frFrom='menu';fb.searchHit=null;frKey='';renderFriends();show('friends')};
  setInterval(()=>{
    if($('menu')&&$('menu').classList.contains('on')){renderFfBar();if(window.syncLobbySquad)window.syncLobbySquad()}
    if($('friends')&&$('friends').classList.contains('on'))renderFriends();
    if($('mp')&&$('mp').classList.contains('on'))renderMpSquadExtras();
    const tg=$('chatToggle');
    if(tg)tg.classList.toggle('inPlay',typeof state!=='undefined'&&state==='play');
  },1000);
  renderFfBar();
  setInterval(()=>{
    if(net&&net.room&&!net.game&&net.transport!=='none'){
      net.room.presence({n:save.name,ft:save.ftag,on:1,op:typeof myOp==='function'?OPS.indexOf(myOp()):0}).catch(()=>{});
    }
  },2500);

  function renderCareer(){
    const c=save.career||{};
    if($('stKills'))$('stKills').textContent=String(c.kills||0);
    if($('stHeads'))$('stHeads').textContent=String(c.heads||0);
    if($('stWins'))$('stWins').textContent=String(c.wins||0);
    if($('stBest'))$('stBest').textContent=String(c.best||0)+'X';
  }
  window.renderCareer=renderCareer;

  /* ---- Global & Friends Leaderboard (/leaderboard/{uid}) ---- */
  let lbScope='global';
  async function pushLeaderboard(){
    if(!fb.user||!fb.db||!fb.modF)return;
    const {doc,setDoc}=fb.modF,c=save.career||{};
    try{
      await setDoc(doc(fb.db,'leaderboard',fb.user.uid),{
        uid:fb.user.uid,name:cleanDisplay(save.name)||save.ftag,tag:cleanTag(save.ftag),
        photoURL:myPhoto(),kills:Math.max(0,c.kills|0),heads:Math.max(0,c.heads|0),
        wins:Math.max(0,c.wins|0),best:Math.max(0,c.best|0),score:Math.max(0,Number(save.score)||0),
        updatedAt:Date.now(),
      });
    }catch{}
  }
  window.pushLeaderboard=pushLeaderboard;
  async function loadLeaderboard(scope){
    lbScope=scope||lbScope;
    document.querySelectorAll('#lbTabs button').forEach(b=>b.classList.toggle('on',b.dataset.lb===lbScope));
    const list=$('lbList'),st=$('lbStatus');if(!list||!st)return;
    if(!fb.user||!fb.db||!fb.modF){
      st.textContent='Sign in with Google to view the live Global Leaderboard.';
      const c=save.career||{};
      list.innerHTML=`<div class="lbRow me"><span class="lbRank">#1</span><div class="lbMeta"><b>${cleanDisplay(save.name)||'YOU'}</b><small>${c.kills||0} KILLS · ${c.wins||0} WINS · BEST ${c.best||0}X</small></div><span class="lbScore">${(save.score||0).toLocaleString()}</span></div>`;
      return;
    }
    st.textContent='Loading rankings…';
    try{
      await pushLeaderboard();
      const {collection,query,orderBy,limit,getDocs}=fb.modF;
      const snap=await getDocs(query(collection(fb.db,'leaderboard'),orderBy('score','desc'),limit(25)));
      let rows=snap.docs.map(d=>d.data());
      if(lbScope==='friends'){
        const tags=new Set([cleanTag(save.ftag),...(save.friends||[]).map(f=>cleanTag(f.tag))]);
        rows=rows.filter(r=>tags.has(cleanTag(r.tag)));
      }
      st.textContent=rows.length?`${rows.length} player${rows.length===1?'':'s'} ranked`:'No players ranked yet.';
      list.replaceChildren(...rows.map((r,i)=>{
        const div=document.createElement('div');div.className='lbRow'+(r.uid===fb.user.uid?' me':'');
        const rk=document.createElement('span');rk.className='lbRank'+(i<3?' g'+(i+1):'');rk.textContent=i<3?['🥇','🥈','🥉'][i]:'#'+(i+1);
        const av=document.createElement('img');av.className='frAv';av.src=safeImgUrl(r.photoURL)||AV_PRESETS[0];av.alt='';
        const meta=document.createElement('div');meta.className='lbMeta';
        const nm=document.createElement('b');nm.textContent=cleanDisplay(r.name)||r.tag;
        const sm=document.createElement('small');sm.textContent=`${r.kills||0} KILLS · ${r.wins||0} WINS · BEST ${r.best||0}X`;
        meta.append(nm,sm);
        const sc=document.createElement('span');sc.className='lbScore';sc.textContent=Number(r.score||0).toLocaleString();
        div.append(rk,av,meta,sc);return div;
      }));
    }catch(e){
      st.textContent='Publish the updated firestore.rules in Firebase Console to enable Leaderboard ('+(e.code||'error')+').';
    }
  }
  if($('bRanks1'))$('bRanks1').onclick=()=>{show('leaderboard');loadLeaderboard('global')};
  if($('bLbBack'))$('bLbBack').onclick=()=>show('menu');
  if($('bLbRefresh'))$('bLbRefresh').onclick=()=>loadLeaderboard(lbScope);
  document.querySelectorAll('#lbTabs button').forEach(b=>b.onclick=()=>loadLeaderboard(b.dataset.lb));

  /* ---- Custom .GLB 3D Character Import ---- */
  if($('bImportGlb'))$('bImportGlb').onclick=()=>{if($('glbFile'))$('glbFile').click()};
  if($('glbFile'))$('glbFile').onchange=async e=>{
    const f=e.target.files&&e.target.files[0];if(!f)return;
    const msg=$('accMsg');showToast(msg,'Loading 3D model '+f.name+'…',true);
    try{
      if(window.loadCustomHeroGlb)await window.loadCustomHeroGlb(f);
      showToast(msg,'Loaded '+f.name+' onto lobby pedestal!',true);
    }catch(err){showToast(msg,'Could not load .GLB: '+(err&&err.message||err),false)}
    e.target.value='';
  };

  renderAccount();
  initFirebase();
  checkInviteLink();
})();
