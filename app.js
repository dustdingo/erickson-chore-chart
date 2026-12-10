var PA=!!window.PARENT_APP;
(function(){
"use strict";
var DAYS=["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
var MONTHS=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
var SLOTS=[["after_school","🎒 After School"],["before_bed","🌙 Before Bed"]];
var TIMES=[["morning","🪂 Drop-In Quests (Morning)"],["afternoon","☀️ Mid-Game Quests (Afternoon)"],["evening","🌙 Final Circle Quests (Evening)"]];
var CHORE_EMOJI=["🛏️","🦷","👕","🍽️","🧺","🧹","🗑️","🐕","🐈","📚","🎒","🧸","🚿","🪴","🧽","🍳","🚗","📦","✏️","🌟"];
var AVATARS=["🦊","👽","🐶","🦙","🐺","🤖","🐉","🦖","🐯","🦄"];

var AV_IMG={k1:"img/zelda.jpg",k2:"img/lily.jpg",k3:"img/titus.jpg"};
function avatarEl(k,cls){if(AV_IMG[k.id])return h("img",{cls:cls||"avimg",src:AV_IMG[k.id],alt:k.name});return h("span",{cls:"av",text:k.avatar||"🛡️"})}
var root=document.getElementById("root");
var db=null, dbReady=false, dbFailed=false;
var S={kids:[],chores:[],comps:{},pin:null,pinLoaded:false,
  mode:PA?"pin":"kid",kid:null,tab:"review",rdate:ymd(new Date()),pinEntry:"",pinErr:"",pinMode:"enter",pinFirst:"",
  form:{title:"",emoji:"⭐",kid:"all",time:"morning",slot:"after_school"},newKid:"",confirm:null,pendingRender:false,celebrated:{},loaded:{kids:false,chores:false,comps:false}};

function ymd(d){var m=d.getMonth()+1,day=d.getDate();return d.getFullYear()+"-"+(m<10?"0":"")+m+"-"+(day<10?"0":"")+day}
function parse(s){var p=s.split("-");return new Date(+p[0],+p[1]-1,+p[2])}
function addDays(s,n){var d=parse(s);d.setDate(d.getDate()+n);return ymd(d)}
function pretty(s){var d=parse(s);return DAYS[d.getDay()]+", "+MONTHS[d.getMonth()]+" "+d.getDate()}
function todayStr(){return ymd(new Date())}
function timeStr(ms){var d=new Date(ms),h=d.getHours(),m=d.getMinutes();var ap=h>=12?"PM":"AM";h=h%12;if(h===0)h=12;return h+":"+(m<10?"0":"")+m+" "+ap}
function uid(){return Date.now().toString(36)+Math.random().toString(36).slice(2,6)}

function h(tag,props,kids){
  var e=document.createElement(tag);
  if(props){for(var k in props){
    if(k==="cls")e.className=props[k];
    else if(k==="text")e.textContent=props[k];
    else if(k.indexOf("on")===0)e[k]=props[k];
    else e.setAttribute(k,props[k]);
  }}
  if(kids){for(var i=0;i<kids.length;i++){var c=kids[i];if(c==null)continue;if(typeof c==="string")e.appendChild(document.createTextNode(c));else e.appendChild(c);}}
  return e;
}
function btn(label,cls,fn){return h("button",{cls:"btn "+(cls||""),text:label,onclick:fn,type:"button"})}

/* ---------- data ---------- */
var CFG=window.CHORE_CONFIG||{};
function getPin(){try{return localStorage.getItem("cc_pin")||""}catch(e){return ""}}
function storePin(p){try{localStorage.setItem("cc_pin",p)}catch(e){}}
function clearPin(){try{localStorage.removeItem("cc_pin")}catch(e){}}
function fireErr(e){try{console.log("db error",e)}catch(x){}}
function choresFor(kidId){return S.chores.filter(function(c){return c.kid==="all"||c.kid===kidId}).sort(function(a,b){return (a.order||0)-(b.order||0)})}
function compKey(date,kid,chore){return date+"_"+kid+"_"+chore}
function getComp(date,kid,chore){return S.comps[compKey(date,kid,chore)]||null}

function api(path,opts){
  opts=opts||{};var hd={"apikey":CFG.key,"Content-Type":"application/json"};
  if(CFG.key&&CFG.key.indexOf("eyJ")===0)hd["Authorization"]="Bearer "+CFG.key;
  return fetch(CFG.url+path,{method:opts.method||"GET",headers:hd,body:opts.body?JSON.stringify(opts.body):undefined}).then(function(r){
    return r.text().then(function(t){var j=null;try{j=t?JSON.parse(t):null}catch(e){}
      if(!r.ok)throw new Error((j&&j.message)||("HTTP "+r.status));return j})});
}
function rpc(name,args){return api("/rest/v1/rpc/"+name,{method:"POST",body:args||{}})}

var lastSig="",pending=0;
function getCode(){try{return localStorage.getItem("cc_code")||""}catch(e){return ""}}
function storeCode(c){try{localStorage.setItem("cc_code",c)}catch(e){}}
function clearCode(){try{localStorage.removeItem("cc_code")}catch(e){}}
S.code=getCode();
function load(){
  if(!S.code){S.locked=true;dbReady=true;render();return Promise.resolve()}
  var since=addDays(todayStr(),-30);
  return rpc("get_board",{p_code:S.code,p_since:since}).then(function(r){
    if(pending>0)return;
    var firstLoad=!S.loaded.kids||S.locked;
    S.locked=false;dbReady=true;S.loaded.kids=S.loaded.chores=S.loaded.comps=S.pinLoaded=true;
    var sig=JSON.stringify(r);
    if(sig===lastSig&&!firstLoad)return;
    lastSig=sig;
    S.kids=r.kids.map(function(k){return{id:k.id,name:k.name,avatar:k.avatar,order:k.ord}});
    S.chores=r.chores.map(function(c){return{id:c.id,title:c.title,emoji:c.emoji,kid:c.kid,time:"",slot:c.slot||"after_school",order:c.ord}});
    var m={};r.comps.forEach(function(c){m[c.id]={id:c.id,date:c.day,kidId:c.kid_id,kidName:c.kid_name,choreId:c.chore_id,title:c.title,emoji:c.emoji,doneAt:c.done_at,status:c.status}});
    S.comps=m;S.pin=r.has_pin?"set":null;
    if(PA&&!S.pinInit){S.pinInit=true;S.pinMode=S.pin?"enter":"create";var sp=getPin();if(S.pin&&sp){return rpc("parent_verify",{p_code:S.code,p_pin:sp}).then(function(ok){if(ok){S.pinOk=sp;S.mode="parent";S.tab="review";S.rdate=todayStr()}else clearPin();softRender()},function(){softRender()})}}
    if(!S.kid||!S.kids.some(function(k){return k.id===S.kid}))S.kid=S.kids.length?S.kids[0].id:null;
    softRender();
  },function(e){
    if(e&&e.message==="locked"){clearCode();S.code="";S.locked=true;S.mode=PA?"pin":"kid";S.pinOk=null;render();return}
    throw e;
  });
}
function write(promise){pending++;return promise.then(function(){pending--;return load()},function(e){pending--;fireErr(e);return load()}).catch(fireErr)}

function startDb(){
  if(!CFG.url||CFG.url.indexOf("__")===0){dbFailed=true;render();return}
  var t=setTimeout(function(){if(!dbReady){dbFailed=true;render()}},15000);
  load().then(function(){clearTimeout(t)},function(e){clearTimeout(t);fireErr(e);dbFailed=true;render()});
  var loadedDay=todayStr();
  function dayCheck(){
    if(todayStr()!==loadedDay&&(S.mode==="kid"||new Date().getHours()>=3)){location.reload();return true}
    return false;
  }
  var lastEve=new Date().getHours()>=19;
  setInterval(function(){if(dayCheck())return;var ev=new Date().getHours()>=19;if(ev!==lastEve){lastEve=ev;if(S.mode==="kid")render()}if(!document.hidden)load().catch(fireErr)},6000);
  document.addEventListener("visibilitychange",function(){if(!document.hidden&&!dayCheck())load().catch(fireErr)});
}

function toggleDone(chore){
  if(!S.kid)return;
  var kid=S.kids.filter(function(k){return k.id===S.kid})[0];if(!kid)return;
  var date=todayStr();var key=compKey(date,kid.id,chore.id);var c=S.comps[key];
  if(c&&c.status==="approved")return;
  if(c&&c.status==="done"){delete S.comps[key]}
  else{S.comps[key]={id:key,date:date,kidId:kid.id,kidName:kid.name,choreId:chore.id,title:chore.title,emoji:chore.emoji,doneAt:Date.now(),status:"done"}}
  render();
  write(rpc("kid_toggle",{p_code:S.code,p_day:date,p_kid:kid.id,p_chore:chore.id}));
}
function setStatus(c,status){
  c.status=status;render();
  write(rpc("parent_set_status",{p_code:S.code,p_pin:S.pinOk,p_id:c.id,p_status:status}));
}
function addChore(){
  var t=S.form.title.replace(/^\s+|\s+$/g,"");if(!t)return;
  var kid=S.form.kid,slot=S.form.slot;S.form.title="";render();
  write(rpc("parent_add_chore",{p_code:S.code,p_pin:S.pinOk,p_title:t,p_kid:kid,p_emoji:"",p_slot:slot}));
}

function attachDrag(handle,row,box){
  function pt(e){var t=e.touches&&e.touches[0]||e.changedTouches&&e.changedTouches[0]||e;return t.clientY}
  function start(e){
    S.dragging=true;row.className+=" dragging";
    if(e.cancelable)e.preventDefault();
    var mv=function(ev){
      if(ev.cancelable)ev.preventDefault();
      var y=pt(ev),rows=[].slice.call(box.children);
      for(var i=0;i<rows.length;i++){
        var r=rows[i];if(r===row)continue;var b=r.getBoundingClientRect();
        if(y>b.top&&y<b.bottom){
          var before=y<b.top+b.height/2;
          if(before)box.insertBefore(row,r);else box.insertBefore(row,r.nextSibling);
          break;
        }
      }
    };
    var end=function(){
      document.removeEventListener("touchmove",mv);document.removeEventListener("touchend",end);document.removeEventListener("touchcancel",end);
      document.removeEventListener("mousemove",mv);document.removeEventListener("mouseup",end);
      row.className=row.className.replace(" dragging","");S.dragging=false;
      saveOrder();
    };
    document.addEventListener("touchmove",mv,{passive:false});document.addEventListener("touchend",end);document.addEventListener("touchcancel",end);
    document.addEventListener("mousemove",mv);document.addEventListener("mouseup",end);
  }
  handle.addEventListener("touchstart",start,{passive:false});
  handle.addEventListener("mousedown",start);
}
function saveOrder(){
  var ids=[];[].slice.call(document.querySelectorAll(".dragbox")).forEach(function(bx){[].slice.call(bx.children).forEach(function(r){ids.push(r.getAttribute("data-id"))})});
  ids.forEach(function(id,i){S.chores.forEach(function(c){if(c.id===id)c.order=i+1})});
  write(rpc("parent_reorder",{p_code:S.code,p_pin:S.pinOk,p_ids:ids}));
}
function slotOrder(){return new Date().getHours()>=19?[SLOTS[1],SLOTS[0]]:SLOTS}
function setSlot(c,slot){c.slot=slot;render();write(rpc("parent_set_slot",{p_code:S.code,p_pin:S.pinOk,p_id:c.id,p_slot:slot}))}
function removeChore(id){S.confirm=null;write(rpc("parent_remove_chore",{p_code:S.code,p_pin:S.pinOk,p_id:id}))}


function gateView(){
  var inp=h("input",{type:"text",placeholder:"FAMILY CODE",maxlength:"12",autocapitalize:"characters",autocomplete:"off",autocorrect:"off",spellcheck:"false",style:"text-transform:uppercase;text-align:center;letter-spacing:5px"});
  inp.value=S.gateVal||"";inp.oninput=function(){S.gateVal=inp.value};
  function go(){
    var v=(S.gateVal||"").replace(/\s/g,"");if(!v)return;
    S.gateErr="Checking…";render();
    rpc("check_code",{p_code:v}).then(function(ok){
      if(ok){S.code=v.toUpperCase();storeCode(S.code);S.gateVal="";S.gateErr="";S.locked=false;S.loaded.kids=false;render();load().catch(function(){dbFailed=true;render()})}
      else{S.gateErr="That code didn't work";render()}
    },function(){S.gateErr="Can't reach the server";render()});
  }
  inp.onkeydown=function(e){if(e.keyCode===13)go()};
  return h("div",{cls:"pinpad"},[h("div",{cls:"brand",text:"🔒 Family Code"}),
    h("div",{text:"Type it once. This device will remember it.",style:"margin:18px 0 14px;font-size:20px;color:#9ff3ff"}),
    inp,h("div",{cls:"err",text:S.gateErr||"",style:"margin-top:8px"}),btn("Unlock","",go)]);
}
function saveCode(){
  var v=(S.newCode||"").replace(/\s/g,"");if(!v)return;
  rpc("parent_set_code",{p_code:S.code,p_pin:S.pinOk,p_new:v}).then(function(){
    S.code=v.toUpperCase();storeCode(S.code);S.newCode="";S.codeMsg="Saved. Other devices will ask for the new code.";render();
  },function(){S.codeMsg="Couldn't save. Use 4-12 letters or numbers.";render()});
}
/* ---------- rendering ---------- */
function softRender(){
  if(S.dragging){S.pendingRender=true;return}
  var a=document.activeElement;
  if(a&&a.tagName==="INPUT"&&S.mode==="parent"){S.pendingRender=true;return}
  render();
}
function render(){
  S.pendingRender=false;
  var kids=[];
  if(S.locked){kids=[gateView()]}
  else if(dbFailed&&!dbReady){kids=[offline()]}
  else if(!dbReady||!(S.loaded.kids&&S.loaded.chores&&S.pinLoaded)){kids=[h("div",{cls:"msg",text:"🚌 Loading into the lobby…"})]}
  else if(S.mode==="kid")kids=[kidView()];
  else if(S.mode==="pin")kids=[pinView()];
  else kids=[parentView()];
  while(root.firstChild)root.removeChild(root.firstChild);
  for(var i=0;i<kids.length;i++)root.appendChild(kids[i]);
}
function offline(){
  return h("div",{cls:"msg"},[h("div",{text:"🚌",style:"font-size:70px"}),
    h("div",{text:"Can't reach the Battle Bus."}),
    h("div",{text:"Make sure the tablet is online, then reload this page.",style:"font-size:18px;opacity:.8;margin-top:10px"}),
    btn("Try again","",function(){location.reload()})]);
}

function kidView(){
  var wrap=h("div",{});
  var d=new Date();
  wrap.appendChild(h("div",{cls:"top"},[
    h("div",{},[h("div",{cls:"brand",text:"Victory Quests"}),h("div",{cls:"date",text:pretty(todayStr())})]),
    h("button",{cls:"lock",text:"🔒 Parents",type:"button",onclick:function(){S.mode="pin";S.pinEntry="";S.pinErr="";S.pinMode=S.pin?"enter":"create";S.pinFirst="";render()}})
  ]));
  if(!S.kids.length){wrap.appendChild(h("div",{cls:"empty",text:"No squad members yet. A parent needs to add them in the Parents area."}));return wrap}
  var crew=h("div",{cls:"crew"});
  S.kids.forEach(function(k,i){
    crew.appendChild(h("button",{cls:"crewbtn r"+(i%3)+(k.id===S.kid?" on":""),type:"button",onclick:function(){S.kid=k.id;render()}},[avatarEl(k),k.name]));
  });
  wrap.appendChild(crew);
  var list=choresFor(S.kid);var date=todayStr();
  var done=0;list.forEach(function(c){var x=getComp(date,S.kid,c.id);if(x&&(x.status==="done"||x.status==="approved"))done++});
  var pct=list.length?Math.round(done/list.length*100):0;
  var prog=h("div",{cls:"prog"},[h("div",{cls:"progfill",style:"width:"+pct+"%"}),h("div",{cls:"rocket",style:"left:calc("+Math.min(pct,92)+"% - 4px)",text:"🚌"})]);
  wrap.appendChild(prog);
  wrap.appendChild(h("div",{cls:"progtxt",text:list.length?(done+" / "+list.length+" quests complete"):"No quests today!"}));
  if(list.length&&done===list.length){
    wrap.appendChild(h("div",{cls:"win"},[h("span",{cls:"big",text:"🎉"}),"Victory Royale!",h("div",{cls:"num",text:"#1 VICTORY TODAY"})]));
    var ck=date+"_"+S.kid;if(!S.celebrated[ck]){S.celebrated[ck]=true;confetti()}
  }
  var cols=h("div",{cls:"cols"});
  slotOrder().forEach(function(sl){
    var items=list.filter(function(c){return c.slot===sl[0]});
    if(!items.length)return;
    var col=h("div",{cls:"col"});
    function isD(c){var x=getComp(date,S.kid,c.id);return !!(x&&(x.status==="done"||x.status==="approved"))}
    items=items.filter(function(c){return !isD(c)}).concat(items.filter(isD));
    col.appendChild(h("div",{cls:"sect"+(sl[0]==="before_bed"?" night":""),text:sl[1]}));
    var nAp=0,nDn=0;items.forEach(function(c){var x=getComp(date,S.kid,c.id);if(x&&x.status==="approved")nAp++;if(x&&(x.status==="done"||x.status==="approved"))nDn++});
    if(nAp===items.length){col.appendChild(h("div",{cls:"clear"},[h("span",{cls:"cbig",text:"🪂 CLEARED TO DROP IN!"}),h("span",{cls:"csub",text:"Parent checked it all. You can jump on your devices!"})]))}
    else if(nDn===items.length){col.appendChild(h("div",{cls:"wait",text:"⏳ All done! Waiting for a parent to check."}))}
    items.forEach(function(c){
      var x=getComp(date,S.kid,c.id);var cls="card",sub=null;
      if(x&&x.status==="approved"){cls+=" ok";sub="⭐ LEGENDARY! Checked by a parent"}
      else if(x&&x.status==="done"){cls+=" done"}
      else if(x&&x.status==="redo"){cls+=" redo";sub="🔁 Respawn! Try this one again"}
      var isDone=x&&(x.status==="done"||x.status==="approved");
      var tx=h("div",{cls:"tx"},[c.title]);if(sub)tx.appendChild(h("span",{cls:"sub",text:sub}));
      col.appendChild(h("button",{cls:cls,type:"button",onclick:function(){toggleDone(c)}},[
        tx,h("div",{cls:"chk",text:"✓"})]));
    });
    cols.appendChild(col);
  });
  wrap.appendChild(cols);
  if(!list.length&&S.kids.length)wrap.appendChild(h("div",{cls:"empty",text:"Nothing assigned yet. Ask a parent to add quests!"}));
  return wrap;
}
function confetti(){
  var c=h("div",{cls:"conf"});var em=["🏆","🦙","⭐","💥","🎉","🪂"];
  for(var i=0;i<26;i++){c.appendChild(h("span",{text:em[i%em.length],style:"left:"+Math.round(Math.random()*95)+"%;-webkit-animation-delay:"+(Math.random()*1.2).toFixed(2)+"s;animation-delay:"+(Math.random()*1.2).toFixed(2)+"s"}))}
  document.body.appendChild(c);setTimeout(function(){if(c.parentNode)c.parentNode.removeChild(c)},4800);
}

/* ---------- PIN ---------- */
function pinView(){
  var title=S.pinMode==="create"?"Create a parent PIN":S.pinMode==="confirm"?"Enter it again":"Parent PIN";
  var dots="";for(var i=0;i<4;i++)dots+=(i<S.pinEntry.length?"●":"○");
  var keys=h("div",{cls:"keys"});
  ["1","2","3","4","5","6","7","8","9","⌫","0",PA?"":"✕"].forEach(function(k){
    keys.appendChild(h("div",{cls:"k"},[h("button",{type:"button",text:k,onclick:function(){pinKey(k)}})]));
  });
  return h("div",{cls:"pinpad"},[h("div",{cls:"brand",text:"🔒 "+title}),h("div",{cls:"dots",text:dots}),h("div",{cls:"err",text:S.pinErr}),keys]);
}
function pinKey(k){
  if(k===""||(k==="✕"&&PA))return;
  if(k==="✕"){S.mode="kid";render();return}
  if(k==="⌫"){S.pinEntry=S.pinEntry.slice(0,-1);render();return}
  if(S.pinEntry.length>=4)return;
  S.pinEntry+=k;S.pinErr="";
  if(S.pinEntry.length===4){
    var e=S.pinEntry;
    if(S.pinMode==="enter"){
      rpc("parent_verify",{p_code:S.code,p_pin:e}).then(function(ok){
        if(ok){S.pinOk=e;if(PA)storePin(e);S.mode="parent";S.tab="review";S.rdate=todayStr();render()}
        else{S.pinErr="Wrong PIN";S.pinEntry="";render()}
      },function(){S.pinErr="Can't reach the server";S.pinEntry="";render()});
      return;
    }
    if(S.pinMode==="create"){S.pinFirst=e;S.pinMode="confirm";S.pinEntry="";render();return}
    if(S.pinMode==="confirm"){
      if(e===S.pinFirst){
        rpc("parent_set_pin",{p_code:S.code,p_old:S.pinOk||null,p_new:e}).then(function(){S.pin="set";S.pinOk=e;if(PA)storePin(e);S.mode="parent";S.tab="review";S.rdate=todayStr();render()},function(){S.pinErr="Couldn't save the PIN";S.pinMode="create";S.pinEntry="";S.pinFirst="";render()});
      }
      else{S.pinErr="PINs didn't match. Try again.";S.pinMode="create";S.pinEntry="";S.pinFirst="";render()}
      return;
    }
  }
  render();
}

/* ---------- parent ---------- */
function parentView(){
  var wrap=h("div",{});
  wrap.appendChild(h("div",{cls:"top"},[
    h("div",{cls:"brand",text:"🛡️ Command Post"}),
    PA?h("button",{cls:"lock",type:"button",text:"🔄 Refresh",onclick:function(){location.reload()}}):h("button",{cls:"lock",type:"button",text:"✕ Exit",onclick:function(){S.mode="kid";S.confirm=null;render()}})
  ]));
  wrap.appendChild(h("div",{cls:"tabs"},[
    h("button",{cls:"tab"+(S.tab==="review"?" on":""),type:"button",text:"✅ Review",onclick:function(){S.tab="review";render()}}),
    h("button",{cls:"tab"+(S.tab==="manage"?" on":""),type:"button",text:"🛠️ Quests",onclick:function(){S.tab="manage";render()}})
  ]));
  wrap.appendChild(S.tab==="review"?reviewTab():manageTab());
  return wrap;
}
function reviewTab(){
  var wrap=h("div",{});
  var today=todayStr();
  wrap.appendChild(h("div",{cls:"nav"},[
    btn("◀","gray",function(){S.rdate=addDays(S.rdate,-1);render()}),
    h("div",{cls:"t",text:pretty(S.rdate)+(S.rdate===today?" (today)":"")}),
    btn("▶","gray",function(){if(S.rdate<today){S.rdate=addDays(S.rdate,1);render()}})
  ]));
  if(!S.kids.length)wrap.appendChild(h("div",{cls:"empty",text:"No squad members found."}));
  S.kids.forEach(function(k){
    var list=choresFor(k.id);var panel=h("div",{cls:"panel"});
    var done=0,pending=[];
    list.forEach(function(c){var x=getComp(S.rdate,k.id,c.id);if(x&&x.status!=="redo")done++;if(x&&x.status==="done")pending.push(x)});
    var head=h("h3",{},[avatarEl(k,"avimg sm")," "+k.name+" — "+done+" of "+list.length+" done"]);
    panel.appendChild(head);
    if(pending.length){panel.appendChild(btn("⭐ Approve all "+pending.length+" waiting","green sm",function(){pending.forEach(function(x){setStatus(x,"approved")})}))}
    function rk(c){var x=getComp(S.rdate,k.id,c.id);return x&&x.status==="done"?0:(x&&x.status==="approved"?1:2)}
    SLOTS.forEach(function(sl){
    var grp=list.filter(function(c){return (c.slot||"after_school")===sl[0]}).map(function(c,i){return{c:c,i:i}});
    if(!grp.length)return;
    grp.sort(function(a,b){return (rk(a.c)-rk(b.c))||(a.i-b.i)});
    panel.appendChild(h("div",{cls:"sect sm"+(sl[0]==="before_bed"?" night":""),text:sl[1]}));
    grp.forEach(function(g0){var c=g0.c;
      var x=getComp(S.rdate,k.id,c.id);
      var meta=null,pill=h("span",{cls:"pill n",text:"not done"}),acts=[];
      if(x){
        meta=timeStr(x.doneAt);
        if(x.status==="approved"){pill=h("span",{cls:"pill o",text:"approved"});acts.push(btn("Undo","gray sm",function(){setStatus(x,"done")}))}
        else if(x.status==="redo"){pill=h("span",{cls:"pill r",text:"sent back"});acts.push(btn("Approve","green sm",function(){setStatus(x,"approved")}))}
        else{pill=h("span",{cls:"pill d",text:"done"});acts.push(btn("Approve","green sm",function(){setStatus(x,"approved")}));acts.push(btn("Redo","orange sm",function(){setStatus(x,"redo")}))}
      }
      var g=h("div",{cls:"grow"},[c.title,pill]);
      if(meta)g.appendChild(h("span",{cls:"meta",text:"Marked done at "+meta}));
      panel.appendChild(h("div",{cls:"row"},[g].concat(acts)));
    });
    });
    if(!list.length)panel.appendChild(h("div",{text:"No chores assigned.",style:"opacity:.8"}));
    wrap.appendChild(panel);
  });
  // week summary
  if(S.kids.length){
    var p=h("div",{cls:"panel"});p.appendChild(h("h3",{text:"📅 Last 7 days (done / assigned)"}));
    var tb=h("table",{cls:"grid"});var hr=h("tr",{},[h("th",{text:""})]);
    S.kids.forEach(function(k){hr.appendChild(h("th",{text:k.name}))});tb.appendChild(hr);
    for(var i=0;i<7;i++){
      var ds=addDays(today,-i);var d=parse(ds);
      var tr=h("tr",{},[h("td",{text:(i===0?"Today":DAYS[d.getDay()].slice(0,3)+" "+(d.getMonth()+1)+"/"+d.getDate())})]);
      S.kids.forEach(function(k){
        var l=choresFor(k.id),n=0;l.forEach(function(c){var x=getComp(ds,k.id,c.id);if(x&&x.status!=="redo")n++});
        var full=l.length&&n===l.length;
        var td=h("td",{text:n+" / "+l.length+(full?" ✅":"")});td.onclick=function(){S.rdate=ds;render()};td.style.cursor="pointer";tr.appendChild(td);
      });
      tb.appendChild(tr);
    }
    p.appendChild(tb);p.appendChild(h("div",{text:"Tap a row to open that day.",style:"font-size:14px;opacity:.7;margin-top:6px"}));wrap.appendChild(p);
  }
  return wrap;
}
function inputBind(el,key,obj){
  el.value=obj[key];el.oninput=function(){obj[key]=el.value};
  el.onblur=function(){if(S.pendingRender)setTimeout(function(){var a=document.activeElement;if(!a||a.tagName!=="INPUT")render()},50)};
}
function manageTab(){
  var wrap=h("div",{});
  // add chore
  var add=h("div",{cls:"panel"});add.appendChild(h("h3",{text:"➕ Add a quest"}));
  var ti=h("input",{type:"text",placeholder:"e.g. Make your bed",maxlength:"40"});inputBind(ti,"title",S.form);
  ti.onkeydown=function(e){if(e.keyCode===13)addChore()};
  add.appendChild(ti);
  add.appendChild(h("div",{cls:"lbl",text:"Who"}));
  var who=h("div",{});who.appendChild(h("button",{cls:"opt"+(S.form.kid==="all"?" on":""),type:"button",text:"Everyone",onclick:function(){S.form.kid="all";render()}}));
  S.kids.forEach(function(k){who.appendChild(h("button",{cls:"opt"+(S.form.kid===k.id?" on":""),type:"button",text:k.name,onclick:function(){S.form.kid=k.id;render()}}))});add.appendChild(who);
  add.appendChild(h("div",{cls:"lbl",text:"When"}));
  var wh=h("div",{});SLOTS.forEach(function(sl){wh.appendChild(h("button",{cls:"opt"+(S.form.slot===sl[0]?" on":""),type:"button",text:sl[1],onclick:function(){S.form.slot=sl[0];render()}}))});add.appendChild(wh);
  add.appendChild(h("div",{style:"margin-top:12px"},[btn("Add quest","green",addChore)]));
  wrap.appendChild(add);
  // chore list
  var lp=h("div",{cls:"panel"});lp.appendChild(h("h3",{text:"📋 Current quests"}));
  var all=S.chores.slice().sort(function(a,b){return (a.order||0)-(b.order||0)});
  if(!all.length)lp.appendChild(h("div",{text:"No quests yet. Add one above!",style:"opacity:.8"}));
  SLOTS.forEach(function(sl){
    var grp=all.filter(function(c){return (c.slot||"after_school")===sl[0]});
    if(!grp.length)return;
    lp.appendChild(h("div",{cls:"sect sm"+(sl[0]==="before_bed"?" night":""),text:sl[1]}));
    var box=h("div",{cls:"dragbox"});
    grp.forEach(function(c){
    var who="Everyone";S.kids.forEach(function(k){if(k.id===c.kid)who=k.name});
    var acts=[];
    var other=c.slot==="before_bed"?SLOTS[0]:SLOTS[1];
    acts.push(btn("Move to "+other[1].replace(/^\S+ /,""),"gray sm",function(){setSlot(c,other[0])}));
    if(S.confirm==="c:"+c.id){acts.push(btn("Yes, remove","red sm",function(){removeChore(c.id);render()}));acts.push(btn("Keep","gray sm",function(){S.confirm=null;render()}))}
    else acts.push(btn("Remove","red sm",function(){S.confirm="c:"+c.id;render()}));
    var handle=h("div",{cls:"handle",text:"\u2630"});
    var row=h("div",{cls:"row",id:"row_"+c.id},[handle,h("div",{cls:"grow"},[c.title,h("span",{cls:"meta",text:who})])].concat(acts));
    row.setAttribute("data-id",c.id);
    attachDrag(handle,row,box);
    box.appendChild(row);
    });
    lp.appendChild(box);
  });
  wrap.appendChild(lp);
  var cp=h("div",{cls:"panel"});cp.appendChild(h("h3",{text:"🔐 Family code"}));
  var nc=h("input",{type:"text",placeholder:"New family code (4-12 letters or numbers)",maxlength:"12",style:"text-transform:uppercase"});inputBind(nc,"newCode",S);
  cp.appendChild(nc);
  cp.appendChild(h("div",{style:"margin-top:10px"},[btn("Change code","gray",saveCode)]));
  if(S.codeMsg)cp.appendChild(h("div",{text:S.codeMsg,style:"margin-top:6px;color:#9ff3ff;font-size:18px"}));
  wrap.appendChild(cp);
  // pin
  var pp=h("div",{cls:"panel"});pp.appendChild(h("h3",{text:"🔑 Parent PIN"}));
  pp.appendChild(btn("Change PIN","gray",function(){S.mode="pin";S.pinMode="create";S.pinEntry="";S.pinFirst="";S.pinErr="";render()}));
  wrap.appendChild(pp);
  if(PA){var fp=h("div",{cls:"panel"});fp.appendChild(h("h3",{text:"📱 This device"}));fp.appendChild(h("div",{text:"This phone stays signed in. Tap below if you lose it or hand it off.",style:"font-size:17px;opacity:.85;margin-bottom:8px"}));fp.appendChild(btn("Forget this device","red",function(){clearPin();clearCode();location.reload()}));wrap.appendChild(fp)}
  return wrap;
}

render();
startDb();
})();
