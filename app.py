from base64 import b64encode
from html import escape
from urllib.parse import urlencode, quote

import streamlit as st

st.set_page_config(page_title="Aztekk Digital | Websites for Small Businesses", page_icon="🔺", layout="wide", initial_sidebar_state="collapsed")
st.set_option("client.toolbarMode", "minimal")

# Keep the original native controls available for clients with restricted scripts.
from pathlib import Path
import json

def showroom():
    folder = Path(__file__).resolve().parent / "shop"
    css = (folder / "site.css").read_text(encoding="utf-8")
    script = (folder / "app.js").read_text(encoding="utf-8")
    args = {k: st.query_params[k][:50] for k in ("demo", "lang") if k in st.query_params}
    photos = json.loads((folder / "images.json").read_text(encoding="utf-8"))
    # Streamlit preview only. Keep the shared Cloudflare template intact.
    script = script.replace("Apex Auto Spa", "Blackline Auto Studio").replace("Adobe Works", "Ironwood Outdoor Co.")
    script = script.replace('class="cover"><img src="${images[a[3]]}"', 'class="cover concept-cover concept-${i}"><img src="${images[a[3]]}"')
    for old, new in [
        ("Web design across the U.S.", "Las Cruces, NM · Serving the U.S."),
        ("Diseño web en todo EE. UU.", "Las Cruces, NM · Todo EE. UU."),
        ("Websites that <span class=\"red\">work for you.", "Give them a reason <span class=\"red\">to book."),
        ("Sitios web que <span class=\"red\">trabajan para ti.", "Dales un motivo <span class=\"red\">para reservar."),
        ("We build websites where customers can see your work, book a visit or request a quote.", "We build small business websites that show your work and make it easy to book, call or get a quote."),
        ("Interactive showroom / 09", "01 / Interactive demos"),
        ("Galería interactiva / 09", "01 / Demos interactivas"),
        ("See your business here.", "Try it as a customer."),
        ("Imagina tu negocio aquí.", "Prueba el sitio como cliente."),
        ("Pick a business to try a sample site.", "Choose a fictional business and try a booking, order or quote. Nothing gets sent."),
        ("Elige un negocio para probar un sitio de ejemplo.", "Elige un negocio ficticio y prueba una reserva, un pedido o una cotización. No se envía nada."),
        ("section(tr('Services','Servicios')", "section(tr('02 / Services','02 / Servicios')"),
        ("Starting prices','Precios iniciales", "04 / Pricing','04 / Precios"),
        ("Know where pricing starts.", "Compare starting prices."),
        ("Free initial concept','Propuesta inicial gratis", "06 / Free initial concept','06 / Propuesta inicial gratis"),
    ]:
        script = script.replace(old, new)
    if '<section id="solutions">' in script and '<section id="start-here">' in script and '<section id="pricing">' in script:
        first, rest = script.split('<section id="solutions">', 1)
        services, rest = rest.split('<section id="start-here">', 1)
        demos, rest = rest.split('<section id="pricing">', 1)
        script = first + '<section id="start-here">' + demos + '<section id="solutions">' + services + """
<section id="process">
${section(tr('03 / Process','03 / Proceso'),tr('From your photos to launch.','De tus fotos al lanzamiento.'))}
<div class="steps">
<article><h3>${tr('Share your work','Comparte tu trabajo')}</h3><p>${tr('Send your photos, services and the link you use for bookings.','Envíanos tus fotos, servicios y enlace de reservas.')}</p></article>
<article><h3>${tr('Review the design','Revisa el diseño')}</h3><p>${tr('Open the preview on your phone and tell us what to change.','Abre la vista previa en tu celular y dinos qué cambiar.')}</p></article>
<article><h3>${tr('Go live','Publica tu sitio')}</h3><p>${tr('Once you approve, we connect your domain and check the links and forms.','Con tu aprobación, conectamos tu dominio y probamos los enlaces y formularios.')}</p></article>
</div></section>
<section id="pricing">""" + rest
        script = script.replace('<section id="contact"', """
<section id="faq">
${section(tr('05 / FAQ','05 / Preguntas frecuentes'),tr('Before you start.','Antes de empezar.'))}
<details><summary>${tr('Can I keep my booking system?','¿Puedo conservar mi sistema de reservas?')}</summary><p>${tr('Yes. We can link your site to your existing booking page, including Square.','Sí. Podemos enlazar tu sitio con tu página de reservas actual, incluso si usas Square.')}</p></details>
<details><summary>${tr('Do I have to be in New Mexico?','¿Tengo que estar en Nuevo México?')}</summary><p>${tr('We work remotely with businesses across the U.S.','Trabajamos a distancia con negocios de todo Estados Unidos.')}</p></details>
<details><summary>${tr('What could cost extra?','¿Qué puede costar más?')}</summary><p>${tr('Hosting, third-party fees and optional features can change the total. We confirm the price with you before work begins.','El alojamiento, los servicios externos y las funciones opcionales pueden cambiar el total. Confirmamos el precio contigo antes de empezar.')}</p></details>
</section>
<section id="contact" """.rstrip(), 1)
    css += """
#az .hero{padding-block:clamp(42px,6vw,92px);gap:32px}
#az .hero>div{min-width:0}
#az .hero h1{line-height:1.02;text-wrap:balance}
#az .hero h1 .red{display:block;font-family:Georgia,serif;font-style:italic;letter-spacing:-.045em}
#az .wrap>section{padding-block:clamp(64px,8vw,120px);position:relative}
#az :is(#start-here,#process,#faq){background:#141418;box-shadow:0 0 0 100vmax #141418;clip-path:inset(0 -100vmax)}
#az section>.ey::before{content:"";display:inline-block;width:32px;height:2px;background:var(--r);vertical-align:middle;margin-right:12px}
#az section>h2{margin:16px 0 32px;text-wrap:balance;line-height:1.08}
#az .rail{margin-top:20px}
#az .steps{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:32px}
#az .steps article{padding-top:24px;border-top:2px solid #87332f}
#az .steps h3{font-size:24px;margin:0 0 12px}
#az #faq details{border-bottom:1px solid #39393f;padding:20px 0;margin:0}
#az #faq summary{font-size:18px;cursor:pointer}
#az #faq p{max-width:65ch}
#az #local-seo,#az #estimate-tools{margin-top:32px}
@media(max-width:760px){
#az .steps{grid-template-columns:1fr;gap:20px}
#az .hero-actions{display:grid;grid-template-columns:1fr;gap:12px}
#az .hero-actions a{justify-content:center;text-align:center}
#az .hero{grid-template-columns:minmax(0,1fr);gap:20px}
#az .wrap>section{padding-block:56px}
#az section>h2{font-size:clamp(32px,9vw,44px);margin-bottom:24px}
#az #contact{gap:32px}
}
"""
    css += "\n#az .concept-cover.concept-1{min-height:300px;background:#101216;border-bottom:4px solid #65dfff} #az .concept-cover.concept-1 img{filter:brightness(.65) contrast(1.15)} #az .concept-cover.concept-1 h3{font-style:italic;text-transform:uppercase;letter-spacing:-.06em} #az .concept-cover.concept-4{min-height:290px;background:#29392b;border-bottom:6px solid #ddc49d} #az .concept-cover.concept-4 h3{font-family:Georgia,serif;letter-spacing:-.04em} #az .concept-cover.concept-3{border-bottom:5px solid #ffb4ce} #az .concept-cover.concept-6{border-bottom:5px solid #ffad76} @media(max-width:600px){#az .concept-cover.concept-1,#az .concept-cover.concept-4{min-height:220px}}\n"
    # Preview navigation stays inside the Streamlit component.
    script = script.replace('function layout(){', """
let view=linkedDemo>=0?'start-here':'home';
function displayView(next,scroll=true){
 view=next;
 for(const panel of root.querySelectorAll('.wrap > section,.wrap > .hero')){
  panel.hidden=next==='home'?!['home','featured','process','faq','invite'].includes(panel.id):panel.id!==next;
 }
 for(const a of root.querySelectorAll('.nav a,.mobilelinks a')){
  if(a.hash==='#'+next)a.setAttribute('aria-current','page');
  else a.removeAttribute('aria-current');
 }
 if(next==='start-here')showTile();
 if(scroll){
  const title=$('#'+next).querySelector('h1,h2');
  title.tabIndex=-1;title.focus({preventScroll:true});
  $('.nav').scrollIntoView({block:'start'});
 }
}
function layout(){
const menu=[['home','Home','Inicio'],['start-here','Our work','Proyectos'],['solutions','Services','Servicios'],['pricing','Pricing','Precios'],['about','About','Nosotros'],['contact','Get a quote','Cotizar']];
const menuLinks=cls=>menu.map(([id,en,sp])=>link(id,tr(en,sp),cls)).join('');
""")
    import re
    script = re.sub(r'<nav class="links">.*?</nav>', '<nav class="links">${menuLinks("pageLink")}</nav>',script,count=1)
    script = re.sub(r'<nav class="mobilelinks".*?</nav>', '<nav class="mobilelinks" id="mobilelinks" hidden>${menuLinks("alt")}</nav>',script,count=1)
    script = script.replace('<div class="hero">','<div class="hero" id="home">',1)
    script = script.replace('<div class="phone">', """
<div class="desktopShot" aria-hidden="true"><img src="${images[1]}" alt=""><div><small>BLACKLINE AUTO STUDIO</small><strong>${tr('Full detail.','Detalle completo.')}</strong><span>${tr('View packages','Ver paquetes')} ↗</span></div></div>
<div class="phone">""",1)
    script = script.replace('<section id="start-here">', """
<section id="featured">
${section(tr('Selected concepts','Conceptos destacados'),tr('Step into the storefront.','Explora las tiendas.'))}
<div class="studioGrid">${[1,2,5].map((k,n)=>`<button class="project" data-project="${k}"><img src="${images[k]}" alt=""><span>${list[k][2]} ↗</span><small>${[tr('Compare detailing packages','Compara paquetes'),tr('Build a taco order','Arma tu pedido'),tr('Shop the collection','Explora la colección')][n]}</small></button>`).join('')}</div>
<div class="links">${link('start-here',tr('Try all nine demos','Ver las nueve demos'),'alt')}${link('solutions',tr('Explore services','Ver servicios'),'alt')}</div>
</section>
<section id="about">
${section(tr('About Aztekk Digital','Sobre Aztekk Digital'),tr('Based in Las Cruces. Working nationwide.','Desde Las Cruces para todo el país.'))}
<p>${tr('I started Aztekk Digital to help small businesses give customers an easier way to book or buy. If you already take appointments through Square, we can keep that setup and build your site around it.','Fundé Aztekk Digital para que los clientes de pequeños negocios puedan reservar o comprar fácilmente. Si ya usas Square, podemos conservarlo y diseñar tu sitio a su alrededor.')}</p>
<p>${tr('The showroom uses fictional businesses. Try a booking or an order to see how your own site could work.','La galería muestra negocios ficticios. Prueba una reserva o un pedido para ver cómo funcionaría tu sitio.')}</p>
${link('start-here',tr('Open the showroom','Ver proyectos'))}</section>
<section id="start-here">""",1)
    script = script.replace('<footer class="row">',"""
<section id="invite"><h2>${tr('What do you want customers to do next?','¿Qué quieres que hagan tus clientes?')}</h2>
<div class="links">${link('contact',tr('Get a free quote','Cotizar gratis'))}${link('pricing',tr('Compare prices','Comparar precios'),'alt')}</div></section>
<div class="links bottomNav">${menuLinks('pageLink')}</div>
<footer class="row">""",1)
    script = re.sub(r'0[1-6] / ', '', script)
    script = script.replace('intro=false;finishSeason()', 'displayView(view,false);intro=false;finishSeason()')
    script = script.replace('const target=$(b.hash);',"""const target=$(b.hash);
 if(target){
  const panel=target.closest('section,.hero');
  if(panel){displayView(panel.id);if(panel===target)return}
 }""")
    script = script.replace('let d=b.dataset;',"""let d=b.dataset;
 if(d.project!==undefined){view='start-here';switchTo(+d.project);displayView(view);return}""")
    script = script.replace("sync();$('#pricing').scrollIntoView({block:'start'});return;", "sync();displayView('pricing');$('#estimate-tools').scrollIntoView({block:'start'});return;")
    script = script.replace("const update=()=>$('.sticky').hidden=", "const update=()=>$('.sticky').hidden=view!=='home'||")
    css += """
#az .nav .links{gap:18px}
#az a[aria-current=page],#az .bottomNav a:hover{color:var(--r)}
#az .nav a[href="#contact"]{border:1px solid #ab453f;border-radius:24px;padding:10px 18px}
#az .bottomNav{padding:30px 0;gap:24px;border-top:1px solid var(--line);font-size:14px}
#az .studioGrid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:24px;margin:32px 0}
#az .project{text-align:left;display:grid;gap:8px}
#az .project img{width:100%;aspect-ratio:1.45;object-fit:cover;border-radius:16px;margin-bottom:10px}
#az .project span{font-size:23px;font-weight:700;letter-spacing:-.04em}
#az .project:hover span{color:var(--r)}
#az .project small{color:var(--muted);font-size:15px}
#az #about p{max-width:62ch;margin:24px 0;font-size:20px}
#az .stage{background:radial-gradient(ellipse,#9a201e,transparent 70%);min-height:0;aspect-ratio:1.22;width:min(100%,560px);justify-self:center;container-type:inline-size}
#az .desktopShot{position:absolute;left:3%;top:13%;width:81%;height:69%;border:1px solid #575759;border-top:5cqw solid #28282b;border-radius:3cqw;transform:rotate(-5deg);box-shadow:0 24px 42px #0009;background:#111}
#az .desktopShot:before{content:"●  ●  ●";position:absolute;top:-4cqw;left:3cqw;color:#ff7864;font-size:2cqw}
#az .desktopShot img{width:100%;height:100%;object-fit:cover;border-radius:0 0 3cqw 3cqw}
#az .desktopShot div{position:absolute;inset:0;display:flex;flex-direction:column;align-items:start;justify-content:center;padding:4cqw;background:linear-gradient(90deg,#000e,transparent);border-radius:inherit}
#az .desktopShot small{font:bold 2cqw Arial;letter-spacing:.12em}
#az .desktopShot strong{font:italic bold 6cqw Georgia;margin:3cqw 0}
#az .desktopShot span{font:bold 2.3cqw Arial;background:#fff;color:#111;padding:1.6cqw 2cqw}
#az .stage .phone{position:absolute;right:4%;bottom:5%;width:32%;height:72%;border-radius:5cqw;border-width:1cqw;transform:rotate(5deg)}
#az .stage .phone div{font-size:4cqw;padding:6cqw 2cqw 3cqw}
#az .stage .phone b{font-size:2.3cqw;padding:1.4cqw;margin-top:2cqw}
#az .stage .ping{display:none}
#az .hero{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}
@media(max-width:1000px){#az .nav .links{display:none}#az .nav .mobilemenu{display:block;min-height:44px}#az .hero{grid-template-columns:minmax(0,1fr)}}
@media(max-width:720px){#az .studioGrid{grid-template-columns:1fr;gap:32px}#az .mobilelinks{display:grid;grid-template-columns:1fr 1fr}#az .bottomNav{gap:16px}#az .wrap>section{padding-block:40px}}
"""
    # Draw the desert skyline with scalable contour lines.
    script = script.replace("function layout(){", """
function skyline(){
 const peaks=[0,31,53,84,57,90,124,95,135,88,75,70,57,44,36,31,26,22,18,23,19,21,30,43,35,61,75,98,119,102,145,114,160,128,94,110,68,40,60,30,0];
 const paths=Array.from({length:36},(_,j)=>{
  const points=peaks.map((p,k)=>[k*36,178+j*3.6-p*(1-j/48)+Math.sin(k*1.3+j*.22)*j*.44].join(',')).join(' ');
  return '<polyline points="'+points+'" opacity="'+(1-j/42)+'"/>';
 }).join('');
 return '<svg class="skyline" viewBox="0 0 1440 260" preserveAspectRatio="none" aria-hidden="true" fill="none" stroke="#ff4835" stroke-width="1.3">'+paths+'</svg>';
}
function layout(){""",1)
    start = script.index('<div class="stage">')
    end = script.index('<section id="featured">',start)
    devices = script[start:end].rstrip()[:-6]
    script = script[:start] + '${skyline()}</div>' + script[end:]
    script = script.replace('<section id="about">','<section id="about"><div>',1).replace('</section>\n<section id="start-here">','</div>'+devices+'</section>\n<section id="start-here">',1)
    for old,new in [
        ('Give them a reason <span class="red">to book.', 'Your work gets noticed. <span class="red">Make it easy to book.'),
        ('Dales un motivo <span class="red">para reservar.', 'Tu trabajo destaca. <span class="red">Reservar es fácil.'),
        ('We build small business websites that show your work and make it easy to book, call or get a quote.', 'Custom websites for small businesses. Turn a visit into a booking, an order or a quote request.'),
        ('Explore examples','Try the demos ↗'),('Ver ejemplos','Probar demos ↗'),
        ('Step into the storefront.', 'Try a site for yourself.'),('Explora las tiendas.', 'Prueba un sitio.'),
        ('Selected concepts','Selected concepts / 01 — 03'),('Conceptos destacados','Conceptos destacados / 01 — 03'),
        ('<img src="${images[k]}" alt=""><span>${list[k][2]} ↗</span>', '<div class="folio"><img src="${images[k]}" alt=""><b>0${n+1} / ${list[k][+es]}</b><i>↗</i></div><span>${list[k][2]}</span>'),
        ('From your photos to launch.', 'How we build your site.'),
        ('What do you want customers to do next?', 'Let’s talk about your site.'),
    ]:
        script=script.replace(old,new)
    css += """
#az{--r:#ff5944;background:#0b0b0c}
#az .nav{padding-block:23px}
#az .nav .links{gap:clamp(16px,2.1vw,36px);font-weight:500}
#az .nav a[href="#contact"]{background:#f7f5f0;color:#111;font-weight:700;border:0;padding:12px 22px}
#az .nav a[href="#contact"]:hover{background:var(--r)}
#az #home{position:relative;display:block;text-align:center;isolation:isolate;padding:clamp(68px,7vw,115px) 0 clamp(150px,14vw,245px)}
#az #home:before,#az #home:after{content:"";position:absolute;inset:0 calc(50% - 50vw);z-index:-2;pointer-events:none;background:radial-gradient(ellipse 65% 52% at 50% 110%,#f03616 0%,#84100d 38%,transparent 88%)}
#az #home:after{background:radial-gradient(#f9bba555 .7px,transparent 1px) 0 0/5px 5px;mask-image:linear-gradient(transparent 20%,#000);opacity:.46}
#az .skyline{position:absolute;width:100vw;left:calc(50% - 50vw);height:clamp(145px,17vw,300px);bottom:0;z-index:-1;pointer-events:none}
#az #home .ey{display:inline-flex;align-items:center;gap:12px;color:#e6dfd9;font:600 11px/1.5 Arial;letter-spacing:.15em}
#az #home .ey:before{content:"";width:7px;height:7px;border-radius:50%;background:var(--r);box-shadow:0 0 16px #f43}
#az #home h1{font:600 clamp(42px,7.4vw,100px)/1.02 Arial;letter-spacing:-.078em;margin:28px auto;max-width:none;text-wrap:balance}
#az #home h1 .red{font:italic 1.03em/1.1 Georgia,serif;letter-spacing:-.065em;color:#ff604b}
#az #home p{max-width:50ch;margin:0 auto 28px;font-size:clamp(17px,1.5vw,20px);color:#ceccca;text-wrap:balance}
#az #home .links,#az #home .hero-prices{justify-content:center}
#az #home .hero-prices{margin-top:23px;font-size:14px}
#az #home .hero-prices a{color:#dedad6;text-underline-offset:5px;text-decoration-color:#827573}
#az :is(.btn,.alt){border-radius:30px;padding:15px 24px}
#az #featured{--paper:#f5f2eb;background:var(--paper);color:#171615;box-shadow:0 0 0 100vmax var(--paper);clip-path:inset(0 -100vmax);border:none}
#az #featured .ey{color:#973122}
#az #featured .studioGrid{gap:20px;margin:44px 0 34px}
#az #featured .folio{position:relative;overflow:hidden;border-radius:12px;background:#292927}
#az #featured .project{gap:4px;align-content:start}
#az #featured .project img{display:block;aspect-ratio:1/1.08;margin:0;border-radius:0;transition:transform .55s}
#az .folio b,#az .folio i{position:absolute;left:16px;top:16px;color:white;background:#141414dd;border-radius:24px;font:600 12px Arial;padding:9px 14px}
#az .folio i{left:auto;top:auto;bottom:16px;right:16px;background:white;color:#111;font-size:21px}
#az #featured .project span{margin-top:16px;font-size:clamp(22px,2vw,32px)}
#az #featured .project small{color:#585551;margin:0;font-size:16px}
#az #featured .project:hover span{color:#9f2916}
#az #featured .project:hover i{background:var(--r)}
#az #featured .alt+ .alt{background:transparent;color:#111}
#az #about{display:grid;grid-template-columns:1fr 1fr;gap:40px;align-items:center}
#az #about h2{margin:20px 0}
#az .steps{counter-reset:step}
#az .steps article:before{counter-increment:step;content:"0" counter(step);font:italic 44px Georgia;display:block;color:var(--r);margin-bottom:24px}
#az #invite{text-align:center;background:radial-gradient(ellipse at bottom,#7b160d,transparent 68%)}
#az #invite .links{justify-content:center}
@media(prefers-reduced-motion:no-preference){
#az .skyline{animation:ridgeIn 1.5s ease-out both}
#az #home h1{animation:studioIn .65s ease-out both}
#az #featured .project:hover img{transform:scale(1.055)}
@keyframes ridgeIn{from{opacity:0;transform:translateY(24px) scaleY(.7)}to{opacity:1;transform:none}}
@keyframes studioIn{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
}
@media(max-width:800px){
#az #about{grid-template-columns:minmax(0,1fr)}
#az #home{padding:54px 0 120px}
#az #home h1{font-size:clamp(36px,9.05vw,64px);margin:22px auto}
#az #home .ey{font-size:10px;letter-spacing:.09em}
#az #home .skyline{height:113px}
#az #home .hero-actions{max-width:360px;margin:auto}
#az #home .hero-prices{font-size:13px;gap:4px 8px}
#az #featured .project img{aspect-ratio:1.35}
#az #featured .studioGrid{grid-template-columns:1fr;gap:32px;margin-top:28px}
#az .nav{padding-block:16px}
}
"""
    # Resolution-independent header lockup, preserving the intro animation.
    emblem = """<svg class="azmark" viewBox="0 0 54 48" aria-hidden="true">
<path fill="#ff5944" d="M0 46 25 2h6L12 46Z"/>
<path fill="#ff8065" d="M25 2h6L16 29 0 46Z"/>
<path fill="#fa3828" d="M33 6 54 46H42L27 17Z"/>
<path fill="#ba2019" d="M33 6 34 30 27 17Z"/>
<path fill="#ff5944" d="M23 30h10l5 9H18Z"/>
</svg>"""
    lettering = """<svg class="azType" viewBox="0 0 144 40" aria-hidden="true" fill="currentColor">
<path d="M0 22 11 2h5l11 20h-6l-7.5-14-5 9H16l2.5 5Z"/>
<path d="M28 2h21v4L36 17h13v5H27v-4L40 7H28Z"/>
<path d="M51 2h22v5h-8v15h-6V7h-8Z"/>
<path d="M76 2h20v5H76Zm0 8h17v4H76Zm0 7h20v5H76Z"/>
<path id="azK" d="M99 2h5.5v7.5h3L114 2h7l-9 10 9 10h-7l-6.5-7.5h-3V22H99Z"/>
<path d="M122 2h5.5v7.5h3L137 2h7l-9 10 9 10h-7l-6.5-7.5h-3V22H122Z"/>
<path stroke="#ff5944" stroke-width="1.6" d="M1 34h22m98 0h22"/>
<text x="29" y="38.5" font-family="Arial,sans-serif" font-size="12" font-weight="700" textLength="86" lengthAdjust="spacing" fill="#e5e3e1">DIGITAL</text></svg>"""
    script = script.replace('<div class="brand">','<a class="brand" href="#home" aria-label="Aztekk Digital">',1)
    script = script.replace('<span class="azmark"></span>',emblem,1).replace('AZTEKK DIGITAL</div>',lettering+'</a>',1)
    css += """
#az .nav .brand{flex-wrap:nowrap;gap:9px;min-height:44px;color:#fffaf6}
#az .brand .azmark{clip-path:none;background:transparent!important;width:100%;height:100%}
#az .brand .azmark:before{display:none}
#az .brand .azType{width:128px;height:auto;display:block}
#az .nav .brand .az-anchor,#az .nav .brand .az-flight{width:44px;height:39px}
#az .nav.az-arrive .brand .az-flight{top:calc(50% - 19.5px)}
@media(max-width:600px){
#az .nav .brand{gap:6px}
#az .brand .azType{width:clamp(82px,27vw,112px)}
#az .nav .brand .az-anchor,#az .nav .brand .az-flight{width:36px;height:32px}
#az .nav.az-arrive .brand .az-flight{top:calc(50% - 16px)}
}
"""
    script = script.replace("IMAGES_JSON", "data.images").replace("QUERY_JSON", "data.query")
    script = script.replace("document.getElementById('az')", "parentElement.querySelector('#az')")
    fallback = '<div id="az"><p>Aztekk Digital · Las Cruces, NM</p><a href="https://aztekk-digital.streamlit.app/?classic=1" target="_top">Open classic site / Ver sitio clásico →</a></div>'
    render = st.components.v2.component(
        "aztekk_showroom_v2", html=fallback, css=css, isolate_styles=False,
        js="export default function({parentElement,data}) {\n" + script + "\n}",
    )
    render(key="aztekk_showroom_v2", data={"images":photos, "query":urlencode(args)})

if st.query_params.get("classic") != "1":
    showroom()
    st.stop()

DEMOS = {
    "Barber": {
        "mark": "01 / THE BARBERSHOP", "accent": "#ff614d", "name": "Sample Barber Studio",
        "headline": ("Fresh cuts.", "Less waiting."), "intro": "Show your work, list your prices, and give clients one clear way to book.",
        "menu": "On the chair", "cta": "See cuts & prices", "action": "Book",
        "result": "Demo booking only. No appointment was made.",
        "items": (("Classic cut", "$30", "A tailored cut and finish."),
                  ("Cut + beard", "$45", "A fresh cut with beard shaping."),
                  ("Beard trim", "$20", "Clean lines and a tidy finish.")),
    },
    "Food Truck": {
        "mark": "02 / THE FOOD TRUCK", "accent": "#ffbd62", "name": "Sample Food Truck",
        "headline": ("Street food.", "Skip the line."), "intro": "Put your best sellers up front so customers can pick their order before they reach the window.",
        "menu": "From the window", "cta": "Explore the menu", "action": "Order",
        "result": "Demo order only. No order was sent and no payment was taken.",
        "items": (("Street taco trio", "$11", "Three tacos with lime and salsa."),
                  ("Loaded fries", "$9", "Crisp fries with house toppings."),
                  ("Agua fresca", "$4", "A chilled seasonal fruit drink.")),
    },
    "Home Services": {
        "mark": "03 / THE SERVICE BUSINESS", "accent": "#77ddc5", "name": "Sample Home Services",
        "headline": ("Need it fixed?", "Start here."), "intro": "Make your services and starting prices clear before a customer asks for a quote.",
        "menu": "What we do", "cta": "See services", "action": "Request a quote",
        "result": "Demo request only. Nothing was sent.",
        "items": (("Basic service call", "From $75", "A visit for a straightforward repair."),
                  ("Maintenance visit", "From $95", "A routine check to keep things working."),
                  ("Custom project", "Quote", "Tell us what you have in mind.")),
    },
    "Retail": {
        "mark": "04 / THE LOCAL SHOP", "accent": "#e0abff", "name": "Sample Local Shop",
        "headline": ("Shop local.", "Find a favorite."), "intro": "Show off a few products and let shoppers try reserving one for pickup.",
        "menu": "On the shelf", "cta": "Browse the collection", "action": "Reserve an item",
        "result": "Demo reservation only. Nothing was held or charged.",
        "items": (("Signature item", "$24", "A sample of the shop’s everyday collection."),
                  ("Gift bundle", "$38", "A curated set, ready to give."),
                  ("Seasonal special", "$18", "A limited-run example for the display.")),
    },
}

ART = {
    "Barber": """
      <path d="M167 43 255 153m-7-111-91 111"/><path d="m193 76 15 21 15-21"/>
      <circle cx="151" cy="159" r="16"/><circle cx="263" cy="159" r="16"/>
      <path d="M158 30h18m65 0h18M199 119h21"/>""",
    "Food Truck": """
      <path d="M136 145a74 74 0 0 1 148 0zM143 132h134"/>
      <path d="m155 107 18-9 15 8 21-14 18 11 16-7 22 11"/>
      <path d="M185 65c-10-12 11-19 2-31m24 28c-10-12 11-19 2-31m24 35c-10-12 11-19 2-31"/>
      <path d="M153 159h114"/>""",
    "Home Services": """
      <path d="m138 104 72-61 72 61m-127-10v66h110V94m-70 66v-37h30v37"/>
      <path d="m249 49 17 17m-2-28-7 19m19-7-19 7"/>""",
    "Retail": """
      <path d="M156 84h108l12 80H144zM185 96V66a25 25 0 0 1 50 0v30"/>
      <path d="m191 125 19-13 19 13-19 13zM157 150h16m74 0h16"/>""",
}

play_intro = not st.session_state.get("az_intro_seen", False) and "demo" not in st.query_params
st.session_state["az_intro_seen"] = True
st.html("""
<style>
:root { color-scheme: dark; }
.stApp { background:radial-gradient(ellipse at 25% 0%,#241515 0,transparent 43rem),#100f12; }
.stMainBlockContainer { max-width:76rem; padding-top:1.2rem; padding-bottom:5rem; }
[data-testid="stHeader"] { height:0 !important; min-height:0 !important; background:transparent !important; }
[data-testid="stToolbar"] { display:none !important; }
[data-testid="stAppViewerBadge"], .viewerBadge_container__r5tak { display:none !important; }
html { scroll-padding-top: 1rem; }
.ad-brand { display:flex; justify-content:space-between; gap:12px; align-items:center; padding:0 0 12px; border-bottom:1px solid #392c2d; color:#f9f1ed; }
.ad-wordmark { display:flex; gap:10px; align-items:center; font-weight:850; letter-spacing:.10em; font-size:.88rem; }
.ad-logo { display:grid; place-items:center; background:#ff614d; color:#160d0d; width:33px;height:33px; border-radius:9px;font-size:1.1rem;letter-spacing:0; }
.ad-tag,.ad-kicker,.ad-number,.ad-foot { font:700 .71rem/1.4 ui-monospace,SFMono-Regular,monospace;letter-spacing:.10em; }
.ad-tag { color:#d8c3bd; text-align:right; }
.ad-hero { --accent:#ff614d; display:grid; grid-template-columns:1.22fr 1fr; min-height:340px;
  border:1px solid #533332; border-radius:23px; overflow:hidden; background:#1a1317; color:#fff4ef; }
.ad-copy { padding:clamp(24px,4.8vw,62px); align-self:center; min-width:0; }
.ad-kicker { color:var(--accent); margin:0 0 12px; }
.ad-name { color:#e5d2cb; margin:0 0 7px; overflow-wrap:anywhere; font-size:.9rem;font-weight:720; }
.ad-hero h1 { color:#fff4ef; margin:0; padding:0; line-height:.97; letter-spacing:-.066em; font-weight:890; font-size:clamp(2.6rem,6.5vw,5.7rem); }
.ad-hero h1 span { color:var(--accent); }
.ad-intro { color:#e3d4d0; margin:16px 0 17px; font-size:1rem; line-height:1.55;max-width:31ch; }
.ad-hero a.ad-cta { display:inline-flex; align-items:center; min-height:48px; padding:7px 16px;
  border-radius:8px; background:var(--accent); color:#1c1314; font-size:.86rem;font-weight:850;text-decoration:none; }
.ad-hero a.ad-cta:hover { filter:brightness(1.12); }
.ad-hero a.ad-cta:focus-visible { outline:3px solid white;outline-offset:4px; }
.ad-art { position:relative; color:var(--accent); display:flex; flex-direction:column; justify-content:center; align-items:center;
  background: repeating-linear-gradient(130deg, transparent 0 19px,#ffffff0c 19px 20px), radial-gradient(ellipse at center,#512722,#21151b 72%); min-width:0; }
.ad-art img { width:100%;max-width:400px;height:auto;display:block; }
.ad-art-label { margin:0 0 14px; color:#f0d5c8; }
.ad-section { --accent:#ff614d; color:#f7eee9; scroll-margin-top:4rem; }
.ad-section h2 { margin:4px 0 6px;padding:0;color:#f7eee9;font-weight:840; font-size:clamp(1.85rem,4vw,2.75rem);letter-spacing:-.045em; }
.ad-section p.ad-hint {color:#d4c2be;margin:0 0 16px; }
.ad-grid { display:grid; grid-template-columns:repeat(3,minmax(0,1fr));gap:12px; }
.ad-item { border:1px solid #453435; border-radius:15px;padding:15px 16px; background:#1b161a; min-width:0; }
.ad-number {color:var(--accent);}
.ad-item h3 {font-size:1.05rem;color:#fff4ef;margin:9px 0 6px;padding:0; }
.ad-item p {color:#d9c9c4;line-height:1.35;margin:0 0 11px;font-size:.87rem; }
.ad-price {color:var(--accent);font-weight:850;font-size:.98rem;}
.ad-foot { display:flex;gap:12px;justify-content:space-between; flex-wrap:wrap;border-top:1px solid #392c2d; padding-top:13px;color:#c9b9b5; }
.st-key-demo-chooser button { min-height:44px; font-weight:700; }
.st-key-demo-action button { min-height:49px; font-weight:800; }
@media(max-width:820px){
  .ad-hero { grid-template-columns:minmax(0,1.3fr) minmax(0,.8fr);min-height:0; }
  .ad-copy {padding:25px;}
  .ad-hero h1 {font-size:clamp(2.6rem,7vw,4.8rem);}
  .ad-art img { width:145%;max-width:none; }
  .ad-art {overflow:hidden;}
}
@media(max-width:570px){
  .stMainBlockContainer {padding:1.1rem 1rem calc(5rem + env(safe-area-inset-bottom,0px));}
  .ad-hero {position:relative;display:block;isolation:isolate;}
  .ad-art {position:absolute;inset:0 0 0 15%;z-index:-1;opacity:.44;align-items:flex-end;}
  .ad-art img {width:100%;}
  .ad-art-label {display:none;}
  .ad-copy { padding:22px 18px; background:linear-gradient(90deg,#1a1317 16%,#1a1317dd 55%,#1a131730);}
  .ad-grid {grid-template-columns:1fr;gap:7px;}
  .ad-item {padding:11px 13px;display:grid;grid-template-columns:1fr auto;align-items:baseline;column-gap:10px;}
  .ad-number {display:none;}
  .ad-item h3 {grid-area:1 / 1;margin:0 0 4px;}
  .ad-item p {grid-area:2 / 1;margin:0;}
  .ad-price {grid-area:1 / 2;}
  .ad-wordmark,.ad-tag {letter-spacing:.045em;}
}
/* The mark stays in the document flow. Only its visual layer travels. */
.ad-brand {position:relative;z-index:5}
.az-anchor {display:block;width:36px;height:32px;flex:none}
.az-flight,.azmark {display:block;width:36px;height:32px}
.az-flight {pointer-events:none}
.az-glass,.az-shade {display:none}
@media (prefers-reduced-motion:no-preference) {
  .az-arrive .az-shade {
    display:block;position:fixed;inset:0;pointer-events:none;
    background:radial-gradient(ellipse at 50% 39%,#44100f 0%,#11080bea 31%,#08080bed 70%);
    animation:az-dim 1.55s both;
  }
  .az-arrive .az-flight {
    position:absolute;left:0;top:6px;z-index:1;
    animation:az-dock 1.55s both;
  }
  .az-arrive .azmark {
    position:relative;z-index:2;
    animation:az-reveal 1.55s both;
  }
  .az-arrive .az-glass,.az-arrive .az-glass i {
    display:block;position:absolute;border-radius:50%;
    background:
      radial-gradient(ellipse 20% 8% at 31% 14%,#fff 0%,#ffd3c3ab 36%,transparent 90%),
      radial-gradient(ellipse 19% 6% at 71% 88%,#fff8da,#ff907890 44%,transparent 95%),
      radial-gradient(circle at 61% 40%,transparent 47%,#ff372b55 59%,#ff928782 65%,#f5181255 70%),
      radial-gradient(circle at 47% 55%,#180204 11%,#540307 46%,#e10c09 61%,#600305 68%,#ff9c80 71%);
    box-shadow:inset 0 0 0 .22px #ffccbd,inset .7px .3px 1.8px #fff6,0 0 5px #ff241955;
  }
  .az-arrive .az-glass {width:36px;height:36px;top:-2px;left:0;animation:az-spin 1.55s both}
  .az-glass:after {
    content:"";position:absolute;inset:1.7px;border-radius:50%;
    background:conic-gradient(from 185deg,transparent 6%,#fff9 17%,transparent 24% 46%,#fff8 50%,transparent 54% 66%,#ffe8d6 79%,transparent 84%);
    mask:radial-gradient(circle,transparent 64%,#000 68%,transparent 71%);
  }
  .az-arrive .az-glass i {width:6px;height:6px;left:15px;top:15px;animation:az-drop 1.55s both}
  .az-glass i:nth-child(1){--x:-24px;--y:-9px}
  .az-glass i:nth-child(2){--x:21px;--y:-15px}
  .az-glass i:nth-child(3){--x:19px;--y:14px}
  .az-glass i:nth-child(4){--x:-17px;--y:18px}
  @keyframes az-dim {
    0%,48%{opacity:1} 85%,100%{opacity:0;visibility:hidden}
  }
  @keyframes az-dock {
    0%{left:calc(50% - 18px);transform:translateY(38vh) scale(.15);opacity:0}
    20%{left:calc(50% - 18px);transform:translateY(36vh) scale(5.5);opacity:1}
    36%{left:calc(50% - 18px);transform:translateY(36vh) scale(4.95)}
    56%{left:calc(50% - 18px);transform:translateY(35vh) scale(5.15);animation-timing-function:cubic-bezier(.57,.02,.19,1)}
    95%,100%{left:0;transform:translateY(0) scale(1)}
  }
  @keyframes az-spin {
    0%{transform:rotate(-65deg) scale(.5,1)}
    25%{transform:rotate(-24deg) scale(1.03,.96)}
    49%{transform:rotate(-6deg) scale(1);opacity:1}
    66%{transform:rotate(15deg) scale(1.22);opacity:0}
    100%{opacity:0;visibility:hidden}
  }
  @keyframes az-reveal {
    0%,15%{opacity:0;transform:perspective(75px) rotateY(-90deg) scale(.32)}
    38%,50%{opacity:1;transform:perspective(75px) rotateY(0) scale(.56);background:#fff4e9}
    72%,100%{opacity:1;transform:scale(1);background:#ff4234}
  }
  @keyframes az-drop {
    0%,10%{opacity:0;transform:translate(var(--x),var(--y)) scale(0)}
    26%{opacity:1;transform:translate(var(--x),var(--y)) scale(1)}
    48%,100%{opacity:0;transform:translate(0,0) scale(.15)}
  }
  body:has(.az-arrive) .stage .ping {animation-delay:1.25s}
}
</style>
<div class="ad-brand INTRO_CLASS">
  <div class="ad-wordmark"><span class="az-anchor" aria-hidden="true"><span class="az-shade"></span><span class="az-flight"><span class="az-glass"><i></i><i></i><i></i><i></i></span><span class="azmark"></span></span></span> AZTEKK DIGITAL</div>
  <a href="#contact" style="color:#fff3ed;font-weight:700;text-decoration:none">Contact ↗</a>
</div>
""".replace("INTRO_CLASS", "az-arrive" if play_intro else ""))



DEMOS.update({
    "Car Detailing": {
        "mark": "05 / CAR DETAILING", "accent": "#71c7ff", "name": "Sample Detail Studio",
        "headline": ("Clean ride.", "Easy booking."), "intro": "Show your detailing packages and let a customer choose their next service.",
        "menu": "Detailing packages", "cta": "See packages", "action": "Preview booking",
        "result": "Demo booking only. No appointment was made.",
        "items": (("Express wash", "$35", "Exterior wash and finish."), ("Interior detail", "$95", "Deep interior cleaning."), ("Full detail", "$180", "Interior and exterior detail.")),
    },
    "Creative Studio": {
        "mark": "06 / CREATIVE STUDIO", "accent": "#dfb9ff", "name": "Sample Creative Studio",
        "headline": ("Make it.", "Make it seen."), "intro": "Show your work and make it easier for potential clients to start a creative project.",
        "menu": "Project types", "cta": "Explore projects", "action": "Preview inquiry",
        "result": "Demo inquiry only. No request was sent.",
        "items": (("Portrait session", "From $100", "Personal or professional portraits."), ("Event recap", "Quote", "Photo or video event coverage."), ("Business promo", "Quote", "Visual content for a business.")),
    },
    "Beauty & Wellness": {
        "mark": "07 / BEAUTY & WELLNESS", "accent": "#ff98c9", "name": "Sample Beauty Studio",
        "headline": ("Your time.", "Your glow."), "intro": "Share your services and show clients how simple booking can be.",
        "menu": "On the menu", "cta": "See treatments", "action": "Preview booking",
        "result": "Demo booking only. No appointment was made.",
        "items": (("Classic manicure", "$30", "A quick and polished finish."), ("Gel manicure", "$45", "Long-lasting color."), ("Custom treatment", "Quote", "Discuss your preferred service.")),
    },
    "Other Business": {
        "mark": "08 / YOUR BUSINESS", "accent": "#ff614d", "name": "Sample Local Business",
        "headline": ("Your business.", "Your next step."), "intro": "Preview a flexible service catalog and inquiry workflow for any small business.",
        "menu": "Sample services", "cta": "See options", "action": "Preview inquiry",
        "result": "Demo inquiry only. Nothing was sent.",
        "items": (("Starter service", "$25", "A simple entry-level offering."), ("Standard service", "$50", "A more comprehensive option."), ("Custom service", "Quote", "Built around your needs.")),
    },
})
ART.update({
    "Car Detailing": '<path d="M120 132l17-40 31-26h84l31 26 17 40v22H120zM145 109h130M139 154v17m142-17v17"/><circle cx="151" cy="132" r="8"/><circle cx="269" cy="132" r="8"/>',
    "Creative Studio": '<rect x="125" y="67" width="170" height="103" rx="12"/><path d="M162 67l12-20h72l12 20"/><circle cx="210" cy="118" r="31"/><circle cx="210" cy="118" r="12"/><path d="M266 83h13"/>',
    "Beauty & Wellness": '<path d="M209 35c-13 31-42 44-42 74a42 42 0 0 0 84 0c0-30-29-43-42-74zM128 65v32m-16-16h32m133-6v30m-15-15h30"/>',
    "Other Business": '<rect x="130" y="65" width="160" height="105" rx="9"/><path d="M130 90h160M160 77h1m16 0h1m16 0h1M159 112h102m-102 21h67m-67 21h85"/>',
})

st.html("""
<style>
.launch-banner{display:flex;flex-wrap:wrap;gap:7px 12px;align-items:center;padding:12px 15px;background:#28191e;border:1px solid #65403e;border-radius:12px;color:#ead5ce;font-size:.88rem;margin:0 0 8px}.launch-banner strong{color:#ff806d}.sales-actions{display:flex;flex-wrap:wrap;gap:9px;margin:0 0 16px}.sales-actions a{display:inline-flex;align-items:center;justify-content:center;min-height:46px;padding:10px 15px;background:#ff614d;color:#160d0d!important;font-weight:850;text-decoration:none;border-radius:8px}.sales-actions a.secondary{background:transparent;border:1px solid #80514e;color:#fff4ef!important}.launch-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}.launch-card{padding:18px;border:1px solid #67403f;border-radius:14px;background:#21171b;color:#f7eee9}.launch-card h3{margin:8px 0 4px;padding:0;color:#fff4ef;font-size:1.2rem}.launch-card .launch-price{color:#ff735f;font-size:1.85rem;font-weight:850;line-height:1.2}.launch-card p{font-size:.88rem;color:#d9c9c4;margin:9px 0 0;line-height:1.45}.launch-card.featured{border-color:#ff614d;background:#2a1c20}.launch-card small{color:#dfc4bf;font-size:.74rem}.contact-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin:10px 0 18px}.contact-card{display:flex;flex-direction:column;gap:7px;padding:17px 19px;border:1px solid #67403f;border-radius:12px;background:#21171b;color:#fff4ef!important;text-decoration:none!important;min-width:0}.contact-card strong{font-size:1.04rem;overflow-wrap:anywhere}.contact-label{font:750 .72rem/1.4 ui-monospace,monospace;letter-spacing:.08em;color:#f5b8ac}.contact-action{color:#ff806d;font-size:.82rem;font-weight:750}a.contact-card:hover{background:#301e23;border-color:#ff614d}a.contact-card:focus-visible{outline:3px solid #ff806d;outline-offset:3px}@media(max-width:520px){.contact-grid{grid-template-columns:1fr;gap:8px}.contact-card{padding:14px 16px}}
.sales-hero{display:grid;grid-template-columns:1.15fr .85fr;min-height:350px;border:1px solid #453035;border-radius:22px;overflow:hidden;background:linear-gradient(140deg,#211418,#161216);color:#fff4ef}
.sales-copy{padding:clamp(25px,5vw,60px);align-self:center;min-width:0}.sales-copy h1{font-size:clamp(3.2rem,7.2vw,6.3rem);font-weight:900;line-height:.94;letter-spacing:-.075em;margin:13px 0 20px;padding:0;color:#fff4ef}.sales-copy h1 span{color:#ff614d}.sales-copy p{color:#e5d3ce;font-size:1.05rem;line-height:1.55;max-width:38ch;margin:0 0 25px}.sales-pill-row{display:flex;gap:8px;flex-wrap:wrap}.sales-pill-row span{border:1px solid #5c3c3e;background:#301e23;padding:6px 10px;border-radius:100px;font-size:.78rem;color:#ead5ce;font-weight:650}
.sales-visual{background:radial-gradient(ellipse at 50% 50%,#442124 0,#21171b 50%,#181418 100%);border-left:1px solid #432d30;display:flex;flex-direction:column;justify-content:space-between;position:relative;min-width:0;padding:22px}.system-head{display:flex;justify-content:space-between;color:#cebab6;align-items:center;gap:10px;font:700 .68rem/1.4 ui-monospace,monospace;letter-spacing:.08em}.system-head span:last-child{color:#ff614d}.system-orbit{position:relative;display:grid;place-items:center;min-height:225px;background:repeating-linear-gradient(0deg,transparent 0 29px,#ffffff08 29px 30px),repeating-linear-gradient(90deg,transparent 0 29px,#ffffff08 29px 30px)}.system-orbit:before,.system-orbit:after{content:"";position:absolute;width:203px;height:203px;border:1px solid #ff614d33;border-radius:50%}.system-orbit:after{width:143px;height:143px;border-style:dashed}.system-core{z-index:1;display:grid;place-items:center;align-content:center;background:#21191d;color:#ff614d;border:1px solid #ff614d88;width:104px;height:104px;border-radius:17px;font-size:3rem;line-height:1;box-shadow:0 0 35px #ff614d22}.system-core small{display:block;font:800 .7rem/1.5 ui-monospace,monospace;letter-spacing:.08em;color:#f8e4de}.system-node{position:absolute;border:1px solid #624246;background:#282025;color:#e9d6ce;padding:8px 10px;font:700 .75rem ui-monospace,monospace;border-radius:6px;z-index:2}.top-left{top:16%;left:0}.top-right{top:21%;right:0}.bottom-left{bottom:14%;left:1%}.bottom-right{bottom:17%;right:0}.sales-strip{display:flex;gap:11px;justify-content:space-between;flex-wrap:wrap;padding:11px 14px;color:#c6b3b0;border-bottom:1px solid #3c2e32;font:700 .7rem ui-monospace,monospace;letter-spacing:.045em}
.sales-section{margin:20px 0 12px;color:#f7eee9}.sales-section h2{font-weight:850;font-size:clamp(1.9rem,4vw,2.65rem);line-height:1.1;letter-spacing:-.044em;margin:4px 0 8px;padding:0;color:#f7eee9}.sales-section p{font-size:1rem;color:#d4c2be;margin:0;line-height:1.5}
.sales-card-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.sales-card{padding:20px;border:1px solid #453435;background:#1b161a;border-radius:13px;display:flex;flex-direction:column;min-height:200px}.sales-card h3{font-size:1.3rem;font-weight:800;letter-spacing:-.03em;line-height:1.15;color:#fff4ef;margin:10px 0 8px;padding:0}.card-benefit{font-weight:700;color:#ead8d1;margin-bottom:5px;font-size:.95rem}.sales-card p{font-size:.87rem;line-height:1.45;color:#cdbbb6;margin:0 0 16px}.card-price{font-size:.9rem;font-weight:850;color:#ff614d;margin-top:auto}.sales-steps{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}.sales-steps article{border-top:1px solid #614246;padding:13px 6px}.sales-steps b{color:#ff614d;font:800 .85rem ui-monospace,monospace}.sales-steps h3{font-size:1.1rem;color:#f7eee9;margin:7px 0 4px;padding:0}.sales-steps p{color:#c9b9b5;font-size:.85rem;line-height:1.4}.sales-callout{border-left:3px solid #ff614d;background:#24191d;padding:16px 18px;border-radius:4px;color:#f6e9e3;margin:15px 0}.sales-callout p{margin:5px 0 0;color:#d4c2be;font-size:.91rem}.stTabs [data-baseweb="tab-list"]{gap:12px;overflow-x:auto}.stTabs [data-baseweb="tab"]{font-weight:750;min-height:44px;flex-shrink:0}.stTabs [data-baseweb="tab-panel"]{padding-top:8px}
@media(max-width:740px){.sales-hero{grid-template-columns:1fr;min-height:0}.sales-copy{padding:26px 20px}.sales-visual{border-left:0;border-top:1px solid #432d30;padding:14px 17px}.system-orbit{min-height:205px}.sales-steps{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:520px){.launch-grid{grid-template-columns:1fr}.sales-copy h1{font-size:clamp(2.65rem,10vw,3.25rem)}.sales-copy p{margin-bottom:15px}.sales-visual{padding:10px 14px}.system-orbit{min-height:120px}.system-orbit:before{width:110px;height:110px}.system-orbit:after{width:80px;height:80px}.system-core{width:66px;height:66px;font-size:2rem}.system-core small{font-size:.54rem}.system-node{font-size:.62rem;padding:5px 7px}.sales-actions a{flex:1 1 130px}.ad-tag{font-size:.58rem}.ad-wordmark{font-size:.76rem}.sales-card-grid{grid-template-columns:1fr;gap:8px}.sales-card{min-height:0;padding:16px}.sales-strip{justify-content:flex-start;font-size:.62rem}.stTabs [data-baseweb="tab-list"]{gap:6px}.stTabs [data-baseweb="tab"]{font-size:.8rem}}
</style>

""")

def invite(label, body):
    st.link_button(label, "https://aztekkdigital.com/#contact")

def render_demo():
    with st.container(key="demo-chooser"):
        requested = st.query_params.get("demo", "")
        default_industry = list(DEMOS).index(requested) if requested in DEMOS else 0
        industry = st.selectbox("Choose a business type", list(DEMOS), index=default_industry, key="industry")
    d = DEMOS[industry]
    accent = d["accent"]
    with st.expander("Preview with your business name"):
        name = st.text_input("Business name", placeholder=d["name"], max_chars=60)
    safe_name = escape(name.strip() or d["name"])
    art_svg = f'''
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 218" fill="none">
          <g stroke="{accent}" stroke-width="1.15" opacity=".4">
            <circle cx="210" cy="101" r="90"/><circle cx="210" cy="101" r="97" stroke-dasharray="2 7"/>
            <path d="M46 101h56m216 0h56M210 2v10m0 178v13"/>
            <path d="M76 51v19m-9-9h19m267 28v23m-11-11h22m-44 55v18m-9-9h18"/>
          </g>
          <g stroke="{accent}" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round">{ART[industry]}</g>
        </svg>
    '''
    art_uri = b64encode(art_svg.encode("utf-8")).decode("ascii")

    st.html(f"""
    <section class="ad-hero" style="--accent:{accent}">
      <div class="ad-copy">
        <p class="ad-kicker">{d['mark']}</p>
        <p class="ad-name">{safe_name}</p>
        <h1>{d['headline'][0]}<br><span>{d['headline'][1]}</span></h1>
        <p class="ad-intro">{d['intro']}</p>
        <a class="ad-cta" href="#demo-menu">{d['cta']}&nbsp; ↓</a>
      </div>
      <div class="ad-art" aria-hidden="true">
        <img src="data:image/svg+xml;base64,{art_uri}" alt="">
        <div class="ad-tag ad-art-label">STOREFRONT / {industry.upper()}</div>
      </div>
    </section>
    """)

    cards = "".join(
        f'<article class="ad-item"><div class="ad-number">0{i}</div><h3>{escape(label)}</h3>'
        f'<p>{escape(detail)}</p><span class="ad-price">{escape(price)}</span></article>'
        for i, (label, price, detail) in enumerate(d["items"], 1)
    )
    st.html(f"""
    <section class="ad-section" id="demo-menu" aria-labelledby="demo-heading" style="--accent:{accent}">
      <div class="ad-kicker">THE CUSTOMER VIEW</div>
      <h2 id="demo-heading">{d["menu"]}</h2>
      <p class="ad-hint">Sample offerings. Pick one below to try the next step.</p>
      <div class="ad-grid">{cards}</div>
    </section>
    """)

    with st.container(border=True, key="demo-action"):
        selected = st.selectbox("Choose an item" if industry == "Food Truck" else "Choose an option",
                                [item[0] for item in d["items"]], key=f"demo-choice-{industry}")
        item = next(i for i in d["items"] if i[0] == selected)
        if industry in ("Retail", "Food Truck"):
            qty = st.number_input("Quantity", 1, 20, key="qty-"+industry)
            pickup = st.radio("Pickup", ["In 30 minutes", "In an hour", "Tomorrow"], horizontal=True, key="pickup-"+industry)
            detail = f"{qty} × {selected} · {pickup}"
            total = f"Subtotal ${qty * int(item[1][1:])}"
            label = "Preview pickup" if industry == "Food Truck" else "Preview reservation"
        elif industry in ("Barber", "Car Detailing", "Beauty & Wellness"):
            day = st.radio("Day", ["Tomorrow", "In two days"], horizontal=True, key="day-"+industry)
            hour = st.radio("Available times", ["10 AM", "1 PM", "3 PM"], horizontal=True, key="hour-"+industry)
            detail, total, label = f"{selected} · {day} at {hour}", item[1], "Preview booking"
        else:
            timeline = st.radio("When do you need it?", ["This week", "This month", "Flexible"], horizontal=True, key="when-"+industry)
            contact = st.radio("Preferred reply", ["Call", "Text", "Email"], horizontal=True, key="reply-"+industry)
            detail, total, label = f"{selected} · {timeline} · {contact}", item[1], "Preview quote request"
        st.write(f"**{detail}** · {total}")
        if st.button(label, type="primary", width="stretch", key=f"demo-action-{industry}"):
            st.success(f"Customer preview ✓  {detail} · {total}")
            st.info(f"Business inbox preview — {label.removeprefix('Preview ').capitalize()} for {selected}. {d['result']}")
        st.caption("Sample only. No payments or customer details are collected in this demo.")
    invite("Request a concept like this", f"I liked the {industry} demo. My business is {name.strip() or '[business name]'}. I’m interested in a similar customer experience.")
    with st.expander("Share this industry demo"):
        st.code("https://aztekk-digital.streamlit.app/?" + urlencode({"demo": industry}), language=None)
        st.caption("Share this link to open the selected industry concept. Your custom business name is not included.")

# The catalog and ranges are introductory planning examples, not fixed quotes.
OFFERINGS = {
    "Website & redesign": ("01", "Get found and make a strong first impression.", "Mobile-first pages, portfolio, services and a clear way to contact you.", 149, 299),
    "Booking & scheduling": ("02", "Make it easier for customers to take the next step.", "Appointments, availability and booking-link integrations.", 99, 249),
    "Digital menus & storefronts": ("03", "Let customers browse your business before they arrive.", "Product catalogs, digital menus, pickup or inquiry workflows.", 79, 249),
    "Automation & AI": ("04", "Reduce time spent on repetitive work.", "Customer FAQs, quote requests, workflow automation and AI integrations.", 149, 399),
    "Loyalty & referrals": ("05", "Give customers more reasons to come back.", "Digital reward cards, referrals and review-link QR codes.", 99, 249),
    "Analytics & dashboards": ("06", "Understand activity instead of guessing.", "Custom reporting, customer activity and business dashboards.", 149, 399),
    "Custom applications": ("07", "Solve a problem that off-the-shelf software cannot.", "Scoped tools, portals and custom workflows.", 299, 1000),
    "Bilingual experience": ("08", "Make your business accessible in English and Spanish.", "Bilingual pages and translated customer-facing content.", 75, 200),
}

CHALLENGES = {
    "Customers can't easily find or understand my business": "Website & redesign",
    "Scheduling or messages take too much time": "Booking & scheduling",
    "People ask for my menu or products repeatedly": "Digital menus & storefronts",
    "I repeat the same tasks and answer the same questions": "Automation & AI",
    "I want more repeat customers and referrals": "Loyalty & referrals",
    "I don't know which services are performing best": "Analytics & dashboards",
    "My business needs a unique software tool": "Custom applications",
    "I want to serve customers in English and Spanish": "Bilingual experience",
}

PACKAGES = {
    "Online presence": (149, 199, "Starter: one mobile-friendly page, services, contact links and one revision."),
    "Business growth": (299, 499, "Growth: up to three pages plus one simple booking-link, loyalty or inquiry workflow; two revisions."),
    "Custom software": (499, 1000, "Custom: a defined small software project; larger builds quoted separately."),
    "Standalone feature": (0, 0, "Choose individual features below."),
}
ADDONS = {
    "Extra booking or inquiry workflow": (99, 249),
    "Digital loyalty system": (99, 249),
    "Digital menu or product catalog": (79, 249),
    "Automation or AI integration": (149, 399),
    "Analytics dashboard": (149, 399),
    "Bilingual content": (75, 200),
}
SUPPORT = {"No ongoing support": (0, 0), "Basic maintenance": (19, 29), "Ongoing improvements": (59, 99)}


def recommended_services(challenges):
    return list(dict.fromkeys(CHALLENGES[c] for c in challenges if c in CHALLENGES))


def estimate_project(package, extras, support):
    lo, hi, _ = PACKAGES[package]
    for extra in dict.fromkeys(extras):
        a, b = ADDONS[extra]
        lo += a
        hi += b
    return lo, hi, *SUPPORT[support]


def price_range(low, high):
    if low == high:
        return f"${low:,}"
    return f"${low:,} – ${high:,}"


def render_sales():
    st.html("""
    <style>
    .stApp{background:#0b0b0e}
    .azmark{width:36px;height:32px;background:#ff4234;clip-path:polygon(0 100%,50% 0,100% 100%,83% 100%,73% 79%,27% 79%,17% 100%,27% 79%,34% 69%,42% 69%,42% 62%,58% 62%,58% 69%,66% 69%,50% 31%,34% 69%,27% 79%,17% 100%)}
    .ad-brand{padding:6px 0 17px;border-color:#303034}
    .ad-wordmark{font:900 1.12rem Arial,sans-serif;letter-spacing:-.045em}
    .pitch{display:grid;grid-template-columns:1.13fr 1fr;align-items:center;isolation:isolate;overflow:hidden;position:relative;padding:25px 0 34px;color:white}
    .pitch h1{font:900 clamp(3rem,6.6vw,5.9rem)/.98 Arial,sans-serif;letter-spacing:-.052em;color:#fffaf6;margin:21px 0;padding:0}
    .pitch h1 span{color:#ff493e}
    .pitch p{color:#c8c6cc;font-size:1.1rem;line-height:1.55;max-width:42ch;margin:0 0 25px}
    .pitch small{display:block;color:#c1bdc1;margin-top:18px;font-size:.9rem}
    .azlinks{display:flex;gap:11px;flex-wrap:wrap}
    .azlinks a,.azmail a{font-weight:750;font-size:.96rem;text-decoration:none!important;color:#100c0c!important;background:#ff5749;padding:14px 20px;border-radius:9px;display:inline-block;transition:transform .2s}
    .azlinks a+a,.azmail a+a{color:#fff!important;border:1px solid #49494e;background:#19191d}
    .azlinks a:hover,.azmail a:hover{transform:translateY(-2px);filter:brightness(1.15)}
    .azmail{display:flex;flex-wrap:wrap;gap:9px;margin:8px 0}
    .stage{display:grid;place-items:center;position:relative;height:497px;isolation:isolate;background:radial-gradient(ellipse closest-side,#fb3b22 0%,#801b14 48%,transparent 100%)}
    .stage:before{content:"";position:absolute;inset:0;z-index:-1;background:repeating-linear-gradient(115deg,transparent 0 49px,#ff7f6c40 50px,transparent 51px),repeating-linear-gradient(25deg,transparent 0 49px,#ff7f6c40 50px,transparent 51px);mask-image:radial-gradient(ellipse,#000 32%,transparent 74%)}
    .device{position:relative;transform:rotate(9deg);width:225px;height:427px;overflow:hidden;border:6px solid #090909;border-radius:36px;box-shadow:0 0 0 2px #b9a9a2,6px 2px 0 2px #412425,12px 22px 40px #100000a1;background:#110807}
    .device img{width:100%;height:100%;object-fit:cover}
    .device:before{content:"";position:absolute;top:9px;left:33%;width:34%;height:17px;border-radius:30px;background:#050505}
    .cut{position:absolute;inset:auto 0 0;background:linear-gradient(transparent,#090809 55%);padding:64px 16px 22px;font:900 28px/.94 Arial,sans-serif;letter-spacing:-1.4px}
    .cut b{display:block;background:#ff463a;font:700 13px Arial;border-radius:6px;padding:10px;letter-spacing:0;margin-top:14px}
    .ping{position:absolute;bottom:32%;left:0%;color:#151516;background:#fffaf6;box-shadow:0 8px 35px #0008;border-radius:15px;padding:13px 18px;font:700 16px/1.35 Arial;display:flex;align-items:center;gap:12px;transform:rotate(-4deg)}
    .ping i{font:900 20px Arial;background:#ff4538;color:white;border-radius:50%;padding:6px 10px}
    .ping span{display:block;font-weight:400;font-size:13px}
    @media(prefers-reduced-motion:no-preference){.ping{animation:arrive .65s .24s backwards}@keyframes arrive{from{opacity:0;transform:translateY(30px)}}}
    .ad-name{overflow-wrap:anywhere}
    .sales-card,.launch-card,.contact-card{transition:border-color .2s;background:#151518;border-color:#333338}
    .sales-card:hover,.contact-card:hover{border-color:#ff5949}
    .stTabs [role=tablist]{gap:clamp(14px,3vw,38px)}
    .stTabs [role=tab] p{font-weight:700;font-size:1rem}
    @media(max-width:760px){
      .pitch{display:block;padding:15px 0 0}
      .pitch h1{font-size:clamp(2.65rem,12vw,4.3rem);margin:15px 0}
      .pitch p{font-size:1rem;margin-bottom:16px}
      .pitch small{margin-top:12px}
      .azlinks a{padding:13px 10px;font-size:.87rem;text-align:center;flex:auto}
      .stage{height:310px;margin:14px 0 0}
      .device{transform:rotate(9deg) scale(.66);position:absolute}
      .ping{left:1%;bottom:29%;font-size:14px;padding:10px}
      .ad-wordmark{font-size:1rem}.stTabs [role=tab] p{font-size:.86rem}
      .stTabs [role=tablist]{gap:12px}
    }
    </style>
    <section class="pitch">
      <div>
        <div class="ad-kicker">WEB DESIGN &nbsp; / &nbsp; AVAILABLE ACROSS THE U.S.</div>
        <h1>Still booking<br><span>in DMs?</span></h1>
        <p>Give customers one link to see your prices, place an order or book a time. Based in Las Cruces, NM, we build custom websites for small businesses across the U.S.</p>
        <div class="azlinks"><a href="#start-here">Try a demo ↓</a><a href="#contact">Get a free concept ↗</a></div>
        <small>Starter sites from $149 · Preview your idea for free</small>
      </div>
      <div class="stage" aria-label="Example of a barbershop booking site">
        <div class="device"><img alt="" src="data:image/webp;base64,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"><div class="cut">MESA<br>BARBER CO.<b>Book a cut &nbsp; ↗</b></div></div>
        <div class="ping"><i>✓</i><div>Booking confirmed<span>Classic cut · Tomorrow at 10 AM</span></div></div>
      </div>
    </section>
    """)
    st.html('<div id="start-here" style="scroll-margin-top:1rem"></div>')
    demo_tab, overview, estimate_tab, assessment_tab = st.tabs(
        ["Demos", "Services", "Pricing", "Free assessment"]
    )
    with overview:
        st.html("""
        <section class="sales-section"><div class="ad-kicker">FOUNDING CLIENT PACKAGES</div><h2>Start small. Build what matters.</h2><p>Affordable introductory rates for small businesses. No mandatory monthly plan.</p></section>
        <div class="launch-grid">
          <article class="launch-card"><small>01 / STARTER</small><h3>Online presence</h3><div class="launch-price">$149–$199</div><p>One mobile-friendly page, services, contact links and one revision.</p></article>
          <article class="launch-card featured"><small>02 / GROWTH</small><h3>Business growth</h3><div class="launch-price">From $299</div><p>Up to three pages and one simple booking-link, loyalty or inquiry workflow. Two revisions.</p></article>
          <article class="launch-card"><small>03 / CUSTOM</small><h3>Custom software</h3><div class="launch-price">From $499</div><p>A small custom app or workflow with agreed deliverables. Larger builds quoted separately.</p></article>
        </div>
        <div class="sales-callout"><strong>Try a free concept first.</strong><p>See an example before committing. Optional basic maintenance starts at $19/month. Hosting, paid tools and extra revisions are separate and approved up front.</p></div>
        """)
        st.html('<section class="sales-section"><div class="ad-kicker">WHAT WE BUILD</div><h2>Technology with a purpose.</h2><p>Start with a business problem. We design the right solution for it.</p></section>')
        service_cards = "".join(
            f'<article class="sales-card"><span class="ad-number">{num} / SERVICE</span>'
            f'<h3>{escape(title)}</h3><div class="card-benefit">{escape(benefit)}</div>'
            f'<p>{escape(description)}</p><div class="card-price">From ${low:,}</div></article>'
            for title, (num, benefit, description, low, high) in OFFERINGS.items()
        )
        st.html(f'<div class="sales-card-grid">{service_cards}</div>')
        st.caption("Introductory starting prices for limited-scope work, not fixed quotes. A $99 booking integration connects an existing booking link; a $79 menu starts with a simple menu page. Full systems, hosting, paid tools and extra changes are quoted separately.")
        st.html("""
        <section class="sales-section"><div class="ad-kicker">OUR APPROACH</div><h2>From idea to working solution.</h2></section>
        <div class="sales-steps">
          <article><b>01</b><h3>Discover</h3><p>Find the friction holding your business back.</p></article>
          <article><b>02</b><h3>Design</h3><p>See a concept before committing to a build.</p></article>
          <article><b>03</b><h3>Build</h3><p>Develop and test the agreed solution.</p></article>
          <article><b>04</b><h3>Improve</h3><p>Maintain and refine as your needs change.</p></article>
        </div>
        <div class="sales-callout"><strong>Not sure what you need?</strong><p>Try the free assessment or explore a simulated customer experience in the other tabs. No commitment required.</p></div>
        """)
    
    with demo_tab:
        st.html('<section class="sales-section"><div class="ad-kicker">8 INTERACTIVE EXAMPLES</div><h2>Try it as a customer.</h2><p>Pick your industry and try a sample transaction. Add your business name to see how it could look.</p></section>')
        render_demo()
    
    with assessment_tab:
        st.html('<section class="sales-section"><div class="ad-kicker">FREE BUSINESS ASSESSMENT</div><h2>Find your next opportunity.</h2><p>Tell us what challenges you face and receive tailored recommendations. The assessment uses a transparent rules-based service guide.</p></section>')
        with st.container(border=True):
            business = st.text_input("Business name (optional)", max_chars=80, key="assessment-business")
            assessed_industry = st.selectbox("Business type", ["Any small business", *DEMOS, "Other"], key="assessment-industry")
            challenges = st.multiselect("What's holding your business back?", list(CHALLENGES), key="assessment-challenges", placeholder="Choose one or more challenges")
            goal = st.radio("Your main goal", ["Attract more customers", "Save time", "Improve customer experience", "Understand performance"], horizontal=True, key="assessment-goal")
            selected_services = recommended_services(challenges)
            if selected_services:
                st.markdown("#### Recommended solutions")
                for svc in selected_services:
                    _, benefit, desc, lo, hi = OFFERINGS[svc]
                    st.markdown(f"**{svc}** — {benefit}")
                    st.caption(f"{desc} · Illustrative setup range: {price_range(lo, hi)}")
                summary = "\n".join([
                    "AZTEKK DIGITAL — BUSINESS ASSESSMENT",
                    f"Business: {business.strip() or 'Not specified'}",
                    f"Industry: {assessed_industry}",
                    f"Main goal: {goal}",
                    "Challenges:", *[f"- {c}" for c in challenges],
                    "Recommended services:", *[f"- {svc}" for svc in selected_services],
                    "Next step: discuss the scope and request a custom proposal.",
                ])
                invite("Email my assessment", summary)
                st.download_button("Download assessment summary", summary, file_name="aztekk-business-assessment.txt", mime="text/plain", type="primary", width="stretch")
                st.caption("This is a local downloadable planning summary. It does not send your information to Aztekk Digital.")
            else:
                st.info("Select a challenge to see which technology might help your business.")
    
    with estimate_tab:
        st.html('<section class="sales-section"><div class="ad-kicker">PROJECT ESTIMATOR</div><h2>Plan your project.</h2><p>Explore an indicative price range and build a clear starting scope. No payment or commitment required.</p></section>')
        with st.container(border=True):
            package = st.selectbox("Starting package", list(PACKAGES), key="estimate-package")
            st.caption(PACKAGES[package][2])
            extras = st.multiselect("Additional features (not already included in your package)", list(ADDONS), key="estimate-addons", placeholder="Select optional features")
            support = st.selectbox("Monthly support", list(SUPPORT), key="estimate-support")
            lo, hi, monthly_lo, monthly_hi = estimate_project(package, extras, support)
            if lo == 0 and monthly_lo == 0:
                st.info("Choose a package, feature or support option to create an estimate.")
            else:
                col1, col2 = st.columns(2)
                col1.metric("Estimated setup", price_range(lo, hi))
                col2.metric("Estimated monthly support", price_range(monthly_lo, monthly_hi))
                st.markdown("#### Estimated scope")
                base_lo, base_hi, _ = PACKAGES[package]
                if base_hi:
                    st.write(f"**{package}** · {price_range(base_lo, base_hi)}")
                for extra in extras:
                    st.write(f"{extra} · {price_range(*ADDONS[extra])}")
                if monthly_hi:
                    st.write(f"Monthly: {support} · {price_range(monthly_lo, monthly_hi)}/month")
                note = "Illustrative non-binding estimates only. Taxes, hosting, third-party tools and usage fees are not included. Final pricing is determined after a discovery session."
                st.caption(note)
                estimate_summary = "\n".join([
                    "AZTEKK DIGITAL — PROJECT ESTIMATE",
                    f"Package: {package}",
                    "Features: " + (", ".join(extras) or "None"),
                    f"Setup estimate: {price_range(lo, hi)}",
                    f"Monthly support: {support} ({price_range(monthly_lo, monthly_hi)})",
                    note,
                ])
                invite("Ask about this estimate", estimate_summary)
                st.download_button("Download estimate", estimate_summary, file_name="aztekk-project-estimate.txt", mime="text/plain", type="primary", width="stretch")

    st.html('<section class="sales-section" id="contact"><div class="ad-kicker">FREE WEBSITE CONCEPT</div><h2>See your business here.</h2><p>Tell us what you do and what customers should be able to do on your site. We’ll sketch out a concept before you commit to a build.</p></section>')
    st.link_button("Request a free quote", "https://aztekkdigital.com/#contact")
    with st.expander("What’s included in the free concept?"):
        st.write("A proposed design and customer flow for your business. Development, hosting and third-party services are separate. We agree on the scope and price before building.")
    with st.expander("Can I keep my current booking system?"):
        st.write("Send us your existing booking link. We can review how it fits your new site and quote any additional integration work.")
    st.html('<footer class="ad-foot"><span>AZTEKK DIGITAL · LAS CRUCES, NEW MEXICO</span><span>INDEPENDENT SOFTWARE & TECHNOLOGY</span></footer>')


render_sales()


