const HIT_DAMAGE_TYPE_LABELS = {
    1: 'Auto attack',
    2: 'Skill',
    3: 'Ultimate',
    4: 'Other',
    5: 'Mark',
    6: 'Projectile',
    7: 'Minion',
};

const HIT_EFFECT_TYPE_LABELS = {
    1: 'Physical',
    2: 'Magic',
    4: 'True damage',
    5: 'No damage',
    6: 'No damage (no hit animation)',
    7: 'No damage (hit reaction)',
    8: 'None',
};

const HIT_ELEMENT_LABELS = {
    0: 'Inherit',
    1: 'Aqua',
    2: 'Ignis',
    3: 'Terra',
    4: 'Ventus',
    5: 'Lux',
    6: 'Umbra',
    7: 'None',
};

export function pickHitData(char, combo, hitDamageData) {
    const info = new Map();
    const ensure = (hitDamageId) => {
        const id = `${hitDamageId}`;
        if (!info.has(id)) {
            info.set(id, {
                references: new Set(),
                damageTypes: new Set(),
                hitSources: new Set(),
                notes: new Set(),
            });
        }
        return info.get(id);
    };
    const addTooltips = (item, reference) => {
        for (const tooltip of [...(item?.paramsTooltips || []), ...(item?.hiddenParamsTooltips || [])]) {
            if (tooltip.hitDamageId === undefined) continue;
            const entry = ensure(tooltip.hitDamageId);
            if (reference) entry.references.add(reference);
            if (tooltip.damageType) entry.damageTypes.add(tooltip.damageType);
            if (tooltip.hitDamageNote) entry.notes.add(tooltip.hitDamageNote);
            for (const source of tooltip.hitSources || []) entry.hitSources.add(source);
        }
    };

    if (char) {
        addTooltips(char.normalAtk, 'Normal attack');
        addTooltips(char.skill, 'Skill');
        addTooltips(char.supportSkill, 'Support skill');
        addTooltips(char.ultimate, 'Ultimate');
        for (const groupKey of ['mainCore', 'mainNormal', 'common', 'supportCore', 'supportNormal']) {
            for (const potential of char.potential?.[groupKey] || []) {
                addTooltips(potential, `Potential ${potential.id % 100}: ${potential.name}`);
            }
        }
        for (const [index, talent] of (char.talent || []).entries()) {
            for (const boost of talent.boost || []) addTooltips(boost, `Talent ${index + 1}: ${talent.name}`);
        }
    }

    if (combo) {
        for (const group of combo.groups || []) {
            for (const action of group.actions || []) {
                for (const clip of action.clips || []) {
                    for (const event of clip.events || []) {
                        if (event.hitDamageId !== undefined) ensure(event.hitDamageId);
                    }
                }
            }
        }
    }

    const result = {};
    for (const [id, entry] of info) {
        const raw = hitDamageData[id];
        const energy = raw?.EnergyCharge > 0 ? +(raw.EnergyCharge / 10000).toFixed(4) : undefined;
        const immunity = raw?.HitImmunityTime > 0 ? +(raw.HitImmunityTime / 10000).toFixed(4) : undefined;
        result[id] = {
            damageTypeLabel: HIT_DAMAGE_TYPE_LABELS[raw?.DamageType],
            effectTypeLabel: HIT_EFFECT_TYPE_LABELS[raw?.EffectType],
            elementLabel: HIT_ELEMENT_LABELS[raw?.ElementType],
            energy,
            immunity,
            singleTarget: raw?.SingleDamage === true,
            damageTags: raw?.DamageTag || [],
            perkId: raw?.PerkId,
            damageTypes: [...entry.damageTypes],
            hitSources: [...entry.hitSources],
            notes: [...entry.notes],
            references: [...entry.references],
        };
    }

    return result;
}

export function pickBuffData(char, combo, buffTable, buffValueTable) {
    const tooltipInfo = new Map();
    const addTooltips = (item) => {
        for (const tooltip of [...(item?.paramsTooltips || []), ...(item?.hiddenParamsTooltips || [])]) {
            if (tooltip.buffId === undefined) continue;
            const id = `${tooltip.buffId}`;
            if (!tooltipInfo.has(id)) {
                tooltipInfo.set(id, {
                    icons: new Set(),
                    effectTypes: new Set(),
                    effectIds: new Set(),
                    duration: undefined,
                    stacks: undefined,
                });
            }
            const entry = tooltipInfo.get(id);
            if (tooltip.buffIcon && tooltip.buffIcon !== 'No Icon') entry.icons.add(tooltip.buffIcon);
            if (tooltip.effectType) entry.effectTypes.add(tooltip.effectType);
            if (tooltip.effectId !== undefined) entry.effectIds.add(tooltip.effectId);
            if (entry.duration === undefined && tooltip.buffDuration !== undefined) entry.duration = tooltip.buffDuration;
            if (entry.stacks === undefined && tooltip.buffStacks !== undefined) entry.stacks = tooltip.buffStacks;
        }
    };

    if (char) {
        for (const key of ['normalAtk', 'skill', 'supportSkill', 'ultimate']) addTooltips(char[key]);
        for (const groupKey of ['mainCore', 'mainNormal', 'common', 'supportCore', 'supportNormal']) {
            for (const potential of char.potential?.[groupKey] || []) addTooltips(potential);
        }
        for (const talent of char.talent || []) {
            for (const boost of talent.boost || []) addTooltips(boost);
        }
    }

    const ids = new Set();
    if (combo) {
        for (const group of combo.groups || []) {
            for (const action of group.actions || []) {
                for (const clip of action.clips || []) {
                    for (const event of clip.events || []) {
                        if (event.type !== 'AddBuff') continue;
                        for (const buffId of event.buffIds || []) ids.add(`${buffId}`);
                    }
                }
            }
        }
    }

    const result = {};
    for (const id of ids) {
        const buff = buffTable[id];
        const value = buffValueTable[id];
        const tooltip = tooltipInfo.get(id);
        const stacks = value ? Math.max(value.LaminatedNum || 0, value.Num || 0) : tooltip?.stacks;
        const duration = value && value.Time > 0
            ? +(value.Time / 10000).toFixed(4)
            : tooltip?.duration;
        result[id] = {
            icon: buff?.Icon ? buff.Icon.split('/').pop() : [...(tooltip?.icons || [])][0],
            duration: duration > 0 ? duration : undefined,
            stacks: stacks > 1 ? stacks : undefined,
            effectTypes: [...(tooltip?.effectTypes || [])],
            effectIds: [...(tooltip?.effectIds || [])],
            known: Boolean(buff || value || tooltip),
            notRemoved: buff?.NotRemove === true,
        };
    }

    return result;
}
