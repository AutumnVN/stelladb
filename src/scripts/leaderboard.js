import { packBuildData } from '@/scripts/potentialPack.js';
import { SS_ASSETS_BASE, SS_DATA_BASE, SS_LEADERBOARD_BASE } from '@/scripts/constants.js';

export const LEADERBOARD_BASE = SS_LEADERBOARD_BASE;
export const META_URL = `${LEADERBOARD_BASE}/meta.json`;
export const PLAYER_INDEX_URL = `${LEADERBOARD_BASE}/player.json`;
export const PLAYER_HEAD_URL = `${SS_DATA_BASE}/EN/bin/PlayerHead.json`;
export const CHARACTER_ID_URL = `${SS_DATA_BASE}/characterid.json`;
export const CHARACTER_POTENTIAL_URL = `${SS_DATA_BASE}/EN/bin/CharPotential.json`;

export function packTeamBuildCode(team, charCfgMap) {
    if (!Array.isArray(team?.Chars) || team.Chars.length !== 3) return null;
    const potentials = (team.Potentials || []).map((p) => ({ Id: p.PotentialId, Level: p.Level }));
    const chars = team.Chars.map((c) => ({ CharId: c.Id, Potentials: potentials }));
    const notes = {};
    for (const note of team.Notes || []) {
        notes[note.Tid] = note.Qty;
    }
    return packBuildData(chars, team.Discs || [], notes, charCfgMap);
}

export function playerDataUrl(id) {
    return `${LEADERBOARD_BASE}/player/${encodeURIComponent(id)}.json`;
}

export function isBBSeason(season) {
    return /^bb/.test(String(season));
}

export function seasonName(season) {
    const number = String(season).match(/\d+/)?.[0] || '';
    return isBBSeason(season) ? `Boss Blitz S${number}` : `Finale Echoing S${number}`;
}

export function playerIconUrl(icon, playerHeadData, { cdn = true } = {}) {
    const iconPath = playerHeadData?.[icon]?.Icon;
    if (!iconPath) return '';

    const [, folder, file] = iconPath.split('/');
    const rawUrl = `${SS_ASSETS_BASE}/export/assets/assetbundles/icon/${folder.toLowerCase()}/${file}.webp`;
    return cdn ? `https://wsrv.nl/?url=${encodeURIComponent(rawUrl)}&output=webp` : rawUrl;
}


