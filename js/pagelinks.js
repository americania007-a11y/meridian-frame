(function(){
  var p = location.pathname;
  var cur = p.indexOf('/arabic') === 0 ? 'ar' : (p.indexOf('/ai-agents') === 0 ? 'ai' : 'home');
  var links = [
    {k:'home', href:'/', t:'Home'},
    {k:'ar', href:'/arabic/', t:'العربية · English'},
    {k:'ai', href:'/ai-agents/', t:'AI Agents'}
  ];
  var css = '.mf-pages{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:9999;display:flex;gap:6px;padding:6px 6px 9px;border-radius:999px;background:rgba(12,12,14,.78);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border:1px solid rgba(212,175,95,.45);box-shadow:0 6px 24px rgba(0,0,0,.35);font:600 13px/1 system-ui,-apple-system,"Segoe UI",sans-serif;direction:ltr}'+
    '.mf-pages a{position:relative;color:#f3e7c9;text-decoration:none;padding:9px 14px;border-radius:999px;white-space:nowrap;border:1.5px solid transparent;'+
      'background-image:linear-gradient(180deg,#2a2633,#17151d),linear-gradient(110deg,#f1c866 0%,#74e0d3 22%,#bba4ff 46%,#ffa6c4 70%,#f1c866 100%);background-origin:border-box;background-clip:padding-box,border-box;background-size:100% 100%,300% 100%;'+
      'box-shadow:inset 0 1px 0 rgba(255,255,255,.12),0 3px 0 #07060a,0 6px 12px rgba(0,0,0,.35);'+
      'transform:perspective(420px) rotateX(var(--bx,0deg)) rotateY(var(--by,0deg)) translateY(var(--bz,0px));transition:transform .16s ease-out,box-shadow .16s ease-out,filter .2s;animation:mfp-flow 7s linear infinite}'+
    '.mf-pages a:hover{--bz:-1px;filter:brightness(1.15);box-shadow:inset 0 1px 0 rgba(255,255,255,.16),0 4px 0 #07060a,0 8px 16px rgba(0,0,0,.4),0 0 16px rgba(187,164,255,.45)}'+
    '.mf-pages a:active{--bz:3px;box-shadow:inset 0 2px 4px rgba(0,0,0,.4),0 0 0 #07060a,0 2px 6px rgba(0,0,0,.3)}'+
    '.mf-pages a[aria-current="page"]{color:#1a1622;font-weight:700;text-shadow:0 1px 0 rgba(255,255,255,.45);border-color:rgba(255,255,255,.7);'+
      'background-image:linear-gradient(180deg,rgba(255,255,255,.42) 0%,rgba(255,255,255,.1) 48%,rgba(0,0,0,0) 52%,rgba(0,0,0,.06) 100%),linear-gradient(110deg,#f1c866 0%,#74e0d3 22%,#bba4ff 46%,#ffa6c4 70%,#f1c866 100%);background-clip:border-box,border-box;'+
      'box-shadow:inset 0 1px 0 rgba(255,255,255,.8),inset 0 -2px 0 rgba(0,0,0,.12),0 3px 0 #8e6c2c,0 0 0 2px rgba(255,255,255,.85),0 0 22px rgba(212,175,95,.6)}'+
    '.mf-pages a:focus-visible{outline:2px solid #f1c866;outline-offset:3px}'+
    '@keyframes mfp-flow{from{background-position:0 0,0% 50%}to{background-position:0 0,150% 50%}}'+
    '@media(prefers-reduced-motion:reduce){.mf-pages a{animation:none;transform:none}}'+
    '@media(max-width:420px){.mf-pages{font-size:12px}.mf-pages a{padding:8px 10px}}'+
    'body{padding-bottom:72px}';
  var s = document.createElement('style'); s.textContent = css; document.head.appendChild(s);
  var nav = document.createElement('nav'); nav.className = 'mf-pages'; nav.setAttribute('aria-label','Meridian Frame pages');
  links.forEach(function(l){ var a=document.createElement('a'); a.href=l.href; a.textContent=l.t; if(l.k===cur) a.setAttribute('aria-current','page'); nav.appendChild(a); });
  function add(){ document.body.appendChild(nav); }
  if (document.body) add(); else document.addEventListener('DOMContentLoaded', add);
})();
