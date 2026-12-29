// Node 18+, no dependencies. Edit story.txt, then run build.cjs and check.cjs.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert')
const root=path.join(__dirname,'../..'),story={pages:[],chapters:[]}, {pages,chapters}=story
let bg='',cast=[],chapter='',cue=''
for(let line of fs.readFileSync(path.join(__dirname,'story.txt'),'utf8').replace(/^\uFEFF/,'').split(/\r?\n/)){
 if(!line.trim())continue
 const value=line.slice(2)
 if(line.startsWith('! '))story.title=value
 else if(line.startsWith('# ')){chapter=value;chapters.push({title:value,n:pages.length+1})}
 else if(line.startsWith('@ ')){[bg,...cast]=value.split(/ +/);assert(cast.length<=2&&[bg,...cast].every(x=>/^[A-Za-z0-9_]+$/.test(x)))}
 else if(line.startsWith('~ ')){cue=value;assert(/^[A-Za-z0-9_]+$/.test(cue))}
 else if(line.startsWith('? ')){let options=value.split('|');assert(options.length>=2&&options.length<=3&&options.every(s=>s&&s.length<=20));pages.at(-1).options=options}
 else{
  const [who,body,...extra]=line.split('|')
  assert(who&&body&&!extra.length&&bg&&chapter&&who.length<=12&&body.length<=68,line)
  pages.push({who,body,bg,cast,chapter,cue:cue||(pages.at(-1)?.bg===bg?'click_default':'click_ok')});cue=''
 }
}
assert(chapters.length===6&&story.title&&pages.length<999&&!pages.at(-1).options)
const N=pages.length,final=N+1
pages.push({who:'大炎纪事',body:'本幕已完。可选择拨付守备经费，或直接归档。此项仅结算一次。',bg:pages.at(-1).bg,cast:[],chapter:'归档',cue:'click_ok'})
const write=(f,v)=>{let a=path.join(root,f);fs.mkdirSync(path.dirname(a),{recursive:true});fs.writeFileSync(a,v)}
const dir='gfx/interface/YAN_reader/',prefix='YAN_nr_',K=s=>prefix+s
const loc={},buttons=[],scene=[],triggers=[],effects=[],dims={}
const put=(key,val)=>{assert(!/["\r]/.test(val));loc[K(key)]=val;return K(key)}
const flag=s=>'has_country_flag = '+K(s), set=s=>'set_country_flag = '+K(s),clr=s=>'clr_country_flag = '+K(s)
const not=s=>'NOT = { '+s+' }',or=(...s)=>'OR = { '+s.join(' ')+' }'
const opened=flag('open'),menu=flag('index'),hide=flag('hidden'),mute=flag('muted'),paid=flag('paid'),free=flag('free')
const regular='tag = YAN is_ai = no'
const branch=(a,b)=>'if = {\nlimit = { '+a+' }\n'+b+'\n}'
const chain=pairs=>pairs.map(([a,b],i)=>(i?'else_':'')+branch(a,b)).join('\n')
const at=n=>'check_variable = { YAN_nr_page = '+n+' }'
function many(nums){
 const terms=[]
 for(let i=0;i<nums.length;i++){
  let start=nums[i];while(nums[i+1]===nums[i]+1)i++
  const last=nums[i]
  terms.push(start===last?at(start):'AND = { check_variable = { YAN_nr_page > '+(start-1)+' } check_variable = { YAN_nr_page < '+(last+1)+' } }')
 }
 return !terms.length?'always = no':terms.length===1?terms[0]:or(...terms)
}
const select=f=>many(pages.flatMap((p,i)=>f(p,i)?[i+1]:[]))
const settled=or(paid,free),normal=not(menu)+' '+not(hide),choice=at(final)+' '+not(settled),enough=not('has_political_power < 25')
const questions=select(p=>p.options),advance=normal+' '+not(questions)+' '+not(at(final))
const setPage=n=>'set_variable = { YAN_nr_page = '+n+' }'
const jump=n=>[setPage(n),clr('index'),clr('hidden'),'YAN_nr_play = yes'].join('\n')
const soundFolder=path.join(root,'sound/YAN_reader'),asset=[]
for(let [i,p] of pages.entries()){
 const file=String(i+1).padStart(3,'0')+'.wav'
 if(fs.existsSync(path.join(soundFolder,file))){
  const key=K('wav_'+(i+1))
  asset.push('sound = { name = "'+key+'" file = "YAN_reader/'+file+'" }\nsoundeffect = { name = "'+key+'" sounds = { sound = '+key+' } volume = 1.0 }')
  p.cue=key
 }
}
if(asset.length)write('sound/YAN_reader.asset',asset.join('\n')+'\n')
else fs.rmSync(path.join(root,'sound/YAN_reader.asset'),{force:true})
const audio=branch(not(mute),chain([...new Set(pages.map(p=>p.cue))].map(c=>[select(p=>p.cue===c),'scoped_sound_effect = '+c])))
const navigate=['add_to_variable = { YAN_nr_page = 1 }',...chapters.map(({n},i)=>branch(at(n),set('read_'+(i+1)))),'YAN_nr_play = yes'].join('\n')
const back='subtract_from_variable = { YAN_nr_page = 1 }\nYAN_nr_play = yes'
const open=[set('open'),clr('index'),clr('hidden'),branch(or(not('has_variable = YAN_nr_page'),'check_variable = { YAN_nr_page < 1 }','check_variable = { YAN_nr_page > '+final+' }'),setPage(1)),set('read_1'),'YAN_nr_play = yes'].join('\n')
const close=[clr('open'),clr('index'),clr('hidden')].join('\n')
const fx={play:audio,begin:open,close,forward:navigate,back,
 dispatch:branch(regular+' '+opened+' '+normal+' '+choice+' '+enough,[set('paid'),'add_political_power = -25','add_stability = 0.01'].join('\n')),
 wait:branch(regular+' '+opened+' '+normal+' '+choice,set('free'))}
function pretty(s){
 let indent=0
 let a=s.split('\n').map(line=>{
 let t=line.trim();if(t.startsWith('}'))indent--
 let l='\t'.repeat(indent)+t
 indent+=(t.match(/{/g)||[]).length-(t.match(/}/g)||[]).length+(t.startsWith('}')?1:0)
 return l})
 assert.equal(indent,0);return a.join('\n')+'\n'
}
write('common/scripted_effects/YAN_reader.txt',pretty(Object.entries(fx).map(([k,v])=>K(k)+' = {\n'+v+'\n}').join('\n\n')))
const pic=(key,s,x,y,v='')=>scene.push({key,s,x,y,v})
const txt=(key,str,x,y,w,h,font,v='',align='centre')=>scene.push({key,text:put(key,str),x,y,w,h,font,v,align})
function btn(key,s,x,y,tip,action,v='',enable='',sound=''){
 let e={key,s,x,y,tip:put(key+'_tt',tip),action,v,enable,sound};buttons.push(e);scene.push(e)
}
const use=s=>K(s)+' = yes'
btn('open_tab','tab',0,0,'大炎纪事  ·  打开剧情阅读器，继续上次阅读。',use('begin'))
pic('mat','base',24,90)
if(pages[0].bg==='river')txt('chapter','夜　渡',469,234,182,56,'hoi_36header',not(menu))
for(const key of new Set(pages.map(p=>p.bg)))pic('bg_'+key,key,24,90,select(p=>p.bg===key))
for(let mode of ['solo','left','right','aside']){
 const actor=p=>mode==='solo'||mode==='aside'?(p.cast.length===1&&(!!p.options===(mode==='aside'))?p.cast[0]:null):p.cast.length===2?p.cast[mode==='left'?0:1]:null
 for(let k of new Set(pages.map(actor).filter(Boolean)))pic(mode+'_'+k,k,{solo:295,left:30,right:560,aside:41}[mode],99,select(p=>actor(p)===k))
}
pic('bezel','frame',0,0)
txt('title',story.title,267,39,202,30,'YAN_Col_text20')
btn('catalog','list',692,32,'卷目  ·  查看已读段落并跳转。',set('index'),normal)
btn('return','return',692,32,'返回正文。',clr('index'),menu)
btn('conceal','eye',793,32,'隐去对白和抉择，仅保留画面。',set('hidden'),normal)
btn('reveal','show',793,32,'恢复对白。',clr('hidden'),hide)
btn('silence','audio',894,32,'关闭后续剧情音效。已开始的声音将自然播完。',set('muted'),not(mute))
btn('unmute','mute',894,32,'恢复剧情音效。',clr('muted'),mute)
btn('exit','close',1000,32,'关闭并保留进度。',use('close'),'','','click_close')
pic('box','dialogue',42,446,not(hide)+' '+not(advance))
btn('read_on','dialogue',42,446,'点击对白框继续阅读。',use('forward'),advance)
pic('speaker','name',73,470,not(hide))
const wrap=b=>{
 if(b.length<=35)return b
 let i=Math.min(34,b.length-6)
 while(i>Math.max(17,b.length-35)&&!/[，。！？、；：]/.test(b[i-1]))i--
 if(i<=Math.max(17,b.length-35))i=34
 if(/[，。！？”]/.test(b[i]))i++
 return b.slice(0,i)+'\n'+b.slice(i)
}
const dynamic=pages.map((p,i)=>'text = { trigger = { '+at(i+1)+' } localization_key = '+put('line_'+(i+1),wrap(p.body))+' }')
write('common/scripted_localisation/YAN_reader.txt',pretty('defined_text = {\nname = YAN_nr_GetLine\n'+dynamic.join('\n')+'\ntext = { localization_key = YAN_nr_line_1 }\n}'))
for(let [i,w] of [...new Set(pages.map(p=>p.who))].entries()){
 let long=w.length>6,split=w==='实验室用室温校对系统'?6:w==='普通市民魏先生'?4:3
 txt('who_'+i,long?w.slice(0,split)+'\n'+w.slice(split):w,82,long?479:489,128,long?45:30,w.length>=6?'YAN_Col_text16':'YAN_Col_text20',not(hide)+' '+select(p=>p.who===w))
}
txt('body','[YAN_nr_GetLine]',260,478,743,59,'hoi_18mbs',not(hide)+' '+not(at(final)),'left')
for(let [k,v,msg] of [['ask',choice,pages.at(-1).body],['paid',paid,'守备经费已拨付。政治点 −25，稳定度 +1%。本幕已归档。'],['free',free,'本幕已归档。未拨付额外经费。']])
 txt('settle_'+k,msg,260,478,743,59,'hoi_18mbs',not(hide)+' '+at(final)+' '+v,'left')
chapters.forEach(({n,title},i)=>{
 let end=chapters[i+1]?.n||final+1
 const cur=many(Array.from({length:end-n},(_,j)=>n+j))
 pic('point_'+i,'point',258+i*24,552,not(hide))
 pic('lit_'+i,'lit',258+i*24,552,not(hide)+' '+cur)
})
txt('num','[?YAN_nr_page|0]  /  '+N,407,550,106,23,'hoi_16mbs',not(hide)+' '+not(at(final)))
txt('archive','归 档',407,550,106,23,'hoi_16mbs',not(hide)+' '+at(final))
btn('replay','again',675,543,'重听本句。',use('play'),normal,not(mute))
btn('prev','prev',779,543,'回看上一句。',use('back'),normal,not(at(1)))
btn('next','next',883,543,'继续阅读。',use('forward'),advance)
btn('finish','done',883,543,'收卷后可从卷目重新阅读。',use('close'),normal+' '+at(final)+' '+settled,'','click_close')
const fork=normal+' '+choice
pic('decision_bg','decree',298,135,fork)
txt('prompt','守 备 经 费',400,157,320,32,'hoi_24header',fork)
btn('dispatch','option_red',338,207,'扣除 25 政治点，稳定度增加 1 个百分点。决定不可撤回。',use('dispatch'),fork,enough)
txt('dispatch_label','拨付经费   /   政治点 −25   稳定度 +1%',363,224,394,26,'hoi_18mbs',fork+' '+enough)
txt('insufficient','拨付经费   /   政治点不足 25',363,224,394,26,'hoi_18mbs',fork+' '+not(enough))
btn('wait','option',338,276,'直接归档。无消耗或奖励，决定不可撤回。',use('wait'),fork)
txt('wait_label','直接归档   /   不消耗资源',363,293,394,26,'hoi_18mbs',fork)
txt('confirm','决定后不可更改',380,354,360,24,'hoi_16mbs',fork)
for(let shift of [0,198]){
 let visible=normal+' '+select(p=>p.options&&(p.cast.length===1?198:0)===shift)
 pic('options_'+shift,'decree',298+shift,135,visible)
 txt('choose_'+shift,'剧 情 选 择',400+shift,156,320,32,'hoi_24header',visible)
 txt('note_'+shift,'选择不影响后续剧情',380+shift,372,360,24,'hoi_16mbs',visible)
}
pages.forEach((p,i)=>p.options?.forEach((msg,j)=>{
 let shift=p.cast.length===1?198:0,v=normal+' '+at(i+1),y=191+j*58+(3-p.options.length)*28,k='reply_'+(i+1)+'_'+j
 btn(k,'option',338+shift,y,msg,'set_variable = { YAN_nr_reply_'+(i+1)+' = '+(j+1)+' }\n'+use('forward'),v)
 txt(k+'_label',msg,354+shift,y+16,412,28,'hoi_18mbs',v)
}))
pic('index_panel','index',239,109,menu)
txt('index_title','卷　目',359,133,402,26,'hoi_18mbs',menu)
chapters.forEach(({n,title},i)=>{
 let y=165+i*40,known=flag('read_'+(i+1)),v=menu+' '+known
 btn('jump_'+(i+1),'row',292,y,'跳到此节开头。',jump(n),v)
 txt('row_'+i,'0'+(i+1)+'     /     '+title,332,y+10,456,22,'hoi_16mbs',v)
 txt('lock_'+i,'0'+(i+1)+'     /     尚未读到',332,y+10,456,22,'hoi_16mbs',menu+' '+not(known))
})
function node(e){
 let {key,s,x,y,w,h,font,v,align,tip,action,sound,enable}=e
 let id=K(key), pos='name = "'+id+'"\nposition = { x = '+x+' y = '+y+' }\n'
 if(v)triggers.push(id+'_visible = { '+v+' }')
 if(enable)triggers.push(id+'_click_enabled = { '+enable+' }')
 if(tip){
 let guard=[v,enable].filter(Boolean).join(' ')
 effects.push(id+'_click = {\n'+(guard?branch(guard,action):action)+'\n}')
 return 'buttonType = {\n'+pos+'quadTextureSprite = "GFX_YAN_nr_'+s+'"\npdx_tooltip = "'+tip+'"\n'+(sound?'clicksound = '+sound+'\n':'')+(key==='exit'?'shortcut = "ESCAPE"\n':'')+'}'
 }
 if(s)return 'iconType = {\n'+pos+'spriteType = "GFX_YAN_nr_'+s+'"\nalwaystransparent = yes\n}'
 return 'instantTextBoxType = {\n'+pos+'font = "'+font+'"\ntext = "'+e.text+'"\nformat = '+align+'\nmaxWidth = '+w+'\nmaxHeight = '+h+'\nfixedsize = yes\nalwaystransparent = yes\n}'
}
let gui='guiTypes = {\n',script='scripted_gui = {\n'
for(let tab of [true,false]){
 let group=tab?'dock':'book',window=K(group+'_window')
 effects.length=triggers.length=0
 let children=(tab?scene.slice(0,1):scene.slice(1)).map(node).join('\n')
 gui+='containerWindowType = {\nname = "'+window+'"\n'+(tab?
 'orientation = lower_right\nposition = { x = -46 y = -465 }\nsize = { width = 46 height = 126 }':
 'orientation = center\norigo = center\nposition = { x = 0 y = 0 }\nsize = { width = 1120 height = 630 }\nmoveable = no\nclick_to_front = yes\nfade_time = 180\nfade_type = linear\nbackground = { name = "Background" quadTextureSprite = "GFX_YAN_nr_backing" }')+'\n'+children+'\n}\n'
 script+=K(group)+' = {\ncontext_type = player_context\n'+(tab?'parent_window_token = top_bar\n':'')+'window_name = "'+window+'"\nai_enabled = { always = no }\nvisible = { '+regular+' '+(tab?not(opened):opened)+' }\neffects = {\n'+effects.join('\n')+'\n}\n'+(triggers.length?'triggers = {\n'+triggers.join('\n')+'\n}\n':'')+'}\n'
}
write('interface/YAN_reader.gui',pretty(gui+'}'))
write('common/scripted_guis/YAN_reader.txt',pretty(script+'}'))
const sprites=[...new Set(['backing',...scene.map(e=>e.s).filter(Boolean)])]
write('interface/YAN_reader.gfx',pretty('spriteTypes = {\n'+sprites.map(s=>{
 let f=dir+s+'.png',b=fs.readFileSync(path.join(root,f));dims[s]=[b.readUInt32BE(16),b.readUInt32BE(20)]
 return 'spriteType = {\nname = "GFX_YAN_nr_'+s+'"\ntexturefile = "'+f+'"\nlegacy_lazy_load = no\n}'
}).join('\n')+'\n}'))
for(let lang of ['simp_chinese','english'])write('localisation/'+lang+'/YAN_reader_l_'+lang+'.yml','\uFEFFl_'+lang+':\n'+Object.entries(loc).map(([k,v])=>' '+k+':0 "'+v.replaceAll('\n','\\n')+'"').join('\n')+'\n')
if(process.env.READER_TEST)module.exports={scene,dims,loc,fx,root,dir,story}
