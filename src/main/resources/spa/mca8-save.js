$1=($2,$3,$4)=>{const $5=$6($2.getState());if(!$5)return;const cr=$3??$5.credentials;if(!cr)return;(async()=>{
const tc=x=>{try{return JSON.parse(atob(x.idToken.split(".")[1].replace(/-/g,"+").replace(/_/g,"/"))).sub}catch(i){return String(x.refreshToken)}};
const ck=tc(cr);%%SESS%%if($4)window.__mcaSess.set(ck,{sessionId:$4,savedAt:Date.now()});
await window.__mca.change(s=>{
// The active account is first: the launcher starts with that one, and the session in the file is its session.
const list=(s&&s.credentialsList)||[],old=list.find(x=>tc(x)===ck);let sid=$4;
if(!sid&&s&&(!list.length||tc(list[0])===ck)){sid=s.gameSessionId;if(list.some(x=>tc(x)!==ck&&(window.__mcaSess.get(tc(x))||{}).sessionId===sid))sid=null}
return{credentialsList:[$3?cr:old||cr,...list.filter(x=>tc(x)!==ck)],gameSessionId:sid??null}})})()/*mca8*/}