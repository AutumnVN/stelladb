import { fetchJson } from '@/scripts/fetchJson.js';

export const BUILD_DATA_URLS = {
    charCfg: 'https://raw.githubusercontent.com/AutumnVN/ss-data/refs/heads/main/EN/bin/CharPotential.json',
    characterData: 'https://raw.githubusercontent.com/AutumnVN/ss-data/refs/heads/main/characterlite.json',
    word: 'https://raw.githubusercontent.com/AutumnVN/ss-data/refs/heads/main/word.json',
    discData: 'https://raw.githubusercontent.com/AutumnVN/ss-data/refs/heads/main/disc.json',
    noteCfg: 'https://raw.githubusercontent.com/AutumnVN/ss-data/refs/heads/main/EN/bin/SubNoteSkill.json',
    noteLang: 'https://raw.githubusercontent.com/AutumnVN/ss-data/refs/heads/main/EN/language/en_US/SubNoteSkill.json',
};

export async function fetchBuildPreviewData() {
    const [characterData, word, discData, noteCfg, noteLang] = await Promise.all([
        fetchJson(BUILD_DATA_URLS.characterData),
        fetchJson(BUILD_DATA_URLS.word),
        fetchJson(BUILD_DATA_URLS.discData),
        fetchJson(BUILD_DATA_URLS.noteCfg),
        fetchJson(BUILD_DATA_URLS.noteLang),
    ]);
    return { characterData, word, discData, noteCfg, noteLang };
}

let buildPreviewDataPromise;
export function loadBuildPreviewData() {
    buildPreviewDataPromise ??= fetchBuildPreviewData();
    return buildPreviewDataPromise;
}

function findPotentialDef(charObj, id) {
    for (const arr of Object.values(charObj.potential)) {
        for (const pot of arr) {
            if (pot.id === id) return pot;
        }
    }
    return null;
}

function escapeHtml(value) {
    return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
}

function sortPots(pots) {
    if (!pots || !pots.length) return [];
    const arr = Array.from(pots);
    if (arr.length >= 2 && Number(arr[0].Level) === 1 && Number(arr[1].Level) === 1) {
        const preserved = arr.slice(0, 2);
        const rest = arr.slice(2);
        rest.sort((a, b) => (Number(b.Level) || 0) - (Number(a.Level) || 0));
        return preserved.concat(rest);
    }
    arr.sort((a, b) => (Number(b.Level) || 0) - (Number(a.Level) || 0));
    return arr;
}

function formatDesc(desc, word) {
    function wordHtml(id) {
        const wordName = word[id].name;
        let wordDesc = word[id].desc;

        word[id].params.forEach((param, index) => {
            wordDesc = wordDesc.replaceAll(new RegExp(`&Param${index + 1}(?:_.*?)?&`, 'g'), param);
        });

        wordDesc = wordDesc.replace(/<color=#(.{6})>/g, '<color style="color:#$1">').replace(/\u000b/g, '<br />');

        return `<span class="word">
                ${wordName}
                ${word[id].icon ? `<span class="tooltip-icon"><img src="https://chino.is-a.dev/cdn-cgi/image/format=avif/https://raw.githubusercontent.com/AutumnVN/ssassets/refs/heads/main/export/assets/assetbundles/icon/zzzother/${word[id].icon}.webp" alt="${wordName}" title="${wordName}"/></span>` : ''}
            </span>`;
    }

    return desc
        .replace(/<color=#(.{6})>/g, '<color style="color:#$1">')
        .replace(/\u000b/g, '<br />')
        .replace(/##([^#]*?)#(\d{1,4})#/g, (match, name, id) => wordHtml(id))
        .replace(/#(\d{1,4})#([^#]*?)##/g, (match, id, name) => wordHtml(id));
}

export function renderBuildPreview(preset, { characterData, word, discData, noteCfg, noteLang }, { maxWidth = Infinity, characterLevels } = {}) {
    const unpack = preset.chars;
    const mainDiscs = preset.discs.slice(0, 3).filter((discId) => discId !== 0);
    const supportDiscs = preset.discs.slice(3, 6).filter((discId) => discId !== 0);
    const usedDiscs = [...mainDiscs, ...supportDiscs];
    const noteEntries = Object.entries(preset.notes)
        .map(([noteId, count]) => ({ id: +noteId, count }))
        .sort((a, b) => a.id - b.id);
    const hasDiscs = mainDiscs.length > 0 || supportDiscs.length > 0;
    const hasNotes = noteEntries.length > 0;
    const hasHarmony = hasDiscs || hasNotes;
    const noteNameToId = {};
    for (const [noteId, cfg] of Object.entries(noteCfg)) {
        noteNameToId[noteLang[cfg.Name]] = +noteId;
    }
    function harmonySkillLevel(skill) {
        if (!skill || !skill.requirements) return 0;
        for (let i = skill.requirements.length - 1; i >= 0; i--) {
            const req = skill.requirements[i];
            if (Object.entries(req).every(([name, count]) => (preset.notes[noteNameToId[name]] ?? 0) >= count)) return i + 1;
        }
        return 0;
    }
    const harmonyLevels = [0, 1].map((row) => [0, 1, 2].map((col) => {
        const disc = discData[preset.discs[col]];
        if (!disc) return 0;
        return harmonySkillLevel(row === 0 ? disc.secondarySkill1 : disc.secondarySkill2);
    }));

    const isValid =
        unpack.every((c) => characterData[c.CharId] && c.Potentials.every((p) => findPotentialDef(characterData[c.CharId], p.Id))) &&
        usedDiscs.every((discId) => discData[discId]) &&
        noteEntries.every((note) => noteCfg[note.id]);
    const characterNamesList = isValid ? unpack.map((c) => characterData[c.CharId].name).join(', ') : '';
    const levelCountSummary = isValid ? unpack.map((c) => c.Potentials.reduce((s, p) => s + p.Level, 0)).join('/') : '';
    const totalPotentialsLevel = isValid ? unpack.reduce((acc, c) => acc + c.Potentials.reduce((s, p) => s + p.Level, 0), 0) : 0;
    const mainDiscNames = isValid ? mainDiscs.map((discId) => discData[discId].name).join(' • ') : '';
    const supportDiscNames = isValid ? supportDiscs.map((discId) => discData[discId].name).join(' • ') : '';
    const desc = isValid
        ? [`${characterNamesList} • ${levelCountSummary} • ${totalPotentialsLevel} total`, mainDiscNames, supportDiscNames].filter(Boolean).join('\n')
        : 'Build preset id is not valid';

    if (!isValid) return { html: '', desc, isValid, width: 0 };

    const cols = 1;
    const rows = 3;
    const total = cols * rows;
    const chars = unpack.slice(0, total);
    const cells = Array.from({ length: total }).map((_, i) => chars[i] || null);
    const imgW = 120;
    const imgH = 153;
    const padding = 0;

    const maxPots = cells.length ? Math.max(...cells.map((c) => (c && c.Potentials ? c.Potentials.length : 0))) : 0;
    const nImages = 1 + maxPots;
    const cellW = imgW * nImages + padding * (nImages - 1);
    const cellH = imgH;

    const gridW = cellW * cols;

    const discSize = 112;
    const discGap = 12;
    const discGroupGap = 24;
    const mainDiscsW = mainDiscs.length ? mainDiscs.length * discSize + (mainDiscs.length - 1) * discGap : 0;
    const supportDiscsW = supportDiscs.length ? supportDiscs.length * discSize + (supportDiscs.length - 1) * discGap : 0;
    const discRowW = mainDiscsW + supportDiscsW + (mainDiscsW && supportDiscsW ? discGroupGap : 0);

    const noteSize = 56;
    const noteItemW = 96;
    const noteGap = 12;
    const noteRowW = noteEntries.length ? noteEntries.length * noteItemW + (noteEntries.length - 1) * noteGap : 0;

    const footerGap = 0;
    const harmonyColW = 36;
    const harmonyW = harmonyColW * 3;
    const harmonyGap = 16;
    const harmonyHeaderH = 20;
    const harmonyHeaderGap = 8;
    const harmonyRowH = 32;
    const harmonyRowGap = 6;
    const harmonyH = harmonyHeaderH + harmonyHeaderGap + harmonyRowH * 2 + harmonyRowGap;
    const harmonyTop = hasDiscs ? (discSize - harmonyH) / 2 : 0;
    const layoutW = Math.max(gridW, hasHarmony ? discRowW + (harmonyW + harmonyGap) * 2 : discRowW);
    const overallW = Math.max(layoutW, noteRowW);
    const fit = Math.min(1, maxWidth / overallW);
    const n = (value) => Math.round(value * fit * 100) / 100;
    const px = (value) => `${n(value)}px`;
    const preferBgUrl = 'https://chino.is-a.dev/cdn-cgi/image/format=avif/https://raw.githubusercontent.com/AutumnVN/ssassets/refs/heads/main/export/assets/assetbundles/ui/commonex/template/icon_common_rec_03.webp';
    const preferHeartUrl = 'https://chino.is-a.dev/cdn-cgi/image/format=avif/https://raw.githubusercontent.com/AutumnVN/ssassets/refs/heads/main/export/assets/assetbundles/ui/commonex/template/icon_common_rec_icon_02.webp';

    let html = '';

    html += `<div style="display:inline-block;max-width:100vw;width:${px(overallW)};">`;

    for (let i = 0; i < cells.length; i++) {
        const c = cells[i];
        const row = Math.floor(i / cols);
        const col = i % cols;
        const x0 = col * cellW;
        const y0 = row * cellH;
        if (!c) continue;

        const char = characterData[c.CharId];
        const charImg = char ? `https://chino.is-a.dev/cdn-cgi/image/format=avif/https://raw.githubusercontent.com/AutumnVN/ssassets/refs/heads/main/export/assets/assetbundles/icon/head/head_${c.CharId}01_XL.webp` : null;

        const scale = 1.1;
        const scaledW = Math.round(imgW * scale);
        const scaledH = Math.round(imgH * scale);
        const leftOffset = Math.round(-(scaledW - imgW) / 2);
        const topOffset = Math.round(-(scaledH - imgH) / 2);

        html += `<div style="width:${px(cellW)};height:${px(cellH)};display:block;margin:0 auto;">`;

        html += `<div style="width:${px(imgW)};height:${px(imgH)};overflow:hidden;position:relative;display:inline-block;">`;
        if (charImg) {
            const alt = char && char.name ? String(char.name).replace(/"/g, '&quot;') : '';
            const charLevel = characterLevels?.[c.CharId];
            const charTitle = charLevel != null ? `${char.name} Lv ${charLevel}` : char.name;
            html += `<a href="/trekker/${c.CharId}" class="tooltip" target="_blank" style="display:block;width:${px(imgW)};height:${px(imgH)};">`;
            html += `<img src="${charImg}" alt="${alt}" style="position:absolute;left:${px(leftOffset)};top:${px(topOffset)};width:${px(scaledW)};height:${px(scaledH)};object-fit:cover;display:block;" />`;
            html += `<div class="tooltip-text" style="position:fixed; z-index:727;">`;
            html += `<b style="display:block;margin-bottom:6px">${charTitle}</b>`;
            html += `<p style="margin:0">${char.star ? `<img src="/${char.star}star.png" alt="${char.star} stars" height="20" style="vertical-align:middle;margin:-1px 0;" />` : ''}<br />${char.element}${char.element ? ` <img src="/${char.element}.avif" alt="${char.element}" width="29" height="29" style="vertical-align:middle;margin:-6px -5px -6px 0;" />` : ''}<br />${char.class}${char.attackType ? ` <img src="/${char.attackType}.avif" alt="${char.attackType}" width="16" height="16" style="vertical-align:middle;" />` : ''}</p>`;
            html += `</div>`;
            html += `</a>`;
        }
        html += `</div>`;

        const potentials = sortPots(c.Potentials || []);
        for (let k = 0; k < potentials.length; k++) {
            const p = potentials[k];
            const potDef = findPotentialDef(char, p.Id);
            const potImg = `https://chino.is-a.dev/cdn-cgi/image/format=avif/https://raw.githubusercontent.com/AutumnVN/ssassets/refs/heads/main/potential/${p.Id}.webp`;
            const potName = String(potDef.name).replace(/</g, '&lt;');

            html += `<span class="tooltip small" style="display:inline-block;width:${px(imgW)};height:${px(imgH)};vertical-align:top;margin-left:${px(padding)};position:relative;">`;
            html += `<img src="${potImg}" alt="${potName}" width="${imgW}" height="${imgH}" style="object-fit:cover;display:block;width:${px(imgW)};height:${px(imgH)};" />`;
            if (!(k < 2 && p.Level === 1)) {
                const ff = "'MiSansLatin-Semibold', sans-serif";
                html += `<div style="position:absolute;left:${px(15)};top:0px;pointer-events:none;color:#568;font-size:${px(16)};font-family:${ff};">${p.Level}</div>`;
            }
            if (p.Prefer) {
                html += `<div style="position:absolute;right:${px(1)};top:${px(2)};width:${px(56)};height:${px(38)};pointer-events:none;">`;
                html += `<img src="${preferBgUrl}" alt="" width="56" height="38" style="display:block;width:${px(56)};height:${px(38)};" />`;
                html += `<img src="${preferHeartUrl}" alt="" width="30" height="25" style="position:absolute;left:${px(14)};top:${px(5)};display:block;width:${px(30)};height:${px(25)};" />`;
                html += `</div>`;
            }

            let potentialDesc = '';
            const potentialLevel = +p.Level;
            const skillLevel2 = 10;
            let result = potDef.desc;

            (potDef.params || []).forEach((paramSet, index) => {
                const splitted = String(paramSet).split('/');
                const paramValue = splitted.length === 13 ? (splitted[skillLevel2 - 1] ?? splitted[0]) : splitted.length === 9 ? (splitted[potentialLevel - 1] ?? splitted[0]) : splitted[0];
                result = result.replaceAll(new RegExp(`&Param${index + 1}(?:_.*?)?&`, 'g'), paramValue);
            });

            (potDef.hiddenParams || []).forEach((paramSet, index) => {
                const splitted = String(paramSet).split('/');
                const paramValue = splitted.length === 13 ? (splitted[skillLevel2 - 1] ?? splitted[0]) : splitted.length === 9 ? (splitted[potentialLevel - 1] ?? splitted[0]) : splitted[0];
                result = result.replaceAll(`&HiddenParam${index + 1}&`, paramValue);
            });

            potentialDesc = formatDesc(result, word);

            html += `<div class="tooltip-text" style="position:fixed; z-index: 727;">`;
            html += `<div style="font-weight:700;margin-bottom:6px">${potName} ${p.Level}</div>`;
            html += `<div>${potentialDesc}</div>`;
            html += `</div>`;
            html += `</span>`;
        }

        html += `</div>`;
    }

    if (hasHarmony) {
        const discImgUrl = (discId) => `https://chino.is-a.dev/cdn-cgi/image/format=avif/https://raw.githubusercontent.com/AutumnVN/ssassets/refs/heads/main/export/assets/assetbundles/icon/outfit/outfit_${String(discId).replace(/^.{2}/, '')}.webp`;

        html += `<div style="margin-top:${px(12)};width:${px(layoutW)};max-width:100%;margin-left:auto;margin-right:auto;display:grid;grid-template-columns:1fr ${px(discRowW)} 1fr;align-items:start;">`;

        html += `<div style="justify-self:center;width:100%;margin-top:${px(harmonyTop)};color:var(--muted);font-family:'MiSansLatin-Semibold',sans-serif;text-align:center;">`;
        html += `<div style="font-size:${px(harmonyHeaderH)};line-height:1;margin-bottom:${px(harmonyHeaderGap)};">potentials</div>`;
        html += `<div style="font-size:${px(20)};line-height:${px(harmonyRowH)};color:var(--text);white-space:nowrap;">${levelCountSummary.split('/').join(' / ')}</div>`;
        html += `<div style="font-size:${px(18)};line-height:${px(harmonyRowH)};color:var(--text);white-space:nowrap;">${totalPotentialsLevel} total</div>`;
        html += `</div>`;

        html += `<div style="display:flex;flex-direction:column;align-items:center;gap:${px(footerGap)};">`;

        if (hasDiscs) {
            html += `<div style="display:flex;align-items:center;justify-content:center;gap:${px(discGroupGap)};">`;

            const addDiscGroup = (discIds) => {
                if (!discIds.length) return;
                html += `<div style="display:flex;align-items:center;gap:${px(discGap)};">`;
                for (const discId of discIds) {
                    const disc = discData[discId];
                    const discName = escapeHtml(disc.name);
                    html += `<a href="/disc/${discId}" class="tooltip" target="_blank" style="display:block;flex:none;width:${px(discSize)};height:${px(discSize)};">`;
                    html += `<img src="${discImgUrl(discId)}" alt="${discName}" width="${discSize}" height="${discSize}" style="object-fit:cover;display:block;width:${px(discSize)};height:${px(discSize)};" />`;
                    html += `<div class="tooltip-text" style="position:fixed;z-index:727;">`;
                    html += `<b style="display:block;margin-bottom:6px">${discName}</b>`;
                    html += `<p style="margin:0">${disc.star}★ ${disc.element}<br />${escapeHtml(disc.mainSkill.name)}${disc.secondarySkill1 ? `<br />${escapeHtml(disc.secondarySkill1.name)}` : ''}${disc.secondarySkill2 ? `<br />${escapeHtml(disc.secondarySkill2.name)}` : ''}</p>`;
                    html += `</div></a>`;
                }
                html += `</div>`;
            };

            addDiscGroup(mainDiscs);
            addDiscGroup(supportDiscs);
            html += `</div>`;
        }

        if (hasNotes) {
            html += `<div style="display:flex;align-items:center;justify-content:center;gap:${px(noteGap)};width:max-content;">`;
            for (const note of noteEntries) {
                const cfg = noteCfg[note.id];
                const name = escapeHtml(noteLang[cfg.Name] ?? cfg.Name);
                const brief = escapeHtml(noteLang[cfg.BriefDesc] ?? cfg.BriefDesc);
                html += `<div class="tooltip" style="display:flex;align-items:center;gap:${px(8)};flex:none;width:${px(noteItemW)};">`;
                html += `<img src="https://chino.is-a.dev/cdn-cgi/image/format=avif/https://raw.githubusercontent.com/AutumnVN/ssassets/refs/heads/main/export/assets/assetbundles/icon/note/note_${note.id}_S.webp" alt="${name}" width="${noteSize}" height="${noteSize}" style="object-fit:cover;display:block;width:${px(noteSize)};height:${px(noteSize)};" />`;
                html += `<span style="color:var(--muted);font-size:${px(22)};line-height:1;">${note.count}</span>`;
                html += `<div class="tooltip-text" style="position:fixed;z-index:727;">`;
                html += `<b style="display:block;margin-bottom:6px">${name}</b>`;
                html += `<p style="margin:0">${brief}</p>`;
                html += `<p class="small" style="margin:6px 0 0">${note.count} total</p>`;
                html += `</div></div>`;
            }
            html += `</div>`;
        }

        html += `</div>`;
        html += `<div style="justify-self:center;width:${px(harmonyW)};margin-top:${px(harmonyTop)};color:var(--muted);font-family:'MiSansLatin-Semibold',sans-serif;text-align:center;">`;
        html += `<div style="font-size:${px(harmonyHeaderH)};line-height:1;margin-bottom:${px(harmonyHeaderGap)};">harmony</div>`;
        html += `<div style="display:grid;grid-template-columns:repeat(3,${px(harmonyColW)});row-gap:${px(harmonyRowGap)};font-size:${px(26)};line-height:${px(harmonyRowH)};text-align:center;color:var(--text);">`;
        for (const row of harmonyLevels) {
            for (const level of row) html += `<div>${level}</div>`;
        }
        html += `</div></div>`;
        html += `</div>`;
    }

    html += `</div>`;

    return { html, desc, isValid, width: n(overallW) };
}
