// Per-code stateroom prices from room-selection/api/v1/rooms.
// Award price stays the casino/graph number. This module only prices the other codes.
(function () {
    const ORDER = ['INTERIOR', 'OUTSIDE', 'BALCONY', 'CONCIERGE', 'AQUA', 'DELUXE'];
    const CLASS_LABEL = { INTERIOR: 'Interior', OUTSIDE: 'Ocean View', BALCONY: 'Balcony', CONCIERGE: 'Concierge', AQUA: 'Aqua', DELUXE: 'Suite' };
    const CELEBRITY_NAME = /^(celebrity\s+)?(xcel|ascent|beyond|apex|edge|reflection|silhouette|equinox|eclipse|solstice|constellation|summit|infinity|millennium|flora)$/i;
    const ROYAL_NAME = / of the seas$/i;
    const cache = new Map();
    const queued = new Set();
    let queue = [];
    let active = 0;
    const MAX_ACTIVE = 2;
    // ponytail: cap the background queue. A filter pass re-enqueues the next wave after lightRefresh.
    const MAX_QUEUE = 24;

    function brandForSailing(sailing) {
        const name = sailing && sailing.shipName ? String(sailing.shipName).trim() : '';
        if (name && (CELEBRITY_NAME.test(name) || /^celebrity\s/i.test(name))) return 'C';
        if (name && ROYAL_NAME.test(name)) return 'R';
        try {
            if (typeof App !== 'undefined' && App.Utils && typeof App.Utils.detectBrand === 'function') {
                return App.Utils.detectBrand() === 'C' ? 'C' : 'R';
            }
        } catch (e) {}
        return 'R';
    }

    function classifyAward(raw) {
        const up = String(raw || '').trim().toUpperCase();
        if (!up) return null;
        if (ORDER.indexOf(up) >= 0) return up;
        if (/AQUA/.test(up)) return 'AQUA';
        if (/CONCIERGE/.test(up)) return 'CONCIERGE';
        if (/SUITE|DELUXE/.test(up)) return 'DELUXE';
        if (/BALCON|VERANDA/.test(up)) return 'BALCONY';
        if (/OCEAN|OUTSIDE/.test(up)) return 'OUTSIDE';
        if (/INTERIOR|INSIDE/.test(up)) return 'INTERIOR';
        return null;
    }
    function packageIdFrom(data, sourceEl) {
        const stamped = sourceEl && sourceEl.dataset && sourceEl.dataset.packageId;
        if (stamped) return stamped;
        if (data && data.itineraryCode) return data.itineraryCode;
        const link = data && data.bookingLink ? String(data.bookingLink) : '';
        const m = /[?&]packageCode=([^&]+)/.exec(link);
        return m ? decodeURIComponent(m[1]) : '';
    }



    function hostFor(brand) {
        return brand === 'C' ? 'www.celebritycruises.com' : 'www.royalcaribbean.com';
    }

    function loyaltyNumber() {
        try {
            if (typeof App !== 'undefined' && App.Utils && typeof App.Utils.getCookie === 'function') {
                const fromCookie = App.Utils.getCookie('loyalty_ID');
                if (fromCookie) return String(fromCookie);
            }
        } catch (e) {}
        try {
            const key = App && App.TableRenderer && App.TableRenderer.lastState && App.TableRenderer.lastState.selectedProfileKey;
            const raw = key && typeof goboStorageGet === 'function' ? goboStorageGet(key) : null;
            const parsed = raw ? JSON.parse(raw) : null;
            if (parsed && parsed.data && parsed.data.loyaltyId) return String(parsed.data.loyaltyId);
        } catch (e) {}
        return '';
    }

    function buildUrl(brand, packageId, sailDate, country, loyalty) {
        const qualifiers = {};
        if (loyalty) qualifiers.loyaltyNumber = String(loyalty);
        const room = {
            adultCount: 2,
            childCount: 0,
            stateroomTypeCode: 'OUTSIDE',
            accessible: false,
            qualifiers: qualifiers,
            selectionFallbackStrategy: 'RECOMMENDATION',
            editMode: true,
            reset: false,
            taxesAndFeesBundled: true,
            stateroomSubtypeCode: 'YO',
            categoryCode: 'YO'
        };
        const filter = {
            countryCode: country || 'USA',
            packageId: packageId,
            sailDate: String(sailDate).slice(0, 10),
            currencyCode: 'USD',
            language: 'en',
            options: true,
            roomNumbers: false,
            rooms: [room],
            platform: 'web'
        };
        return 'https://' + hostFor(brand) + '/room-selection/api/v1/rooms?filter=' + encodeURIComponent(JSON.stringify(filter));
    }

    function classIndex(cls) {
        return ORDER.indexOf(cls);
    }


    function fareDelta(retail, award, taxes, includeTaxes) {
        const diff = Math.max(0, Number(retail) - Number(award));
        if (!isFinite(diff)) return null;
        return includeTaxes ? (Number(taxes) || 0) + diff : diff;
    }

    function goboYouPay(retail, taxes, offerValue, codeClass, includeTaxes) {
        const modifierMap = { INTERIOR: 125, OUTSIDE: 150, BALCONY: 200, DELUXE: 300 };
        const modTarget = modifierMap[codeClass] != null ? modifierMap[codeClass] : 150;
        const baseTarget = (Number(retail) - Number(taxes) + modTarget) / 1.4;
        let upgradeFare = Math.max(0, baseTarget - Math.max(0, Number(offerValue))) + (0.4 * baseTarget);
        if (!isFinite(upgradeFare)) upgradeFare = 0;
        const n = includeTaxes ? upgradeFare + Number(taxes) : upgradeFare;
        return isFinite(n) ? n : null;
    }

    // Plain COMP: taxes + max(0, code retail − award retail).
    // Dual-choice $XXX only when the code's class is above the award. Same-class higher codes pay the fare delta.
    function youPayForCode(o) {
        const retail = Number(o.codeRetail);
        const award = Number(o.awardRetail);
        const taxes = Number(o.taxes) || 0;
        const includeTaxes = o.includeTaxes !== false;
        if (!isFinite(retail) || retail <= 0) return null;
        const codeIdx = classIndex(o.codeClass);
        const awardIdx = classIndex(o.awardClass);
        const above = codeIdx >= 0 && awardIdx >= 0 && codeIdx > awardIdx;
        const same = codeIdx >= 0 && codeIdx === awardIdx;
        const dual = o.dualChoiceAmt != null && isFinite(Number(o.dualChoiceAmt)) && Number(o.dualChoiceAmt) > 0
            ? Number(o.dualChoiceAmt) : null;
        if (dual != null && above) {
            const fare = Math.max(0, retail - taxes);
            const net = Math.max(0, fare - dual);
            return includeTaxes ? net + taxes : net;
        }
        if (dual != null) {
            if (same && isFinite(award) && retail > award + 0.005) return fareDelta(retail, award, taxes, includeTaxes);
            return includeTaxes ? taxes : 0;
        }
        if (o.isGobo && o.goboOfferValue != null && isFinite(Number(o.goboOfferValue))) {
            return goboYouPay(retail, taxes, o.goboOfferValue, o.codeClass, includeTaxes);
        }
        if (!isFinite(award) || award <= 0) return includeTaxes ? taxes : 0;
        return fareDelta(retail, award, taxes, includeTaxes);
    }

    function subtypesFromRooms(json) {
        const types = json && json.rooms && json.rooms[0] && json.rooms[0].options && json.rooms[0].options.stateroomTypes;
        if (!Array.isArray(types)) return [];
        const out = [];
        types.forEach(t => {
            const cls = t && t.code;
            if (classIndex(cls) < 0) return;
            const subs = Array.isArray(t.stateroomSubtypes) ? t.stateroomSubtypes : [];
            if (!subs.length) {
                out.push({ cls: cls, code: cls, name: CLASS_LABEL[cls] || cls, guarantee: false, soldOut: true, available: 0, perPerson: null });
                return;
            }
            subs.forEach(s => {
                const n = Number(s && s.pricing && s.pricing.perPersonAmount);
                if (!isFinite(n) || n <= 0) return;
                out.push({
                    cls: cls,
                    code: s.code,
                    categoryCode: s.categoryCode || s.code,
                    name: s.name || s.code,
                    guarantee: !!s.guarantee,
                    soldOut: false,
                    available: s.stateroomsAvailable == null ? null : Number(s.stateroomsAvailable),
                    perPerson: n
                });
            });
        });
        return out;
    }

    function retailOf(sub) {
        return sub && sub.perPerson != null ? sub.perPerson * 2 : null;
    }

    function awardSub(subtypes, awardClass, isGty) {
        const inClass = (subtypes || []).filter(s => s && s.cls === awardClass && !s.soldOut && s.perPerson != null);
        if (!inClass.length) return null;
        if (isGty) {
            const g = inClass.find(s => s.guarantee);
            if (g) return g;
        }
        const assigned = inClass.filter(s => !s.guarantee);
        return (assigned.length ? assigned : inClass).slice().sort((a, b) => a.perPerson - b.perPerson)[0];
    }

    function resolvedAwardRetail(subtypes, ctx) {
        const award = awardSub(subtypes, ctx.awardClass, ctx.isGty);
        const api = award ? retailOf(award) : null;
        return api != null ? api : Number(ctx.awardRetail);
    }

    function pickACabin(subtypes, ctx) {
        if (!Array.isArray(subtypes) || !subtypes.length) return null;
        const awardIdx = classIndex(ctx.awardClass);
        const awardRetail = resolvedAwardRetail(subtypes, ctx);
        let best = null;
        subtypes.forEach(s => {
            if (!s || s.soldOut || s.guarantee || s.perPerson == null) return;
            const idx = classIndex(s.cls);
            if (awardIdx >= 0 && idx >= 0 && idx < awardIdx) return;
            const pay = youPayForCode(Object.assign({}, ctx, { codeRetail: retailOf(s), codeClass: s.cls, awardRetail: awardRetail }));
            if (pay == null || !isFinite(pay)) return;
            if (best == null || pay < best) best = pay;
        });
        return best;
    }

    function rowsForPopup(subtypes, ctx) {
        if (!Array.isArray(subtypes) || !subtypes.length) return null;
        const award = awardSub(subtypes, ctx.awardClass, ctx.isGty);
        const awardRetail = resolvedAwardRetail(subtypes, ctx);
        const rows = [];
        ORDER.forEach(cls => {
            const subs = subtypes.filter(s => s.cls === cls && !s.soldOut && s.perPerson != null);
            if (!subs.length) {
                if (subtypes.some(s => s.cls === cls && s.soldOut)) rows.push({ cls: cls, label: CLASS_LABEL[cls] || cls, soldOut: true });
                return;
            }
            subs.sort((a, b) => (a.guarantee === b.guarantee ? a.perPerson - b.perPerson : (a.guarantee ? -1 : 1)));
            subs.forEach(s => {
                const isAward = award && s === award;
                const retail = retailOf(s);
                const dual = ctx.dualChoiceAmt != null && isFinite(Number(ctx.dualChoiceAmt)) && Number(ctx.dualChoiceAmt) > 0;
                const goboAward = isAward && ctx.isGobo && !dual;
                const youPay = (isAward && !goboAward)
                    ? (ctx.includeTaxes !== false ? (Number(ctx.taxes) || 0) : 0)
                    : youPayForCode(Object.assign({}, ctx, { codeRetail: retail, codeClass: s.cls, awardRetail: awardRetail }));
                const codeIdx = classIndex(s.cls);
                const awardIdx = classIndex(ctx.awardClass);
                const above = codeIdx >= 0 && awardIdx >= 0 && codeIdx > awardIdx;
                const sameHigher = s.cls === ctx.awardClass && isFinite(awardRetail) && retail > awardRetail + 0.005;
                const taxesOnly = (isAward && !goboAward) || (dual ? (!above && !sameHigher) : (!ctx.isGobo && isFinite(awardRetail) && retail <= awardRetail + 0.005));
                let note = '';
                if (s.guarantee) note = 'GTY';
                else if (s.available != null && isFinite(s.available)) note = s.available + ' left';
                rows.push({
                    cls: cls,
                    code: s.code,
                    category: s.categoryCode || s.code,
                    label: s.guarantee ? (CLASS_LABEL[cls] || s.name) : s.name,
                    retail: retail,
                    youPay: youPay,
                    taxesOnly: taxesOnly,
                    guarantee: s.guarantee,
                    award: !!isAward,
                    sub: !s.guarantee,
                    note: note,
                    soldOut: false
                });
            });
        });
        return rows;
    }

    function cacheKey(brand, packageId, sailDate, loyalty) {
        return [brand || 'R', packageId || '', String(sailDate || '').slice(0, 10), loyalty || ''].join('|');
    }

    function get(brand, packageId, sailDate) {
        return cache.get(cacheKey(brand, packageId, sailDate, loyaltyNumber())) || null;
    }

    function notify() {
        try {
            if (typeof document !== 'undefined') document.dispatchEvent(new CustomEvent('goboRoomsReady'));
        } catch (e) {}
    }

    function whenReady(brand, packageId, sailDate, sailing, timeoutMs) {
        const hit = get(brand, packageId, sailDate);
        if (hit && hit.status === 'ok') return Promise.resolve(hit);
        if (!hit || hit.status === 'err') ensure({ brand: brand, packageId: packageId, sailDate: sailDate, sailing: sailing, priority: true });
        return new Promise((resolve) => {
            const finish = () => {
                const again = get(brand, packageId, sailDate);
                if (!again || again.status === 'pending') return;
                document.removeEventListener('goboRoomsReady', finish);
                clearTimeout(timer);
                resolve(again);
            };
            const timer = setTimeout(() => {
                document.removeEventListener('goboRoomsReady', finish);
                resolve(get(brand, packageId, sailDate) || { status: 'err' });
            }, timeoutMs || 8000);
            document.addEventListener('goboRoomsReady', finish);
        });
    }

    function remember(key, entry) {
        cache.set(key, entry);
        queued.delete(key);
        notify();
    }

    function runtimeApi() {
        try {
            if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) return chrome.runtime;
            if (typeof browser !== 'undefined' && browser.runtime && browser.runtime.sendMessage) return browser.runtime;
        } catch (e) {}
        return null;
    }

    function viaBackground(url, headers) {
        const rt = runtimeApi();
        if (!rt) return Promise.resolve(null);
        return new Promise((resolve) => {
            try {
                const ret = rt.sendMessage({ channel: 'gobo-rooms', url: url, headers: headers }, (resp) => resolve(resp || null));
                if (ret && typeof ret.then === 'function') ret.then((resp) => resolve(resp || null), () => resolve(null));
            } catch (e) { resolve(null); }
        });
    }

    function sameOrigin(brand) {
        try {
            const host = hostFor(brand);
            return location.hostname === host || location.hostname.endsWith('.' + host);
        } catch (e) { return false; }
    }

    function directFetch(url, headers) {
        return fetch(url, { headers: headers, credentials: 'include' })
            .then(r => r.text().then(t => ({ status: r.status, body: t })))
            .catch(() => null);
    }

    function run(job) {
        const headers = { brand: job.brand, country: 'USA', 'content-type': 'application/json' };
        const url = buildUrl(job.brand, job.packageId, job.sailDate, 'USA', job.loyalty);
        const first = sameOrigin(job.brand) ? directFetch(url, headers) : Promise.resolve(null);
        return first.then(res => {
            if (res && res.status === 200) return res;
            if (!sameOrigin(job.brand)) return viaBackground(url, headers);
            return new Promise(r => setTimeout(r, 400)).then(() => directFetch(url, headers)).then(again => {
                if (again && again.status === 200) return again;
                return viaBackground(url, headers);
            });
        }).then(res => {
            let json = null;
            try { json = res && res.body ? JSON.parse(res.body) : null; } catch (e) {}
            if (!res || res.status !== 200 || !json || !json.rooms) {
                remember(job.key, { status: 'err', statusCode: res && res.status });
                return;
            }
            remember(job.key, { status: 'ok', subtypes: subtypesFromRooms(json) });
        }).catch(() => {
            remember(job.key, { status: 'err' });
        });
    }

    function pump() {
        while (active < MAX_ACTIVE && queue.length) {
            const job = queue.shift();
            active++;
            run(job).finally(() => { active--; pump(); });
        }
    }

    function ensure(opts) {
        const brand = opts && opts.brand === 'C' ? 'C' : (opts && opts.brand === 'R' ? 'R' : brandForSailing(opts && opts.sailing));
        const packageId = opts && opts.packageId;
        const sailDate = opts && opts.sailDate ? String(opts.sailDate).slice(0, 10) : '';
        if (!packageId || !sailDate) return null;
        const loyalty = opts && opts.loyalty != null ? String(opts.loyalty) : loyaltyNumber();
        const key = cacheKey(brand, packageId, sailDate, loyalty);
        const hit = cache.get(key);
        if (hit && hit.status === 'ok') return hit;
        if (hit && hit.status === 'pending') return hit;
        if (hit && hit.status === 'err' && !opts.priority) return hit;
        if (queued.has(key)) return hit || { status: 'pending' };
        if (!opts.priority && queue.length >= MAX_QUEUE) return { status: 'pending' };
        queued.add(key);
        cache.set(key, { status: 'pending' });
        const job = { key: key, brand: brand, packageId: packageId, sailDate: sailDate, loyalty: loyalty };
        if (opts.priority) queue.unshift(job); else queue.push(job);
        pump();
        return { status: 'pending' };
    }

    const api = {
        ORDER: ORDER,
        CLASS_LABEL: CLASS_LABEL,
        brandForSailing: brandForSailing,
        classifyAward: classifyAward,
        packageIdFrom: packageIdFrom,
        hostFor: hostFor,
        buildUrl: buildUrl,
        youPayForCode: youPayForCode,
        subtypesFromRooms: subtypesFromRooms,
        pickACabin: pickACabin,
        rowsForPopup: rowsForPopup,
        awardSub: awardSub,
        get: get,
        ensure: ensure,
        whenReady: whenReady
    };
    try { if (typeof window !== 'undefined') window.RoomSelection = api; } catch (e) {}
    try { if (typeof module !== 'undefined' && module.exports) module.exports = api; } catch (e) {}
})();
