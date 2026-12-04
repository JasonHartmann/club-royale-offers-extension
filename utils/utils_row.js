(function(){
    // Ensure Utils exists (core should be loaded before this file via manifest order)
    if (typeof Utils === 'undefined') window.Utils = {};

    Utils.createOfferRow = function ({offer, sailing}, isNewest = false, isExpiringSoon = false, idx = null) {
        const row = document.createElement('tr');
        let hiddenSet = null;
        try { hiddenSet = App.TableRenderer.getHiddenColumnsSet(App.TableRenderer.lastState); } catch(e) { hiddenSet = null; }
        const isHiddenCol = (key) => !!(hiddenSet && hiddenSet.has(key));
        const tdClass = (key, base) => `${base}${isHiddenCol(key) ? ' gobo-col-hidden' : ''}`;
        // Attach identifying data attributes for recomputation of offerValue
        try {
            row.dataset.offerCode = (offer.campaignOffer?.offerCode || '').toString().trim();
            row.dataset.sailDate = (sailing.sailDate || '').toString().trim().slice(0,10); // raw ISO slice
            row.dataset.shipName = (sailing.shipName || '').toString().trim();
            row.dataset.shipCode = (sailing.shipCode || '').toString().trim();
            if (idx !== null && idx !== undefined) row.dataset.offerIndex = String(idx);
            // Ensure sailing has a stable __b2bRowId so handlers can attach during incremental render
            try {
                if (sailing && !sailing.__b2bRowId) {
                    sailing.__b2bRowId = B2BUtils.buildB2BRowId(offer, sailing, idx);
                }
                if (sailing && sailing.__b2bRowId) row.dataset.b2bRowId = sailing.__b2bRowId;
            } catch(e){}
        } catch(e){}
        row.className = 'hover:bg-gray-50';
        if (idx !== null && idx !== undefined) {
            row.classList.add(idx % 2 === 0 ? 'gobo-row-even' : 'gobo-row-odd');
        }
        if (isNewest) row.classList.add('newest-offer-row');
        if (isExpiringSoon) row.classList.add('expiring-soon-row');
        let guestsText = sailing.isGOBO ? '1 Guest' : '2 Guests';
        if (sailing.isDOLLARSOFF && sailing.DOLLARSOFF_AMT > 0) guestsText += ` + $${sailing.DOLLARSOFF_AMT} off`;
        if (sailing.isFREEPLAY && sailing.FREEPLAY_AMT > 0) guestsText += ` + $${sailing.FREEPLAY_AMT} freeplay`;
        let room = sailing.roomType;
        if (sailing.isGTY) room = room ? room + ' GTY' : 'GTY';
        const itinerary = sailing.itineraryDescription || sailing.sailingType?.name || '-';
        const {nights, destination} = Utils.parseItinerary(itinerary);
        // Build stable itinerary key: ONLY shipCode+sailDate (SD_<shipCode>_<YYYY-MM-DD>)
        let itineraryKey;
        try {
            const sailDate = sailing?.sailDate ? String(sailing.sailDate).trim().slice(0,10) : '';
            const shipCode = sailing?.shipCode ? String(sailing.shipCode).trim() : '';
            itineraryKey = (shipCode && sailDate) ? `SD_${shipCode}_${sailDate}` : (sailDate ? `SD_UNKNOWN_${sailDate}` : 'SD_UNKNOWN');
        } catch(e) { itineraryKey = 'SD_UNKNOWN'; }
        const perksStr = Utils.computePerks(offer, sailing);
        const codeCell = offer.campaignOffer?.offerCode || '-';
        let dualChoiceAmt = null;
        try { dualChoiceAmt = App.Utils.getDualChoiceDollarOff(offer, sailing); } catch(e){}
        const shipClass = Utils.getShipClass(sailing.shipName);
        // Trade-in value extraction & formatting (inserted between Expiration and Name columns)
        const rawTrade = offer.campaignOffer?.tradeInValue;
        let tradeDisplay = '-';
        try { tradeDisplay = App.Utils.formatTradeValue(rawTrade); } catch(e){}
        // New Value column (Offer Value)
        let valueDisplay;
        try {
            const rawVal = App.Utils.computeOfferValue(offer, sailing);
            valueDisplay = App.Utils.formatOfferValue(rawVal);
        } catch(e){ valueDisplay = undefined; }
        let includeTaxesAndFees = true;
        try { includeTaxesAndFees = App.Utils.getIncludeTaxesAndFeesPreference(App.TableRenderer.lastState); } catch(e){}
        const upgradeOptions = { includeTaxes: includeTaxesAndFees, state: App.TableRenderer ? App.TableRenderer.lastState : null };
        let interiorDisplay;
        let oceanViewUpgradeDisplay;
        let balconyUpgradeDisplay;
        let suiteUpgradeDisplay;
        try {
            const interiorRaw = App.Utils.computeInteriorYouPayPrice(offer, sailing, upgradeOptions);
            interiorDisplay = App.Utils.formatOfferValue(interiorRaw);
        } catch(e){ interiorDisplay = undefined; }
        try {
            oceanViewUpgradeDisplay = App.Utils.formatUpgradePriceForColumn('oceanViewUpgrade', offer, sailing, upgradeOptions);
            balconyUpgradeDisplay = App.Utils.formatUpgradePriceForColumn('balconyUpgrade', offer, sailing, upgradeOptions);
            suiteUpgradeDisplay = App.Utils.formatUpgradePriceForColumn('suiteUpgrade', offer, sailing, upgradeOptions);
        } catch(e){ oceanViewUpgradeDisplay='-'; balconyUpgradeDisplay='-'; suiteUpgradeDisplay='-'; interiorDisplay=interiorDisplay||'-'; }
        // Favorite / ID column setup
        let isFavoritesView = false;
        try { isFavoritesView = App.CurrentProfile && App.CurrentProfile.key === 'goob-favorites'; } catch(e){}
        let favCellHtml;
        if (isFavoritesView && idx !== null) {
            // Show saved profileId as ID icon, with Trash Icon below
            let savedProfileId = (sailing && sailing.__profileId !== undefined && sailing.__profileId !== null)
                ? sailing.__profileId
                : (offer && offer.__favoriteMeta && offer.__favoriteMeta.profileId !== undefined && offer.__favoriteMeta.profileId !== null)
                    ? offer.__favoriteMeta.profileId
                    : '-';
            // Use combined badge logic based on savedProfileId parts (fixed at save time)
            let badgeText, badgeClass;
            const parts = typeof savedProfileId === 'string'
                ? savedProfileId.split('-').map(id => parseInt(id, 10)).filter(n => !isNaN(n))
                : [];
            if (savedProfileId === 'C' || parts.length >= 2) {
                if (parts.length >= 2) {
                    badgeText = `${parts[0]}+${parts[1]}`;
                    const sum = parts[0] + parts[1];
                    badgeClass = `profile-id-badge-combined profile-id-badge-combined-${sum}`;
                } else {
                    badgeText = 'C';
                    badgeClass = 'profile-id-badge-combined';
                }
            } else {
                badgeText = String(savedProfileId);
                badgeClass = `profile-id-badge profile-id-badge-${savedProfileId}`;
            }
            favCellHtml = `<td class="${tdClass('favorite','border p-1 text-center')}" data-col="favorite">
                <div style="display:flex;flex-direction:column;align-items:center;gap:4px;">
                    <span class="${badgeClass}" title="Profile ID #${savedProfileId}">${badgeText}</span>
                    <span class="trash-favorite" title="Remove from Favorites" style="cursor:pointer;">
                        <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                          <path d="M6 2V1.5C6 1.22 6.22 1 6.5 1H9.5C9.78 1 10 1.22 10 1.5V2M2 4H14M12.5 4V13.5C12.5 13.78 12.28 14 12 14H4C3.72 14 3.5 13.78 3.5 13.5V4M5.5 7V11M8 7V11M10.5 7V11" stroke="#888" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/>
                        </svg>
                    </span>
                </div>
            </td>`;
        } else {
            let profileId = null;
            try {
                if (App.CurrentProfile && App.CurrentProfile.state && App.CurrentProfile.state.profileId != null) {
                    profileId = App.CurrentProfile.state.profileId;
                }
            } catch(e){}
            let isFav = false;
            try { if (window.Favorites && Favorites.isFavorite) isFav = Favorites.isFavorite(offer, sailing, profileId); } catch(e){ /* ignore */ }
            favCellHtml = `<td class="${tdClass('favorite','border p-1 text-center')}" data-col="favorite" style="width:32px;">
                <button type="button" class="favorite-toggle" aria-label="${isFav ? 'Unfavorite' : 'Favorite'} sailing" title="${isFav ? 'Remove from Favorites' : 'Add to Favorites'}" style="cursor:pointer; background:none; border:none; font-size:14px; line-height:1; color:${isFav ? '#f5c518' : '#bbb'};">${isFav ? '\u2605' : '\u2606'}</button>
            </td>`;
        }
        const esc = (value) => String(value == null ? '' : value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
        let profileCellHtml = '';
        try {
            const headers = App && App.TableRenderer && App.TableRenderer.lastState && App.TableRenderer.lastState.headers;
            const showProfile = Array.isArray(headers) && headers.some(h => h && h.key === 'profile');
            if (showProfile) {
                const sources = (sailing && sailing.__profileSources) || (offer && offer.__profileSources) || [];
                const badges = sources.map(s => {
                    const id = (s && s.id != null && s.id !== '') ? String(s.id) : '?';
                    const title = (s && (s.email || s.key)) || ('Profile ' + id);
                    return `<span class="profile-id-badge profile-id-badge-${esc(id)}" title="${esc(title)}">${esc(id)}</span>`;
                }).join('');
                profileCellHtml = `<td class="${tdClass('profile','border p-1 text-center')}" data-col="profile"><div class="gobo-profile-sources">${badges || '-'}</div></td>`;
            }
        } catch (e) { profileCellHtml = ''; }
        let bookedBadge = '';
        try {
            if (typeof Bookings !== 'undefined' && Bookings.isBooked && sailing && Bookings.isBooked(sailing.shipCode, sailing.sailDate, typeof Bookings.activeBrand === 'function' ? Bookings.activeBrand() : null)) {
                bookedBadge = ' <span class="gobo-booked-badge" title="Already booked">Booked</span>';
            }
        } catch (e) {}
        row.innerHTML = `
            ${favCellHtml}
            ${profileCellHtml}
            <td class="${tdClass('b2bDepth','border p-2 b2b-depth-cell')}" data-col="b2bDepth"></td>
            <td class="${tdClass('offerCode','border p-2')}" data-col="offerCode">${esc(codeCell)}</td>
            <td class="${tdClass('offerDate','border p-2')}" data-col="offerDate">${Utils.formatDate(offer.campaignOffer?.startDate)}</td>
            <td class="${tdClass('expiration','border p-2')}" data-col="expiration">${Utils.formatDate(offer.campaignOffer?.reserveByDate)}</td>
            <td class="${tdClass('tradeInValue','border p-2')}" data-col="tradeInValue">${esc(tradeDisplay)}</td>
            <td class="${tdClass('offerValue','border p-2')}" data-col="offerValue">${valueDisplay}</td>
            <td class="${tdClass('interior','border p-2')}" data-col="interior">${interiorDisplay}</td>
            <td class="${tdClass('oceanViewUpgrade','border p-2')}" data-col="oceanViewUpgrade">${oceanViewUpgradeDisplay}</td>
            <td class="${tdClass('balconyUpgrade','border p-2')}" data-col="balconyUpgrade">${balconyUpgradeDisplay}</td>
            <td class="${tdClass('suiteUpgrade','border p-2')}" data-col="suiteUpgrade">${suiteUpgradeDisplay}</td>
            <td class="${tdClass('offerName','border p-2')}" data-col="offerName">${esc(offer.campaignOffer.name || '-')}</td>
            <td class="${tdClass('shipClass','border p-2')}" data-col="shipClass">${shipClass}</td>
            <td class="${tdClass('ship','border p-2')}" data-col="ship">${esc(sailing.shipName || '-')}${bookedBadge}</td>
            <td class="${tdClass('sailDate','border p-2')}" data-col="sailDate">${Utils.formatDate(sailing.sailDate)}</td>
            <td class="${tdClass('departurePort','border p-2')}" data-col="departurePort">${esc(sailing.departurePort?.name || '-')}</td>
            <td class="${tdClass('nights','border p-2')}" data-col="nights">${nights}</td>
            <td class="${tdClass('destination','border p-2 itinerary')}" data-col="destination" id="${esc(itineraryKey)}">${esc(destination)}</td>
            <td class="${tdClass('category','border p-2')}" data-col="category">${esc(room || '-')}</td>
            <td class="${tdClass('guests','border p-2')}" data-col="guests">${esc(guestsText)}</td>
            <td class="${tdClass('perks','border p-2')}" data-col="perks">${esc(perksStr)}</td>
        `;
            try {
                // If BackToBackTool has a persisted selection, apply persistent highlight
                // Do NOT apply this highlight when viewing the Favorites pseudo-profile
                // (it produces a persistent highlight that doesn't make sense in that view).
                try {
                    const viewingFavorites = App.CurrentProfile && App.CurrentProfile.key === 'goob-favorites';
                    if (!viewingFavorites && window.BackToBackTool && BackToBackTool._selectedRowId && row.dataset && row.dataset.b2bRowId && String(row.dataset.b2bRowId) === String(BackToBackTool._selectedRowId)) {
                        row.classList.add('gobo-b2b-selected');
                    }
                } catch(e) { /* ignore */ }
            const b2bCell = row.querySelector('.b2b-depth-cell');
            if (b2bCell) {
                const rowId = sailing && sailing.__b2bRowId;
                if (rowId) {
                    b2bCell.dataset.b2bRowId = rowId;
                    b2bCell.classList.add('b2b-depth-cell-action');
                    // Expose offerIndex on the cell for easier mapping during incremental updates
                    try { if (row.dataset && row.dataset.offerIndex !== undefined) b2bCell.dataset.offerIndex = row.dataset.offerIndex; } catch(e) {}
                    // If the TableRenderer has already computed depths, render the pill immediately
                    try {
                        if (App.TableRenderer.lastState && App.TableRenderer.updateB2BDepthCell) {
                            let idx;
                            try { idx = row.dataset && row.dataset.offerIndex !== undefined ? parseInt(row.dataset.offerIndex, 10) : null; } catch(e) { idx = null; }
                            if ((idx === null || isNaN(idx)) && row.dataset && row.dataset.b2bRowId) {
                                const rid = row.dataset.b2bRowId;
                                const found = (Array.isArray(App.TableRenderer.lastState.sortedOffers) ? App.TableRenderer.lastState.sortedOffers : []).findIndex(p => p && p.sailing && p.sailing.__b2bRowId === rid);
                                if (found >= 0) idx = found;
                            }
                            if (typeof idx === 'number' && idx >= 0 && Array.isArray(App.TableRenderer.lastState.sortedOffers)) {
                                const pair = App.TableRenderer.lastState.sortedOffers[idx];
                                if (pair && pair.sailing) {
                                    const depth = (typeof pair.sailing.__b2bDepth === 'number') ? pair.sailing.__b2bDepth : null;
                                    const chainId = pair.sailing && pair.sailing.__b2bChainId ? pair.sailing.__b2bChainId : null;
                                    if (depth !== null) {
                                        try { App.TableRenderer.updateB2BDepthCell(b2bCell, depth, chainId); } catch(e) {}
                                    }
                                }
                            }
                        }
                    } catch(e) { /* ignore immediate render errors */ }
                    if (!b2bCell.dataset.b2bCellBound) {
                        const handler = (ev) => {
                            ev.preventDefault();
                            ev.stopPropagation();
                            if (!window.BackToBackTool || typeof BackToBackTool.openByRowId !== 'function') return;
                            try { BackToBackTool.openByRowId(rowId); } catch(e){}
                        };
                        b2bCell.addEventListener('click', handler, true);
                        b2bCell.addEventListener('keydown', (ev) => {
                            if (ev.key === 'Enter' || ev.key === ' ') {
                                ev.preventDefault();
                                handler(ev);
                            }
                        }, true);
                        b2bCell.setAttribute('role', 'button');
                        b2bCell.setAttribute('tabindex', '0');
                        b2bCell.dataset.b2bCellBound = 'true';
                    }
                }
                if (window.BackToBackTool && typeof BackToBackTool.attachToCell === 'function') {
                    BackToBackTool.attachToCell(b2bCell, { offer, sailing });
                }
            }
        } catch(e) { /* ignore B2B attachment errors */ }
        // Wrap itinerary cell text in link immediately (so accordion rows also get links) if destination not placeholder
        try {
            const itinCell = row.querySelector('.itinerary');
            if (itinCell && !itinCell.querySelector('a.gobo-itinerary-link')) {
                const text = (itinCell.textContent || '').trim();
                itinCell.textContent = '';
                const a = document.createElement('a');
                a.href = '#';
                a.className = 'gobo-itinerary-link';
                a.dataset.itineraryKey = itineraryKey;
                // Attach offer category (raw room label) so the itinerary modal can compute estimates
                try { a.dataset.offerCategory = (offer.campaignOffer && offer.campaignOffer.category) ? String(offer.campaignOffer.category) : (sailing.roomType || ''); } catch(e) {}
                try { a.dataset.gty = sailing && sailing.isGTY ? '1' : '0'; } catch(e) {}
                try { if (sailing && sailing.itineraryCode) a.dataset.packageId = String(sailing.itineraryCode); } catch(e) {}
                try { if (dualChoiceAmt != null) a.dataset.dualChoiceDollarOff = String(dualChoiceAmt); } catch(e){}
                a.textContent = text || destination || itineraryKey;
                a.addEventListener('click', (ev) => {
                    ev.preventDefault();
                    try { if (ItineraryCache && typeof ItineraryCache.showModal === 'function') ItineraryCache.showModal(itineraryKey, a); } catch(e){ /* ignore */ }
                });
                itinCell.appendChild(a);
            }
        } catch(e){ /* ignore itinerary link wrapping errors */ }
        try {
            const code = (offer.campaignOffer && offer.campaignOffer.offerCode) ? String(offer.campaignOffer.offerCode).trim() : '';
            const codeTd = row.querySelector('td[data-col="offerCode"]');
            if (code && codeTd && !codeTd.querySelector('a.gobo-offer-view-link')) {
                codeTd.textContent = '';
                const a = document.createElement('a');
                a.href = '#';
                a.className = 'gobo-offer-view-link';
                a.dataset.offerCode = code;
                a.textContent = code;
                a.setAttribute('aria-label', 'Open flyer for offer ' + code);
                a.addEventListener('click', (ev) => {
                    ev.preventDefault();
                    try {
                        const state = App.TableRenderer && App.TableRenderer.lastState;
                        if (window.OfferPdf && typeof OfferPdf.open === 'function') OfferPdf.open(code, state);
                    } catch (e) {}
                });
                codeTd.appendChild(a);
            }
        } catch (e) {}
        // Attach favorite toggle handler only when not in favorites overview
        if (!isFavoritesView) {
            try {
                const btn = row.querySelector('.favorite-toggle');
                if (btn && window.Favorites) {
                        btn.addEventListener('click', (e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        let profileId = null;
                        try { if (App.CurrentProfile && App.CurrentProfile.state) profileId = App.CurrentProfile.state.profileId; } catch(err){}
                        try { if (Favorites.ensureProfileExists) Favorites.ensureProfileExists(); } catch(err){}
                        try { Favorites.toggleFavorite(offer, sailing, profileId); } catch(err){ console.debug('[favorite-toggle] toggle error', err); }
                        // Re-evaluate favorite state
                        let nowFav = false;
                        try { nowFav = Favorites.isFavorite(offer, sailing, profileId); } catch(e2){ /* ignore */ }
                        btn.textContent = nowFav ? '\u2605' : '\u2606';
                        btn.style.color = nowFav ? '#f5c518' : '#bbb';
                        btn.setAttribute('aria-label', nowFav ? 'Unfavorite sailing' : 'Favorite sailing');
                        btn.title = nowFav ? 'Remove from Favorites' : 'Add to Favorites';
                    });
                }
            } catch(e){ /* ignore */ }
        } else {
            // Attach trash icon handler in favorites view
            try {
                const trashBtn = row.querySelector('.trash-favorite');
                if (trashBtn && window.Favorites) {
                    trashBtn.addEventListener('click', (e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        // Determine stored profileId (embedded in sailing)
                        let embeddedPid = sailing && (sailing.__profileId !== undefined ? sailing.__profileId : (offer.__favoriteMeta && offer.__favoriteMeta.profileId));
                        try { Favorites.removeFavorite(offer, sailing, embeddedPid); } catch(err){ console.debug('[trash-favorite] remove error', err); }
                        try {
                            // Remove row from DOM immediately for responsiveness
                            row.parentElement && row.parentElement.removeChild(row);
                        } catch(remErr){ /* ignore */ }
                    });
                }
            } catch(e){ /* ignore */ }
        }
        return row;
    };
})();
