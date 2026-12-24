import { Resvg, initWasm } from '@resvg/resvg-wasm';

import { unpackBuildData } from '@/scripts/potentialPack.js';
import { fetchJson } from '@/scripts/fetchJson.js';
import wasmModule from '@/scripts/resvg.wasm?module';
import { Buffer } from 'buffer';

export const prerender = false;

let wasmInitialized = false;

export async function initWasmOnce() {
    if (wasmInitialized) return;
    try {
        await initWasm(wasmModule);
        wasmInitialized = true;
    } catch (e) {
        console.error(e);
    }
}

const DATA_URL = 'https://raw.githubusercontent.com/AutumnVN/ss-data/refs/heads/main/EN/bin/CharPotential.json';
const DISC_URL = 'https://raw.githubusercontent.com/AutumnVN/ss-data/refs/heads/main/disc.json';
const NOTE_URL = 'https://raw.githubusercontent.com/AutumnVN/ss-data/refs/heads/main/EN/bin/SubNoteSkill.json';
const NOTE_LANG_URL = 'https://raw.githubusercontent.com/AutumnVN/ss-data/refs/heads/main/EN/language/en_US/SubNoteSkill.json';
const PREFER_BG_URL = 'https://raw.githubusercontent.com/AutumnVN/ssassets/refs/heads/main/export/assets/assetbundles/ui/commonex/template/icon_common_rec_03.webp';
const PREFER_HEART_URL = 'https://raw.githubusercontent.com/AutumnVN/ssassets/refs/heads/main/export/assets/assetbundles/ui/commonex/template/icon_common_rec_icon_02.webp';

export async function GET({ params, request }) {
    const id = Array.isArray(params.id) ? params.id.join('/') : params.id;
    const wasmPromise = initWasmOnce();

    const [charCfg, discData, noteCfg, noteLang] = await Promise.all([
        fetchJson(DATA_URL),
        fetchJson(DISC_URL),
        fetchJson(NOTE_URL),
        fetchJson(NOTE_LANG_URL),
    ]);

    const preset = unpackBuildData(id, charCfg);
    if (!preset) return new Response('Not found', { status: 404 });

    const unpack = preset.chars;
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
    const gridH = cellH * rows;

    const mainDiscs = preset.discs.slice(0, 3).filter((discId) => discId !== 0);
    const supportDiscs = preset.discs.slice(3, 6).filter((discId) => discId !== 0);
    const noteEntries = Object.entries(preset.notes)
        .map(([noteId, count]) => ({ id: +noteId, count }))
        .sort((a, b) => a.id - b.id);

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

    const potLevels = unpack.map((c) => c.Potentials.reduce((s, p) => s + p.Level, 0)).join(' / ');
    const potTotal = unpack.reduce((acc, c) => acc + c.Potentials.reduce((s, p) => s + p.Level, 0), 0);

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

    const hasDiscs = discRowW > 0;
    const hasNotes = noteRowW > 0;
    const hasHarmony = hasDiscs || hasNotes;
    const footerGap = 0;
    const footerH = (hasDiscs ? discSize : 0) + (hasDiscs && hasNotes ? footerGap : 0) + (hasNotes ? noteSize : 0);
    const footerTop = 12;
    const harmonyColW = 36;
    const harmonyW = harmonyColW * 3;
    const harmonyGap = 16;
    const harmonyHeaderH = 20;
    const harmonyHeaderGap = 8;
    const harmonyRowH = 32;
    const harmonyRowGap = 6;
    const harmonyH = harmonyHeaderH + harmonyHeaderGap + harmonyRowH * 2 + harmonyRowGap;
    const layoutW = Math.max(gridW, hasHarmony ? discRowW + (harmonyW + harmonyGap) * 2 : discRowW);

    const svgW = Math.max(layoutW, noteRowW);
    const svgH = gridH + (footerH ? footerTop + footerH : 0);
    const gridX = (svgW - gridW) / 2;
    const discStartX = (svgW - discRowW) / 2;
    const noteStartX = (svgW - noteRowW) / 2;
    const discY = gridH + footerTop;
    const noteY = discY + (hasDiscs ? discSize + (hasNotes ? footerGap : 0) : 0);

    const imageUrls = new Set();
    for (let i = 0; i < cells.length; i++) {
        const c = cells[i];
        if (!c) continue;
        imageUrls.add(`https://raw.githubusercontent.com/AutumnVN/ssassets/refs/heads/main/export/assets/assetbundles/icon/head/head_${c.CharId}01_XL.webp`);
        const potentials = sortPots(c.Potentials || []);
        for (const p of potentials) {
            imageUrls.add(`https://raw.githubusercontent.com/AutumnVN/ssassets/refs/heads/main/potential/${p.Id}.webp`);
        }
        if (potentials.some((p) => p.Prefer)) {
            imageUrls.add(PREFER_BG_URL);
            imageUrls.add(PREFER_HEART_URL);
        }
    }
    for (const discId of preset.discs) {
        if (discId === 0) continue;
        imageUrls.add(`https://raw.githubusercontent.com/AutumnVN/ssassets/refs/heads/main/export/assets/assetbundles/icon/outfit/outfit_${String(discId).replace(/^.{2}/, '')}.webp`);
    }
    for (const note of noteEntries) {
        imageUrls.add(`https://raw.githubusercontent.com/AutumnVN/ssassets/refs/heads/main/export/assets/assetbundles/icon/note/note_${note.id}_S.webp`);
    }

    const urlToData = {};
    if (imageUrls.size) {
        const fetched = await Promise.all([...imageUrls].map(async (url) => {
            try {
                const r = await fetch(`https://wsrv.nl/?url=${encodeURIComponent(url)}&output=png`);
                if (!r.ok) return [url, null];
                const contentType = r.headers.get('content-type').split(';')[0].trim();
                const ab = await r.arrayBuffer();
                return [url, `data:${contentType};base64,${Buffer.from(new Uint8Array(ab)).toString('base64')}`];
            } catch (e) {
                return [url, null];
            }
        }));
        for (const [u, d] of fetched) if (d) urlToData[u] = d;
    }

    const woff2 = await fetch(new URL('/MiSansLatin-Semibold.woff2', request.url));
    const ab = await woff2.arrayBuffer();
    const b64 = Buffer.from(new Uint8Array(ab)).toString('base64');
    const embeddedFontStyle = `@font-face{font-family:'MiSansLatin-Semibold'; src: url(data:font/woff2;base64,${b64}) format('woff2');}`;
    const fontBuffers = [new Uint8Array(ab)];


    let svg = `<?xml version="1.0" encoding="UTF-8"?>\n`;
    svg += `<svg xmlns="http://www.w3.org/2000/svg" width="${svgW}" height="${svgH}" viewBox="0 0 ${svgW} ${svgH}">`;
    if (embeddedFontStyle) svg += `<defs><style type="text/css"><![CDATA[${embeddedFontStyle}]]></style></defs>`;
    svg += `<rect x="0" y="0" width="${svgW}" height="${svgH}" fill="#111"/>`;

    for (let i = 0; i < cells.length; i++) {
        const c = cells[i];
        const row = Math.floor(i / cols);
        const col = i % cols;
        const x0 = gridX + col * cellW;
        const y0 = row * cellH;
        if (!c) continue;

        const charUrl = `https://raw.githubusercontent.com/AutumnVN/ssassets/refs/heads/main/export/assets/assetbundles/icon/head/head_${c.CharId}01_XL.webp`;
        const charImg = urlToData[charUrl] || charUrl;

        const scale = 1.1;
        const scaledW = Math.round(imgW * scale);
        const scaledH = Math.round(imgH * scale);
        const charX = x0 - (scaledW - imgW) / 2;
        const charY = y0 - (scaledH - imgH) / 2;

        svg += `<image href="${charImg}" x="${charX}" y="${charY}" width="${scaledW}" height="${scaledH}" preserveAspectRatio="xMidYMid slice" style="pointer-events:none;"/>`;

        svg += `<rect x="${x0}" y="${y0}" width="${imgW}" height="${imgH}" fill="transparent" />`;

        const potentials = sortPots(c.Potentials || []);
        for (let k = 0; k < potentials.length; k++) {
            const p = potentials[k];
            const potUrl = `https://raw.githubusercontent.com/AutumnVN/ssassets/refs/heads/main/potential/${p.Id}.webp`;
            const potImg = urlToData[potUrl] || potUrl;
            const px = x0 + (imgW + padding) * (k + 1);
            const py = y0;

            svg += `<image href="${potImg}" x="${px}" y="${py}" width="${imgW}" height="${imgH}" preserveAspectRatio="xMidYMid slice"/>`;

            if (!(k < 2 && p.Level === 1)) {
                const ff = embeddedFontStyle ? "'MiSansLatin-Semibold', sans-serif" : 'sans-serif';
                svg += `<text x="${px + 15}" y="${py + 16}" style="pointer-events:none; fill:#568; font-size:16px; font-family:${ff};">${p.Level}</text>`;
            }
            if (p.Prefer) {
                const bg = urlToData[PREFER_BG_URL] || PREFER_BG_URL;
                const heart = urlToData[PREFER_HEART_URL] || PREFER_HEART_URL;
                const badgeX = px + imgW - 57;
                const badgeY = py + 2;
                svg += `<image href="${bg}" x="${badgeX}" y="${badgeY}" width="56" height="38" preserveAspectRatio="none"/>`;
                svg += `<image href="${heart}" x="${badgeX + 14}" y="${badgeY + 5}" width="30" height="25" preserveAspectRatio="none"/>`;
            }
        }
    }

    if (hasDiscs) {
        let discX = discStartX;
        for (const discId of mainDiscs) {
            const discUrl = `https://raw.githubusercontent.com/AutumnVN/ssassets/refs/heads/main/export/assets/assetbundles/icon/outfit/outfit_${String(discId).replace(/^.{2}/, '')}.webp`;
            const discImg = urlToData[discUrl] || discUrl;
            svg += `<image href="${discImg}" x="${discX}" y="${discY}" width="${discSize}" height="${discSize}" preserveAspectRatio="xMidYMid slice"/>`;
            discX += discSize + discGap;
        }
        if (mainDiscs.length && supportDiscs.length) discX += discGroupGap - discGap;
        for (const discId of supportDiscs) {
            const discUrl = `https://raw.githubusercontent.com/AutumnVN/ssassets/refs/heads/main/export/assets/assetbundles/icon/outfit/outfit_${String(discId).replace(/^.{2}/, '')}.webp`;
            const discImg = urlToData[discUrl] || discUrl;
            svg += `<image href="${discImg}" x="${discX}" y="${discY}" width="${discSize}" height="${discSize}" preserveAspectRatio="xMidYMid slice"/>`;
            discX += discSize + discGap;
        }
    }

    if (hasNotes) {
        const ff = embeddedFontStyle ? "'MiSansLatin-Semibold', sans-serif" : 'sans-serif';
        for (let i = 0; i < noteEntries.length; i++) {
            const note = noteEntries[i];
            const noteUrl = `https://raw.githubusercontent.com/AutumnVN/ssassets/refs/heads/main/export/assets/assetbundles/icon/note/note_${note.id}_S.webp`;
            const noteImg = urlToData[noteUrl] || noteUrl;
            const nx = noteStartX + i * (noteItemW + noteGap);
            svg += `<image href="${noteImg}" x="${nx}" y="${noteY}" width="${noteSize}" height="${noteSize}" preserveAspectRatio="xMidYMid slice"/>`;
            svg += `<text x="${nx + noteSize + 8}" y="${noteY + 37}" style="fill:#bbb; font-size:22px; font-family:${ff};">${note.count}</text>`;
        }
    }

    if (hasHarmony) {
        const ff = embeddedFontStyle ? "'MiSansLatin-Semibold', sans-serif" : 'sans-serif';
        const harmonyLeft = discStartX + discRowW + (layoutW - discRowW) / 4 - harmonyW / 2;
        const harmonyTop = gridH + footerTop + (hasDiscs ? (discSize - harmonyH) / 2 : 0);
        svg += `<text x="${harmonyLeft + harmonyW / 2}" y="${harmonyTop + harmonyHeaderH}" text-anchor="middle" style="fill:#bbb; font-size:${harmonyHeaderH}px; font-family:${ff};">harmony</text>`;
        for (let r = 0; r < 2; r++) {
            for (let c = 0; c < 3; c++) {
                const cx = harmonyLeft + c * harmonyColW + harmonyColW / 2;
                const cy = harmonyTop + harmonyHeaderH + harmonyHeaderGap + r * (harmonyRowH + harmonyRowGap) + harmonyRowH / 2 + 9;
                svg += `<text x="${cx}" y="${cy}" text-anchor="middle" style="fill:#eee; font-size:26px; font-family:${ff};">${harmonyLevels[r][c]}</text>`;
            }
        }

        const potCenterX = discStartX - (layoutW - discRowW) / 4;
        const potLevelY = harmonyTop + harmonyHeaderH + harmonyHeaderGap + harmonyRowH / 2 + 7;
        svg += `<text x="${potCenterX}" y="${harmonyTop + harmonyHeaderH}" text-anchor="middle" style="fill:#bbb; font-size:${harmonyHeaderH}px; font-family:${ff};">potentials</text>`;
        svg += `<text x="${potCenterX}" y="${potLevelY}" text-anchor="middle" style="fill:#eee; font-size:20px; font-family:${ff};">${potLevels}</text>`;
        svg += `<text x="${potCenterX}" y="${potLevelY + harmonyRowH}" text-anchor="middle" style="fill:#eee; font-size:18px; font-family:${ff};">${potTotal} total</text>`;
    }

    svg += `</svg>`;

    await wasmPromise;

    const resvg = new Resvg(svg, { fitTo: { mode: 'original' }, background: '#111', font: { fontBuffers } });
    const image = resvg.render();
    const png = image.asPng();
    return new Response(png, {
        status: 200,
        headers: {
            'Content-Type': 'image/png',
            'Cache-Control': 'public, max-age=604800, stale-while-revalidate=604800',
        }
    });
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
