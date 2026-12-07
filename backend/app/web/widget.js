/*!
 * CalcPro widget: встраивание калькулятора на любой сайт (Tilda, WordPress, OpenCart, HTML).
 *
 * 1) Блок на странице:
 *    <div data-calcpro="metal"></div>
 *    <script src="https://ВАШ-ДОМЕН/widget.js" async></script>
 *
 * 2) Плавающая кнопка с окном:
 *    <script src="https://ВАШ-ДОМЕН/widget.js" data-calc="metal" data-mode="button"
 *            data-label="Рассчитать стоимость" data-color="#f97316" async></script>
 *
 * Атрибуты блока: data-header="0" скрывает заголовок калькулятора.
 * UTM-метки страницы и её адрес передаются в заявку автоматически.
 */
(function () {
  "use strict";
  var script = document.currentScript || (function () {
    var s = document.querySelectorAll('script[src*="widget.js"]');
    return s[s.length - 1];
  })();
  if (!script) return;
  var BASE = new URL(script.src, location.href).origin;
  var frames = [];

  function src(slug, header) {
    var q = new URLSearchParams(location.search);
    var p = new URLSearchParams();
    p.set("src", location.href.slice(0, 450));
    q.forEach(function (v, k) { if (k.indexOf("utm_") === 0) p.set(k, v); });
    if (header === "0") p.set("header", "0");
    return BASE + "/embed/" + encodeURIComponent(slug) + "?" + p.toString();
  }

  function makeFrame(slug, header) {
    var f = document.createElement("iframe");
    f.src = src(slug, header);
    f.title = "Калькулятор стоимости";
    f.loading = "lazy";
    f.setAttribute("allow", "clipboard-write");
    f.style.cssText = "width:100%;border:0;display:block;min-height:420px;height:760px;background:transparent;transition:height .2s ease";
    frames.push(f);
    return f;
  }

  function mountBlocks() {
    var nodes = document.querySelectorAll("[data-calcpro]:not([data-calcpro-ready])");
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      el.setAttribute("data-calcpro-ready", "1");
      el.appendChild(makeFrame(el.getAttribute("data-calcpro"), el.getAttribute("data-header")));
    }
  }

  function mountButton(slug, label, color) {
    var btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = label || "Рассчитать стоимость";
    btn.style.cssText = "position:fixed;right:20px;bottom:20px;z-index:2147483000;border:0;border-radius:16px;" +
      "padding:15px 22px;font:700 15px/1 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#fff;cursor:pointer;" +
      "background:" + (color || "#4f46e5") + ";box-shadow:0 12px 30px -10px rgba(15,23,42,.55)";
    var overlay = document.createElement("div");
    overlay.style.cssText = "position:fixed;inset:0;z-index:2147483001;background:rgba(15,23,42,.55);display:none;" +
      "overflow-y:auto;padding:24px 12px;-webkit-overflow-scrolling:touch";
    var box = document.createElement("div");
    box.style.cssText = "position:relative;max-width:1180px;margin:0 auto;background:#f8fafc;border-radius:24px;padding:16px";
    var close = document.createElement("button");
    close.type = "button";
    close.setAttribute("aria-label", "Закрыть");
    close.innerHTML = "&times;";
    close.style.cssText = "position:absolute;right:12px;top:10px;z-index:2;width:38px;height:38px;border:0;border-radius:50%;" +
      "background:#e2e8f0;font:400 26px/38px system-ui;color:#334155;cursor:pointer";
    box.appendChild(close);
    overlay.appendChild(box);
    var frame = null;
    btn.onclick = function () {
      if (!frame) { frame = makeFrame(slug, "1"); box.appendChild(frame); }
      overlay.style.display = "block";
      btn.style.display = "none";
      document.documentElement.style.overflow = "hidden";
    };
    function hide() { overlay.style.display = "none"; btn.style.display = ""; document.documentElement.style.overflow = ""; }
    close.onclick = hide;
    overlay.addEventListener("click", function (e) { if (e.target === overlay) hide(); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") hide(); });
    document.body.appendChild(btn);
    document.body.appendChild(overlay);
  }

  window.addEventListener("message", function (e) {
    if (e.origin !== BASE || !e.data || typeof e.data !== "object") return;
    for (var i = 0; i < frames.length; i++) {
      var f = frames[i];
      if (f.contentWindow !== e.source) continue;
      if (e.data.type === "calcpro:height" && e.data.height > 0) f.style.height = e.data.height + "px";
      if (e.data.type === "calcpro:scroll") {
        var r = f.getBoundingClientRect();
        if (r.top < 0 || r.top > window.innerHeight * 0.5) f.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
  });

  function init() {
    mountBlocks();
    var calc = script.getAttribute("data-calc");
    if (calc && script.getAttribute("data-mode") === "button") {
      mountButton(calc, script.getAttribute("data-label"), script.getAttribute("data-color"));
    } else if (calc && !script.hasAttribute("data-calcpro-done")) {
      script.setAttribute("data-calcpro-done", "1");
      var holder = document.createElement("div");
      holder.setAttribute("data-calcpro", calc);
      script.parentNode.insertBefore(holder, script.nextSibling);
      mountBlocks();
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
