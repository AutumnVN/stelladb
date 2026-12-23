const BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function encodeBase64(bytes) {
    let out = '';
    for (let i = 0; i < bytes.length; i += 3) {
        const b0 = bytes[i];
        const b1 = bytes[i + 1];
        const b2 = bytes[i + 2];
        out += BASE64_CHARS[b0 >> 2];
        out += BASE64_CHARS[((b0 & 3) << 4) | ((b1 ?? 0) >> 4)];
        out += b1 === undefined ? '=' : BASE64_CHARS[((b1 & 15) << 2) | ((b2 ?? 0) >> 6)];
        out += b2 === undefined ? '=' : BASE64_CHARS[b2 & 63];
    }
    return out;
}

function decodeBase64(str) {
    const bytes = [];
    let buffer = 0;
    let bits = 0;
    for (const char of str.replace(/=+$/, '')) {
        const value = BASE64_CHARS.indexOf(char);
        if (value === -1) throw new Error('Invalid base64');
        buffer = (buffer << 6) | value;
        bits += 6;
        if (bits >= 8) {
            bits -= 8;
            bytes.push((buffer >> bits) & 0xff);
        }
    }
    return bytes;
}

export function packPotentialData(tbCharPotential, charCfgMap = {}) {
    if (!Array.isArray(tbCharPotential) || tbCharPotential.length !== 3) {
        throw new Error('tbCharPotential must be an array of 3 characters');
    }

    const bitBuffer = [];
    const addBit = b => bitBuffer.push(b ? 1 : 0);
    const writeBits = (value, numBits) => {
        for (let i = numBits - 1; i >= 0; i--) {
            addBit((value >>> i) & 1);
        }
    };
    const toUint32 = num => {
        num = Math.floor(num || 0);
        if (num < 0) num = 0;
        if (num > 0xFFFFFFFF) num = 0xFFFFFFFF;
        return num >>> 0;
    };

    const getLevelFromPotentials = (tbPotential, nId) => {
        if (!Array.isArray(tbPotential)) return 0;
        for (const p of tbPotential) {
            if ((p.nId ?? p.Id ?? p.id) === nId) {
                return (p.nLevel ?? p.Level ?? p.level ?? 0) | 0;
            }
        }
        return 0;
    };

    const pack_potential = (tbAll, tbPotential, bSpecial) => {
        for (const nId of tbAll) {
            const nLevel = getLevelFromPotentials(tbPotential, nId);
            if (bSpecial) {
                const flag = nLevel > 0 ? 1 : 0;
                writeBits(flag, 1);
            } else {
                writeBits(nLevel, 3);
            }
        }
    };

    for (const v of tbCharPotential) {
        const nCharId = v.nCharId ?? v.CharId ?? v.charId;
        if (!nCharId || nCharId === 0) return null;
        writeBits(toUint32(nCharId), 32);
    }

    tbCharPotential.forEach((v, idx) => {
        const nCharId = v.nCharId ?? v.CharId ?? v.charId;
        const potentials = v.tbPotential ?? v.Potentials ?? v.potentials ?? [];
        const cfg = charCfgMap[nCharId];
        if (idx === 0) {
            pack_potential(cfg.MasterSpecificPotentialIds, potentials, true);
            pack_potential(cfg.MasterNormalPotentialIds, potentials, false);
            pack_potential(cfg.CommonPotentialIds, potentials, false);
        } else {
            pack_potential(cfg.AssistSpecificPotentialIds, potentials, true);
            pack_potential(cfg.AssistNormalPotentialIds, potentials, false);
            pack_potential(cfg.CommonPotentialIds, potentials, false);
        }
    });

    const bytes = [];
    for (let i = 0; i < bitBuffer.length; i += 8) {
        let byte = 0;
        for (let j = 0; j < 8; j++) {
            byte = (byte << 1) | (bitBuffer[i + j] || 0);
        }
        bytes.push(byte & 0xFF);
    }

    return encodeBase64(bytes);
}

export function packBuildData(tbCharPotential, discs = [], notes = {}, charCfgMap = {}) {
    const base64 = packPotentialData(tbCharPotential, charCfgMap);
    if (!base64) return null;

    const bytes = decodeBase64(base64);
    const bitBuffer = [];
    const addBit = (b) => bitBuffer.push(b ? 1 : 0);
    const writeBits = (value, numBits) => {
        for (let i = numBits - 1; i >= 0; i--) {
            addBit((value >>> i) & 1);
        }
    };
    const toUint32 = (num) => {
        num = Math.floor(num || 0);
        if (num < 0) num = 0;
        if (num > 0xffffffff) num = 0xffffffff;
        return num >>> 0;
    };

    writeBits(183, 8);
    for (let i = 0; i < 6; i++) {
        writeBits(toUint32(discs[i]), 32);
    }

    const noteList = Object.entries(notes)
        .map(([id, count]) => ({ id: +id, count: Math.min(count | 0, 255) }))
        .filter((note) => note.count > 0)
        .sort((a, b) => a.id - b.id);
    writeBits(noteList.length, 8);
    for (const note of noteList) {
        writeBits(toUint32(note.id), 32);
        writeBits(note.count, 8);
    }

    for (let i = 0; i < bitBuffer.length; i += 8) {
        let byte = 0;
        for (let j = 0; j < 8; j++) {
            byte = (byte << 1) | (bitBuffer[i + j] || 0);
        }
        bytes.push(byte & 0xff);
    }

    return encodeBase64(bytes);
}

export function unpackBuildData(b64Str, charCfgMap = {}, options = {}) {
    if (!b64Str || typeof b64Str !== 'string') return null;

    b64Str = b64Str.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
    b64Str = b64Str.replace(/[^A-Za-z0-9+/=]/g, '');
    if (b64Str.length % 4 !== 0) {
        b64Str += '='.repeat(4 - (b64Str.length % 4));
    }
    if (b64Str.length % 4 !== 0) {
        console.error('Base64 length error');
        return null;
    }

    let packed;
    try {
        packed = decodeBase64(b64Str);
    } catch (e) {
        console.error('Base64 decode failed:', e && e.message);
        return null;
    }

    const bitBuffer = [];
    for (let i = 0; i < packed.length; i++) {
        const byte = packed[i];
        for (let j = 7; j >= 0; j--) {
            bitBuffer.push((byte >> j) & 1);
        }
    }

    let bitIndex = 0;
    const readBits = numBits => {
        if (bitIndex + numBits > bitBuffer.length) throw new RangeError('Truncated potential data');
        let value = 0;
        for (let i = numBits - 1; i >= 0; i--) {
            value += bitBuffer[bitIndex++] << i;
        }
        return value >>> 0;
    };

    const tbCharPotential = [];
    const discs = Array(6).fill(0);
    const notes = {};
    try {
        for (let i = 0; i < 3; i++) {
            const nCharId = readBits(32);
            if (options.validateChar && typeof options.validateChar === 'function') {
                if (!options.validateChar(nCharId)) {
                    console.error('Character validation failed for id', nCharId);
                    return null;
                }
            }
            tbCharPotential.push({ CharId: nCharId, Potentials: [] });
        }

        const maxLevel = options.maxLevel ?? 7;

        const unpack_potential = (tbPotential, tbAll, bSpecial) => {
            for (const nId of tbAll) {
                if (bSpecial) {
                    const flag = readBits(1);
                    if (flag === 1) tbPotential.push({ Id: nId, Level: 1 });
                } else {
                    const nLevel = readBits(3);
                    if (nLevel > maxLevel) {
                        console.error('Potential level out of range', nLevel);
                        return false;
                    }
                    if (nLevel > 0) tbPotential.push({ Id: nId, Level: nLevel });
                }
            }
            return true;
        };

        for (let k = 0; k < tbCharPotential.length; k++) {
            const entry = tbCharPotential[k];
            const cfg = charCfgMap[entry.CharId];
            if (!cfg) return null;
            let ok = true;
            if (k === 0) {
                ok = ok && unpack_potential(entry.Potentials, cfg.MasterSpecificPotentialIds, true);
                ok = ok && unpack_potential(entry.Potentials, cfg.MasterNormalPotentialIds, false);
            } else {
                ok = ok && unpack_potential(entry.Potentials, cfg.AssistSpecificPotentialIds, true);
                ok = ok && unpack_potential(entry.Potentials, cfg.AssistNormalPotentialIds, false);
            }
            ok = ok && unpack_potential(entry.Potentials, cfg.CommonPotentialIds, false);
            if (!ok) return null;
        }

        bitIndex = Math.ceil(bitIndex / 8) * 8;
        if (bitIndex + 8 <= bitBuffer.length && readBits(8) === 183) {
            for (let i = 0; i < 6; i++) {
                discs[i] = readBits(32);
            }
            const noteKinds = readBits(8);
            for (let i = 0; i < noteKinds; i++) {
                const noteId = readBits(32);
                const count = readBits(8);
                notes[noteId] = count;
            }
            if (bitIndex + 8 <= bitBuffer.length && readBits(8) === 197) {
                const preferByteLen = 5;
                if (bitIndex + preferByteLen * 8 <= bitBuffer.length) {
                    const preferBytes = [];
                    for (let i = 0; i < preferByteLen; i++) {
                        preferBytes.push(readBits(8));
                    }
                    for (let k = 0; k < 3; k++) {
                        const entry = tbCharPotential[k];
                        const cfg = charCfgMap[entry.CharId];
                        const normalIds = k === 0 ? cfg.MasterNormalPotentialIds : cfg.AssistNormalPotentialIds;
                        const preferIds = [...normalIds, ...cfg.CommonPotentialIds].slice(0, 12);
                        for (let i = 0; i < preferIds.length; i++) {
                            const preferBit = k * 12 + i;
                            const byte = preferBytes[preferBit >> 3];
                            if ((byte >> (7 - (preferBit & 7))) & 1) {
                                const pot = entry.Potentials.find((p) => p.Id === preferIds[i]);
                                if (pot) pot.Prefer = true;
                            }
                        }
                    }
                }
            }
        }
    } catch (error) {
        if (error instanceof RangeError) return null;
        throw error;
    }

    return { chars: tbCharPotential, discs, notes };
}

export function unpackPotentialData(b64Str, charCfgMap = {}, options = {}) {
    const result = unpackBuildData(b64Str, charCfgMap, options);
    return result ? result.chars : null;
}

