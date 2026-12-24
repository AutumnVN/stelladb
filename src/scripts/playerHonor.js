const SS_DATA_BASE = 'https://raw.githubusercontent.com/AutumnVN/ss-data/refs/heads/main/EN';

export const HONOR_URL = `${SS_DATA_BASE}/bin/Honor.json`;
export const HONOR_CHARACTER_URL = `${SS_DATA_BASE}/bin/HonorCharacter.json`;
export const HONOR_LEVEL_URL = `${SS_DATA_BASE}/bin/HonorLevel.json`;
export const DORM_HONOR_TITLE_URL = `${SS_DATA_BASE}/bin/DormHonorTitle.json`;
export const TITLE_DATA_URL = `${SS_DATA_BASE}/bin/Title.json`;
export const HONOR_LANG_URL = `${SS_DATA_BASE}/language/en_US/Honor.json`;
export const TITLE_LANG_URL = `${SS_DATA_BASE}/language/en_US/Title.json`;

const HONOR_ASSET_BASE = 'https://raw.githubusercontent.com/AutumnVN/ssassets/refs/heads/main/export/assets';
const HONOR_CDN = 'https://chino.is-a.dev/cdn-cgi/image/format=avif/';
const HONOR_STAR_SPRITE = { 1: 'zs_honor_level_0', 2: 'zs_honor_level_2', 3: 'zs_honor_level_1', 4: 'zs_honor_level_4', 5: 'zs_honor_level_3', 6: 'zs_honor_level_5', 75: 'zs_honor_level_74', 99: 'zs_honor_level_100' };
const HONOR_STAR_LEFT = {
    big: [12.299, 19.339, 26.063, 32.787, 39.626],
    small: [6.105, 20.349, 33.953, 47.558, 61.395],
};

const escapeHtml = (value) => `${value}`.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

function honorBgUrl(path, localized) {
    const file = path.split('/').pop();
    const container = localized ? 'assetbundles_en' : 'assetbundles';
    return `${HONOR_CDN}${HONOR_ASSET_BASE}/${container}/icon/honortitle/${file}.webp`;
}

function honorSpriteUrl(name) {
    return `${HONOR_ASSET_BASE}/assetbundles/ui/commonex/template/${name}.webp`;
}

export function createPlayerHonorRenderer({ honorData, honorCharacterData, honorLevelData, dormHonorTitleData, titleData, honorLang, titleLang }) {
    const charHonorTitle = {};
    for (const row of Object.values(honorCharacterData)) {
        if (!charHonorTitle[row.CharId]) charHonorTitle[row.CharId] = { levels: {}, max: 0 };
        charHonorTitle[row.CharId].levels[row.Level] = row;
        if (row.Level > charHonorTitle[row.CharId].max) charHonorTitle[row.CharId].max = row.Level;
    }
    const levelHonorTitle = {};
    for (const row of Object.values(honorLevelData)) {
        if (!levelHonorTitle[row.GroupId]) levelHonorTitle[row.GroupId] = { levels: {}, max: 0 };
        levelHonorTitle[row.GroupId].levels[row.Level] = row;
        if (row.Level > levelHonorTitle[row.GroupId].max) levelHonorTitle[row.GroupId].max = row.Level;
    }
    const dormHonorTitle = { levels: {}, max: 0 };
    for (const row of Object.values(dormHonorTitleData)) {
        dormHonorTitle.levels[row.Id] = row;
        if (row.Id > dormHonorTitle.max) dormHonorTitle.max = row.Id;
    }

    function resolveHonorTitle(honor, big) {
        const cfg = honorData[honor.Id];
        const result = { bg: big ? cfg.MainRes : cfg.SubRes, stars: null, heart: false, level: null, name: honorLang[cfg.Name] };
        if (cfg.Type !== 2 && cfg.Type !== 4 && cfg.Type !== 5) return result;
        const level = honor.AffinityLV;
        let group;
        if (cfg.Type === 2) group = charHonorTitle[cfg.Params[0]];
        else if (cfg.Type === 4) group = levelHonorTitle[cfg.Id];
        else group = dormHonorTitle;
        if (!group) return result;
        const curData = group.levels[Math.min(level, group.max)];
        if (!curData) return result;
        result.bg = big ? curData.BigBgPath : curData.SmallBgPath;
        if (level >= 99) {
            result.heart = true;
            result.level = curData.Level;
        } else {
            result.stars = curData.StarGroup || [];
        }
        return result;
    }

    function honorBadgeHtml(honor, slot) {
        if (!honor || !honor.Id) return '';
        const big = slot === 0;
        const data = resolveHonorTitle(honor, big);
        const baseUrl = honorBgUrl(data.bg, false);
        const fallback = big ? ` data-fallback="${baseUrl}" onerror="this.onerror=null;this.src=this.dataset.fallback"` : '';
        let overlay = '';
        if (data.heart) {
            const levelText = data.level == null ? '' : `<span class="honor-level">${data.level}</span>`;
            overlay = `<div class="honor-heart"><img class="honor-heart-icon" src="${honorSpriteUrl('zs_honor_level_large')}" alt="" loading="lazy" decoding="async" />${levelText}</div>`;
        } else if (data.stars?.length) {
            overlay = data.stars
                .slice(0, 5)
                .map((value, i) => {
                    const sprite = HONOR_STAR_SPRITE[value];
                    if (!sprite) return '';
                    return `<img class="honor-star" style="left:${HONOR_STAR_LEFT[big ? 'big' : 'small'][i]}%" src="${honorSpriteUrl(sprite)}" alt="" loading="lazy" decoding="async" />`;
                })
                .join('');
        }
        return `
            <div class="honor-title honor-title-${slot + 1} ${big ? 'big' : 'small'}" title="${escapeHtml(data.name)}">
                <img class="honor-bg" src="${big ? honorBgUrl(data.bg, true) : baseUrl}"${fallback} alt="" loading="lazy" decoding="async" />
                ${overlay}
            </div>
        `;
    }

    function renderTitle(entry) {
        if (!entry.TitlePrefix || !entry.TitleSuffix) return '';
        const prefix = titleData[entry.TitlePrefix];
        const suffix = titleData[entry.TitleSuffix];
        return `<div class="player-title">${escapeHtml(titleLang[prefix.Desc])} ${escapeHtml(titleLang[suffix.Desc])}</div>`;
    }

    function renderHonors(entry) {
        const honors = Array.isArray(entry.Honors) ? entry.Honors.slice(0, 3) : [];
        const html = honors.map((honor, i) => honorBadgeHtml(honor, i)).join('');
        return html ? `<div class="honor-titles">${html}</div>` : '';
    }

    return { renderTitle, renderHonors };
}
