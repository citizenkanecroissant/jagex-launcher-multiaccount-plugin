window.__mca={dispatch:{{dispatch}},getState:{{getState}},HI:{{receiveCredentials}},cz:{{loadCredentials}},LUe:{{saveCredentials}},fJe:{{logout}},Xe:{{env}},FYe:{{checkSession}},Hb:{{startSignIn}},uG:{{updateCharacters}},TYe:{{updateAccountName}},qB:{{refreshTokens}},iI:{{receivedSession}},IYe:{{fetchAccountName}},QGe:{{sessionUrl}},sI:{{signInStarted}},I6e:{{waitForSession}},C6e:{{popupOpened}},WC:{{popupClosed}},ES:{{randomState}},xS:{{randomVerifier}},_B:{{randomNonce}},QBfn:{{signInUrl}},AM:{{authMethod}},LT:{{loginType}},vB:{{signInStatus}},Ch:{{signInStates}},charCache:{{characterCache}}};
// Every change of the credentials file goes through here, one after the other. The launcher first saves a new key and
// then the file: a read in between has the wrong key, and the launcher then deletes all accounts.
// f gets what is in the file, or null, and returns what to save, or nothing. It must not call change itself.
(M=>{
  let last=Promise.resolve();
  M.change=f=>last=last.catch(()=>{}).then(async()=>{
    const old=await M.cz(M.Xe.environment),now=await f(old);
    if(now){M.saved=null;await M.LUe(M.Xe.environment,now)}
    return M.saved=now||old;
  });
})(window.__mca)/*mca-bridge*/;