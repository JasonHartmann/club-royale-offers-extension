const path = require('path');

describe('room code You Pay', () => {
    let RS;
    beforeAll(() => {
        global.window = global.window || {};
        RS = require(path.resolve(__dirname, '../utils/roomSelection.js'));
    });

    const jewel = [
        { cls: 'INTERIOR', code: 'INTERIOR', name: 'Interior', soldOut: true, perPerson: null, guarantee: false },
        { cls: 'OUTSIDE', code: 'YO', name: 'Ocean View', guarantee: true, soldOut: false, available: null, perPerson: 470.82 },
        { cls: 'OUTSIDE', code: 'CO', name: 'Connecting Ocean View', guarantee: false, soldOut: false, available: 18, perPerson: 511.82 },
        { cls: 'BALCONY', code: 'XB', name: 'Ocean View Balcony', guarantee: true, soldOut: false, available: null, perPerson: 491.82 },
        { cls: 'BALCONY', code: 'B', name: 'Spacious Ocean View Balcony', guarantee: false, soldOut: false, available: 17, perPerson: 541.32 },
        { cls: 'DELUXE', code: 'DELUXE', name: 'Suite', soldOut: true, perPerson: null, guarantee: false }
    ];
    const ctx = { awardClass: 'OUTSIDE', awardRetail: 941.64, taxes: 245.64, includeTaxes: true, isGty: true };

    test('GTY award is taxes; connecting pays the fare delta', () => {
        const rows = RS.rowsForPopup(jewel, ctx);
        const yo = rows.find(r => r.code === 'YO');
        const co = rows.find(r => r.code === 'CO');
        expect(yo.award).toBe(true);
        expect(yo.note).toBe('GTY');
        expect(co.youPay).toBeCloseTo(327.64, 2);
        expect(co.note).toBe('18 left');
    });

    test('a non-GTY award is the cheapest assigned room in that class', () => {
        const rows = RS.rowsForPopup(jewel, Object.assign({}, ctx, { isGty: false }));
        expect(rows.find(r => r.award).code).toBe('CO');
    });
    test('a 1-guest award uses the GOBO formula, not taxes', () => {
        const rows = RS.rowsForPopup(jewel, Object.assign({}, ctx, { isGobo: true, goboOfferValue: 400 }));
        const yo = rows.find(r => r.award);
        expect(yo.youPay).toBeCloseTo(691.64, 2);
        expect(yo.taxesOnly).toBe(false);
    });

    test('Veranda is Celebrity balcony, so a suite is above the award', () => {
        expect(RS.classifyAward('Veranda')).toBe('BALCONY');
        const pay = RS.youPayForCode({ codeRetail: 2000, codeClass: 'DELUXE', awardRetail: 800, awardClass: RS.classifyAward('Veranda'), taxes: 200, includeTaxes: true, dualChoiceAmt: 550 });
        expect(pay).toBeGreaterThan(200);
    });


    test('dual-choice credit applies only above the awarded class', () => {
        const xb = RS.youPayForCode({ codeRetail: 983.64, codeClass: 'BALCONY', awardRetail: 941.64, awardClass: 'OUTSIDE', taxes: 245.64, includeTaxes: true, dualChoiceAmt: 800 });
        const co = RS.youPayForCode({ codeRetail: 1023.64, codeClass: 'OUTSIDE', awardRetail: 941.64, awardClass: 'OUTSIDE', taxes: 245.64, includeTaxes: true, dualChoiceAmt: 800 });
        const b = RS.youPayForCode({ codeRetail: 1082.64, codeClass: 'BALCONY', awardRetail: 941.64, awardClass: 'OUTSIDE', taxes: 245.64, includeTaxes: true, dualChoiceAmt: 800 });
        expect(xb).toBeCloseTo(245.64, 2);
        expect(co).toBeCloseTo(327.64, 2);
        expect(b).toBeCloseTo(282.64, 2);
    });

    test('pick a cabin is the cheapest non-guarantee at or above the award', () => {
        expect(RS.pickACabin(jewel, ctx)).toBeCloseTo(327.64, 2);
    });

    test('Celebrity ships use the Celebrity host', () => {
        expect(RS.brandForSailing({ shipName: 'Celebrity Apex' })).toBe('C');
        expect(RS.brandForSailing({ shipName: 'Jewel of the Seas' })).toBe('R');
        expect(RS.hostFor('C')).toBe('www.celebritycruises.com');
        expect(RS.buildUrl('C', 'AX07W681', '2026-11-28', 'USA')).toContain('https://www.celebritycruises.com/room-selection/api/v1/rooms?filter=');
    });

    test('parser keeps the parent class, not the subtype code', () => {
        const parsed = RS.subtypesFromRooms({ rooms: [{ options: { stateroomTypes: [
            { code: 'BALCONY', stateroomSubtypes: [{ code: 'B', name: 'Spacious', categoryCode: '1B', guarantee: false, stateroomsAvailable: 17, pricing: { perPersonAmount: 541.32 } }] }
        ] } }] });
        expect(parsed[0].cls).toBe('BALCONY');
        expect(parsed[0].categoryCode).toBe('1B');
        expect(parsed[0].name).toBe('Spacious');
    });

    test('Celebrity concierge is its own class, above balcony', () => {
        const parsed = RS.subtypesFromRooms({ rooms: [{ options: { stateroomTypes: [
            { code: 'CONCIERGE', stateroomSubtypes: [{ code: 'XC', name: 'Concierge Guarantee', guarantee: true, pricing: { perPersonAmount: 1369.22 } }] }
        ] } }] });
        expect(parsed[0].cls).toBe('CONCIERGE');
        expect(RS.classifyAward('Concierge Class')).toBe('CONCIERGE');
        const pay = RS.youPayForCode({ codeRetail: 2738.44, codeClass: 'CONCIERGE', awardRetail: 2000, awardClass: 'BALCONY', taxes: 200, includeTaxes: true, dualChoiceAmt: 800 });
        expect(pay).toBeGreaterThan(200);
    });

    test('package code comes from the booking link when the cache field is empty', () => {
        expect(RS.packageIdFrom({ itineraryCode: '', bookingLink: '/booking/landing?groupId=FR05MIA-1&packageCode=FR05E073&sailDate=2027-04-03' })).toBe('FR05E073');
    });

    test('a class the ship does not have is omitted, not sold out', () => {
        const rows = RS.rowsForPopup(jewel, ctx);
        expect(rows.some(r => r.cls === 'CONCIERGE' || r.cls === 'AQUA')).toBe(false);
        expect(rows.some(r => r.cls === 'INTERIOR' && r.soldOut)).toBe(true);
    });

    test('same-class You Pay uses the Royal chooses price on the row, not a lower casino price', () => {
        const rows = RS.rowsForPopup([
            { cls: 'OUTSIDE', code: 'YO', name: 'Ocean View', guarantee: true, soldOut: false, perPerson: 407.67 },
            { cls: 'OUTSIDE', code: 'N', name: 'Ocean View', guarantee: false, soldOut: false, available: 2, perPerson: 444.17 }
        ], { awardClass: 'OUTSIDE', awardRetail: 795.34, taxes: 355.34, includeTaxes: false, isGty: true, dualChoiceAmt: 550 });
        const assigned = rows.find(r => r.code === 'N');
        expect(assigned.youPay).toBeCloseTo(73, 2);
    });

    test('loyalty number is a qualifier, and an empty one stays off the request', () => {
        const withLoyalty = JSON.parse(decodeURIComponent(RS.buildUrl('R', 'AL04W246', '2027-01-10', 'USA', 'L1').split('filter=')[1]));
        const without = JSON.parse(decodeURIComponent(RS.buildUrl('R', 'AL04W246', '2027-01-10', 'USA').split('filter=')[1]));
        expect(withLoyalty.rooms[0].qualifiers.loyaltyNumber).toBe('L1');
        expect(without.rooms[0].qualifiers).toEqual({});
    });

    test('an awarded row is taxes-only, so a zero is not a free room', () => {
        const rows = RS.rowsForPopup(jewel, Object.assign({}, ctx, { includeTaxes: false }));
        expect(rows.find(r => r.code === 'YO').taxesOnly).toBe(true);
    });





});
