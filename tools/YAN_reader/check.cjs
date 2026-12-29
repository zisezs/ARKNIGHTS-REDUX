// Read generated Clausewitz blocks and execute the small subset used by this panel.
// A local test, not the HOI4 engine.
const fs=require('node:fs'), assert=require('node:assert/strict'), path=require('node:path')
const read=f=>fs.readFileSync(path.join(__dirname,'../..',f),'utf8')
function parse(s){
 let tokens=s.match(/"[^"]*"|[{}=<>]|[^\s{}=<>]+/g),i=0
 function block(nested){
  let list=[]
  while(i<tokens.length){
   let k=tokens[i++];if(k==='}'){assert(nested);return list}
   let op=tokens[i++],v=tokens[i++];assert(['=','<','>'].includes(op));assert(v)
   list.push([k,op,v==='{'?block(true):v.replace(/^"|"$/g,'')])
  }
  assert(!nested);return list
 }
 return block(false)
}
const obj=a=>Object.fromEntries(a.map(([k,op,v])=>[k,v]))
const sg=obj(obj(parse(read('common/scripted_guis/YAN_reader.txt'))).scripted_gui)
const fx=obj(parse(read('common/scripted_effects/YAN_reader.txt')))
const windows=obj(parse(read('interface/YAN_reader.gui'))).guiTypes
const sprites=obj(parse(read('interface/YAN_reader.gfx'))).spriteTypes.map(e=>obj(e[2]))
const loc=read('localisation/simp_chinese/YAN_reader_l_simp_chinese.yml')
const policy={}
for(const [, ,w] of windows){
 let {name}=obj(w),rule=obj(sg[name.replace(/_window$/,'')])
 assert.equal(name,rule.window_name)
 let triggers=obj(rule.triggers||[]),actions=obj(rule.effects)
 let items=w.filter(([k])=>/Type$/.test(k)).map(a=>obj(a[2]))
 const ids=items.map(i=>i.name);assert.equal(new Set(ids).size,ids.length)
 for(const key of [...Object.keys(triggers),...Object.keys(actions)])assert(ids.includes(key.replace(/_(visible|click_enabled|click)$/,'')),key)
 for(const item of items){
  const k=item.name
  for(const s of [item.spriteType,item.quadTextureSprite].filter(Boolean))assert(sprites.some(o=>o.name===s),s)
  for(const l of [item.text,item.pdx_tooltip].filter(Boolean))assert(loc.includes(' '+l+':0'),l)
  if(item.pdx_tooltip)assert(actions[k+'_click'])
  else assert.equal(item.alwaystransparent,'yes')
  policy[k.slice(7)]={v:[...rule.visible,...(triggers[k+'_visible']||[])],e:triggers[k+'_click_enabled']||[],act:actions[k+'_click']}
 }
}
for(const {texturefile} of sprites)assert(fs.existsSync(path.join(__dirname,'../..',texturefile)))
function runtime(policy,fx,pp=40,play=()=>{}){
 let state={tag:'YAN',ai:'no',pp,st:50,sounds:0}
 function test(block,any=false){
  function match([k,op,v]){
   switch(k){
    case 'AND':return test(v)
    case 'always':return v==='yes'
    case 'OR':return test(v,true)
    case 'NOT':return !test(v)
    case 'tag':return state.tag===v
    case 'is_ai':return state.ai===v
    case 'has_variable':return state[v]!=null
    case 'has_country_flag':return !!state[v]
    case 'has_political_power':return state.pp<Number(v)
    case 'check_variable':{let [[key,op,num]]=v,a=state[key];return op==='>'?a>+num:op==='<'?a<+num:a===+num}
    default:throw Error(k)
   }
  }
  return any?block.some(match):block.every(match)
 }
 function apply(block){
  let matched=false
  for(let [k,op,v] of block){
   switch(k){
    case 'if':case 'else_if':
     if(k==='if')matched=false
     if(!matched&&test(v[0][2])){matched=true;apply(v.slice(1))} break
    case 'else':if(!matched)apply(v);break
    case 'add_to_variable':state[v[0][0]]+=Number(v[0][2]);break
    case 'subtract_from_variable':state[v[0][0]]-=Number(v[0][2]);break
    case 'set_variable':state[v[0][0]]=Number(v[0][2]);break
    case 'set_country_flag':state[v]=true;break
    case 'clr_country_flag':delete state[v];break
    case 'scoped_sound_effect':state.sounds++;play(v);break
    case 'add_political_power':state.pp+=Number(v);break
    case 'add_stability':state.st+=Number(v)*100;break
    default:if(!fx[k])throw Error(k);apply(fx[k])
   }
  }
 }
 let visible=k=>test(policy[k].v),enabled=k=>visible(k)&&test(policy[k].e)
 function click(k){if(!enabled(k))throw Error('Blocked '+k);apply(policy[k].act)}
 return {state,visible,enabled,click,apply}
}
const lines=obj(parse(read('common/scripted_localisation/YAN_reader.txt'))).defined_text.filter(t=>t[0]==='text')
const final=lines.length-1
lines.forEach(([, ,v])=>assert(loc.includes(' '+obj(v).localization_key+':0')))
let count=0
for(let pp of [0,24,25,40,100]){
 for(let route of pp<25?['wait']:['dispatch','wait']){
  let {state:s,visible:v,enabled:e,click:c,apply}=runtime(policy,fx,pp)
  s.tag='XXX';assert(!v('open_tab'));s.tag='YAN';s.ai='yes';assert(!v('open_tab'));s.ai='no'
  c('open_tab');assert(!e('prev'));assert.equal(s.sounds,1);c('replay');assert.equal(s.sounds,2)
  c('silence');c('next');assert(!e('replay'));assert.equal(s.sounds,2)
  c('unmute');c('conceal');assert(!v('next'));c('reveal');c('catalog');assert(!v('jump_3'));c('jump_1')
  for(let i=1;i<final;i++){
   assert.equal(s.YAN_nr_page,i)
   assert.equal(Object.keys(policy).filter(k=>k.startsWith('bg_')&&v(k)).length,1)
   assert.equal(Object.keys(policy).filter(k=>k.startsWith('who_')&&v(k)).length,1)
   assert.equal(v("decision_bg"),false);assert.equal(["options_0","options_198"].filter(v).length,e("next")?0:1)
   if(i>1){c('prev');assert.equal(s.YAN_nr_page,i-1);assert.equal(e('next'),e('read_on'));if(e('next'))c(i%2?'read_on':'next');else c('reply_'+(i-1)+'_0')}
   if(e('next'))c('next')
   else {let opts=Object.keys(policy).filter(k=>/^reply_\d+_\d+$/.test(k)&&e(k));assert(opts.length>=2);c(opts[count%opts.length])}
  }
  assert.equal(s.YAN_nr_page,final);assert.equal(e('dispatch'),pp>=25)
  if(pp<25){apply(fx.YAN_nr_dispatch);assert.equal(s.pp,pp)}
  c(route);apply(fx.YAN_nr_dispatch);apply(fx.YAN_nr_wait);c('prev');c('next');assert(!v('dispatch'));assert(!v('wait'))
  assert(v('finish'));c('finish');c('open_tab');assert.equal(s.YAN_nr_page,final);c('catalog')
  for(let j=1;j<=6;j++)assert(e('jump_'+j))
  c('jump_6');c('exit');let last=s.YAN_nr_page;c('open_tab');assert.equal(s.YAN_nr_page,last)
  assert.equal(s.pp,pp-(route==='wait'?0:25));assert.equal(s.st,route==='wait'?50:51)
  c('exit');assert(v('open_tab'));count++
 }
}
console.log('PASS:',count,'paths,',final-1,'pages,',Object.keys(policy).length,'elements,',sprites.length,'sprites')
module.exports={policy,fx,runtime}
