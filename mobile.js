/* =====================================================
 * Loek it Up — mobiele app-laag
 * Alleen actief op telefoonformaat (≤ 640px). De desktopsite blijft ongewijzigd:
 * alles wat hier wordt toegevoegd is op grotere schermen verborgen via mobile.css.
 * ===================================================== */
(function () {
    'use strict';

    const mobileMq = window.matchMedia('(max-width: 640px)');
    const darkMq = window.matchMedia('(prefers-color-scheme: dark)');
    const isMobile = () => mobileMq.matches;
    const isNl = () => (typeof getLanguage === 'function' ? getLanguage() : 'nl') !== 'en';
    const L = (nl, en) => (isNl() ? nl : en);

    // ---------- Standalone (op beginscherm gezet) ----------
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
    if (isStandalone) document.documentElement.classList.add('standalone');

    // ---------- Thema: volg telefoon zolang je zelf niets hebt gekozen ----------
    const baseIsDark = isDarkModeEnabled;
    isDarkModeEnabled = function () {
        if (isMobile() && localStorage.getItem(DARK_MODE_SETTINGS_KEY) === null) return darkMq.matches;
        return baseIsDark();
    };

    const baseApplyTheme = applyTheme;
    applyTheme = function () {
        baseApplyTheme();
        updateThemeColor();
    };

    function updateThemeColor() {
        const meta = document.querySelector('meta[name="theme-color"]');
        if (!meta) return;
        if (!meta.dataset.desktop) meta.dataset.desktop = meta.getAttribute('content');
        if (isMobile()) {
            meta.setAttribute('content', document.body.classList.contains('dark') ? '#0f0f12' : '#f6f4ef');
        } else {
            meta.setAttribute('content', meta.dataset.desktop);
        }
    }

    darkMq.addEventListener('change', () => {
        if (localStorage.getItem(DARK_MODE_SETTINGS_KEY) === null) applyTheme();
    });
    mobileMq.addEventListener('change', () => applyTheme());

    // ---------- Home: "verder waar je gebleven was" + kerncijfers ----------
    function getActiveSession() {
        try { return JSON.parse(localStorage.getItem('activeStudySession') || 'null'); } catch { return null; }
    }

    function countMastered(list) {
        return groupWordsByMastery(list.words || []).mastered.length;
    }

    function pickHeroList() {
        if (!Array.isArray(wordLists) || wordLists.length === 0) return null;
        const session = getActiveSession();
        if (session && session.listId) {
            const l = wordLists.find(x => x.id === session.listId);
            if (l) return { list: l, resume: true };
        }
        // Laatst geoefende lijst gaat voor; pas als er nooit geoefend is de nieuwste lijst
        const studied = wordLists.filter(l => l.lastStudied);
        if (studied.length) {
            const last = studied.reduce((a, b) => (Number(b.lastStudied) > Number(a.lastStudied) ? b : a));
            return { list: last, resume: false, fresh: false };
        }
        const sorted = [...wordLists].sort((a, b) => {
            const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
            const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
            return tb - ta;
        });
        return { list: sorted[0], resume: false, fresh: true };
    }

    function ensureHomeBlock() {
        let el = document.getElementById('m-home');
        if (el) return el;
        const home = document.getElementById('home-view');
        if (!home) return null;
        el = document.createElement('section');
        el.id = 'm-home';
        el.className = 'm-only';
        home.insertBefore(el, home.firstChild);

        const footer = document.createElement('button');
        footer.type = 'button';
        footer.className = 'm-only m-feedback-link';
        footer.onclick = () => openFeedbackModal();
        home.appendChild(footer);
        return el;
    }

    function renderMobileHome() {
        const el = ensureHomeBlock();
        if (!el) return;

        const pick = pickHeroList();
        const logo = document.querySelector('.welcome-logo-image');
        const logoHtml = logo ? logo.outerHTML : '';
        let hero;
        if (pick) {
            const { list, resume, fresh } = pick;
            const total = (list.words || []).length;
            const mastered = countMastered(list);
            hero = `
            <div class="m-hero">
                <small>${resume ? L('VERDER WAAR JE GEBLEVEN WAS', 'PICK UP WHERE YOU LEFT OFF') : fresh ? L('BEGIN MET', 'START WITH') : L('LAATST GEOEFEND', 'LAST STUDIED')}</small>
                <h2>${escapeHtml(list.title)}</h2>
                <p>${L(`${mastered} van ${total} woorden geleerd`, `${mastered} of ${total} words learned`)}</p>
                <button type="button" class="m-hero-btn" data-list="${list.id}" data-resume="${resume ? 1 : 0}">
                    <i class="fas fa-play"></i> ${resume ? L('Ga verder', 'Continue') : L('Oefenen', 'Practice')}
                </button>
                <div class="m-hero-loek" aria-hidden="true">${logoHtml}</div>
            </div>`;
        } else {
            hero = `
            <div class="m-hero">
                <small>${L('WELKOM BIJ LOEK IT UP', 'WELCOME TO LOEK IT UP')}</small>
                <h2>${L('Maak je eerste lijst', 'Create your first list')}</h2>
                <p>${L('De slimste manier om woordjes te leren', 'The smartest way to learn words')}</p>
                <button type="button" class="m-hero-btn" data-create="1"><i class="fas fa-plus"></i> ${L('Nieuwe lijst', 'New list')}</button>
                <div class="m-hero-loek" aria-hidden="true">${logoHtml}</div>
            </div>`;
        }

        const g = getGamificationData();
        const today = getTodayStr();
        const todayWords = g.todayDate === today ? (g.todayWords || 0) : 0;
        const goal = g.dailyGoal || DAILY_GOAL_WORDS;
        const learned = (wordLists || []).reduce((n, l) => n + countMastered(l), 0);

        el.innerHTML = `${hero}
            <div class="m-kpis">
                <button type="button" class="m-kpi" onclick="showStatsView()"><i class="fas fa-fire m-c-orange"></i><b>${g.streak || 0}</b><span>${L('dagen', 'days')}</span></button>
                <button type="button" class="m-kpi" onclick="showStatsView()"><i class="fas fa-bullseye m-c-accent"></i><b>${Math.min(todayWords, goal)}/${goal}</b><span>${L('dagdoel', 'daily goal')}</span></button>
                <button type="button" class="m-kpi" onclick="showStatsView()"><i class="fas fa-brain m-c-purple"></i><b>${learned}</b><span>${L('geleerd', 'learned')}</span></button>
            </div>`;

        const btn = el.querySelector('.m-hero-btn');
        if (btn) btn.addEventListener('click', () => {
            if (btn.dataset.create) { showCreateList(); return; }
            const id = btn.dataset.list;
            showListDetail(id);
            if (btn.dataset.resume === '1') resumeStudy();
        });

        const fb = document.querySelector('#home-view .m-feedback-link');
        if (fb) fb.innerHTML = `<i class="fas fa-comment-dots"></i> ${escapeHtml(t('feedback_cta_title'))}`;
    }

    // ---------- Lijstkaarten: vak-kleur + voortgangsring ----------
    function decorateListCards() {
        document.querySelectorAll('#word-lists-container .word-list-card').forEach(card => {
            const m = (card.getAttribute('onclick') || '').match(/'([^']+)'/);
            if (!m) return;
            const list = wordLists.find(l => l.id === m[1]);
            if (!list) return;
            card.dataset.subject = list.subject || 'other';
            if (card.querySelector('.m-ring')) return;
            const pct = calculateListProgress(list).progressPct || 0;
            const ring = document.createElement('div');
            ring.className = 'm-ring m-only';
            ring.style.setProperty('--p', pct);
            ring.innerHTML = `<span>${pct}</span>`;
            ring.setAttribute('aria-label', t('pct_learned', { pct }));
            card.appendChild(ring);
        });
    }

    const baseRenderWordLists = renderWordLists;
    renderWordLists = function () {
        baseRenderWordLists.apply(this, arguments);
        try { decorateListCards(); renderMobileHome(); } catch (e) { console.error('mobile home', e); }
    };

    const baseUpdateGamificationUI = updateGamificationUI;
    updateGamificationUI = function () {
        baseUpdateGamificationUI.apply(this, arguments);
        try { renderMobileHome(); } catch (e) { /* home nog niet klaar */ }
    };

    // Terug naar home → cijfers en "verder"-kaart verversen
    const baseShowHome = typeof showHome === 'function' ? showHome : null;
    if (baseShowHome) {
        showHome = function () {
            const r = baseShowHome.apply(this, arguments);
            try { renderMobileHome(); } catch (e) { /* noop */ }
            return r;
        };
    }

    // Lijstpagina: vak-kleur doorgeven aan het icoon
    const baseShowListDetail = showListDetail;
    showListDetail = function (listId) {
        const r = baseShowListDetail.apply(this, arguments);
        const list = (wordLists || []).find(l => l.id === listId);
        const view = document.getElementById('list-view');
        if (view) view.dataset.subject = (list && list.subject) || 'other';
        return r;
    };

    // ---------- Native gevoel ----------
    // Korte tik-feedback (Android) op tabbalk
    document.addEventListener('click', e => {
        if (!isMobile()) return;
        if (e.target.closest('.mobile-nav-btn') && typeof triggerHaptic === 'function') triggerHaptic('light');
    }, true);

    // Bovenaan scrollen bij opnieuw tikken op de actieve tab
    document.addEventListener('click', e => {
        const btn = e.target.closest('.mobile-nav-btn.active');
        if (btn && isMobile()) window.scrollTo({ top: 0, behavior: 'smooth' });
    }, true);

    // Altijd bovenaan beginnen bij wisselen van scherm (ook op desktop)
    const baseShowView = showView;
    showView = function (viewId) {
        const prev = document.querySelector('.view.active');
        const r = baseShowView.apply(this, arguments);
        if (prev && prev.id !== viewId) {
            window.scrollTo(0, 0);
            const main = document.getElementById('main-content');
            if (main) main.scrollTop = 0;
            const view = document.getElementById(viewId);
            if (view) view.scrollTop = 0;
        }
        return r;
    };

    // Veeg vanaf de linkerrand = terug (zoals in een iPhone-app). Alleen als app op beginscherm,
    // want in Safari doet de browser dit zelf al. Niet tijdens oefenen of met een pop-up open.
    if (isStandalone) {
        let sx = 0, sy = 0, tracking = false;
        document.addEventListener('touchstart', e => {
            const t0 = e.touches[0];
            tracking = isMobile() && e.touches.length === 1 && t0.clientX < 24
                && !document.body.classList.contains('study-active')
                && !document.querySelector('.modal:not(.hidden)')
                && !document.getElementById('home-view').classList.contains('active');
            sx = t0.clientX; sy = t0.clientY;
        }, { passive: true });
        document.addEventListener('touchend', e => {
            if (!tracking) return;
            tracking = false;
            const t1 = e.changedTouches[0];
            const dx = t1.clientX - sx, dy = Math.abs(t1.clientY - sy);
            if (dx > 80 && dy < 60) {
                if (typeof triggerHaptic === 'function') triggerHaptic('light');
                if (history.length > 1) history.back(); else showHome();
            }
        }, { passive: true });
    }

    document.addEventListener('DOMContentLoaded', () => {
        updateThemeColor();
        try { decorateListCards(); renderMobileHome(); } catch (e) { /* noop */ }
    });
})();
