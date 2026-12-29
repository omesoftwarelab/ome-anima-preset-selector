import { app } from '../../scripts/app.js';
import { api } from '../../scripts/api.js';
import { COLOR_OPTIONS, colorSnapshot, applyColors, createColorTargetEditor, validateTargets } from './color_tools.js';
const types={
    AnimaStyleSelector:['style','画風'],
    AnimaPoseSelector:['pose','姿勢・動作'],
    AnimaOutfitSelector:['outfit','服装'],
    AnimaExpressionSelector:['expression','表情'],
    AnimaCameraSelector:['camera','視点'],
    AnimaFramingSelector:['framing','撮影範囲'],
    AnimaCompositionSelector:['composition','画面構成'],
    AnimaEffectsSelector:['effects','特殊効果'],
    AnimaBackgroundSelector:['background','背景'],
    AnimaLightingSelector:['lighting','照明'],
};
const rowKey=p=>(p.custom?'user:':'standard:')+p.id;
const base=kind=>'/anima_preset_selector/'+kind;
const el=(tag,text,parent)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(parent)parent.append(e);return e;};
const button=(text,parent,fn,cls='')=>{const b=el('button',text,parent);b.type='button';b.className='anima-btn'+(cls?' '+cls:'');b.onclick=fn;return b;};
export const imageUrl=(kind,p)=>api.apiURL(`${base(kind)}/preview/${p.custom?'user':'standard'}/${encodeURIComponent(p.id)}`);
async function fetchPreset(kind,path,data){const r=await api.fetchApi(base(kind)+path,data===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});if(!r.ok){let msg=await r.text();try{msg=JSON.parse(msg).error||msg;}catch{}throw Error(msg);}return r.json();}
function installGalleryStyle() {
    if (document.getElementById('anima-gallery-css')) return;
    const style = el('style', undefined, document.head);
    style.id = 'anima-gallery-css';
    style.textContent = `
.anima-dialog,.anima-node-action{--anima-bg:#17191f;--anima-surface:#22252e;--anima-input:#1c1f27;--anima-border:#363b48;--anima-text:#edf0f5;--anima-muted:#a5acbc;--anima-accent:#8ba7ff;--anima-primary:#365cc6;--anima-hover:#424b60;--anima-danger:#ff95a4;color:var(--anima-text);font:13px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif;color-scheme:dark}
.anima-dialog,.anima-dialog *,.anima-node-action,.anima-node-action *{box-sizing:border-box}
.anima-dialog{width:min(96vw,1500px);max-width:96vw;max-height:94vh;overflow:auto;background:var(--anima-bg);border:1px solid var(--anima-border);border-radius:16px;padding:20px;margin:auto;box-shadow:0 22px 72px #0009;scrollbar-color:#424b60 transparent}
.anima-dialog::backdrop{background:rgba(6,9,15,.66)}
.anima-dialog.anima-max{width:96vw;height:94vh}
.anima-dialog.anima-detail{width:min(860px,94vw)}
.anima-dialog.anima-editor{width:min(640px,94vw)}
.anima-dialog h2,.anima-dialog h3,.anima-dialog p{margin:0}
.anima-dialog .anima-btn,.anima-node-action .anima-btn{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:34px;padding:7px 12px;border:1px solid var(--anima-border);border-radius:8px;background:var(--anima-surface);color:var(--anima-text);font:inherit;font-weight:500;text-align:center;cursor:pointer;transition:background .12s,border-color .12s,color .12s;white-space:nowrap}
.anima-dialog .anima-btn:hover:not(:disabled),.anima-node-action .anima-btn:hover:not(:disabled){background:var(--anima-hover);border-color:#59647a}
.anima-dialog .anima-btn:focus-visible,.anima-node-action .anima-btn:focus-visible,.anima-dialog :is(input,select,textarea):focus-visible{outline:2px solid var(--anima-accent);outline-offset:2px}
.anima-dialog .anima-btn:disabled,.anima-node-action .anima-btn:disabled{opacity:.42;cursor:default}
.anima-dialog .anima-primary,.anima-node-action .anima-primary{background:var(--anima-primary);border-color:#5679dc;color:#fff}
.anima-dialog .anima-primary:hover:not(:disabled),.anima-node-action .anima-primary:hover:not(:disabled){background:#4168d6;border-color:#7293f5}
.anima-dialog .anima-danger{color:var(--anima-danger)}
.anima-dialog .anima-quiet{background:transparent;border-color:transparent;color:var(--anima-muted)}
.anima-dialog :is(input:not([type=file]),select,textarea){display:block;min-width:0;min-height:36px;padding:8px 11px;background:var(--anima-input);color:var(--anima-text);border:1px solid var(--anima-border);border-radius:8px;font:inherit;line-height:1.4}
.anima-dialog textarea{resize:vertical;overflow:auto}
.anima-dialog input::placeholder{color:var(--anima-muted)}
.anima-head,.anima-actions,.anima-filters,.anima-nav,.anima-card-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.anima-head{justify-content:space-between;gap:14px;margin-bottom:16px}
.anima-title{font-size:19px;font-weight:650;letter-spacing:.01em}
.anima-filters{padding:12px;border:1px solid var(--anima-border);background:var(--anima-surface);border-radius:11px;gap:9px}
.anima-search{flex:1 1 220px}
.anima-category{flex:0 1 180px;max-width:100%}
.anima-source{display:flex;align-items:center;gap:3px;flex-wrap:wrap;padding:3px;border:1px solid var(--anima-border);border-radius:9px;background:var(--anima-input)}
.anima-dialog .anima-source .anima-btn{min-height:29px;padding:5px 9px;background:transparent;border-color:transparent;color:var(--anima-muted)}
.anima-dialog .anima-source .anima-btn[aria-pressed=true]{background:#34436c;border-color:#536aa0;color:#e6edff}
.anima-result-count{font-size:12px;color:var(--anima-muted);margin:10px 0 0}
.anima-grid{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:12px;margin:13px 0 18px}
.anima-card{position:relative;min-width:0;display:flex;flex-direction:column;gap:8px;padding:8px;border:1px solid var(--anima-border);border-radius:12px;background:var(--anima-surface);transition:border-color .12s,background .12s}
.anima-card:hover{border-color:#59647a}
.anima-card[data-selected=true]{border-color:var(--anima-accent);box-shadow:inset 0 0 0 1px var(--anima-accent);background:#252d42}
.anima-dialog .anima-thumb,.anima-dialog .anima-thumb:hover:not(:disabled){width:100%;display:flex;flex-direction:column;align-items:stretch;gap:7px;padding:0;white-space:normal;text-align:left;border:0;background:transparent;cursor:zoom-in}
.anima-thumb img{display:block;width:100%;aspect-ratio:1/1;object-fit:contain;background:#14161c;border-radius:8px}
.anima-card-name{font-size:12px;font-weight:600;min-height:34px;line-height:17px;overflow-wrap:anywhere;text-align:center;display:flex;align-items:center;justify-content:center}
.anima-dialog .anima-heart{position:absolute;right:13px;top:13px;width:33px;height:33px;min-height:33px;padding:0;line-height:1;font-size:20px;border-radius:50%;background:#161a24e8;color:#fff;box-shadow:0 1px 7px #0006}
.anima-dialog .anima-heart[aria-pressed=true]{color:#ff8da7}
.anima-dialog .anima-choose{width:100%;margin-top:auto}
.anima-card-actions>.anima-btn{flex:1 1 0;min-width:0;padding:5px 4px;min-height:28px;font-size:12px}
.anima-nav{justify-content:center;gap:6px;padding:0 0 8px}
.anima-dialog .anima-page-current{opacity:1;color:#e6edff;border-color:#7089cd;background:#34436c}
.anima-empty{grid-column:1/-1;text-align:center;padding:38px 0;color:var(--anima-muted)}
.anima-foot{position:sticky;bottom:-20px;background:var(--anima-bg);border-top:1px solid var(--anima-border);padding:12px 0 7px;display:flex;flex-direction:column;gap:9px;z-index:2}
.anima-summary{display:flex;flex-wrap:wrap;gap:6px;align-items:center;max-height:100px;overflow:auto}
.anima-summary strong{font-size:12px;margin-right:2px}
.anima-dialog .anima-chip{min-height:27px;padding:4px 9px;border-radius:16px;font-size:12px;background:#29334b;border-color:#46567f}
.anima-end{justify-content:flex-end}
.anima-zoom-image{display:block;width:auto;max-width:100%;max-height:72vh;object-fit:contain;margin:0 auto 12px;border-radius:10px;background:#14161c}
.anima-prompt{padding:12px;background:var(--anima-input);border:1px solid var(--anima-border);border-radius:9px;white-space:pre-wrap;overflow-wrap:anywhere;color:var(--anima-muted)}
.anima-editor-form{display:flex;flex-direction:column;gap:13px}
.anima-editor-field{display:flex;flex-direction:column;gap:5px;font-weight:500;min-width:0}
.anima-editor-field>input,.anima-editor-field>textarea{width:100%}
.anima-editor-field input[type=file]{width:100%;color:var(--anima-muted);font:inherit}
.anima-editor-field input[type=file]::file-selector-button{padding:7px 10px;border-radius:7px;border:1px solid var(--anima-border);background:var(--anima-surface);color:var(--anima-text);cursor:pointer}
.anima-drop{display:grid;place-items:center;min-height:76px;padding:12px;text-align:center;border:1px dashed #57647e;border-radius:10px;background:var(--anima-input);color:var(--anima-muted);overflow-wrap:anywhere}
.anima-drop[data-over=true]{border-color:var(--anima-accent);background:#29334b}
 .anima-dialog.anima-colors{width:min(680px,94vw)}
.anima-color-groups{display:flex;flex-direction:column;gap:10px}
.anima-color-group{padding:12px;border:1px solid var(--anima-border);border-radius:11px;background:var(--anima-surface);display:flex;flex-direction:column;gap:8px;min-width:0}
.anima-color-group h3{font-size:14px;font-weight:650;overflow-wrap:anywhere}
.anima-color-row{display:grid;grid-template-columns:minmax(0,1fr) minmax(105px,170px);gap:8px;align-items:center}
.anima-color-row select{width:100%;min-width:0}
.anima-color-help{color:var(--anima-muted);font-size:12px;overflow-wrap:anywhere}
.anima-color-error{color:var(--anima-danger);font-size:12px}
.anima-color-preview{display:flex;flex-direction:column;gap:5px;margin:14px 0}
.anima-color-preview textarea{min-height:72px;width:100%;height:90px}
.anima-color-editor,.anima-color-target-list{display:flex;flex-direction:column;gap:8px}
.anima-color-editor{border:1px solid var(--anima-border);padding:11px;border-radius:10px;background:var(--anima-surface)}
.anima-color-section-head,.anima-color-name-row{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}
.anima-color-name-row input{flex:1;min-width:120px}
.anima-color-target-card{border:1px solid var(--anima-border);border-radius:9px;padding:9px;display:flex;flex-direction:column;gap:8px;background:var(--anima-input);min-width:0}
.anima-color-binding{display:flex;flex-direction:column;gap:5px}
.anima-color-binding select,.anima-color-binding input{width:100%}
.anima-color-binding details{color:var(--anima-muted);font-size:12px}
.anima-color-binding summary{cursor:pointer}
.anima-color-binding details input{margin:5px 0}
.anima-node-action{display:flex;align-items:center;width:100%;height:100%;padding:2px 4px}
.anima-node-action .anima-btn{width:100%;min-height:32px}
@media(max-width:1050px){.anima-grid{grid-template-columns:repeat(4,minmax(0,1fr));}.anima-dialog{padding:16px}.anima-foot{bottom:-16px}}
@media(max-width:650px){.anima-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.anima-filters{gap:7px;padding:9px}.anima-category{flex:1 1 100px}.anima-dialog{padding:12px}.anima-foot{bottom:-12px}}
`;
}
function modal(kind='gallery'){
    installGalleryStyle();
    const d=el('dialog',undefined,document.body);
    d.className='anima-dialog anima-'+kind;
    d.addEventListener('close',()=>d.remove());
    d.showModal();
    return d;
}
// Independent draft; Cancel or Escape never changes the node or prompt.
export async function colorSettings(selections, onApply, onClose) {
    const d=modal('colors');
    if(onClose)d.addEventListener('close',onClose,{once:true});
    const top=el('div',undefined,d);top.className='anima-head';
    el('h2','衣装・装飾品の色指定',top).className='anima-title';
    button('閉じる',top,()=>d.close(),'anima-quiet');
    const groups=el('div','読み込み中…',d);groups.className='anima-color-groups';
    const draft=selections.map(({kind,row})=>{
        const value={...row};
        delete value.color_targets;delete value.colors;
        Object.assign(value,colorSnapshot(row));
        return {kind,row:value};
    });
    // Old saved workflows have no color metadata. Refresh definitions for
    // selected kinds so newly added targets are visible too. Retain saved
    // bindings and colors, and never reinterpret a changed historical prompt.
    const kinds=new Set(draft.map(x=>x.kind));
    const catalogs=new Map(),failed=new Set();
    await Promise.all([...kinds].map(async kind=>{
        try{catalogs.set(kind,await fetchPreset(kind,'/presets'));}
        catch{failed.add(kind);}
    }));
    if(!d.open)return;
    for(const item of draft){
        const match=(catalogs.get(item.kind)??[]).find(r=>r.custom===(item.row.custom===true)
            &&(r.id===item.row.id||(!r.custom&&r.legacy_ids?.includes(item.row.id)))
            &&r.prompt===item.row.prompt);
        if(!match)continue;
        let targets=item.row.color_targets??[];
        for(const target of colorSnapshot(match).color_targets??[]){
            if(targets.some(t=>t.id===target.id))continue;
            try{targets=validateTargets([...targets,target],item.row.prompt);}
            catch{/* Conflicting bindings are not added to a saved snapshot. */}
        }
        if(targets.length)item.row.color_targets=targets;
    }
    groups.replaceChildren();
    const fields=[];
    for(const {kind,row} of draft){
        const group=el('section',undefined,groups);group.className='anima-color-group';
        el('h3',(kind==='outfit'?'服装：':'装飾品：')+row.style+(row.variant>1?' / '+row.variant:''),group);
        if(!row.color_targets?.length){
            el('p',failed.has(kind)?'色指定対象を取得できませんでした。':'色指定対象が登録されていません。',group).className='anima-color-help';
            continue;
        }
        for(const target of row.color_targets){
            const label=el('label',undefined,group);label.className='anima-color-row';
            el('span',target.label,label);
            const select=el('select',undefined,label);
            select.setAttribute('aria-label',row.style+' / '+target.label);
            for(const [value,title] of COLOR_OPTIONS){const o=el('option',title,select);o.value=value;}
            select.value=row.colors?.[target.id]??'';
            select.onchange=()=>{
                if(select.value)(row.colors??={})[target.id]=select.value;
                else if(row.colors){delete row.colors[target.id];if(!Object.keys(row.colors).length)delete row.colors;}
                updatePreview();
            };
            fields.push({select,row,target});
        }
    }
    const previewWrap=el('label',undefined,d);previewWrap.className='anima-color-preview';
    el('span','反映後の衣装・装飾品プロンプト',previewWrap);
    const preview=el('textarea',undefined,previewWrap);preview.readOnly=true;
    const updatePreview=()=>{preview.value=draft.map(x=>applyColors(x.row)).filter(Boolean).join(', ');};
    updatePreview();
    const actions=el('div',undefined,d);actions.className='anima-actions anima-end';
    const reset=button('色指定を解除',actions,()=>{
        for(const item of draft)delete item.row.colors;
        for(const field of fields)field.select.value='';
        updatePreview();
    },'anima-quiet');
    reset.disabled=!fields.length;
    button('キャンセル',actions,()=>d.close());
    const apply=button('確定',actions,()=>{onApply?.(draft);d.close();},'anima-primary');
    apply.disabled=!fields.length;
}

export async function gallery(node, kind, label, options = {}) {
    const request = (path, data) => fetchPreset(kind, path, data);
    const url = p => imageUrl(kind, p);
    const d = modal();
    if (options.onClose) d.addEventListener('close', options.onClose, {once: true});
    const state = options.state ?? (node._styleState ??= {page: 0, query: '', category: ''});
    const multi = kind === 'accessory';
    // Draft state belongs to this dialog. Cancelling never edits the node.
    const draft = new Map();
    if (multi && Array.isArray(options.selected)) {
        for (const row of options.selected) {
            if (row && typeof row.id === 'string' && row.id && typeof row.prompt === 'string') {
                draft.set(rowKey(row), {...row});
            }
        }
    }
    let rows = [];
    let categoryGroups=new Map();
    const top = el('div', undefined, d);
    top.className='anima-head';
    el('h2', label + '一覧', top).className='anima-title';
    const topActions=el('div',undefined,top);topActions.className='anima-actions';
    button('＋ 新規登録', topActions, () => editor(),'anima-primary');
    button('最大化 / 復元', topActions, () => d.classList.toggle('anima-max'));
    button(multi ? 'キャンセル' : '閉じる', topActions, () => d.close(),'anima-quiet');
    const filters=el('div',undefined,d);filters.className='anima-filters';
    const search=el('input',undefined,filters);search.className='anima-search';
    search.placeholder=label+'・タグ検索';search.setAttribute('aria-label',label+'・タグ検索');search.value=state.query;
    const category=el('select',undefined,filters);category.className='anima-category';category.setAttribute('aria-label','カテゴリ');
    state.source ??= 'all';
    const sourceBar=el('div',undefined,filters);sourceBar.className='anima-source';
    const sourceButtons={};
    for(const [key,title] of [['all','すべて'],['standard','標準'],['user','自作'],['favorite','♥ お気に入り']]) {
        sourceButtons[key]=button(title,sourceBar,()=>{state.source=key;state.page=0;render();});
    }
    const resultCount=el('div','',d);resultCount.className='anima-result-count';resultCount.setAttribute('role','status');
    const grid=el('div',undefined,d);grid.className='anima-grid';
    const nav=el('div',undefined,d);nav.className='anima-nav';
    let summary, apply;
    if (multi) {
        const foot=el('div',undefined,d);foot.className='anima-foot';
        summary=el('div',undefined,foot);summary.className='anima-summary';
        const actions=el('div',undefined,foot);actions.className='anima-actions anima-end';
        button('全解除',actions,()=>{draft.clear();render();},'anima-quiet');
        button('キャンセル',actions,()=>d.close());
        apply=button('確定',actions,()=>{options.onSelect?.([...draft.values()]);d.close();},'anima-primary');
    }

    function zoom(p) {
        const z=modal('detail');
        const header=el('div',undefined,z);header.className='anima-head';
        el('h3',p.style+' / '+p.variant,header).className='anima-title';
        button('閉じる',header,()=>z.close(),'anima-quiet');
        const im=el('img',undefined,z);im.className='anima-zoom-image';im.alt=p.style;im.src=url(p);
        im.onerror=()=>{im.removeAttribute('src');im.alt='画像未登録';};
        el('p',p.prompt,z).className='anima-prompt';
    }
    function choose(p) {
        if (multi) {
            if (draft.has(rowKey(p))) draft.delete(rowKey(p));
            else draft.set(rowKey(p), {...p});
            render();
            return;
        }
        if (options.onSelect) options.onSelect(p);
        else {
            for (const [k, v] of Object.entries({preset_id: p.id, style_name: p.style, tags: p.prompt})) {
                const w = node.widgets.find(w => w.name === k);
                w.value = v;
                w.callback?.(v);
            }
            node._stylePreview = p;
            node._previewId = undefined;
            node.setDirtyCanvas(true, true);
        }
        d.close();
    }
    function updateSummary() {
        if (!multi) return;
        summary.replaceChildren();
        el('strong', draft.size + '件選択中', summary);
        for (const [id, row] of draft) {
            const chip = button('× ' + (row.style || id) + (row.variant > 1 ? ' / ' + row.variant : ''),
                summary, () => {draft.delete(id); render();},'anima-chip');
            chip.title = '選択解除';
            chip.setAttribute('aria-label', (row.style || id) + 'を選択解除');
        }
        apply.textContent = draft.size + '件を確定';
    }
    function render() {
        const q = state.query.toLowerCase();
        for(const [key,b] of Object.entries(sourceButtons)) b.setAttribute('aria-pressed',String(state.source===key));
        const filtered = rows.filter(p => (!state.category || categoryGroups.get(state.category)?.has(p.category_id))
            && (state.source==='all' || (state.source==='standard'&&!p.custom) || (state.source==='user'&&p.custom) || (state.source==='favorite'&&p.favorite))
            && `${p.style} ${p.category} ${p.prompt}`.toLowerCase().includes(q));
        const pages = Math.max(1, Math.ceil(filtered.length / 30));
        state.page = Math.max(0, Math.min(state.page, pages - 1));
        resultCount.textContent=filtered.length+'件'+(pages>1?'  /  '+(state.page+1)+' / '+pages+'ページ':'');
        grid.replaceChildren();
        nav.replaceChildren();
        if (!filtered.length) {
            const empty = el('p', rows.length ? '該当するプリセットがありません' :
                'プリセットがありません。「新規登録」から追加できます。', grid);
            empty.className='anima-empty';
        }
        for (const p of filtered.slice(state.page * 30, state.page * 30 + 30)) {
            const selected = multi && draft.has(rowKey(p));
            const card=el('div',undefined,grid);card.className='anima-card';card.dataset.selected=String(selected);
            const thumb=button('',card,()=>zoom(p),'anima-thumb');
            thumb.title=p.style+'（クリックで拡大）';thumb.setAttribute('aria-label',p.style+'を拡大');
            const img=el('img',undefined,thumb);img.src=url(p);img.alt=p.style;img.loading='lazy';
            img.onerror=()=>{img.removeAttribute('src');img.alt='画像未登録';};
            el('div',p.style+' / '+p.variant,thumb).className='anima-card-name';
            const heart=button(p.favorite?'♥':'♡',card,async()=>{
                heart.disabled=true;
                try {const result=await request('/favorite',{id:p.id,custom:p.custom===true,favorite:!p.favorite});p.favorite=result.favorite;render();}
                catch(e){alert(e.message);heart.disabled=false;}
            },'anima-heart');
            heart.title=p.favorite?'お気に入り解除':'お気に入り登録';
            heart.setAttribute('aria-label',heart.title);heart.setAttribute('aria-pressed',String(!!p.favorite));
            const pick=button(selected?'✓ 選択済み（解除）':'選択',card,()=>choose(p),'anima-choose'+(selected?' anima-primary':''));
            if(multi) pick.setAttribute('aria-pressed',String(selected));
            if(p.custom) {
                const actions=el('div',undefined,card);actions.className='anima-card-actions';
                button('編集',actions,()=>editor(p));
                button('削除',actions,async()=>{
                    if(confirm(p.style+' / '+p.variant+' を削除しますか？')){
                        try {
                            await request('/delete',{id:p.id});
                            if(multi) draft.delete(rowKey(p));
                            node._previewId=undefined;
                            node.setDirtyCanvas(true,true);
                            await load();
                        }catch(e){alert(e.message);}
                    }
                },'anima-danger');
            }
        }
        const go = n => {state.page = n; render();};
        button('前へ', nav, () => go(Math.max(0, state.page - 1))).disabled = state.page === 0;
        for(let i=0;i<pages;i++){
            const b=button(String(i+1),nav,()=>go(i),i===state.page?'anima-page-current':'');
            b.disabled=i===state.page;
            if(i===state.page)b.setAttribute('aria-current','page');
        }
        button('次へ', nav, () => go(Math.min(pages - 1, state.page + 1))).disabled = state.page === pages - 1;
        updateSummary();
    }
    async function load() {
        rows = await request('/presets');
        // A saved accessory selection can use a historical standard ID.
        // Resolve it for checkbox identity without replacing its saved prompt.
        if (multi) {
            const aliases = new Map();
            for (const row of rows) {
                if (!row.custom && Array.isArray(row.legacy_ids)) {
                    for (const old of row.legacy_ids) aliases.set(old, row);
                }
            }
            const selected = [...draft.values()];
            draft.clear();
            for (const saved of selected) {
                const canonical = !saved.custom && aliases.get(saved.id);
                const value = canonical ? {...saved, id: canonical.id, image: canonical.image} : saved;
                const key = rowKey(value);
                if (!draft.has(key)) draft.set(key, value);
            }
        }
        category.replaceChildren();
        const all = el('option', 'すべてのカテゴリ', category);
        all.value = '';
        const categories=new Map(), byName=new Map();
        categoryGroups=new Map();
        for(const p of [...rows].sort((a,b)=>Number(a.custom)-Number(b.custom)||(a.category_order??0)-(b.category_order??0))) {
            if(!byName.has(p.category)) {byName.set(p.category,p.category_id);categories.set(p.category_id,p);categoryGroups.set(p.category_id,new Set());}
            categoryGroups.get(byName.get(p.category)).add(p.category_id);
        }
        for(const [id,group] of categoryGroups) if(group.has(state.category)){state.category=id;break;}
        for (const p of categories.values()) {
            const o = el('option', p.category, category); o.value = p.category_id;
        }
        category.value = state.category;
        if (category.value !== state.category) state.category = '';
        render();
    }
    search.oninput = () => {state.query = search.value; state.page = 0; render();};
    category.onchange = () => {state.category = category.value; state.page = 0; render();};
    function editor(p) {
        const f=modal('editor');
        const header=el('div',undefined,f);header.className='anima-head';
        el('h3',p?'編集':'新規登録',header).className='anima-title';
        const form=el('div',undefined,f);form.className='anima-editor-form';
        const field=(label,value,type='text')=>{
            const l=el('label',label,form);l.className='anima-editor-field';
            const i=el(type==='textarea'?'textarea':'input',undefined,l);
            if(type!=='textarea')i.type=type;
            if(type!=='file')i.value=value??'';
            return i;
        };
        const name=field(label+'名',p?.style);
        const cat=field('カテゴリ',p?.category);
        const dl=el('datalist',undefined,form);dl.id='anima-categories-'+Math.random().toString(36).slice(2);
        cat.setAttribute('list',dl.id);
        for(const c of new Set(rows.map(x=>x.category)))el('option',undefined,dl).value=c;
        const variant=field('パターン番号',p?.variant??1,'number');variant.min=1;
        const tags=field('プロンプト',p?.prompt,'textarea');tags.rows=5;
        const colorEditor=(kind==='outfit'||kind==='accessory')?createColorTargetEditor(form,tags,p?.color_targets??[]):null;
        name.onchange=()=>{
            if(!p){
                const same=rows.filter(x=>x.custom&&x.style===name.value);
                variant.value=Math.max(0,...same.map(x=>x.variant))+1;
                if(same.length)cat.value=same[0].category;
            }
        };
        const file=field('サンプル画像','','file');file.accept='image/*';
        let chosen;
        const drop=el('div','画像をここにドラッグ＆ドロップ',form);drop.className='anima-drop';
        file.onchange=()=>{chosen=file.files[0];drop.textContent=chosen?.name||'画像をここにドラッグ＆ドロップ';};
        drop.ondragover=e=>{e.preventDefault();drop.dataset.over='true';};
        drop.ondragleave=()=>{drop.dataset.over='false';};
        drop.ondrop=e=>{e.preventDefault();drop.dataset.over='false';chosen=e.dataTransfer.files[0];drop.textContent=chosen?.name||'画像を指定';};
        const actions=el('div',undefined,form);actions.className='anima-actions anima-end';
        button('キャンセル',actions,()=>f.close());
        const saveButton=button('保存',actions,async()=>{
            saveButton.disabled=true;
            try{
                let image;
                if(chosen){
                    if(chosen.size>7000000)throw Error('画像は7MB以下にしてください');
                    const bitmap=await createImageBitmap(chosen);
                    const scale=Math.min(1,512/Math.max(bitmap.width,bitmap.height));
                    const canvas=document.createElement('canvas');
                    canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
                    const context=canvas.getContext('2d');context.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
                    image=canvas.toDataURL('image/webp',0.95).split(',')[1];
                }
                const color_targets=colorEditor?.value();
                await request('/save',{id:p?.id,style:name.value,category:cat.value,category_id:p?.category===cat.value?p?.category_id:undefined,variant:Number(variant.value),prompt:tags.value,image,...(colorEditor?{color_targets}:{})});
                f.close();node._previewId=undefined;node.setDirtyCanvas(true,true);await load();
            }catch(e){alert(e.message);}finally{saveButton.disabled=false;}
        },'anima-primary');
    }
    try{await load();}catch(e){d.close();alert(e.message);}}
app.registerExtension({name:'Anima.StyleSelector',async beforeRegisterNodeDef(nodeType,nodeData){const type=types[nodeData.name];if(!type)return;const [kind,label]=type;const old=nodeType.prototype.onNodeCreated;nodeType.prototype.onNodeCreated=function(){const result=old?.apply(this,arguments);const nameWidget=this.widgets?.find(w=>w.name==='style_name');if(nameWidget&&kind!=='style')nameWidget.label=label+'名';if(typeof this.addDOMWidget==='function'){
        installGalleryStyle();
        const wrap=el('div');wrap.className='anima-node-action';
        button('一覧表示',wrap,()=>gallery(this,kind,label),'anima-primary');
        wrap.addEventListener('pointerdown',e=>e.stopPropagation());
        wrap.addEventListener('mousedown',e=>e.stopPropagation());
        this.addDOMWidget('一覧表示','ANIMA_GALLERY_BUTTON',wrap,{serialize:false,hideOnZoom:false,getHeight:()=>38,getMinHeight:()=>38,getValue:()=>null,setValue:()=>{}});
    }else this.addWidget('button','一覧表示',null,()=>gallery(this,kind,label),{serialize:false});this.size=[Math.max(this.size[0],300),Math.max(this.size[1],320)];return result;};const draw=nodeType.prototype.onDrawForeground;nodeType.prototype.onDrawForeground=function(ctx){draw?.apply(this,arguments);if(this.flags.collapsed)return;const id=this.widgets?.find(w=>w.name==='preset_id')?.value;if(!id){this._previewId=undefined;this._stylePreview=null;this._previewImage=null;return;}if(this._previewId!==id){this._previewId=id;this._previewImage=null;this._stylePreview=null;fetchPreset(kind,'/presets').then(rows=>{const p=rows.find(x=>x.id===id);if(!p||this._previewId!==id)return;this._stylePreview=p;const im=new Image();im.onload=()=>{if(this._previewId===id){this._previewImage=im;this.setDirtyCanvas(true,true);}};im.src=imageUrl(kind,p);}).catch(()=>{});}const p=this._stylePreview;if(p?.id===id){ctx.fillStyle='#ddd';ctx.font='12px sans-serif';ctx.fillText(`パターン ${p.variant}`,12,this.size[1]-100);}const im=this._previewImage;if(im){const s=Math.min(80/im.width,80/im.height);ctx.drawImage(im,12,this.size[1]-85,im.width*s,im.height*s);}};}});
