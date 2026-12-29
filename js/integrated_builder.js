import { app } from '../../scripts/app.js';
import { api } from '../../scripts/api.js';
import { gallery, imageUrl, colorSettings } from './style_selector.js';
import { colorSnapshot } from './color_tools.js';

const fields = [
    ['style', '画風'], ['outfit', '服装'],
    ['expression', '表情'], ['pose', '姿勢・動作'],
    ['camera', '視点'], ['framing', '撮影範囲'],
    ['composition', '画面構成'], ['effects', '特殊効果'], ['background', '背景'], ['lighting', '照明'], ['accessory', '装飾品'],
];
const textFields = ['quality', 'character', 'natural_text'];

function element(tag, parent, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    if (parent) parent.append(node);
    return node;
}
function text(value) { return typeof value === 'string' ? value : ''; }
function snapshot(row) {
    if (!row || typeof row !== 'object' || typeof row.prompt !== 'string') return null;
    return {
        id: text(row.id), style: text(row.style), prompt: row.prompt,
        category: text(row.category),
        variant: Number.isInteger(row.variant) && row.variant > 0 ? row.variant : 1,
        custom: row.custom === true, image: text(row.image),
        ...colorSnapshot(row),
    };
}
function accessorySnapshots(raw) {
    if (!Array.isArray(raw)) return [];
    const result = new Map();
    for (const row of raw) {
        const value = snapshot(row);
        if (value && value.id) { const key=(value.custom?"user:":"standard:")+value.id; if(!result.has(key)) result.set(key,value); }
    }
    return [...result.values()];
}
function normalize(raw) {
    let input = raw;
    if (typeof raw === 'string') {
        try { input = JSON.parse(raw); } catch { input = {}; }
    }
    if (!input || typeof input !== 'object' || Array.isArray(input)) input = {};
    const next = {quality: '', character: '', natural_text: '', selected: {}};
    for (const field of textFields) next[field] = text(input[field]);
    for (const [kind] of fields) {
        if (kind === 'accessory') {
            const rows = accessorySnapshots(input.selected?.[kind]);
            if (rows.length) next.selected[kind] = rows;
        } else {
            const row = snapshot(input.selected?.[kind]);
            if (row) next.selected[kind] = row;
        }
    }
    return next;
}
function validImage(row) {
    return typeof row.id === 'string' && !!row.id;
}
function fillAccessoryPreview(pick, rows) {
    pick.replaceChildren();
    if (!rows.length) {
        element('span', pick, 'apb-placeholder', '+');
        return;
    }
    const grid = element('div', pick, 'apb-mosaic');
    const cells = rows.length > 4 ? rows.slice(0, 3) : rows;
    grid.style.gridTemplateColumns = rows.length === 1 ? '1fr' : 'repeat(2,minmax(0,1fr))';
    grid.style.gridTemplateRows = rows.length <= 2 ? '1fr' : 'repeat(2,minmax(0,1fr))';
    for (const row of cells) {
        const cell = element('div', grid, 'apb-mosaic-cell');
        if (validImage(row)) {
            const img = element('img', cell);
            img.alt = row.style;
            img.draggable = false;
            img.addEventListener('error', () => {
                cell.replaceChildren();
                element('span', cell, 'apb-placeholder apb-missing', '画像未登録');
            }, {once: true});
            img.src = imageUrl('accessory', row);
        } else {
            element('span', cell, 'apb-placeholder apb-missing', '画像未登録');
        }
    }
    if (rows.length > 4) element('div', grid, 'apb-mosaic-more', '+' + (rows.length - 3));
}
// Display-only: never part of the serialized widget state or the prompt output.
function createPromptPreview(root) {
    const wrap = element('div', root, 'apb-field apb-prompt-preview');
    const heading = element('div', wrap, 'apb-preview-heading');
    element('span', heading, '', '生成プロンプト');
    const status = element('span', heading, 'apb-preview-status');
    status.setAttribute('role', 'status');
    const copy = element('button', heading, 'apb-preview-copy', 'コピー');
    copy.type = 'button';
    copy.disabled = true;
    const area = element('textarea', wrap, 'apb-preview-text');
    area.readOnly = true;
    area.spellcheck = false;
    area.setAttribute('aria-label', '生成プロンプト');
    let timer, controller, revision = 0, latestState, readyRevision = -1;

    function update(current) {
        const state = JSON.stringify(current);
        if (state === latestState) return;
        latestState = state;
        const requestRevision = ++revision;
        clearTimeout(timer);
        controller?.abort();
        readyRevision = -1;
        copy.disabled = true;
        area.value = '';
        status.textContent = '更新中…';
        timer = setTimeout(async () => {
            const signalOwner = new AbortController();
            controller = signalOwner;
            try {
                const response = await api.fetchApi('/anima_preset_selector/prompt-preview', {
                    method: 'POST', headers: {'Content-Type': 'application/json'},
                    body: JSON.stringify({state}), signal: signalOwner.signal,
                });
                if (requestRevision !== revision) return;
                if (!response.ok) throw new Error('HTTP ' + response.status);
                const result = await response.json();
                if (requestRevision !== revision) return;
                if (typeof result.prompt !== 'string') throw new Error('Invalid prompt');
                area.value = result.prompt;
                readyRevision = requestRevision;
                copy.disabled = !result.prompt;
                status.textContent = '';
            } catch (error) {
                if (requestRevision !== revision) return;
                status.textContent = '取得失敗';
                status.title = String(error.message ?? error);
                // Allow the next input/restoration to retry even if it has the same state.
                latestState = undefined;
            } finally {
                if (controller === signalOwner) controller = undefined;
            }
        }, 150);
    }
    copy.addEventListener('click', async () => {
        if (copy.disabled || readyRevision !== revision) return;
        const copiedRevision = revision;
        const value = area.value;
        let ok = false;
        try {
            // Clipboard API requires a secure context; remote HTTP clients use the fallback.
            if (navigator.clipboard?.writeText) {
                await navigator.clipboard.writeText(value);
                ok = true;
            }
        } catch {}
        if (copiedRevision !== revision) return;
        if (!ok) {
            area.focus();
            area.select();
            try { ok = document.execCommand('copy'); } catch {}
        }
        status.textContent = ok ? 'コピー済み' : 'Ctrl+Cでコピー';
    });
    return {update};
}

function installStyle() {
    if (document.getElementById('anima-integrated-builder-css')) return;
    const css = element('style', document.head);
    css.id = 'anima-integrated-builder-css';
    css.textContent = `
.apb-root{--apb-surface:var(--comfy-input-bg,#20242d);--apb-border:var(--border-color,#3c4352);--apb-accent:#8ba7ff;box-sizing:border-box;width:100%;height:100%;min-width:0;padding:4px;overflow:auto;color:var(--input-text,#edf0f5);font:12px/1.35 system-ui,-apple-system,"Segoe UI",sans-serif;display:flex;flex-direction:column;gap:7px;pointer-events:auto;scrollbar-color:#50596c transparent}
.apb-root *{box-sizing:border-box}
.apb-field{display:flex;flex-direction:column;gap:4px;flex:none;min-width:0}
.apb-field>span{font-size:12px;font-weight:550;line-height:15px;color:var(--descrip-text,#d4d9e4)}
.apb-field textarea{display:block;width:100%;min-width:0;min-height:32px;height:38px;flex:none;resize:vertical;overflow:auto;border:1px solid var(--apb-border);border-radius:8px;padding:6px 8px;background:var(--apb-surface);color:var(--input-text,#edf0f5);font:12px/1.4 system-ui,sans-serif;scrollbar-color:#50596c transparent}
.apb-field textarea:focus{outline:none;border-color:var(--apb-accent);box-shadow:0 0 0 1px var(--apb-accent)}
.apb-field textarea.apb-tall{min-height:36px;height:48px}
.apb-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px;flex:none;align-items:start}
.apb-card{display:flex;flex-direction:column;gap:4px;min-width:0}
.apb-heading{display:flex;align-items:center;justify-content:space-between;gap:3px;min-height:20px;min-width:0}
.apb-heading>span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:11px;font-weight:550}
.apb-clear{font:15px/1 system-ui,sans-serif;padding:0;display:flex;align-items:center;justify-content:center;width:20px;height:20px;flex:none;background:var(--apb-surface);border:1px solid var(--apb-border);color:inherit;border-radius:6px;cursor:pointer}
.apb-clear:disabled{opacity:.3;cursor:default}
.apb-clear:hover:not(:disabled){color:#ff95a4;border-color:#ad6070}
.apb-pick{width:100%;padding:0;aspect-ratio:1/1;display:grid;place-items:center;overflow:hidden;position:relative;background:var(--apb-surface);border:1px solid var(--apb-border);border-radius:9px;color:inherit;cursor:pointer;transition:border-color .12s,box-shadow .12s}
.apb-pick:hover,.apb-pick:focus-visible{outline:none;border-color:var(--apb-accent);box-shadow:inset 0 0 0 1px var(--apb-accent)}
.apb-pick img{width:100%;height:100%;object-fit:contain;display:block;position:absolute;inset:0}
.apb-placeholder{font-size:24px;line-height:1;color:var(--descrip-text,#b0bad0);padding:4px;text-align:center}
.apb-placeholder.apb-missing{font-size:11px}
.apb-mosaic{position:absolute;inset:0;display:grid;gap:2px;overflow:hidden}
.apb-mosaic-cell,.apb-mosaic-more{display:grid;place-items:center;min-width:0;min-height:0;overflow:hidden;background:var(--apb-surface)}
.apb-pick .apb-mosaic img{position:static;inset:auto;width:100%;height:100%;min-height:0;min-width:0;object-fit:contain}
.apb-mosaic-more{font-size:16px;color:var(--input-text,#edf0f5)}
.apb-preview-heading{display:flex;align-items:center;gap:6px;min-height:26px;font-size:12px;font-weight:550;color:var(--descrip-text,#d4d9e4)}
.apb-preview-heading>span:first-child{flex:none}
.apb-preview-status{margin-left:auto;font-size:10px;font-weight:400;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.apb-preview-copy{color:inherit;background:var(--apb-surface);border:1px solid var(--apb-border);border-radius:7px;padding:4px 10px;font:11px system-ui,sans-serif;cursor:pointer;flex:none}
.apb-preview-copy:hover:not(:disabled){border-color:var(--apb-accent);color:var(--apb-accent)}
.apb-preview-copy:disabled{opacity:.4;cursor:default}
.apb-field textarea.apb-preview-text{height:80px;min-height:48px;overflow:auto;resize:vertical;cursor:text}
.apb-name{font-size:11px;line-height:15px;min-height:15px;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.apb-clear:focus-visible,.apb-preview-copy:focus-visible{outline:2px solid var(--apb-accent);outline-offset:1px}
.apb-color-button{display:flex;align-items:center;justify-content:center;gap:6px;width:100%;min-height:34px;flex:none;padding:6px 8px;border-radius:8px;border:1px solid var(--apb-border);background:var(--apb-surface);color:var(--input-text,#edf0f5);font:12px/1.3 system-ui,sans-serif;font-weight:550;cursor:pointer}
.apb-color-button:hover:not(:disabled),.apb-color-button:focus-visible{outline:none;border-color:var(--apb-accent);color:var(--apb-accent)}
.apb-color-button:disabled{opacity:.4;cursor:default}

`;
}
function createGridWidget(node, inputName, inputData) {
    installStyle();
    let current = normalize(inputData?.[1]?.default ?? '{}');
    let widget;
    const root = element('div', null, 'apb-root');
    const controls = {};
    const cards = {};
    const galleryStates = {};
    let galleryOpen = false;

    function dirty() {
        node.setDirtyCanvas?.(true, true);
        node.graph?.change?.();
    }
    function commit() {
        // Assign through the DOM widget so ComfyUI's value store receives the update.
        if (widget) widget.value = JSON.stringify(current);
        dirty();
        renderColorButton();
        promptPreview.update(current);
    }
    function makeText(name, label, tall=false) {
        const wrap = element('label', root, 'apb-field');
        element('span', wrap, '', label);
        const area = element('textarea', wrap, tall ? 'apb-tall' : '');
        area.setAttribute('aria-label', label);
        area.value = current[name];
        area.spellcheck = false;
        area.addEventListener('input', () => {
            current[name] = area.value;
            commit();
        });
        controls[name] = area;
    }
    makeText('quality', '品質タグ');
    const grid = element('div', root, 'apb-grid');
    for (const [kind,label] of fields) {
        const card = element('div', grid, 'apb-card');
        const heading = element('div', card, 'apb-heading');
        element('span', heading, '', label);
        const clear = element('button', heading, 'apb-clear', '×');
        clear.type = 'button';
        clear.title = label + 'の選択解除';
        clear.setAttribute('aria-label', clear.title);
        const pick = element('button', card, 'apb-pick');
        pick.type = 'button';
        pick.setAttribute('aria-label', label + 'を選択');
        const name = element('div', card, 'apb-name');
        cards[kind] = {pick, clear, name, label};
        clear.addEventListener('click', () => {
            delete current.selected[kind];
            renderCard(kind);
            commit();
        });
        pick.addEventListener('click', async () => {
            if (galleryOpen) return;
            galleryOpen = true;
            const state = galleryStates[kind] ??= {page:0,query:'',category:''};
            try {
                // Wait for the dialog to close, not merely for its initial fetch.
                await new Promise((resolve,reject) => {
                    gallery(node,kind,label,{
                        state,
                        selected: kind === 'accessory' ? current.selected[kind] ?? [] : undefined,
                        onSelect(row) {
                            if (kind === 'accessory') {
                                const values = accessorySnapshots(row);
                                if (values.length) current.selected[kind] = values;
                                else delete current.selected[kind];
                            } else {
                                const old=current.selected[kind];
                                const same=kind==='outfit'&&old&&old.id===row.id&&old.custom===(row.custom===true)&&old.prompt===row.prompt;
                                const value=snapshot(same?{...row,...colorSnapshot(old)}:row);
                                if(value)current.selected[kind]=value;
                            }
                            renderCard(kind);
                            commit();
                        },
                        onClose: resolve,
                    }).catch(reject);
                });
            } catch (error) {
                alert(error.message ?? String(error));
            } finally {
                galleryOpen = false;
            }
        });
    }
    const colorButton=element('button',root,'apb-color-button','衣装・装飾品の色指定');
    colorButton.type='button';
    function colorSelections(){
        const selected=[];
        if(current.selected.outfit)selected.push({kind:'outfit',row:current.selected.outfit});
        for(const row of current.selected.accessory??[])selected.push({kind:'accessory',row});
        return selected;
    }
    function renderColorButton(){
        const selected=colorSelections();
        const count=selected.reduce((n,x)=>n+Object.values(x.row.colors??{}).filter(Boolean).length,0);
        colorButton.disabled=!selected.length;
        colorButton.textContent='衣装・装飾品の色指定'+(count?'（'+count+'項目）':'');
    }
    colorButton.addEventListener('click',async()=>{
        if(galleryOpen||colorButton.disabled)return;
        galleryOpen=true;
        try{
            await new Promise((resolve,reject)=>{
                colorSettings(colorSelections(),draft=>{
                    const outfit=draft.find(x=>x.kind==='outfit');
                    if(outfit)current.selected.outfit=snapshot(outfit.row);
                    const accessories=accessorySnapshots(draft.filter(x=>x.kind==='accessory').map(x=>x.row));
                    if(accessories.length)current.selected.accessory=accessories;
                    else delete current.selected.accessory;
                    renderCard('outfit');renderCard('accessory');commit();
                },resolve).catch(reject);
            });
        }catch(error){alert(error.message??String(error));}
        finally{galleryOpen=false;}
    });
    makeText('character', '人物・容姿', true);
    makeText('natural_text', '自然文', true);
    const promptPreview = createPromptPreview(root);

    function renderCard(kind) {
        const {pick, clear, name, label} = cards[kind];
        const row = current.selected[kind];
        if (kind === 'accessory') {
            const rows = accessorySnapshots(row);
            clear.disabled = !rows.length;
            name.textContent = rows.length ? rows.length + '件選択中' : '未選択';
            name.title = rows.map(r => r.style).join('、');
            pick.title = rows.length ? name.title : label + 'を選択';
            fillAccessoryPreview(pick, rows);
            return;
        }
        pick.replaceChildren();
        clear.disabled = !row;
        name.textContent = row ? row.style + (row.variant > 1 ? ' / '+row.variant : '') : '未選択';
        name.title = row ? row.style + ' / ' + row.variant : '';
        pick.title = row ? row.style + '\n' + row.prompt : label+'を選択';
        if (row && validImage(row)) {
            const img = element('img', pick);
            img.alt = row.style;
            img.draggable = false;
            img.addEventListener('error', () => {
                img.remove();
                if (!pick.hasChildNodes()) element('span', pick, 'apb-placeholder apb-missing', '画像未登録');
            }, {once:true});
            img.src = imageUrl(kind,row);
        } else {
            element('span', pick, row ? 'apb-placeholder apb-missing' : 'apb-placeholder', row ? '画像未登録' : '+');
        }
    }
    function render() {
        for (const field of textFields) {
            if (controls[field].value !== current[field]) controls[field].value = current[field];
        }
        for (const [kind] of fields) renderCard(kind);
        renderColorButton();
        promptPreview.update(current);
    }
    function restore(raw) {
        const next = normalize(raw);
        // Do not recreate DOM on ordinary keystrokes or identical store writes.
        if (JSON.stringify(next) === JSON.stringify(current)) return;
        current = next;
        render();
    }
    // Persist layout in the LiteGraph node properties, not in the API prompt state.
    const resizable = [...root.querySelectorAll('textarea')];
    const heightKeys = ['quality', 'character', 'natural_text', 'prompt_preview'];
    const initialHeights = [38,48,48,80];
    const minimumHeights = [32,36,36,48];
    const layoutProperty = 'anima_textarea_heights';
    let heights = initialHeights.slice();
    let textareaDelta=0;
    let resizeFrame=0;
    let resizeObserver;
    function preferredHeight() {
        const width=Math.max(320,node.size?.[0]||440);
        const rows=Math.ceil(fields.length/4);
        return Math.ceil((width-42)*rows/4+483+46*(rows-2)+textareaDelta);
    }
    function normalizedHeights(raw) {
        return heightKeys.map((key,i)=>{
            const n=raw?.[key];
            return typeof n==='number' && Number.isFinite(n)
                ? Math.max(minimumHeights[i],Math.round(n)) : initialHeights[i];
        });
    }
    function layoutSnapshot() {
        return Object.fromEntries(heightKeys.map((key,i)=>[key,heights[i]]));
    }
    function rememberLayout() {
        node.properties ??= {};
        node.properties[layoutProperty]=layoutSnapshot();
    }
    function measureHeights() {
        if(!root.isConnected) return null;
        const measured=resizable.map(area=>area.offsetHeight);
        return measured.every(h=>h>0) ? measured : null;
    }
    function trackHeights(measured) {
        if(!measured || measured.every((h,i)=>h===heights[i])) return false;
        heights=measured;
        textareaDelta=heights.reduce((total,h,i)=>total+h-initialHeights[i],0);
        rememberLayout();
        return true;
    }
    function ensureNodeHeight(delta=0) {
        if(!node.size || node.size.length<2) return;
        const width=node.size[0];
        const height=Math.max(preferredHeight()+35,Math.round(node.size[1]+delta));
        if(height===node.size[1]) return;
        if(typeof node.setSize==='function')node.setSize([width,height]);
        else node.size=[width,height];
    }
    function syncTextAreaSize() {
        resizeFrame=0;
        if(!widget) return;
        const oldDelta=textareaDelta;
        if(!trackHeights(measureHeights())) return;
        ensureNodeHeight(textareaDelta-oldDelta);
        node.setDirtyCanvas?.(true,true);
        node.graph?.change?.();
    }
    function requestTextAreaSize() {
        if(!resizeFrame)resizeFrame=requestAnimationFrame(syncTextAreaSize);
    }
    function restoreLayout(raw) {
        heights=normalizedHeights(raw);
        textareaDelta=heights.reduce((total,h,i)=>total+h-initialHeights[i],0);
        for(let i=0;i<resizable.length;i++)resizable[i].style.height=heights[i]+'px';
        if(raw && typeof raw==='object')rememberLayout();
    }
    function observeTextAreas() {
        restoreLayout(node.properties?.[layoutProperty]);
        // LiteGraph restores node properties separately from the serialized widgets.
        const previousConfigure=node.onConfigure;
        node.onConfigure=function(info){
            const result=previousConfigure?.apply(this,arguments);
            restoreLayout(info?.properties?.[layoutProperty]);
            ensureNodeHeight();
            requestTextAreaSize();
            return result;
        };
        const previousSerialize=node.onSerialize;
        node.onSerialize=function(info){
            const result=previousSerialize?.apply(this,arguments);
            // Capture a just-finished resize even if its observer has not run yet.
            const oldDelta=textareaDelta;
            if(trackHeights(measureHeights()))ensureNodeHeight(textareaDelta-oldDelta);
            rememberLayout();
            if(info){
                info.properties={...info.properties,[layoutProperty]:layoutSnapshot()};
                // The size may have been copied before onSerialize ran.
                if(Array.isArray(info.size) && node.size)info.size=[...node.size];
            }
            return result;
        };
        if(typeof ResizeObserver!=='undefined'){
            resizeObserver=new ResizeObserver(requestTextAreaSize);
            for(const area of resizable)resizeObserver.observe(area);
        }else{
            root.addEventListener('pointerup',requestTextAreaSize);
            root.addEventListener('mouseup',requestTextAreaSize);
        }
        const previousRemove=node.onRemoved;
        node.onRemoved=function(){
            resizeObserver?.disconnect();
            if(resizeFrame)cancelAnimationFrame(resizeFrame);
            root.removeEventListener('pointerup',requestTextAreaSize);
            root.removeEventListener('mouseup',requestTextAreaSize);
            return previousRemove?.apply(this,arguments);
        };
    }
    // Prevent node drags/shortcuts while operating form controls without
    // blocking normal pointer activation or textarea typing.
    for (const event of ['pointerdown','mousedown','keydown','keyup','dblclick']) {
        root.addEventListener(event, e => e.stopPropagation());
    }
    root.addEventListener('wheel', e => {
        if (root.scrollHeight > root.clientHeight || e.target.tagName === 'TEXTAREA') e.stopPropagation();
    });
    widget = node.addDOMWidget(inputName,'ANIMA_PRESET_STATE',root,{
        getValue: () => JSON.stringify(current),
        setValue: restore,
        serialize: true,
        hideOnZoom: false,
        getHeight: preferredHeight,
        getMinHeight: preferredHeight,
    });
    observeTextAreas();
    render();
    return {widget, minWidth: 440, minHeight: preferredHeight()+35};
}

// Independent accessory selector uses the same multi-select dialog and
// serializes complete snapshots, so API execution does not depend on the catalogue.
function createAccessoryWidget(node, inputName, inputData) {
    installStyle();
    let current = [];
    let widget;
    let galleryOpen = false;
    const root = element('div', null, 'apb-root');
    const card = element('div', root, 'apb-card');
    const heading = element('div', card, 'apb-heading');
    element('span', heading, '', '装飾品');
    const clear = element('button', heading, 'apb-clear', '×');
    clear.type = 'button';
    clear.title = '全解除';
    const pick = element('button', card, 'apb-pick');
    pick.type = 'button';
    pick.setAttribute('aria-label', '装飾品を選択');
    const name = element('div', card, 'apb-name');
    const state = {page: 0, query: '', category: ''};
    function render() {
        clear.disabled = !current.length;
        name.textContent = current.length ? current.length + '件選択中' : '未選択';
        name.title = current.map(r => r.style).join('、');
        pick.title = name.title || '装飾品を選択';
        fillAccessoryPreview(pick, current);
    }
    function restore(value) {
        let rows = value;
        if (typeof value === 'string') {
            try {rows = JSON.parse(value);} catch {rows = [];}
        }
        const next = accessorySnapshots(rows);
        if (JSON.stringify(next) === JSON.stringify(current)) return;
        current = next;
        render();
    }
    function commit() {
        if (widget) widget.value = JSON.stringify(current);
        node.setDirtyCanvas?.(true, true);
        node.graph?.change?.();
    }
    clear.addEventListener('click', () => {current = []; render(); commit();});
    pick.addEventListener('click', async () => {
        if (galleryOpen) return;
        galleryOpen = true;
        try {
            await new Promise((resolve, reject) => {
                gallery(node, 'accessory', '装飾品', {
                    state, selected: current,
                    onSelect(rows) {current = accessorySnapshots(rows); render(); commit();},
                    onClose: resolve
                }).catch(reject);
            });
        } catch (error) {
            alert(error.message ?? String(error));
        } finally {galleryOpen = false;}
    });
    for (const event of ['pointerdown','mousedown','keydown','keyup','dblclick']) {
        root.addEventListener(event, e => e.stopPropagation());
    }
    const height = () => Math.max(180, (node.size?.[0] || 260) + 40);
    restore(inputData?.[1]?.default ?? '[]');
    widget = node.addDOMWidget(inputName, 'ANIMA_ACCESSORY_STATE', root, {
        getValue: () => JSON.stringify(current),
        setValue: restore,
        serialize: true,
        hideOnZoom: false,
        getHeight: height,
        getMinHeight: height
    });
    render();
    return {widget, minWidth: 240, minHeight: height() + 35};
}

app.registerExtension({
    name: 'Anima.IntegratedPromptBuilder',
    getCustomWidgets() {
        return {ANIMA_PRESET_STATE: createGridWidget, ANIMA_ACCESSORY_STATE: createAccessoryWidget};
    },
});
