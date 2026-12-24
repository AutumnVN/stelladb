import { unpackBuildData } from '@/scripts/potentialPack.js';
import { renderBuildPreview } from '@/scripts/buildPreview.js';
import { packTeamBuildCode } from '@/scripts/leaderboard.js';

export function renderTeamCards(teams, { floorData, isBB, charPotentialData, buildData, maxWidth }) {
    return [...teams]
        .sort((a, b) => a.LevelId - b.LevelId)
        .map((t, i) => {
            const levelName = floorData[t.LevelId]?.name;
            let titleStr = `Team ${i + 1}: `;
            if (levelName) titleStr += `${levelName} • `;
            titleStr += (t.LevelScore || (t.Time ?? 0) / 1000).toLocaleString('en-US');
            if (!isBB) titleStr += 's';
            if (t.BuildScore) titleStr += ` • Record: ${t.RecordRank} (${t.BuildScore})`;

            const buildCode = packTeamBuildCode(t, charPotentialData);
            const buildLinkHtml = buildCode
                ? `<a class="modal-build-link" href="/build/${buildCode}" target="_blank">Open build <svg class="external-icon" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h6v6" /><path d="M10 14 21 3" /><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /></svg></a>`
                : '';

            let previewHtml = '';
            if (buildCode) {
                const preset = unpackBuildData(buildCode, charPotentialData);
                if (preset) {
                    const characterLevels = Object.fromEntries(t.Chars.map((c) => [c.Id, c.Level]));
                    const preview = renderBuildPreview(preset, buildData, { maxWidth, characterLevels });
                    if (preview.isValid) previewHtml = `<div class="modal-build-preview">${preview.html}</div>`;
                }
            }

            return `
                <div class="modal-team">
                    <div class="modal-team-header">
                        <div class="modal-team-title">${titleStr}</div>
                        ${buildLinkHtml}
                    </div>
                    ${previewHtml}
                </div>
            `;
        })
        .join('');
}
