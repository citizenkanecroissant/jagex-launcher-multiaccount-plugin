$1$3=await(async()=>{%%SESS%%
// The file has one session, of the account that was active. The launcher would give it to the first account that works.
const get=k=>(window.__mcaSess.get(k)||{}).sessionId,tc=x=>{try{return JSON.parse(atob(x.idToken.split(".")[1].replace(/-/g,"+").replace(/_/g,"/"))).sub}catch(i){return null}};
const file=$4.gameSessionId,others=$4.credentialsList.some(x=>tc(x)!==$2&&get(tc(x))===file);
for(const sid of new Set([get($2),others?null:file]))if(sid)try{await $5(sid,$6);return sid}catch(x){if(!/^Game session id was invalid/.test(x&&x.message))throw x}
return null})()/*mca-startsession*/;await