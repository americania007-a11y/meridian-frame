(function(){
  var p = location.pathname;
  var cur = p.indexOf('/arabic') === 0 ? 'ar' : (p.indexOf('/ai-agents') === 0 ? 'ai' : 'home');
  var links = [
    {k:'home', href:'/', t:'Home'},
    {k:'ar', href:'/arabic/', t:'العربية · English'},
    {k:'ai', href:'/ai-agents/', t:'AI Agents'}
  ];
  var G = 'linear-gradient(180deg,rgba(255,255,255,.16) 0%,rgba(255,255,255,.07) 50%,rgba(255,255,255,.04) 100%),linear-gradient(0deg,rgba(22,17,10,.42),rgba(22,17,10,.42))';
  var SW = 'linear-gradient(115deg,transparent 0%,transparent 40%,color-mix(in srgb,color-mix(in srgb,var(--mfb-tone,#f1c866) 70%,white) 0%,transparent) 42%,color-mix(in srgb,var(--mfb-tone,#f1c866) 38%,transparent) 48%,color-mix(in srgb,color-mix(in srgb,var(--mfb-tone,#f1c866) 45%,white) 58%,transparent) 50%,color-mix(in srgb,var(--mfb-tone,#f1c866) 38%,transparent) 52%,color-mix(in srgb,color-mix(in srgb,var(--mfb-tone,#f1c866) 70%,white) 0%,transparent) 58%,transparent 60%,transparent 100%)';
  var SP = 'radial-gradient(110px 50px at var(--mx,50%) var(--my,0%),color-mix(in srgb,var(--mfb-tone,#f1c866) calc(var(--mfb-spot,.22)*100%),transparent),transparent 70%)';
  var css = '.mf-pages{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:9999;display:flex;gap:6px;padding:6px;border-radius:999px;background:rgba(12,12,14,.35);backdrop-filter:blur(12px) saturate(1.3);-webkit-backdrop-filter:blur(12px) saturate(1.3);border:1px solid color-mix(in srgb,var(--mfb-tone,#f1c866) 45%,transparent);box-shadow:0 6px 24px rgba(0,0,0,.3),inset 0 1px 0 rgba(255,255,255,.18);font:600 13px/1 system-ui,-apple-system,"Segoe UI",sans-serif;direction:ltr}'+
    '.mf-pages a{--mfb-spot:.22;position:relative;color:#fff7e2;text-decoration:none;padding:9px 14px;border-radius:999px;white-space:nowrap;border:1px solid color-mix(in srgb,var(--mfb-tone,#f1c866) 62%,transparent);'+
      'background-image:'+SP+','+SW+','+G+';background-size:100% 100%,300% 100%,100% 100%;background-repeat:no-repeat;background-position:0 0,120% 0,0 0;'+
      'text-shadow:0 1px 2px rgba(0,0,0,.55),0 0 10px rgba(0,0,0,.25);'+
      'box-shadow:inset 0 1px 0 rgba(255,255,255,.38),inset 0 -1px 0 color-mix(in srgb,var(--mfb-tone,#f1c866) 22%,transparent),0 4px 12px rgba(0,0,0,.25),0 0 10px color-mix(in srgb,var(--mfb-tone,#f1c866) 18%,transparent);'+
      'transform:perspective(420px) rotateX(var(--bx,0deg)) rotateY(var(--by,0deg)) translateY(var(--bz,0px));transition:transform .16s ease-out,box-shadow .22s ease-out,border-color .22s,--mfb-tone .35s ease-out;animation:mfp-sheen 5.5s ease-in-out infinite,mfb-tone 9s ease-in-out infinite}'+
    '.mf-pages a:is(:hover,:active,.mfb-touch){--bz:-2px;--mfb-spot:.5;color:#fffaf0;border-color:color-mix(in srgb,color-mix(in srgb,var(--mfb-tone,#f1c866) 70%,white) 95%,transparent);animation:mfp-sheen 1.8s ease-in-out infinite;box-shadow:inset 0 1px 0 rgba(255,255,255,.55),inset 0 0 16px color-mix(in srgb,var(--mfb-tone,#f1c866) 22%,transparent),0 6px 16px rgba(0,0,0,.3),0 0 18px color-mix(in srgb,var(--mfb-tone,#f1c866) 60%,transparent),0 0 40px color-mix(in srgb,var(--mfb-tone,#f1c866) 42%,transparent)}'+
    '.mf-pages a:active{--bz:2px;transition-duration:.06s}'+
    '.mf-pages a[aria-current="page"]{color:#fff3cf;font-weight:700;border-color:color-mix(in srgb,color-mix(in srgb,var(--mfb-tone,#f1c866) 70%,white) 95%,transparent);'+
      'background-image:'+SP+','+SW+',linear-gradient(180deg,color-mix(in srgb,var(--mfb-tone,#f1c866) 36%,transparent),color-mix(in srgb,var(--mfb-tone,#f1c866) 18%,transparent)),'+G+';background-size:100% 100%,300% 100%,100% 100%,100% 100%;'+
      'box-shadow:inset 0 1px 0 rgba(255,255,255,.5),inset 0 0 14px color-mix(in srgb,var(--mfb-tone,#f1c866) 25%,transparent),0 4px 12px rgba(0,0,0,.25),0 0 16px color-mix(in srgb,var(--mfb-tone,#f1c866) 45%,transparent)}'+
    '.mf-pages a:focus-visible{outline:2px solid #f1c866;outline-offset:3px}'+
    '@keyframes mfp-sheen{0%,55%{background-position:0 0,120% 0,0 0,0 0}100%{background-position:0 0,-20% 0,0 0,0 0}}'+
    '@media(max-width:0px),(prefers-reduced-motion:reduce){.mf-pages a{animation:none}}'+
    '@media(max-width:0px){.mf-pages a{transform:none}}'+
    '@media(max-width:420px){.mf-pages{font-size:12px}.mf-pages a{padding:8px 10px}}'+
    'body{padding-bottom:72px}';
  var s = document.createElement('style'); s.textContent = css; document.head.appendChild(s);
  var nav = document.createElement('nav'); nav.className = 'mf-pages'; nav.setAttribute('aria-label','Meridian Frame pages');
  links.forEach(function(l){ var a=document.createElement('a'); a.href=l.href; a.textContent=l.t; if(l.k===cur) a.setAttribute('aria-current','page'); nav.appendChild(a); });
  function add(){ document.body.appendChild(nav); }
  if (document.body) add(); else document.addEventListener('DOMContentLoaded', add);
})();
