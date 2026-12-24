/*mca-picker2*/
(function(){
  if(window.__mcaPickerReady)return;
  window.__mcaPickerReady=true;
  var M=window.__mca;
  if(!M)return;
  // The session whose characters may be shown. The gameSessionId of jagexAccount is not enough: during a switch it is
  // missing or still the previous account's for a moment, and characters that were just fetched would be dropped. So
  // whoever starts a fetch pins its session first; see charOk.
  var PINNED_SESS=null;
  M.charCacheClear=function(){
    // The launcher keeps fetched characters for 15 seconds, and does not look at which account they belong to.
    // Without this, switching within that time shows the previous account's characters.
    try{
      if(M.charCache&&typeof M.charCache.clear==='function'){
        M.charCache.clear();
        try{console.log('[mca] charCacheClear: cleared')}catch(e){}
      }
    }catch(e){}
  };
  M.charFetch=function(sid,chars){
    // Logs whose characters a fetch returned.
    try{
      var st=M.getState();
      var ja=st.accounts.jagexAccount;
      var first=(chars&&chars.length)?idStart(chars[0].accountId):'-';
      console.log('[mca] charfetch: sid='+idStart(sid)+' acc='+idStart(ja&&ja.accountId)+' n='+((chars&&chars.length)!=null?chars.length:'-')+' first='+first);
    }catch(e){}
  };
  var PINNED_AT=0;
  // The session of the account that was left for one without a session. A late answer for it is not for the new account.
  var LEFT_SESS=null;
  function idStart(s){try{return String(s==null?'-':s).slice(0,4)}catch(e){return '?'}}
  function pinSession(sid){
    try{console.log('[mca] pin -> '+idStart(sid)+(PINNED_SESS?' (was '+idStart(PINNED_SESS)+')':''))}catch(e){}
    PINNED_SESS=sid||null;PINNED_AT=Date.now();LEFT_SESS=null;
  }
  // Whether the characters fetched for a session may be shown. For 30 seconds after a pin only the pinned
  // session counts, so a late answer for another account is ignored. Without a pin the current session counts;
  // if there is none, the characters are accepted, because showing nothing would be worse.
  M.charOk=function(sid,chars){
    var ok,why;
    try{
      if(LEFT_SESS&&sid===LEFT_SESS){
        ok=false;why='left';
      }else if(PINNED_SESS&&Date.now()-PINNED_AT<30000){
        ok=sid===PINNED_SESS;
        why=ok?'pin-match':'pin-mismatch (pin='+idStart(PINNED_SESS)+' age='+Math.round((Date.now()-PINNED_AT)/1000)+'s)';
      }else{
        var a=M.getState().accounts.jagexAccount;
        var st=a?a.gameSessionId:null;
        ok=!st||st===sid;
        why=ok?(st?'state-match':'state-null-allow'):'state-mismatch (state='+idStart(st)+')';
      }
    }catch(e){ok=true;why='err'}
    try{console.log('[mca] charguard: sid='+idStart(sid)+' n='+((chars&&chars.length)!=null?chars.length:'-')+' -> '+(ok?'ACCEPT':'DROP')+' ('+why+')')}catch(e){}
    if(ok){
      // The launcher ignores characters while there is no jagexAccount, so log what it really stored.
      setTimeout(function(){
        try{
          var st2=M.getState();
          var ja=st2.accounts.jagexAccount;
          var ids=st2.accounts.runeScapeAccountIds;
          console.log('[mca] post-dispatch: acc='+idStart(ja&&ja.accountId)+' sid='+idStart(ja&&ja.gameSessionId)+' chars='+((ids&&ids.length)!=null?ids.length:'-'));
        }catch(e2){}
      },0);
    }
    return ok;
  };
  // Colours and sizes of the launcher's own Game client and Character lists, which this one copies. Their
  // hover colour is white at 10%, not at 90%: the launcher's helper subtracts its argument from the opacity.
  var WHITE='#ffffff', BASE_MID='#575757';
  var PRIMARY_LIGHT='#FFCA57';
  var BTN_BORDER='1px solid rgba(255,255,255,0.3)';
  var ITEM_BORDER='1px solid rgba(255,255,255,0.1)';
  var BTN_FONT='"BagueSans", Helvetica, Arial, sans-serif';
  var SIG='';
  // The accounts' names by account id, kept in localStorage: fetching one can fail.
  var NAME_CACHE=null; // see names
  function names(){
    if(!NAME_CACHE){
      try{NAME_CACHE=JSON.parse(window.localStorage.getItem('mca.names')||'{}')||{}}catch(e){NAME_CACHE={}}
    }
    return NAME_CACHE;
  }
  function saveNames(){try{window.localStorage.setItem('mca.names',JSON.stringify(NAME_CACHE))}catch(e){}}
  // REFRESHED: refreshAllAndNames has run; it does so once each time the launcher starts.
  // DEAD: accounts that must sign in again, kept in localStorage. The list shows 'Expired - Relog' with
  // the name. Each has the expiry time of the tokens that failed, so that new tokens end it.
  var REFRESHED=false;
  // A read is under way. REFRESHED is only set when that read returns accounts: right after starting, the
  // launcher may not have loaded them yet, and then the next poll tries again.
  var REFRESHING=false;
  var DEAD=null; // see loadDead
  function loadDead(){
    if(DEAD)return;
    try{DEAD=JSON.parse(window.localStorage.getItem('mca.dead')||'{}')}catch(e){DEAD={}}
  }
  function deadKey(cred){return String((cred&&cred.accessTokenExpiry)||0)}
  function isDead(id,cred){loadDead();return DEAD[id]===deadKey(cred)}
  function markDead(id,cred){
    if(isDead(id,cred))return;
    DEAD[id]=deadKey(cred);
    try{window.localStorage.setItem('mca.dead',JSON.stringify(DEAD))}catch(e){}
    try{SIG='';renderAccountSelect()}catch(e){}
  }
  function subOf(idToken){
    try{
      var p=String(idToken).split('.')[1];
      return JSON.parse(decodeURIComponent(escape(atob(p.replace(/-/g,'+').replace(/_/g,'/'))))).sub;
    }catch(e){return null}
  }
  // An account's credentials in what M.change read.
  function credOf(store,id){return ((store&&store.credentialsList)||[]).filter(function(c){return subOf(c.idToken)===id})[0]||null}
  function read(){return M.change(function(){})}
  function hasSession(){try{return !!M.getState().accounts.jagexAccount.gameSessionId}catch(e){return false}}
  function activeId(){
    try{
      var s=M.getState();
      return s.accounts.jagexAccount&&s.accounts.jagexAccount.accountId||null;
    }catch(e){return null}
  }
  function fullName(n){return n.displayName+'#'+(n.suffix||'')}
  // An account's display name, or a part of its id when that is not known.
  function nameOf(accountId){
    var n=names()[accountId];
    return n&&n.displayName?fullName(n):'Account '+idStart(accountId);
  }
  function setName(id,n){
    var old=names()[id];
    if(old&&fullName(old)===fullName(n))return;
    NAME_CACHE[id]={displayName:n.displayName,suffix:n.suffix||''};
    saveNames();
    SIG='';
    try{renderAccountSelect()}catch(e){}
  }
  // The account was removed or logged out; also see mca9a-prune.js.
  M.forget=function(id){
    loadDead();
    delete names()[id];
    delete DEAD[id];
    saveNames();
    try{window.localStorage.setItem('mca.dead',JSON.stringify(DEAD))}catch(e){}
    SIG='';
  };
  // The launcher received a name; see the rule mca-name. Returns whether it is the active account's: after quick
  // switches a name can arrive late, and the launcher does not check that.
  M.gotName=function(id,n){
    if(id&&n&&n.displayName)setName(id,n);
    return activeId()===id;
  };
  // Until a new name arrives, or when that fails, the launcher shows the previous account's name in its own menu.
  function correctLauncherName(){
    try{
      var ja=M.getState().accounts.jagexAccount;
      var right=ja&&names()[ja.accountId];
      if(!right||(ja.accountName&&fullName(ja.accountName)===fullName(right)))return;
      M.dispatch({type:'accounts/receivedJagexAccountNameUpdate',payload:{displayName:right.displayName,suffix:right.suffix}});
    }catch(e){}
  }
  // What the list shows for an account.
  function labelOf(id,cred){
    if(!isDead(id,cred))return nameOf(id);
    return names()[id]?nameOf(id)+' (Expired - Relog)':'Expired - Relog';
  }
  // Fetching a name failed: marks the account when only signing in again helps.
  function nameFailed(id,e,cred){
    var msg=String((e&&e.message)||e);
    try{console.log('[mca] name of '+idStart(id)+' FAILED: '+msg)}catch(_){}
    if(cred&&cred.accessTokenExpiry&&cred.accessTokenExpiry*1000<Date.now())return; // refreshing it helps
    // The server blocked a token that has not expired.
    if(/Authorization Required|Unauthorized/i.test(msg))markDead(id,cred);
  }
  // Fetches a name that is not known yet, one request at a time for each account. After a failure it tries again: at
  // once with a new token, and otherwise after 10 seconds, then 20, up to 10 minutes. Never use TYe for this: it can
  // sign the account out and revoke its token.
  var NAMEFETCH={};
  var NAMETRY={};
  function ensureName(id,cred){
    if(!id||NAMEFETCH[id])return;
    if(cred&&cred.accessToken&&M.IYe){
      var t=NAMETRY[id];
      if(t&&t.token===cred.accessToken){
        if(Date.now()<t.next)return;
        t.wait=Math.min(t.wait*2,600000);
      }else t=NAMETRY[id]={token:cred.accessToken,wait:10000};
      t.next=Date.now()+t.wait;
      NAMEFETCH[id]=true;
      M.IYe(id,cred.accessToken,M.Xe.environment).then(function(r){
        if(r&&r.displayName){
          setName(id,r);
        }
      }).catch(function(e){nameFailed(id,e,cred)}).then(function(){NAMEFETCH[id]=false;});
    }
  }
  // Refreshes an account's tokens and saves them at once: a refresh token works once, and when it is used twice, Jagex's
  // server blocks the new tokens too. So one at a time for each account; the next one reads the new token. Gives the
  // credentials, or null when the account was removed, and the error when refreshing failed.
  var BUSY={};
  function refresh(id,cfg){
    var run=function(){
      return read().then(function(store){
        var cur=credOf(store,id);
        if(!cur)return {cred:null};
        return M.qB(cur,cfg).then(function(fresh){
          // The same one when it has not expired.
          if(!fresh||fresh===cur)return {cred:cur};
          // The player can switch or remove accounts while the server answers. So change only this account, if it is still
          // there with the token that was just used.
          var found=false;
          return M.change(function(now){
            if(!now||!now.credentialsList)return;
            now.credentialsList=now.credentialsList.map(function(c){
              if(subOf(c.idToken)!==id||c.refreshToken!==cur.refreshToken)return c;
              found=true;
              return fresh;
            });
            return found?now:null;
          }).then(function(){
            try{console.log('[mca] refreshed '+idStart(id)+' rotated='+(fresh.refreshToken!==cur.refreshToken)+' saved='+found)}catch(e){}
            return {cred:fresh};
          });
        }).catch(function(err){
          var msg=String((err&&err.message)||err);
          try{console.log('[mca] refresh '+idStart(id)+' FAILED: '+msg)}catch(e){}
          // These mean that the token no longer works. Anything else, such as a network error, is temporary.
          if(/Token response was (400|403|409)|not authorized|invalid_grant/i.test(msg))markDead(id,cur);
          return {cred:cur,error:err};
        });
      });
    };
    return BUSY[id]=(BUSY[id]||Promise.resolve()).catch(function(){}).then(run);
  }
  // Refreshes the tokens and names of the other accounts when the launcher starts. The launcher itself stops at the
  // first account that works (rule mca-bye), so the others would expire and have no name.
  //
  // - Do not dispatch HI here: it would switch the active account, and carry its game session over.
  // - Do not call TYe; see ensureName.
  function refreshAllAndNames(){
    if(REFRESHED||REFRESHING)return;
    var cfg=null;
    try{cfg=M.getState().auth.openIdConfig}catch(e){}
    // The launcher is not ready yet; a later poll tries again.
    if(!cfg||!M.qB||!M.IYe||!M.LUe||!M.cz)return;
    // It is still signing in, and can be refreshing any of the accounts.
    if(!activeId())return;
    REFRESHING=true;
    read().then(function(store){
      REFRESHING=false;
      // The accounts are not loaded yet; the next poll tries again.
      if(!store||!store.credentialsList||!store.credentialsList.length)return;
      REFRESHED=true;
      // One account at a time.
      var chain=Promise.resolve();
      store.credentialsList.forEach(function(cr){
        chain=chain.then(function(){
          var id=subOf(cr.idToken);
          if(!id)return;
          // The launcher refreshes the active account itself, and would use the same token.
          if(id===activeId()){try{console.log('[mca] skip active '+idStart(id)+' (stock refreshes it)')}catch(e0b){}return;}
          return refresh(id,cfg).then(function(r){
            var use=r.cred;
            if(!use)return;
            return M.IYe(id,use.accessToken,M.Xe.environment).then(function(n){
              if(n&&n.displayName)setName(id,n);
            }).catch(function(e){nameFailed(id,e,use)});
          });
        }).catch(function(e){try{console.log('[mca] refresh stopped: '+((e&&e.message)||e))}catch(_){}});
      });
      return chain.then(restoreSession);
    }).catch(function(){REFRESHING=false;});
  }/*mca-refresh*/
  // A switch that failed leaves no game session, and then the launcher cannot fetch characters. If the active account's
  // remembered session still works, put it back.
  function restoreSession(){
    var id=activeId(),before=SWITCH;
    try{console.log('[mca] recovery check: session = '+(hasSession()?'yes':'no'))}catch(e5z){}
    if(!id||hasSession())return;
    var known=null;
    try{%%SESS%%known=window.__mcaSess.get(id)}catch(e5){}
    try{console.log('[mca] recovery: cached session for '+idStart(id)+': '+((known&&known.sessionId)?'yes':'no'))}catch(e5a){}
    if(!known||!known.sessionId||!M.FYe)return;
    var sid=known.sessionId;
    // The player can switch, or sign in, during each of these steps.
    var still=function(){return SWITCH===before&&activeId()===id&&!hasSession()};
    return M.FYe(sid,M.Xe.environment).then(function(){
      try{console.log('[mca] recovery: cached session VALID -> restoring')}catch(e5b){}
      return M.change(function(now){
        if(!still()||!credOf(now,id))return;
        now.gameSessionId=sid;
        return now;
      });
    }).then(function(){
      if(!still())return;
      pinSession(sid);
      if(M.iI)M.dispatch(M.iI({sessionId:sid}));
      if(M.uG)M.dispatch(M.uG(sid));
      SIG='';
      renderAccountSelect();
    }).catch(function(e7){try{console.log('[mca] recovery: cached session DEAD ('+((e7&&e7.message)||e7)+')')}catch(_){}});
  }
  // The account list, styled like the launcher's own lists. Hover and active styles need a style sheet. The
  // selected account is not marked in the list, because the launcher does not do that either.
  function ensureStyles(){
    if(typeof document==='undefined'||!document.getElementById||!document.head)return;
    if(document.getElementById('mca-account-style'))return;
    var st=document.createElement('style');
    st.id='mca-account-style';
    st.textContent=
      '#mca-account-select-input:hover{background-color:rgba(255,255,255,0.1)!important}'
      +'#mca-account-select-input:active{background-color:rgba(255,255,255,0.05)!important}'
      +'#mca-account-select ul{scrollbar-color:#575757 #272727;scrollbar-width:auto}'
      +'#mca-account-select ul::-webkit-scrollbar{width:16px}'
      +'#mca-account-select ul::-webkit-scrollbar-track{background-color:#272727}'
      +'#mca-account-select ul::-webkit-scrollbar-thumb{background-clip:padding-box;background-color:#575757;border:0.25rem solid transparent;border-radius:10px;min-height:40px}'
      +'#mca-account-select ul::-webkit-scrollbar-thumb:hover{background-color:#8D8987}'
      +'#mca-account-select ul li:hover{background-color:#8D8987}'
      +'#mca-account-select ul li:focus,#mca-account-select ul li:focus-visible{outline-offset:-1px}'
      +'#mca-account-select .mca-remove:hover{text-decoration:underline}'
      +'#mca-account-select .mca-remove:active{filter:opacity(70%);text-decoration:underline}';
    document.head.appendChild(st);
  }
  // Kept outside renderAccountSelect, which runs often: a listener added there would be added again each time.
  var mcaOpen=false;
  function syncMcaOpen(menu,sel){
    if(menu){
      // The launcher also makes its menus as wide as the button without its border.
      if(mcaOpen&&sel)menu.style.width=sel.clientWidth+'px';
      menu.style.display=mcaOpen?'flex':'none';
    }
    if(sel){
      sel.setAttribute('aria-expanded',mcaOpen?'true':'false');
      var p=sel.querySelector('.mca-caret path');
      if(p)p.setAttribute('d',mcaOpen?'M13 10L8 5L3 10':'M3 6L8 11L13 6');
    }
  }
  if(typeof document!=='undefined'&&document.addEventListener){
    document.addEventListener('pointerdown',function(e){
      if(!mcaOpen)return;
      var c=document.getElementById('mca-account-select');
      if(c&&!c.contains(e.target)){
        mcaOpen=false;
        syncMcaOpen(c.querySelector('ul'),document.getElementById('mca-account-select-input'));
      }
    });
  }
  function ensureContainer(){
    var gc=document.querySelector('[data-testid="clients-select"]');
    if(!gc)return null;
    // Go up from the Game client button to the element that also holds its label, to insert the account list
    // above both.
    var w=gc.parentElement;
    if(!w||w===document.body)w=gc;
    var c=document.getElementById('mca-account-select');
    if(!c){
      c=document.createElement('div');
      c.id='mca-account-select';
      c.style.cssText='align-items:flex-start;display:flex;flex-direction:column;position:relative;width:100%';
      SIG=''; // it is empty, so draw the list
    }
    // The launcher puts its new Play button between the two when a game starts. Move the list back; a second one would
    // push the page apart.
    if(c.parentElement!==w.parentElement||c.nextElementSibling!==w)w.parentElement.insertBefore(c,w);
    return c;
  }
  function renderAccountSelect(){
    ensureStyles();
    var c=ensureContainer();
    if(!c)return;
    // Not from the file: this runs every second. Every change of the file updates M.saved.
    (M.saved?Promise.resolve(M.saved):read()).then(function(store){
      if(!store||!store.credentialsList||!store.credentialsList.length){c.style.display='none';SIG='';return;}
      c.style.display='';
      var active=activeId();
      var ids=store.credentialsList.map(function(cr){return subOf(cr.idToken)||'unknown'});
      // The labels are part of the signature because a name can arrive after the list was drawn.
      var labels=store.credentialsList.map(function(cr){return nameOf(subOf(cr.idToken)||'unknown')});
      var dead=store.credentialsList.map(function(cr,i){return isDead(ids[i],cr)?1:0});
      var sig=active+'|'+ids.join(',')+'|'+labels.join(',')+'|'+dead.join('');
      store.credentialsList.forEach(function(cr){
        var id2=subOf(cr.idToken)||'unknown';
        if(!names()[id2]&&!isDead(id2,cr))ensureName(id2,cr);
      });
      correctLauncherName();
      if(sig===SIG)return; // drawing it again would close an open menu
      SIG=sig;
      c.innerHTML='';
      var lbl=document.createElement('span');
      lbl.textContent='Jagex account';
      lbl.style.cssText='color:'+WHITE+';font-size:0.875rem;letter-spacing:0.05em;line-height:1.25rem;margin-bottom:0.5rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
      c.appendChild(lbl);
      var sel=document.createElement('button');
      sel.id='mca-account-select-input';
      sel.type='button';
      sel.setAttribute('aria-haspopup','menu');
      sel.setAttribute('aria-expanded','false');
      sel.setAttribute('data-testid','mca-account-select');
      sel.style.cssText='min-width:auto;justify-content:flex-start;padding:1rem 1.5rem 1rem 0.75rem;align-items:center;position:relative;background-color:transparent;border:'+BTN_BORDER+';border-radius:0.5rem;cursor:pointer;display:inline-flex;font-family:'+BTN_FONT+';font-size:1.125rem;font-weight:500;gap:0.75rem;color:'+WHITE+';width:100%;height:3.5rem;transition:150ms background;text-decoration:none';
      var txt=document.createElement('span');
      txt.setAttribute('data-role','label');
      txt.textContent=nameOf(active);
      txt.style.cssText='overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
      sel.appendChild(txt);
      var arrow=document.createElement('span');
      arrow.innerHTML='<svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M3 6L8 11L13 6" stroke="white" stroke-width="2" stroke-miterlimit="10" stroke-linecap="round" stroke-linejoin="round"/></svg>';
      arrow.className='mca-caret';
      arrow.style.cssText='margin-left:auto;display:flex;align-items:center';
      sel.appendChild(arrow);
      // The menu opens below its parent. This extra element holds only the button, so that the menu does not end up
      // below 'Remove account'.
      var wrap=document.createElement('div');
      wrap.style.cssText='display:flex;flex-direction:column;position:relative;width:100%';
      wrap.appendChild(sel);
      var menu=document.createElement('ul');
      menu.setAttribute('role','menu');
      menu.style.cssText='background:'+BASE_MID+';border:1px solid '+BASE_MID+';border-radius:0.5rem;display:none;flex-direction:column;justify-content:stretch;left:0;list-style:none;margin:0.25rem 0 0;max-height:min(320px,calc(100vh - 160px));overflow-y:auto;overscroll-behavior:contain;padding:0;position:absolute;top:100%;width:100%;z-index:1200';
      wrap.appendChild(menu);
      c.appendChild(wrap);
      function setOpen(v){
        mcaOpen=v;
        syncMcaOpen(menu,sel);
      }
      sel.addEventListener('click',function(){setOpen(!mcaOpen)});
      store.credentialsList.forEach(function(cr){
        var id=subOf(cr.idToken)||'unknown';
        var li=document.createElement('li');
        li.setAttribute('role','menuitem');
        li.setAttribute('tabIndex','0');
        li.setAttribute('data-testid','mca-account-select-option-'+id);
        li.style.cssText='align-items:center;align-self:stretch;color:'+WHITE+';cursor:pointer;display:flex;gap:0.5rem;height:3rem;padding:0.75rem;border-bottom:'+ITEM_BORDER;
        var span=document.createElement('span');
        span.style.cssText='overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
        span.textContent=labelOf(id,cr);
        if(id===active)txt.textContent=span.textContent;
        li.appendChild(span);
        li.addEventListener('click',function(){
          setOpen(false);
          // Without a session its characters are missing, for example after a sign-in that was cancelled.
          if(id===activeId()&&!isDead(id,cr)&&hasSession())return;
          // Open the popup right here, inside the click: the browser refuses it after waiting for a request. doSwitch
          // uses it to sign in, or closes it if that is not needed.
          var w=null;
          try{
            w=window.open('about:blank','mca-account-switch','width=480,height=640');
            if(w)w.document.write('<div style="font:14px system-ui,sans-serif;padding:2rem;color:#8D8987">Switching account...</div>');
          }catch(e){}
          doSwitch(id,w);
        });
        li.addEventListener('keyup',function(e){
          if(e.key==='Enter'||e.key===' '){e.preventDefault();li.click();}
        });
        menu.appendChild(li);
      });
      sel.setAttribute('data-selected',active);
      var rm=document.createElement('button');
      rm.type='button';
      rm.textContent='Remove account';
      rm.className='mca-remove';
      rm.style.cssText='align-items:flex-start;background-color:transparent;border:none;border-radius:0.25rem;cursor:pointer;display:inline-flex;font-family:'+BTN_FONT+';font-size:1em;font-weight:500;gap:0.5rem;padding:0;color:'+PRIMARY_LIGHT+';margin-top:0.75rem';
      rm.onclick=function(){
        var id=sel.getAttribute('data-selected');
        if(ids.indexOf(id)>=0)doRemove(id);
      };
      c.appendChild(rm);
    }).catch(function(){});
  }
  // Counts the switches. Everything that a switch does after waiting first checks that there was no newer one.
  var SWITCH=0;
  var POPUP=null;       // the window of the last switch
  var STOP_SIGN_IN=null; // see proceedViaPopup
  function newSwitch(popupWin){
    if(STOP_SIGN_IN)STOP_SIGN_IN();
    // Usually the new switch uses the same window.
    if(POPUP&&POPUP!==popupWin)try{POPUP.close()}catch(e){}
    POPUP=popupWin||null;
    return ++SWITCH;
  }
  // `leaving`: the active account was just removed, so it must not stay active.
  function doSwitch(accountId,popupWin,leaving){
    // Switches without reloading the page, because a reload leaves an empty window: move the account to the
    // front of the credentials file, make it active, and set its game session so that its characters load. If
    // there is no working session, proceedViaPopup gets one.
    var mine=newSwitch(popupWin);
    var isLast=function(){return mine===SWITCH};
    // Every path that does not need the popup must close it.
    var closePopup=function(){if(popupWin){try{popupWin.close()}catch(e){}}};
    var failed=function(err){
      if(!isLast())return;
      closePopup();
      alert('Failed to switch: '+((err&&err.message)||err));
    };
    // Puts the account first, with this session. Gives its credentials, or null when there was a newer switch.
    var save=function(cred,sessionId){
      var used=null;
      return M.change(function(now){
        if(!isLast())return;
        used=credOf(now,accountId)||cred;
        var others=((now&&now.credentialsList)||[]).filter(function(c){return subOf(c.idToken)!==accountId});
        return {credentialsList:[used].concat(others),gameSessionId:sessionId};
      }).then(function(){return isLast()?used:null});
    };
    var cached=null;
    try{%%SESS%%cached=window.__mcaSess.get(accountId)}catch(e){}
    var proceed=function(cred,sessionId){
      closePopup();
      // Before any fetch; see PINNED_SESS.
      pinSession(sessionId);
      return save(cred,sessionId).then(function(used){
        if(!used)return;
        // Makes the account active and fetches its name.
        M.dispatch(M.HI(used,accountId));
        correctLauncherName();
        try{console.log('[mca] proceed: HI done, dispatching iI+uG sid='+idStart(sessionId))}catch(eDG){}
        // A fetch for the previous account can still be busy, and the launcher would use its answer for this one.
        M.charCacheClear();
        // Sets the game session, which makes the launcher load the characters. dispatch does not return a promise
        // here.
        if(M.iI)M.dispatch(M.iI({sessionId:sessionId}));
        if(!M.uG)return;
        // In case it does not.
        M.dispatch(M.uG(sessionId));
        // Fetch again when the launcher has settled, in case the first answers were lost during the switch. Not after
        // another switch: that fetch would be for the wrong account.
        [2500,6000].forEach(function(ms){
          setTimeout(function(){
            if(!isLast()||PINNED_SESS!==sessionId)return;
            try{console.log('[mca] retry uG @'+ms/1000+'s sid='+idStart(sessionId));M.dispatch(M.uG(sessionId))}catch(e9d){}
          },ms);
        });
      });
    };
    // There is no working session. Clear the one in the file first: it belongs to the previous account. Then make the account
    // active and sign in through the popup.
    var startPopup=function(cred){
      return save(cred,null).then(function(used){
        if(!used)return;
        // HI keeps the session and the characters of the previous account, and Play would start those.
        var left=hasSession()?M.getState().accounts.jagexAccount.gameSessionId:null;
        pinSession(null);
        LEFT_SESS=left;
        if(M.iI)M.dispatch(M.iI({sessionId:null}));
        // Before the popup: when signing in finishes, the launcher uses the active account.
        M.dispatch(M.HI(used,accountId));
        M.dispatch({type:'accounts/receivedCharacters',payload:{characters:[]}});
        M.charCacheClear();
        correctLauncherName();
        proceedViaPopup(accountId,popupWin,isLast);
      });
    };
    // The same order as the launcher's Play button: refresh the tokens, check the session, and open the popup if there is
    // none that works. The session can work even when the tokens do not, so a failed refresh must not stop the switch.
    var cfg=null;
    try{cfg=M.getState().auth.openIdConfig}catch(e2){}
    return read().then(function(store){
      var old=credOf(store,accountId);
      // The list says that this account must sign in again. So do that, also when its game session still works, unless
      // refreshing its tokens helps after all.
      var relog=isDead(accountId,old);
      return (M.qB&&cfg?refresh(accountId,cfg):Promise.resolve({cred:old})).then(function(r){
        if(!isLast())return;
        // Removed meanwhile.
        if(!r.cred){closePopup();return;}
        try{console.log('[mca] switch to '+idStart(accountId)+': cachedSession='+((cached&&cached.sessionId)?'yes':'no')+' dead='+isDead(accountId,r.cred))}catch(e8){}
        if(!cached||!cached.sessionId||!M.FYe||(relog&&isDead(accountId,r.cred)))return startPopup(r.cred);
        return M.FYe(cached.sessionId,M.Xe.environment).then(function(){return 'VALID'},function(e9){
          var msg=String((e9&&e9.message)||e9);
          try{console.log('[mca] switch: cached session: '+msg)}catch(_){}
          return /^Game session id was invalid/.test(msg)?'DEAD':'UNKNOWN';
        }).then(function(state){
          if(!isLast())return;
          if(state==='VALID'||(state==='UNKNOWN'&&leaving))return proceed(r.cred,cached.sessionId);
          if(state==='DEAD')return startPopup(r.cred);
          // Offline, or Jagex's server has a problem. Signing in would not work either, and is not needed.
          closePopup();
          alert('Jagex could not be reached, so the account was not switched. Try again in a moment.');
        });
      });
    }).catch(failed);
  }
  // Gets a game session through the popup, in two steps, like the launcher's own login:
  // 1. Sign in on Jagex's site. This gives new tokens and a cookie for the account.
  // 2. Send the same popup to the page that creates the game session. It needs that cookie, and the new token:
  //    with an old token it fails, and then the launcher revokes the account's token.
  function proceedViaPopup(accountId,popupWin,isLast){
    // The names from the bridge can be missing in a new launcher build. AM and LT are not checked: they are
    // normally empty.
    if(!(M.QGe&&M.sI&&M.I6e&&M.ES&&M.xS&&M._B&&M.QBfn&&M.vB&&M.Ch)){
      if(popupWin)try{popupWin.close()}catch(e){}
      try{alert('Account switched, but the character-refresh flow could not start (launcher bundle handles missing). Press Play to load the characters.');}catch(e2){}
      try{SIG='';renderAccountSelect();}catch(e){}
      return;
    }
    try{
      var state=M.ES(),verifier=M.xS();
      // The launcher checks the answer of step 1 against this.
      M.dispatch(M.sI({id:state,verifier:verifier}));
      var cfg=null;
      try{cfg=M.getState().auth.openIdConfig}catch(e2){}
      if(!cfg){
        if(popupWin)try{popupWin.close()}catch(e3){}
        if(M.WC)M.dispatch(M.WC());
        try{alert('Account switched, but the OpenID config is missing - cannot refresh characters. Press Play instead.');}catch(e4){}
        try{SIG='';renderAccountSelect();}catch(e3){}
        return;
      }
      // Do not add id_token_hint here: with an old token the site returns no code. prompt=consent needs no input if the
      // cookie is still valid.
      var url=M.QBfn({authMethod:M.AM||'',loginType:M.LT||'',environment:M.Xe.environment,flow:'launcher',pkceState:state,pkceCodeVerifier:verifier,openIdConfig:cfg,prompt:'consent'});
      // Only opens one if the caller did not.
      var win=popupWin;
      if(!win){
        try{win=window.open(url,'','width=480,height=640');}catch(e5){}
      }
      if(!win){
        if(M.WC)M.dispatch(M.WC());
        try{alert('Account switched, but the browser blocked the auth popup. Press Play to load the characters, or allow popups and switch again.');}catch(e6){}
        try{SIG='';renderAccountSelect();}catch(e3){}
        return;
      }
      // replace, so that Back does not lead to the empty page.
      win.location.replace(url);
      if(M.C6e)M.dispatch(M.C6e());
      try{win.focus()}catch(e2){}
      POPUP=win;
      var stage2=false;
      var forcedLogin=false;
      var t0=Date.now();
      var stop=function(){
        clearInterval(timer);
        STOP_SIGN_IN=null;
        if(M.WC)M.dispatch(M.WC());
      };
      // For a newer switch: this one would take the other account for a wrong one, and ask to sign in again.
      STOP_SIGN_IN=stop;
      var timer=setInterval(function(){
        try{
          if(!isLast()){stop();return;}
          var st=M.getState();
          var status=M.vB(st);
          var ja=st.accounts.jagexAccount;
          // Step 2, when step 1 is done for the right account.
          if(!stage2&&status===M.Ch.FETCH_GAME_SESSION_ID&&ja&&ja.accountId===accountId&&ja.credentials&&ja.credentials.idToken){
            stage2=true;
            var n2=M.ES(),v2=M.xS(),nn2=M._B();
            win.location.href=M.QGe(ja.credentials.idToken,n2,nn2,M.Xe.environment);
            // The launcher checks the answer of step 2 against this.
            M.dispatch(M.I6e({id:n2,verifier:v2,nonce:nn2}));
            return;
          }
          // Step 1 signed in as another account, because the cookie belongs to whoever signed in last. Ask for the
          // login once; after a second wrong account the time limit ends it.
          if(!stage2&&!forcedLogin&&status===M.Ch.FETCH_GAME_SESSION_ID&&ja&&ja.credentials&&ja.credentials.idToken&&ja.accountId&&ja.accountId!==accountId){
            forcedLogin=true;
            try{
              var st3=M.ES(),vt3=M.xS();
              if(M.sI)M.dispatch(M.sI({id:st3,verifier:vt3}));
              win.location.href=M.QBfn({authMethod:M.AM||'',loginType:M.LT||'',environment:M.Xe.environment,flow:'launcher',pkceState:st3,pkceCodeVerifier:vt3,openIdConfig:cfg,prompt:'login'});
              t0=Date.now();
              try{win.focus()}catch(e9){}
            }catch(e8){}
            return;
          }
          // Close the popup when the launcher is no longer busy signing in, as its own login does.
          var inFlight=(status===M.Ch.STARTING||status===M.Ch.POPUP_OPEN
            ||status===M.Ch.FETCH_GAME_SESSION_ID||status===M.Ch.WAITING_FOR_GAME_SESSION_ID);
          if(!inFlight){
            stop();
            try{win.close()}catch(e3){}
            // Fetch the characters without the cache: the launcher's saved list belongs to the previous session.
            try{var ja2=M.getState().accounts.jagexAccount;if(ja2&&ja2.gameSessionId&&M.uG){pinSession(ja2.gameSessionId);M.dispatch(M.uG(ja2.gameSessionId));}}catch(e7){}
            try{SIG='';renderAccountSelect();}catch(e3){}
            return;
          }
          // Closed by the user, or more than three minutes: stop. The account stays active and can be tried again.
          if(win.closed||Date.now()-t0>180000){
            stop();
            try{win.close()}catch(e5){}
            try{SIG='';renderAccountSelect();}catch(e3){}
          }
        }catch(e3){
          stop();
          try{win.close()}catch(e5){}
          try{SIG='';renderAccountSelect();}catch(e4){}
        }
      },500);
    }catch(e){
      if(popupWin)try{popupWin.close()}catch(e2){}
      try{alert('Account switch failed: '+e.message);}catch(e3){}
      try{SIG='';renderAccountSelect();}catch(e2){}
    }
  }
  function doRemove(accountId){
    // Removes the account from the credentials file. It is not logged out, because that ends with the login screen. Only when
    // there is no other account: the launcher would otherwise still be signed in, and save the account again.
    var wasActive=activeId()===accountId,only=false,next=null;
    newSwitch(null);
    M.change(function(now){
      if(!now||!now.credentialsList)return;
      var rest=now.credentialsList.filter(function(c){return subOf(c.idToken)!==accountId});
      if(wasActive&&!rest.length){only=true;return;}
      next=rest[0];
      // The session in the file is the active account's.
      return {credentialsList:rest,gameSessionId:wasActive?null:now.gameSessionId};
    }).then(function(){
      // Not inside M.change: logging out uses that too.
      if(only)return M.dispatch(M.fJe(M.getState().accounts.jagexAccount));
    }).then(function(){
      try{%%SESS%%window.__mcaSess.del(accountId);}catch(e){}
      M.forget(accountId);
      // Switch as if the user did it, so that the next account's characters load too.
      if(wasActive&&next)doSwitch(subOf(next.idToken),null,true);
      renderAccountSelect();
    }).catch(function(err){
      alert('Failed to remove account: '+err.message);
    });
  }
  function doAddAccount(){
    // Opens the launcher's own login for a new account; the current one stays signed in.
    newSwitch(null);
    M.dispatch(M.Hb({isInitialAuth:false})).catch(function(){alert('Failed to open the login popup')});
  }
  window.__mcaPicker=function(){doAddAccount();};
  // Logs what the Character list should show and what it shows, whenever that changes. For finding out why the
  // wrong characters are visible.
  var UI_LAST='';
  function uiTrace(){
    if(typeof document==='undefined')return;
    try{
      var st=M.getState();
      var ja=st.accounts.jagexAccount;
      var ids=st.accounts.runeScapeAccountIds||[];
      var rec=st.accounts.runeScapeAccountIdToAccount||{};
      var n=ids.length;
      var idstr='';
      for(var q=0;q<ids.length&&q<8;q++){idstr+=(q?',':'')+idStart(ids[q]);}
      var missing=0;
      for(q=0;q<ids.length;q++){if(rec[ids[q]]==null)missing++;}
      // As the launcher chooses for Old School: the last character played, else the first one.
      var want=null;
      try{
        var gp=st.settings&&st.settings.gamePreferences&&st.settings.gamePreferences.lastGameAccountByGameId;
        want=gp?gp['osrs']:null;
        if(want==null||ids.indexOf(want)<0)want=ids.length?ids[0]:null;
      }catch(e2){}
      var sel=document.querySelector('[data-testid="game-account-select-button"]');
      var val=sel?String(sel.getAttribute('data-selected')!=null?sel.getAttribute('data-selected'):sel.textContent||''):'-';
      // Not the character's name: players share their log.
      var name=want!=null&&rec[want]&&rec[want].displayName;
      var right=!sel?'-':val===want||(name&&val.indexOf(name)>=0)?'right':'other';
      var sig=(ja?ja.accountId:'-')+'|'+idstr+'|'+missing+'|'+(want||'-')+'|'+val;
      if(sig!==UI_LAST){
        UI_LAST=sig;
        try{console.log('[mca] ui: acc='+idStart(ja&&ja.accountId)+' sid='+idStart(ja&&ja.gameSessionId)+' n='+n+' ids=['+idstr+'] recMiss='+missing+' want='+idStart(want)+' selbox='+right)}catch(e){}
      }
      // Log when the launcher redraws its Character list.
      if(sel&&!sel.__mcaObs&&typeof MutationObserver==='function'){
        sel.__mcaObs=true;
        try{
          new MutationObserver(function(muts){
            try{console.log('[mca] ui: selectbox DOM mutated x'+muts.length)}catch(e){}
          }).observe(sel,{childList:true,subtree:true,characterData:true});
        }catch(e){}
      }
    }catch(e){}
  }
  function poll(){
    try{
      if(typeof document!=='undefined'&&document.querySelector&&document.querySelector('[data-testid="clients-select"]')){loadDead();renderAccountSelect();}
      // Here and not in renderAccountSelect, which runs much more often.
      refreshAllAndNames();
      uiTrace();
    }catch(e){}
  }
  if(typeof setInterval==='function'){
    setInterval(poll,1000);
    // Draw the list again after going to another page of the launcher.
    var lastHref=(typeof location!=='undefined'&&location.href)||'';
    setInterval(function(){
      try{
        var h=(typeof location!=='undefined'&&location.href)||'';
        if(h!==lastHref){lastHref=h;SIG='';}
      }catch(e){}
      poll();
    },2000);
  }
})();
