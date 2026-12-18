/* Master Suite Pro v12.8.3 — iOS Safari PWA Compatibility Bridge */
(function () {
  if (window.__MS_IOS_PWA_BRIDGE_READY__) return;
  window.__MS_IOS_PWA_BRIDGE_READY__ = true;

  var APP_VERSION = "12.8.3";
  var HWID_KEY = "MS_IOS_PWA_HWID_V1";
  var PRO_PREFIX = "MS_IOS_PRO_ACT_";
  var SEEN_PREFIX = "MS_IOS_NOTIF_SEEN_";

  function safeStorageGet(k) {
    try { return localStorage.getItem(k); } catch (e) { return null; }
  }
  function safeStorageSet(k, v) {
    try { localStorage.setItem(k, String(v)); return true; } catch (e) { return false; }
  }

  function getOrCreateHwId() {
    var id = safeStorageGet(HWID_KEY);
    if (id) return id;
    var rnd = "";
    try {
      var arr = new Uint8Array(8);
      crypto.getRandomValues(arr);
      for (var i = 0; i < arr.length; i++) rnd += arr[i].toString(16).padStart(2, "0");
    } catch (e) {
      rnd = Math.random().toString(16).slice(2) + Date.now().toString(16);
    }
    id = "IOS-PWA-" + rnd.toUpperCase().slice(0, 16);
    safeStorageSet(HWID_KEY, id);
    return id;
  }

  function cleanBase64(data) {
    if (!data) return "";
    var s = String(data).trim();
    var idx = s.indexOf("base64,");
    if (idx !== -1) s = s.slice(idx + 7);
    return s.replace(/\s+/g, "");
  }

  function base64ToBlob(b64, mimeType) {
    var clean = cleanBase64(b64);
    var bin = atob(clean);
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Blob([bytes], { type: mimeType || "application/octet-stream" });
  }

  function guessMime(fileName, mimeType) {
    if (mimeType) return mimeType;
    var f = String(fileName || "").toLowerCase();
    if (f.endsWith(".pdf")) return "application/pdf";
    if (f.endsWith(".png")) return "image/png";
    if (f.endsWith(".jpg") || f.endsWith(".jpeg")) return "image/jpeg";
    if (f.endsWith(".json")) return "application/json";
    if (f.endsWith(".csv")) return "text/csv";
    if (f.endsWith(".xlsx")) return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    if (f.endsWith(".html") || f.endsWith(".htm")) return "text/html";
    return "application/octet-stream";
  }

  function triggerDownloadOrShare(blob, fileName, preferOpen) {
    try {
      var safeName = (fileName || "MasterSuite_File").replace(/[\\/:*?"<>|]/g, "_");
      if (!preferOpen && navigator.share && navigator.canShare) {
        try {
          var file = new File([blob], safeName, { type: blob.type || "application/octet-stream" });
          if (navigator.canShare({ files: [file] })) {
            navigator.share({ files: [file], title: safeName }).catch(function () {});
            return true;
          }
        } catch (e) {}
      }
      var url = URL.createObjectURL(blob);
      if (preferOpen) {
        var win = window.open(url, "_blank");
        if (!win) {
          var a = document.createElement("a");
          a.href = url;
          a.download = safeName;
          document.body.appendChild(a);
          a.click();
          a.remove();
        }
      } else {
        var a2 = document.createElement("a");
        a2.href = url;
        a2.download = safeName;
        document.body.appendChild(a2);
        a2.click();
        a2.remove();
      }
      setTimeout(function () { try { URL.revokeObjectURL(url); } catch (e) {} }, 60000);
      return true;
    } catch (e) {
      return false;
    }
  }

  function printHtmlInIos(htmlContent, jobName, landscape) {
    try {
      var pageCss = landscape
        ? "<style>@page{size:A4 landscape;margin:8mm;}@media print{body{-webkit-print-color-adjust:exact;print-color-adjust:exact;}}</style>"
        : "<style>@page{size:A4 portrait;margin:8mm;}@media print{body{-webkit-print-color-adjust:exact;print-color-adjust:exact;}}</style>";
      var content = String(htmlContent || "");
      if (/<\/head>/i.test(content)) {
        content = content.replace(/<\/head>/i, pageCss + "</head>");
      } else {
        content = "<!DOCTYPE html><html dir='rtl'><head><meta charset='UTF-8'><title>" + (jobName || "Print") + "</title>" + pageCss + "</head><body>" + content + "</body></html>";
      }

      var iframe = document.createElement("iframe");
      iframe.style.position = "fixed";
      iframe.style.right = "0";
      iframe.style.bottom = "0";
      iframe.style.width = "1px";
      iframe.style.height = "1px";
      iframe.style.border = "0";
      iframe.style.opacity = "0";
      document.body.appendChild(iframe);

      var doc = iframe.contentWindow && iframe.contentWindow.document;
      if (!doc) {
        iframe.remove();
        window.print();
        return;
      }
      doc.open();
      doc.write(content);
      doc.close();

      setTimeout(function () {
        try {
          iframe.contentWindow.focus();
          iframe.contentWindow.print();
        } catch (e) {
          window.print();
        }
        setTimeout(function () { try { iframe.remove(); } catch (e) {} }, 3000);
      }, 350);
    } catch (e) {
      window.print();
    }
  }

  function notifyWeb(title, body) {
    try {
      if ("Notification" in window && Notification.permission === "granted") {
        new Notification(title || "Master Suite Pro", {
          body: body || "",
          icon: "./icons/icon-192.png"
        });
      }
    } catch (e) {}
  }

  var bridge = {
    // Security (web-safe stubs; iOS Safari does not expose native FLAG_SECURE)
    setScreenCaptureAllowed: function (allowed) {},
    setSecureFlag: function (secure) {},

    // Attendance GPS via Safari Geolocation (dispatches to top window & all sub-app iframes)
    requestAttendanceLocation: function (callbackName) {
      var cb = function (payload) {
        try {
          if (callbackName && typeof window[callbackName] === "function") {
            window[callbackName](payload);
          }
          var frames = document.querySelectorAll("iframe");
          for (var i = 0; i < frames.length; i++) {
            try {
              var cw = frames[i].contentWindow;
              if (cw && callbackName && typeof cw[callbackName] === "function") {
                cw[callbackName](payload);
              }
            } catch (e2) {}
          }
        } catch (e) {}
      };
      if (!navigator.geolocation) {
        cb({ ok: false, error: "gps_disabled" });
        return;
      }
      navigator.geolocation.getCurrentPosition(
        function (pos) {
          cb({
            ok: true,
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            accuracy: pos.coords.accuracy || 10,
            isMock: false,
            provider: "ios-safari-gps"
          });
        },
        function (err) {
          var code = (err && err.code === 1) ? "permission_denied" : "gps_disabled";
          cb({ ok: false, error: code });
        },
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
      );
    },

    authenticateForAttendance: function (callbackName) {
      var payload = { ok: false, error: "biometric_unavailable" };
      try {
        if (callbackName && typeof window[callbackName] === "function") window[callbackName](payload);
        var frames = document.querySelectorAll("iframe");
        for (var i = 0; i < frames.length; i++) {
          try {
            var cw = frames[i].contentWindow;
            if (cw && callbackName && typeof cw[callbackName] === "function") cw[callbackName](payload);
          } catch (e2) {}
        }
      } catch (e) {}
    },

    // Device & PRO Licensing
    getDeviceHardwareId: function () { return getOrCreateHwId(); },
    isProActivatedForUser: function (username) {
      if (!username) return false;
      return !!safeStorageGet(PRO_PREFIX + String(username).trim().toLowerCase());
    },
    saveProActivationForUser: function (username, serial) {
      if (!username || !serial) return false;
      return safeStorageSet(PRO_PREFIX + String(username).trim().toLowerCase(), serial);
    },
    switchToProAppIdentity: function () { return true; },
    getAppVersion: function () { return APP_VERSION; },

    // Theme & UI
    setSystemBarTheme: function (isLight) {
      try {
        var meta = document.querySelector('meta[name="theme-color"]');
        if (meta) meta.setAttribute("content", isLight ? "#f8fafc" : "#030812");
      } catch (e) {}
    },
    isReduceMotionEnabled: function () {
      try { return window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; }
    },
    performHaptic: function () {},
    hapticClick: function () {},

    // Biometrics (not natively available in Safari PWA without WebAuthn server)
    isBiometricAvailable: function () { return false; },
    saveBiometricCredentials: function () { return false; },
    hasBiometricEnrollment: function () { return false; },
    getBiometricBoundUsername: function () { return ""; },
    clearBiometricCredentials: function () {},
    authenticateWithBiometric: function () {},

    // Files & Base64
    saveBase64File: function (arg1, arg2, mimeType) {
      try {
        // Handle either (fileName, base64) or (base64, fileName)
        var isFirstB64 = String(arg1 || "").length > 180 || String(arg1 || "").indexOf("base64,") !== -1;
        var b64 = isFirstB64 ? arg1 : arg2;
        var fileName = isFirstB64 ? arg2 : arg1;
        var blob = base64ToBlob(b64, guessMime(fileName, mimeType));
        return triggerDownloadOrShare(blob, fileName, false);
      } catch (e) { return false; }
    },
    openBase64File: function (base64Data, fileName, mimeType) {
      try {
        var blob = base64ToBlob(base64Data, guessMime(fileName, mimeType));
        return triggerDownloadOrShare(blob, fileName, true);
      } catch (e) { return false; }
    },

    // Printing
    printBase64Pdf: function (base64Data, jobName) {
      try {
        var blob = base64ToBlob(base64Data, "application/pdf");
        return triggerDownloadOrShare(blob, (jobName || "Document") + ".pdf", true);
      } catch (e) { return false; }
    },
    printHtmlContent: function (htmlContent, jobName) {
      printHtmlInIos(htmlContent, jobName, false);
    },
    printHtmlContentLandscape: function (htmlContent, jobName, landscape) {
      printHtmlInIos(htmlContent, jobName, !!landscape);
    },
    printCurrentPage: function () {
      window.print();
    },

    // Notifications
    syncAppNotificationTopics: function () {},
    consumePendingNotificationTarget: function () { return ""; },
    showBatchNotification: function (a1, a2) { notifyWeb(a1, a2); },
    showTargetedNotification: function (title, body) { notifyWeb(title, body); },
    showUpdateNotification: function (title, body) { notifyWeb(title, body); },
    isBatchNotificationSeen: function (id) { return !!safeStorageGet(SEEN_PREFIX + id); },
    markBatchNotificationSeen: function (id) { safeStorageSet(SEEN_PREFIX + id, "1"); },
    setBatchSyncScriptUrl: function () {},
    areNotificationsEnabled: function () {
      try { return "Notification" in window && Notification.permission === "granted"; } catch (e) { return false; }
    },
    requestNotificationPermission: function () {
      try {
        if ("Notification" in window && Notification.requestPermission) {
          Notification.requestPermission().then(function (res) {
            var granted = (res === "granted");
            if (typeof window.__msOnNotifPermChanged === "function") {
              window.__msOnNotifPermChanged(granted);
            }
          });
        }
      } catch (e) {}
    },

    // Utilities
    openUpdateUrl: function (url) {
      if (url) window.open(url, "_blank", "noopener");
    },
    startVoiceInput: function (lang) {
      try {
        var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SR) return;
        var rec = new SR();
        rec.lang = lang || "ar-EG";
        rec.interimResults = false;
        rec.maxAlternatives = 1;
        rec.onresult = function (ev) {
          var txt = ev && ev.results && ev.results[0] && ev.results[0][0] ? ev.results[0][0].transcript : "";
          if (txt && typeof window.onNativeVoiceResult === "function") {
            window.onNativeVoiceResult(txt);
          }
        };
        rec.start();
      } catch (e) {}
    },
    startBarcodeScan: function () {},
    updateHomeWidget: function () {},
    closeApp: function () {}
  };

  window.Android = bridge;
  window.AndroidSecurityBridge = bridge;
  window.AndroidInterface = bridge;
  window.AndroidSecurity = bridge;

  // Automatically propagate bridge into all sub-app <iframe srcdoc> frames on iOS Safari
  function attachBridgeToIframe(ifr) {
    if (!ifr || ifr.__msIosBridgeBound) return;
    ifr.__msIosBridgeBound = true;
    function inject() {
      try {
        var cw = ifr.contentWindow;
        if (cw) {
          cw.Android = bridge;
          cw.AndroidSecurityBridge = bridge;
          cw.AndroidInterface = bridge;
          cw.AndroidSecurity = bridge;
        }
      } catch (e) {}
    }
    ifr.addEventListener("load", inject);
    inject();
  }

  function scanIframes() {
    try {
      var list = document.querySelectorAll("iframe");
      for (var i = 0; i < list.length; i++) attachBridgeToIframe(list[i]);
    } catch (e) {}
  }

  if (typeof MutationObserver !== "undefined") {
    var obs = new MutationObserver(scanIframes);
    var startObs = function () {
      if (document.documentElement) {
        obs.observe(document.documentElement, { childList: true, subtree: true });
        scanIframes();
      }
    };
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", startObs);
    } else {
      startObs();
    }
  }
})();
