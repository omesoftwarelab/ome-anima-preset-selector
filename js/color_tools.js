// Explicit color bindings. No catalogue or prompt content is inferred at runtime.
export const COLOR_OPTIONS=[
    ['', '指定なし'],['white','白'],['black','黒'],['gray','グレー'],['red','赤'],
    ['blue','青'],['navy blue','紺'],['light blue','水色'],['green','緑'],
    ['yellow','黄'],['orange','オレンジ'],['pink','ピンク'],['purple','紫'],
    ['brown','茶'],['beige','ベージュ'],['cream','クリーム'],['gold','金'],['silver','銀'],
];
const colorValues=new Set(COLOR_OPTIONS.map(x=>x[0]));
const safeId=/^[a-zA-Z0-9_-]{1,80}$/;
export function tagParts(prompt) {
    const split=/\r?\n[ \t]*\r?\n/.exec(prompt);
    const head=split?prompt.slice(0,split.index):prompt;
    const tail=split?prompt.slice(split.index):'';
    const parts=[];
    let start=0,depth=0,escaped=false;
    for(let i=0;i<head.length;i++){
        const ch=head[i];
        if(escaped){escaped=false;continue;}
        if(ch==='\\'){escaped=true;continue;}
        if('([{'.includes(ch))depth++;
        else if(')]}'.includes(ch))depth=Math.max(0,depth-1);
        else if(ch===','&&!depth){parts.push(head.slice(start,i));start=i+1;}
    }
    parts.push(head.slice(start));
    return {parts,tail};
}
export function validateTargets(raw,prompt) {
    if(!Array.isArray(raw)||raw.length>40)throw Error('色指定対象は40件以下にしてください');
    const tags=new Set(tagParts(prompt).parts.map(x=>x.trim()));
    const ids=new Set(),labels=new Set(),used=new Set(),result=[];
    for(const t of raw){
        if(!t||typeof t.id!=='string'||!safeId.test(t.id)||ids.has(t.id)||typeof t.label!=='string'||!t.label.trim()||t.label.length>120||!Array.isArray(t.bindings)||!t.bindings.length||t.bindings.length>12)
            throw Error('色指定対象の名前またはタグを確認してください');
        const label=t.label.trim().toLowerCase();
        if(labels.has(label))throw Error('同じ色指定対象名が重複しています。同じ対象のタグは1項目にまとめてください');
        ids.add(t.id);labels.add(label);
        const bindings=[];
        for(const b of t.bindings){
            if(!b||typeof b.tag!=='string'||!b.tag||b.tag!==b.tag.trim()||b.tag.length>1000||!tags.has(b.tag)||used.has(b.tag)||
                typeof b.template!=='string'||b.template.length>1200||b.template.split('{color}').length!==2||
                /[{}\r\n]/.test(b.template.replace('{color}',''))||tagParts(b.template).parts.length!==1)
                throw Error('色指定タグが不正、重複、またはプロンプトに存在しません: '+(b?.tag||'未選択'));
            used.add(b.tag);bindings.push({tag:b.tag,template:b.template});
        }
        result.push({id:t.id,label:t.label.trim(),bindings});
    }
    return result;
}
export function colorSnapshot(row) {
    if(!row||!Array.isArray(row.color_targets))return {};
    let targets=[];
    try {targets=validateTargets(row.color_targets,row.prompt);}catch{return {};}
    if(!targets.length)return {};
    const colors={};
    for(const target of targets){
        const c=row.colors?.[target.id];
        if(typeof c==='string'&&c&&colorValues.has(c))colors[target.id]=c;
    }
    return {color_targets:targets,...(Object.keys(colors).length?{colors}:{})};
}
export function applyColors(row) {
    const colors=row.colors??{};
    if(!Object.keys(colors).length)return row.prompt;
    const targets=validateTargets(row.color_targets??[],row.prompt);
    const replacements=new Map();
    for(const t of targets){
        if(!colors[t.id])continue;
        if(!colorValues.has(colors[t.id]))throw Error('色が不正です');
        for(const b of t.bindings)replacements.set(b.tag,b.template.replace('{color}',colors[t.id]));
    }
    const {parts,tail}=tagParts(row.prompt);
    return parts.map(p=>{
        const value=replacements.get(p.trim());
        return value===undefined?p:p.replace(p.trim(),()=>value);
    }).join(',')+tail;
}
function el(tag,parent,text){
    const e=document.createElement(tag);
    if(text!==undefined)e.textContent=text;
    if(parent)parent.append(e);
    return e;
}
function btn(parent,text,fn,extra=''){
    const b=el('button',parent,text);b.type='button';b.className='anima-btn'+(extra?' '+extra:'');b.onclick=fn;return b;
}
function templateFor(tag) {
    // For custom presets propose a replacement for an existing color word,
    // otherwise insert the new color in the selected tag. The user may adjust it.
    const colorWords=COLOR_OPTIONS.slice(1).map(x=>x[0]).concat(['grey','blond','blonde','cyan','teal','violet','maroon','olive','tan','turquoise','dark blue','light green','dark green','light gray','dark gray']).sort((a,b)=>b.length-a.length);
    const re=new RegExp('\\b(?:'+colorWords.join('|')+')\\b','i');
    if(re.test(tag))return tag.replace(re,'{color}');
    if(tag.startsWith('('))return tag.replace(/^\(+/,(m)=>m+'{color} ');
    return '{color} '+tag;
}
let idCounter=0;
function newId(){return 'target-'+Date.now().toString(36)+'-'+(++idCounter).toString(36);}
export function createColorTargetEditor(parent,promptInput,existing=[]) {
    const section=el('section',parent);section.className='anima-color-editor';
    const header=el('div',section);header.className='anima-color-section-head';
    el('strong',header,'色指定対象（任意）');
    const list=el('div',section);list.className='anima-color-target-list';
    const draft=Array.isArray(existing)?existing.map(t=>({id:t.id,label:t.label,bindings:t.bindings.map(b=>({...b}))})):[];
    function choices(){return [...new Set(tagParts(promptInput.value.trim()).parts.map(x=>x.trim()).filter(Boolean))];}
    function nextTag(){
        const used=new Set(draft.flatMap(t=>t.bindings.map(b=>b.tag)));
        return choices().find(tag=>!used.has(tag))??'';
    }
    const add=btn(header,'＋ 対象を追加',()=>{
        const tag=nextTag();
        if(!tag)return;
        draft.push({id:newId(),label:tag,bindings:[{tag,template:templateFor(tag)}]});render();
    });
    function render(){
        list.replaceChildren();add.disabled=draft.length>=40||!nextTag();
        if(!draft.length){el('p',list,'色を変えたいタグがあれば「対象を追加」で選択してください。').className='anima-color-help';return;}
        for(const target of draft){
            const card=el('div',list);card.className='anima-color-target-card';
            const nameRow=el('div',card);nameRow.className='anima-color-name-row';
            const name=el('input',nameRow);name.value=target.label;name.placeholder='表示名（例：Tシャツ）';name.setAttribute('aria-label','色指定対象の表示名');
            name.oninput=()=>{target.label=name.value;};
            btn(nameRow,'削除',()=>{draft.splice(draft.indexOf(target),1);render();},'anima-danger');
            for(const binding of target.bindings){
                const bindingRow=el('div',card);bindingRow.className='anima-color-binding';
                const label=el('label',bindingRow,'色を反映するタグ');
                const select=el('select',label);select.setAttribute('aria-label','色を反映するタグ');
                const available=choices();
                if(!available.includes(binding.tag)){
                    const stale=el('option',select,'（変更済み）'+binding.tag);stale.value=binding.tag;
                }
                const occupied=new Set(draft.flatMap(t=>t.bindings.filter(b=>b!==binding).map(b=>b.tag)));
                for(const tag of available){
                    const option=el('option',select,tag);option.value=tag;option.disabled=occupied.has(tag);
                }
                select.value=binding.tag;
                select.onchange=()=>{
                    if(target.label===binding.tag)target.label=select.value;
                    binding.tag=select.value;binding.template=templateFor(binding.tag);render();
                };
                if(target.bindings.length>1)btn(bindingRow,'タグ解除',()=>{target.bindings.splice(target.bindings.indexOf(binding),1);render();},'anima-quiet');
                const details=el('details',bindingRow);el('summary',details,'色の差し込み位置を調整');
                const input=el('input',details);input.value=binding.template;input.setAttribute('aria-label','色の差し込みテンプレート');
                input.oninput=()=>{binding.template=input.value;example.textContent=binding.template.replace('{color}','red');};
                const example=el('div',details,binding.template.replace('{color}','red'));example.className='anima-color-help';
                if(!available.includes(binding.tag))el('p',bindingRow,'タグが変更されたため、対象を選び直してください。').className='anima-color-error';
            }
            const addBinding=btn(card,'＋ 同じ対象のタグ',()=>{
                const tag=nextTag();if(tag){target.bindings.push({tag,template:templateFor(tag)});render();}
            },'anima-quiet');
            addBinding.disabled=target.bindings.length>=12||!nextTag();
        }
    }
    promptInput.addEventListener('input',render);
    render();
    return {value:()=>validateTargets(draft,promptInput.value.trim())};
}
