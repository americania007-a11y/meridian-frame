(function(){
  var p = location.pathname;
  var cur = p.indexOf('/arabic') === 0 ? 'ar' : (p.indexOf('/ai-agents') === 0 ? 'ai' : 'home');
  var links = [
    {k:'home', href:'/', t:'Home'},
    {k:'ar', href:'/arabic/', t:'العربية · English'},
    {k:'ai', href:'/ai-agents/', t:'AI Agents'}
  ];
  var css = '.mf-pages{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:9999;display:flex;gap:4px;padding:5px;border-radius:999px;background:rgba(12,12,14,.78);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border:1px solid rgba(212,175,95,.45);box-shadow:0 6px 24px rgba(0,0,0,.35);font:600 13px/1 system-ui,-apple-system,"Segoe UI",sans-serif;direction:ltr}'+
    '.mf-pages a{color:#f3e7c9;text-decoration:none;padding:9px 14px;border-radius:999px;white-space:nowrap;transition:background .2s}'+
    '.mf-pages a:hover{background:rgba(212,175,95,.18)}'+
    '.mf-pages a[aria-current="page"]{background:#d4af5f;color:#141414}'+
    '@media(max-width:420px){.mf-pages{font-size:12px}.mf-pages a{padding:8px 10px}}'+
    'body{padding-bottom:72px}';
  var s = document.createElement('style'); s.textContent = css; document.head.appendChild(s);
  var nav = document.createElement('nav'); nav.className = 'mf-pages'; nav.setAttribute('aria-label','Meridian Frame pages');
  links.forEach(function(l){ var a=document.createElement('a'); a.href=l.href; a.textContent=l.t; if(l.k===cur) a.setAttribute('aria-current','page'); nav.appendChild(a); });
  function add(){ document.body.appendChild(nav); }
  if (document.body) add(); else document.addEventListener('DOMContentLoaded', add);
})();
