// Collapsed category rows for the itinerary popup. Details expand on click.
function paintRoomGroups(pTable, tbody, rows, opts) {
    const includeTaxes = !opts || opts.includeTaxes !== false;
    const royalUp = (total) => {
        const n = Number(total);
        if (!isFinite(n)) return '';
        return '$' + Math.ceil(n).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 });
    };
    const youText = (row) => {
        if (row.soldOut) return 'Sold Out';
        if (row.taxesOnly && !includeTaxes) return 'Taxes excl.';
        return royalUp(row.youPay);
    };
    const codeTag = (parent, row) => {
        const code = row.category || row.code;
        if (!code) return;
        const sp = document.createElement('span');
        sp.className = 'gobo-itinerary-gty';
        sp.textContent = ' \u00b7 ' + code;
        parent.appendChild(sp);
    };
    const head = pTable.querySelector('thead tr');
    if (head) {
        head.textContent = '';
        ['Room', 'Retail', 'You Pay (ESTIMATED)'].forEach((h, i) => {
            const th = document.createElement('th');
            th.textContent = h;
            if (i === 1 || i === 2) th.style.textAlign = 'right';
            head.appendChild(th);
        });
    }
    tbody.textContent = '';
    const groups = [];
    rows.forEach(row => {
        let g = null;
        for (let i = 0; i < groups.length; i++) if (groups[i].cls === row.cls) g = groups[i];
        if (!g) { g = { cls: row.cls, rows: [] }; groups.push(g); }
        g.rows.push(row);
    });
    groups.forEach(g => {
        const priced = g.rows.filter(r => !r.soldOut);
        const summary = priced.find(r => r.guarantee) || priced[0] || g.rows[0];
        const details = priced.filter(r => r !== summary);
        const tr = document.createElement('tr');
        if (summary.award) tr.classList.add('gobo-itinerary-current-category');
        const name = document.createElement('td');
        let chev = null;
        if (details.length) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'gobo-itin-toggle';
            chev = document.createElement('span');
            chev.className = 'gobo-itin-chev';
            chev.textContent = '\u25b8';
            btn.appendChild(chev);
            btn.appendChild(document.createTextNode(' ' + (summary.label || g.cls)));
            name.appendChild(btn);
            codeTag(name, summary);
        } else {
            name.textContent = summary.label || g.cls;
            codeTag(name, summary);
        }
        if (summary.note) {
            const sp = document.createElement('span');
            sp.className = 'gobo-itinerary-gty';
            sp.textContent = ' \u00b7 ' + summary.note;
            name.appendChild(sp);
        }
        const retail = document.createElement('td');
        retail.style.textAlign = 'right';
        retail.textContent = summary.soldOut ? 'Sold Out' : royalUp(summary.retail);
        const you = document.createElement('td');
        you.style.textAlign = 'right';
        you.textContent = youText(summary);
        if (!summary.soldOut) {
            you.title = summary.taxesOnly && !includeTaxes
                ? 'You Pay is the tax. Taxes are excluded, so this is not free.'
                : 'Estimated. A casino booking can reprice this.';
            you.classList.add('gobo-itinerary-youpay');
        }
        tr.appendChild(name); tr.appendChild(retail); tr.appendChild(you);
        tbody.appendChild(tr);
        if (!details.length) return;
        const detailRows = details.map(row => {
            const dtr = document.createElement('tr');
            dtr.className = 'gobo-itinerary-sub gobo-itin-detail' + (row.award ? ' gobo-itinerary-current-category open' : '');
            const dn = document.createElement('td');
            dn.textContent = row.label || '';
            codeTag(dn, row);
            if (row.note) {
                const sp = document.createElement('span');
                sp.className = 'gobo-itinerary-gty';
                sp.textContent = ' \u00b7 ' + row.note;
                dn.appendChild(sp);
            }
            const dr = document.createElement('td');
            dr.style.textAlign = 'right';
            dr.textContent = royalUp(row.retail);
            const dy = document.createElement('td');
            dy.style.textAlign = 'right';
            dy.textContent = youText(row);
            dy.title = row.taxesOnly && !includeTaxes
                ? 'You Pay is the tax. Taxes are excluded, so this is not free.'
                : 'Estimated. A casino booking can reprice this.';
            dtr.appendChild(dn); dtr.appendChild(dr); dtr.appendChild(dy);
            tbody.appendChild(dtr);
            return dtr;
        });
        if (details.some(r => r.award)) {
            detailRows.forEach(r => r.classList.add('open'));
            if (chev) chev.textContent = '\u25be';
        }
        name.querySelector('button').addEventListener('click', (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            const open = !detailRows[0].classList.contains('open');
            detailRows.forEach(r => r.classList.toggle('open', open));
            chev.textContent = open ? '\u25be' : '\u25b8';
        });
    });
    const shown = rows.find(r => r.award);
    const awardRetail = opts && opts.awardRetail;
    if (shown && awardRetail != null && isFinite(Number(awardRetail)) && Math.abs(shown.retail - Number(awardRetail)) > 1) {
        const note = document.createElement('div');
        note.className = 'gobo-itinerary-taxes';
        note.textContent = (shown.guarantee ? 'GTY' : (shown.label || 'Awarded room')) + ' is ' + royalUp(shown.retail) + ' on the booking page. The offer table still uses ' + ((typeof App !== 'undefined' && App.Utils && typeof App.Utils.formatOfferValue === 'function') ? App.Utils.formatOfferValue(awardRetail) : ('$' + Math.round(Number(awardRetail)).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 }))) + '.';
        pTable.insertAdjacentElement('afterend', note);
    }
}
try { if (typeof window !== 'undefined') window.paintRoomGroups = paintRoomGroups; } catch (e) {}
try { if (typeof module !== 'undefined' && module.exports) module.exports = { paintRoomGroups: paintRoomGroups }; } catch (e) {}
