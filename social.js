/* ---------- accounts (Gmail / Google via Firebase) & friends ---------- */
(function(){
  const FB_VER='10.14.1';
  const FB_CFG_KEY='is100_fb_cfg';
  const cleanTag=s=>(String(s||'').toUpperCase().replace(/[^A-Z0-9-]/g,'').slice(0,10));
  const genTag=()=>{const A='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';let s='IS-';for(let i=0;i<4;i++)s+=A[Math.random()*A.length|0];return s};

  save.ftag=cleanTag(save.ftag)||genTag();
  save.friends=Array.isArray(save.friends)?save.friends:[];
  if(typeof persist==='function')persist();

  let fb={app:null,auth:null,db:null,modA:null,modF:null,user:null,ready:false,busy:false,note:'',requests:[],cloudTimer:null};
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

  /* ---- Account UI ---- */
  function renderAccount(){
    const btn=$('bAccount'),txtEl=$('accTag'),avEl=$('accAvatar');
    if(btn&&txtEl){
      if(fb.user){
        txtEl.textContent=(fb.user.displayName||fb.user.email||'USER').split(' ')[0].slice(0,10).toUpperCase();
        if(avEl&&fb.user.photoURL){avEl.src=fb.user.photoURL;avEl.style.display='block'}else if(avEl)avEl.style.display='none';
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
    $('accStatus').textContent=fb.note||(fb.user?'Cloud save & real Gmail friends are active.':cfg?'Sign in with your Google / Gmail account to sync progress & friends across devices.':'Paste your free Firebase web config below (or add it to firebase-config.js) to enable Gmail Sign-In.');
    $('bGoogleIn').disabled=fb.busy||!cfg;
    $('bGoogleIn').textContent=fb.busy?'CONNECTING…':(cfg?'SIGN IN WITH GOOGLE (GMAIL)':'GOOGLE SIGN-IN (SETUP NEEDED)');
    if(fb.user){
      $('accName').textContent=fb.user.displayName||save.name;
      $('accEmail').textContent=fb.user.email||'';
      $('accProfTag').textContent=save.ftag;
      const pic=$('accPic');
      if(pic){if(fb.user.photoURL){pic.src=fb.user.photoURL;pic.style.display='block'}else pic.style.display='none'}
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
          fb.note='Syncing cloud save…';renderAccount();
          await syncOnSignIn(user);
          fb.note='';
        }else{fb.requests=[]}
        renderAccount();renderFriends();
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

  /* ---- Cloud Save & Profile ---- */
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
  async function pushCloudSave(){
    if(!fb.user||!fb.db)return;
    const {doc,setDoc}=fb.modF;
    const u=fb.user;
    try{
      await setDoc(doc(fb.db,'users',u.uid),{
        uid:u.uid,email:u.email||null,displayName:(u.displayName||save.name||'PLAYER').slice(0,40),
        photoURL:u.photoURL||null,tag:save.ftag,updatedAt:Date.now(),save:packSave(),
      },{merge:true});
      await setDoc(doc(fb.db,'friendTags',save.ftag),{
        uid:u.uid,name:(save.name||u.displayName||'PLAYER').slice(0,24),tag:save.ftag,photoURL:u.photoURL||null,
      },{merge:true});
    }catch(e){console.warn('cloud save error',e)}
  }
  window.onGameSave=()=>{
    if(!fb.user)return;
    clearTimeout(fb.cloudTimer);fb.cloudTimer=setTimeout(pushCloudSave,1800);
  };

  async function syncOnSignIn(user){
    const {doc,getDoc,collection,getDocs,onSnapshot}=fb.modF;
    try{
      const snap=await getDoc(doc(fb.db,'users',user.uid));
      if(snap.exists()){
        const d=snap.data();
        if(d.tag)save.ftag=cleanTag(d.tag);
        if(d.save&&typeof d.save==='object'){
          const s=d.save;
          save.unlocked=Math.max(save.unlocked||1,s.unlocked||1);
          save.score=Math.max(save.score||0,s.score||0);
          save.cash=Math.max(save.cash||0,s.cash||0);
          save.owned=[...new Set([...(save.owned||[0]),...(s.owned||[0])])];
          save.ops=[...new Set([...(save.ops||[0]),...(s.ops||[0])])];
          save.skins=[...new Set([...(save.skins||[0]),...(s.skins||[0])])];
          if(s.up)save.up={dmg:Math.max(save.up.dmg||0,s.up.dmg||0),hp:Math.max(save.up.hp||0,s.up.hp||0),reload:Math.max(save.up.reload||0,s.up.reload||0)};
          if(s.name&&/^PLAYER\d+$/.test(save.name))save.name=txt(s.name);
        }
      }else if(user.displayName&&/^PLAYER\d+$/.test(save.name)){
        save.name=txt(user.displayName.split(' ')[0]);
      }
      persist();if(typeof refreshMenu==='function')refreshMenu();
      await pushCloudSave();

      // Load friends from Firestore
      const fSnap=await getDocs(collection(fb.db,'users',user.uid,'friends'));
      const merged=new Map((save.friends||[]).map(f=>[cleanTag(f.tag),f]));
      fSnap.forEach(docSnap=>{const f=docSnap.data();if(f&&f.tag)merged.set(cleanTag(f.tag),{tag:cleanTag(f.tag),name:txt(f.name),uid:f.uid,photoURL:f.photoURL||null})});
      save.friends=[...merged.values()];persist();

      // Listen for incoming friend requests
      onSnapshot(collection(fb.db,'friendRequests',user.uid,'incoming'),q=>{
        fb.requests=[];q.forEach(d=>fb.requests.push(d.data()));renderFriends();
      });
    }catch(e){console.warn('sync failed',e)}
  }

  /* ---- Friends UI & Live Status ---- */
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

  let frKey='';
  function renderFriends(){
    const el=$('friends');if(!el)return;
    $('frMyTag').textContent=save.ftag;
    const reqs=fb.requests||[];
    const rows=(save.friends||[]).map(f=>{
      const st=liveStatusOf(cleanTag(f.tag));
      return{tag:cleanTag(f.tag),name:st.name||txt(f.name)||cleanTag(f.tag),uid:f.uid||null,st};
    });
    rows.sort((a,b)=>({game:0,on:1,off:2}[a.st.state]-{game:0,on:1,off:2}[b.st.state]));
    const key=JSON.stringify([save.ftag,!!fb.user,reqs.length,rows]);if(key===frKey)return;frKey=key;

    const reqBox=$('frReqBox');
    reqBox.style.display=reqs.length?'flex':'none';
    $('frReqList').replaceChildren(...reqs.map(r=>{
      const row=document.createElement('div');row.className='frItem';
      const info=document.createElement('div');info.className='frInfo';
      info.innerHTML=`<b>${escapeHtml(r.fromName||r.fromTag)}</b><small>${escapeHtml(r.fromTag)} · Friend Request</small>`;
      const acts=document.createElement('div');acts.className='frActs';
      const acc=document.createElement('button');acc.textContent='ACCEPT';acc.onclick=()=>acceptRequest(r);
      const dec=document.createElement('button');dec.className='alt';dec.textContent='✕';dec.onclick=()=>declineRequest(r);
      acts.append(acc,dec);row.append(info,acts);return row;
    }));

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
      const rm=document.createElement('button');rm.className='alt';rm.textContent='✕';rm.title='Remove friend';
      rm.onclick=()=>removeFriend(r);
      acts.append(rm);row.append(dot,info,acts);return row;
    }):[(()=>{const d=document.createElement('div');d.className='frEmpty';d.textContent='No friends added yet. Share your tag '+save.ftag+' or add a friend above!';return d})()]));
  }
  function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}

  async function addFriendByTag(){
    const inp=$('frInput'),msg=$('frMsg'),tag=cleanTag(inp.value);
    if(!tag||tag.length<4){showToast(msg,'Enter a valid Friend Tag (e.g. IS-4K9M).',false);return}
    if(tag===save.ftag){showToast(msg,"That's your own Friend Tag!",false);return}
    if(save.friends.some(f=>cleanTag(f.tag)===tag)){showToast(msg,'Already on your friends list.',false);return}

    let name=tag,uid=null,photoURL=null;
    const live=typeof others==='function'?others().find(x=>x.presence&&cleanTag(x.presence.ft)===tag):null;
    if(live&&live.presence.n)name=txt(live.presence.n);

    if(fb.user&&fb.db){
      try{
        const {doc,getDoc,setDoc}=fb.modF;
        const snap=await getDoc(doc(fb.db,'friendTags',tag));
        if(snap.exists()){
          const d=snap.data();name=txt(d.name||name);uid=d.uid;photoURL=d.photoURL||null;
          if(uid!==fb.user.uid){
            await setDoc(doc(fb.db,'friendRequests',uid,'incoming',fb.user.uid),{
              fromUid:fb.user.uid,fromName:save.name,fromTag:save.ftag,fromPhoto:fb.user.photoURL||null,createdAt:Date.now(),
            });
          }
          await setDoc(doc(fb.db,'users',fb.user.uid,'friends',uid),{uid,name,tag,photoURL,addedAt:Date.now()});
          showToast(msg,'Friend added & request sent to '+name+'!',true);
        }else{
          showToast(msg,'Saved '+tag+' (not registered with Gmail yet — shows live when online).',true);
        }
      }catch(e){showToast(msg,'Saved locally ('+(e.code||e.message)+')',false)}
    }else{
      showToast(msg,'Added '+name+' ('+tag+') — live status appears when online!',true);
    }

    save.friends.push({tag,name,uid,photoURL});persist();inp.value='';frKey='';renderFriends();
  }

  async function acceptRequest(r){
    if(!fb.user||!fb.db)return;
    const {doc,setDoc,deleteDoc}=fb.modF;
    try{
      await setDoc(doc(fb.db,'users',fb.user.uid,'friends',r.fromUid),{
        uid:r.fromUid,name:txt(r.fromName),tag:cleanTag(r.fromTag),photoURL:r.fromPhoto||null,addedAt:Date.now(),
      });
      await deleteDoc(doc(fb.db,'friendRequests',fb.user.uid,'incoming',r.fromUid));
      if(!save.friends.some(f=>cleanTag(f.tag)===cleanTag(r.fromTag))){
        save.friends.push({tag:cleanTag(r.fromTag),name:txt(r.fromName),uid:r.fromUid,photoURL:r.fromPhoto||null});persist();
      }
      frKey='';renderFriends();
    }catch(e){showToast($('frMsg'),'Could not accept: '+(e.message||e),false)}
  }

  async function declineRequest(r){
    if(!fb.user||!fb.db)return;
    try{await fb.modF.deleteDoc(fb.modF.doc(fb.db,'friendRequests',fb.user.uid,'incoming',r.fromUid))}catch{}
  }

  async function removeFriend(r){
    save.friends=save.friends.filter(f=>cleanTag(f.tag)!==cleanTag(r.tag));persist();
    if(fb.user&&fb.db&&r.uid){try{await fb.modF.deleteDoc(fb.modF.doc(fb.db,'users',fb.user.uid,'friends',r.uid))}catch{}}
    frKey='';renderFriends();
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
  if($('bGoogleIn'))$('bGoogleIn').onclick=googleSignIn;
  if($('bGoogleOut'))$('bGoogleOut').onclick=googleSignOut;
  if($('bCloudSync'))$('bCloudSync').onclick=async()=>{fb.note='Syncing…';renderAccount();await pushCloudSave();fb.note='Cloud save synced!';renderAccount()};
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

  if($('bFriends1'))$('bFriends1').onclick=()=>{frFrom='menu';frKey='';renderFriends();show('friends')};
  if($('bFriendsMp'))$('bFriendsMp').onclick=()=>{frFrom='mp';frKey='';renderFriends();show('friends')};
  if($('bFrBack'))$('bFrBack').onclick=()=>show(frFrom);
  if($('bFrAdd'))$('bFrAdd').onclick=addFriendByTag;
  if($('frInput'))$('frInput').onkeydown=e=>{e.stopPropagation();if(e.key==='Enter')addFriendByTag()};
  if($('bFrCopy'))$('bFrCopy').onclick=()=>copyText(save.ftag,$('bFrCopy'),'COPIED!');
  if($('bAccCopyTag'))$('bAccCopyTag').onclick=()=>copyText(save.ftag,$('bAccCopyTag'),'COPIED!');
  if($('bCopyInvite'))$('bCopyInvite').onclick=()=>{
    if(!net||!net.game)return;
    const url=location.origin+location.pathname+'?join='+encodeURIComponent(net.game);
    copyText(url,$('bCopyInvite'),'LINK COPIED!');
  };

  // Refresh friends live statuses every 1.2s while the Friends screen is open
  setInterval(()=>{if($('friends')&&$('friends').classList.contains('on'))renderFriends()},1200);
  // Periodically publish online presence so saved friends see you ONLINE even in the main menu
  setInterval(()=>{
    if(net&&net.room&&!net.game&&net.transport!=='none'){
      net.room.presence({n:save.name,ft:save.ftag,on:1}).catch(()=>{});
    }
  },4000);

  renderAccount();
  initFirebase();
  checkInviteLink();
})();
