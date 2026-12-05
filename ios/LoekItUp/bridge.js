// Ingevoegd door de iOS-app vóór de site laadt.
// Koppelt browserfuncties die in een app-webview niet (goed) werken aan iOS zelf.
(function () {
    'use strict';
    var PUBLIC_SITE_URL = '__PUBLIC_SITE_URL__';

    function post(msg) {
        try { window.webkit.messageHandlers.loek.postMessage(msg); } catch (e) { /* niet in de app */ }
    }

    // Laat de site weten dat hij in de app draait (voor eventuele CSS: html.ios-app …).
    document.documentElement.classList.add('ios-app');
    window.LoekNative = {
        isApp: true,
        haptic: function (style) { post({ type: 'haptic', style: style || 'light' }); },
        copy: function (text) { post({ type: 'copy', text: String(text) }); },
        share: function (opts) { post({ type: 'share', text: opts && opts.text, url: opts && opts.url }); }
    };

    // iOS kent navigator.vibrate niet: vertaal trilpatronen naar echte haptics.
    navigator.vibrate = function (pattern) {
        var style = 'light';
        if (Array.isArray(pattern)) {
            style = pattern.length >= 5 ? 'complete' : (pattern[0] >= 50 ? 'error' : 'success');
        } else if (pattern >= 50) {
            style = 'heavy';
        } else if (pattern >= 30) {
            style = 'medium';
        }
        post({ type: 'haptic', style: style });
        return true;
    };

    // Klembord: de app-pagina telt niet als "beveiligde context", dus via iOS kopiëren.
    var clipboard = {
        writeText: function (text) { post({ type: 'copy', text: String(text) }); return Promise.resolve(); },
        readText: function () { return Promise.reject(new Error('Plakken vanuit het klembord kan hier niet.')); }
    };
    try { Object.defineProperty(navigator, 'clipboard', { value: clipboard, configurable: true }); } catch (e) { /* negeren */ }

    // Deelmenu van iOS gebruiken voor navigator.share.
    navigator.share = function (data) {
        data = data || {};
        post({ type: 'share', text: [data.title, data.text].filter(Boolean).join('\n'), url: data.url });
        return Promise.resolve();
    };
    navigator.canShare = function () { return true; };

    // De app draait op loekitup://app/ — deellinks moeten naar de echte website wijzen.
    function toPublicUrl(url) {
        return String(url).replace(/^loekitup:\/\/app\/(index\.html)?/, PUBLIC_SITE_URL);
    }

    // Geen service worker nodig: de site zit al in de app.
    var noServiceWorker = {
        register: function () { return Promise.reject(new Error('Niet nodig in de app')); },
        getRegistrations: function () { return Promise.resolve([]); }
    };
    try { Object.defineProperty(navigator, 'serviceWorker', { value: noServiceWorker, configurable: true }); } catch (e) { /* negeren */ }

    // Na het laden van app.js de functies van de site vervangen waar nodig.
    document.addEventListener('DOMContentLoaded', function () {
        if (typeof window.triggerHaptic === 'function') {
            window.triggerHaptic = function (type) { post({ type: 'haptic', style: type || 'light' }); };
        }
        if (typeof window.buildShareUrlForList === 'function') {
            var original = window.buildShareUrlForList;
            window.buildShareUrlForList = function () {
                return Promise.resolve(original.apply(this, arguments)).then(toPublicUrl);
            };
        }
    });
})();
