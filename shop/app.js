(()=>{
const root=document.getElementById('az');
if(!root||root.dataset.ready)return;
const images=IMAGES_JSON.map(x=>'data:image/webp;base64,'+x);
const params=new URLSearchParams(QUERY_JSON);
const $=s=>root.querySelector(s), safe=s=>String(s).replace(/[&<>"']/g,x=>'&#'+x.charCodeAt(0)+';');
const list=[
['Barber','Barbería','Mesa Barber Co.',0,'#ff6550','Classic cut|Corte clásico|30','Cut + beard|Corte y barba|45','Beard trim|Barba|20'],
['Car Detailing','Detallado de autos','Apex Auto Spa',1,'#65dfff','Express wash|Lavado rápido|35','Interior detail|Interior|95','Full detail|Servicio completo|180'],
['Food Truck','Restaurante','Sol Taquería',2,'#ffbc31','Birria trio|Tres tacos de birria|11','Loaded fries|Papas preparadas|9','Agua fresca|Agua fresca|4'],
['Beauty & Wellness','Salón de uñas','Luna Studio',3,'#ffb4ce','Classic manicure|Manicura clásica|30','Gel manicure|Uñas de gel|45','Full set|Set completo|65'],
['Home Services','Construcción','Adobe Works',4,'#ddc49d','Patio|Patio|18','Flooring|Piso|9','Interior paint|Pintura interior|3'],
['Retail','Tienda de ropa','After Hours',5,'#ceb0ff','Hoodie|Sudadera|54','Box tee|Camiseta|25','Overshirt|Sobrecamisa|38'],
['Creative Studio','Fotografía','Organ Mountain Photo',6,'#ffad76','Portraits|Retratos|100','Event|Evento|250','Business photos|Fotos comerciales|300'],
['Gym','Gimnasio','Iron District',7,'#ddff52','Open gym|Acceso básico|29','Group classes|Clases en grupo|49','Coaching|Entrenamiento|99'],
['Other Business','Otro negocio','Cobre Floral',9,'#b7e6a2','Small bouquet|Ramo chico|25','Seasonal bouquet|Ramo de temporada|50','Arrangement|Arreglo|80']
];
const linkedDemo=list.findIndex(x=>x[0]===params.get('demo'));
let es=params.get('lang')==='es',i=Math.max(0,linkedDemo),name='',tone='',custom='',options=[],intro=linkedDemo<0,pick=0,slot=0,extra=0,qty={},done=false,area=120;
let demoChosen=linkedDemo>=0, estimateChosen=false;
const tr=(a,b)=>es?b:a, split=s=>s.split('|')[+es], money=n=>'$'+Math.round(n).toLocaleString('en-US');
const biz=()=>name.trim()||list[i][2],industry=()=>list[i][+es],color=()=>tone||list[i][4];
const section=(title,heading)=>'<div class="ey">'+title+'</div><h2>'+heading+'</h2>';
const choices=(items,id,n=0)=>'<div class="links">'+items.map((label,k)=>'<button class="pick" data-'+id+'="'+k+'" aria-pressed="'+(n===k)+'">'+label+'</button>').join('')+'</div>';
const features=['Online booking|Reservas','Menu or catalog|Menú o catálogo','Quote requests|Cotizaciones','Loyalty rewards|Recompensas','English + Spanish|Inglés y español'];
const packages=['Starter|Inicial','Growth|Crecimiento','Custom software|Software a medida','Features only|Solo funciones'];
const seoName='Google & Maps setup|Configuración de Google y Maps', seoPrice=99;
const serviceRates=[149,99,79,149,99,149,299,75,seoPrice];
const prices=[[149,199],[299,499],[499,1000],[0,0]],adds=[[99,249],[79,249],[99,249],[99,249],[75,200],[149,399],[149,399]],support=[[0,0],[19,29],[59,99]];
let plan=0,extras=[],monthly=0,hrs=5,rate=25,goal=0,idea='',ref='';
const services=['Website design|Diseño web','Scheduling|Citas','Digital menus|Menús digitales','Automation & AI|Automatización e IA','Loyalty programs|Programas de lealtad','Analytics|Análisis de datos','Custom apps|Aplicaciones','Bilingual sites|Sitios bilingües',seoName];
const needs=['People can’t find my services|No encuentran mis servicios','I book everything by hand|Agendo todo a mano','I keep sending my menu|Siempre envío el menú','I answer the same questions|Repito las mismas respuestas','I want more repeat visits|Quiero que mis clientes vuelvan','I can’t tell what sells|No sé qué se vende más','I need a tool for my team|Necesito una herramienta para mi equipo','I need two languages|Necesito dos idiomas'];
const info=['Put prices, photos and a clear contact button on one page.|Reúne precios, fotos y contacto en una página.','Connect your booking link so people can choose a time.|Conecta tu agenda para que elijan una hora.','Use one menu link and a QR code you can keep when prices change.|Usa un menú con código QR que funcione aunque cambien los precios.','Start with common questions and route unusual requests to you.|Automatiza las preguntas frecuentes y recibe las especiales.','Try a digital punch card or a referral link.|Prueba una tarjeta digital o un enlace de recomendaciones.','Track which services bring in inquiries.|Mide qué servicios generan consultas.','Plan a portal for your most repetitive workflow.|Diseña un portal para la tarea más repetitiva.','Give visitors a language switch on every page.|Ofrece un selector de idioma en cada página.','Help nearby customers find your business and take the next step.|Ayuda a que clientes cercanos encuentren tu negocio y puedan contactarte.'];
const opts=(arr,n)=>arr.map((a,k)=>'<option value="'+k+'" '+(k===n?'selected':'')+'>'+split(a)+'</option>').join('');
const checks=(arr,cls,values)=>arr.map((x,k)=>'<label><input class="'+cls+'" type="checkbox" value="'+k+'" '+(values.includes(k)?'checked':'')+'>'+split(x)+'</label>').join('');
const link=(to,label,cls='btn')=>'<a class="'+cls+'" href="#'+to+'">'+label+'</a>';
const demoQuote=()=>'<a class="btn" data-quote="demo" href="#contact">'+tr('Request a quote for this example','Cotizar este ejemplo')+' ↗</a>';
const pricingCards=()=>[0,1,2].map(k=>'<article class="plan-card"><h3>'+split(packages[k])+'</h3><div class="plan-price">'+tr('From','Desde')+' <strong>'+money(prices[k][0])+'</strong></div><p>'+[
 tr('One mobile-friendly page for your services, prices and contact details.','Una página para mostrar servicios, precios y datos de contacto.'),
 tr('Up to three pages and one booking, loyalty or inquiry flow.','Hasta tres páginas y un sistema de reservas, lealtad o consultas.'),
 tr('A custom tool for a specific task in your business.','Una herramienta a medida para una tarea de tu negocio.')
][k]+'</p><a class="plan-link" data-package="'+k+'" href="#estimate-tools">'+tr('Estimate this option','Calcular esta opción')+' →</a></article>').join('');
const range=([a,b])=>a===b?money(a):money(a)+'–'+money(b);
let reply='',customer='',pending=false,notice='',success=false,include=false,acceptedRef='',unconfirmed=false,seoRequested=false;
// Public form ID issued by Web3Forms. Empty keeps the verified delivery route.
const web3Key='cc3f8fc7-ad6a-42f3-ba0e-e122a1519cd4';
const useWeb3=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(web3Key);
const provider=useWeb3?'Web3Forms':'FormSubmit';
const endpoint=useWeb3?'https://api.web3forms.com/submit':'https://formsubmit.co/ajax/ssmmy101@gmail.com';
const themes=[
 ['frost','#a5dcff','M12 1v22M1 12h22M5 5l14 14M5 19L19 5M9 4l3 3 3-3M9 20l3-3 3 3'],
 ['heart','#ff95b3','M12 21C9 18 2 13 2 8a5 5 0 0 1 10-1 5 5 0 0 1 10 1c0 5-7 10-10 13Z'],
 ['sprout','#8ce0ab','M12 23V13C11 7 6 7 2 7c0 6 4 8 10 8M12 12C12 6 16 2 22 2c0 6-3 10-10 10'],
 ['rain','#94d5ff','M12 2Q5 11 5 15a7 7 0 1 0 14 0q0-4-7-13ZM8 15q0 3 3 4'],
 ['bloom','#ffadb4','M12 9C4-4 0 11 9 12c-13 8 2 12 3 3 8 13 12-2 3-3 13-8-2-12-3-3ZM10 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0'],
 ['sun','#ffcc7b','M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2M7 12a5 5 0 1 0 10 0 5 5 0 1 0-10 0'],
 ['burst','#ffae89','M12 2v6m0 8v6M2 12h6m8 0h6M4 4l5 5m6 6 5 5M4 20l5-5m6-6 5-5'],
 ['desert','#ffc48a','M9 22V5a3 3 0 0 1 6 0v17M9 16H6a4 4 0 0 1-4-4V9a2 2 0 0 1 4 0v3h3M15 13h3a4 4 0 0 0 4-4V6a2 2 0 0 0-4 0v3h-3'],
 ['harvest','#f3ba6b','M12 23V5M12 8Q6 5 12 1q6 4 0 7M12 13Q5 13 5 7q7 1 7 6M12 19q-7 0-7-6 7 1 7 6M12 13q7 0 7-6-7 1-7 6M12 19q7 0 7-6-7 1-7 6'],
 ['moon','#ff9c57','M19 18A9 9 0 0 1 9 3a10 10 0 1 0 10 15ZM18 2v7M14.5 5.5h7'],
 ['leaf','#ffa364','M2 22 16 8M6 18Q0 6 21 3q0 20-15 15ZM10 14h6M12 12V8'],
 ['snow','#bfe7ff','M12 1v22M2.5 6.5l19 11M2.5 17.5l19-11M9 3l3 3 3-3M9 21l3-3 3 3M3 10l4-1-1-4M18 19l-1-4 4-1M6 19l1-4-4-1M21 10l-4-1 1-4']
];
const month=Number(new Intl.DateTimeFormat('en-US',{month:'numeric',timeZone:'America/Denver'}).format(new Date()))-1;
const [season,accent,path]=themes[month];
const glyph='<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="'+path+'"/></svg>';
let decorated=true;
try{decorated=localStorage.getItem('az-season')!=='off'}catch{}
function finishSeason(){
 root.dataset.season=decorated?season:'plain';
 root.style.setProperty('--glint',decorated?accent:'#ff5446');
 const toggle=$('#seasonSwitch');
 toggle.setAttribute('aria-pressed',String(decorated));
 toggle.innerHTML=glyph+'<span>'+tr('Seasonal accents','Detalles de temporada')+' · '+(decorated?tr('On','Sí'):tr('Off','No'))+'</span>';
}
function accents(){
 const points=[[13,18,22],[22,36,13],[82,23,16],[91,49,24],[15,79,16],[76,84,19],[9,62,9],[69,9,11]];
 return '<div class="az-decor" aria-hidden="true">'+points.map(([x,y,w],k)=>'<i style="left:'+x+'%;top:'+y+'%;width:'+w+'px;animation-delay:-'+(k*1.73)+'s;animation-duration:'+(8+k%4)+'s">'+glyph+'</i>').join('')+'</div>';
}

function layout(){
root.lang=es?'es':'en';
root.innerHTML=`<div class="wrap">
<header class="nav ad-brand ${intro?'az-arrive':''}"><div class="brand"><span class="az-anchor" aria-hidden="true"><span class="az-shade"></span><span class="az-flight"><span class="az-glass"><i></i><i></i><i></i><i></i></span><span class="azmark"></span></span></span>AZTEKK DIGITAL</div>
<nav class="links"><a href="#start-here">${tr('Examples','Ejemplos')}</a><a href="#solutions">${tr('Services','Servicios')}</a><a href="#pricing">${tr('Pricing','Precios')}</a><a href="#contact">${tr('Contact','Contacto')} ↗</a></nav>
<button class="mobilemenu" data-nav aria-expanded="false" aria-controls="mobilelinks">${tr('Menu','Menú')} ☰</button><button class="lang" id="language">${tr('Español','English')}</button></header>
<nav class="mobilelinks" id="mobilelinks" hidden>${link('start-here',tr('Examples','Ejemplos'),'alt')}${link('solutions',tr('Services','Servicios'),'alt')}${link('pricing',tr('Pricing','Precios'),'alt')}${link('contact',tr('Contact','Contacto'),'alt')}</nav>
<div class="hero"><div><div class="ey">${tr('Web design','Diseño web')} &nbsp; / &nbsp; Las Cruces, NM</div>
<h1>${tr('Websites that <span class="red">work for you.</span>','Sitios web que <span class="red">trabajan para ti.</span>')}</h1>
<p>${tr('Make it easy for customers to see your work, request a quote, order, or book. Built for local businesses in Las Cruces.','Facilita que tus clientes vean tu trabajo, pidan una cotización, hagan un pedido o reserven. Para negocios de Las Cruces.')}</p>
<div class="links hero-actions">${link('start-here',tr('Explore examples ↓','Ver ejemplos ↓'))}${link('contact',tr('Get a free quote ↗','Pedir cotización gratis ↗'),'alt')}</div>
<small>${tr('Websites from $149 · English & Spanish · No signup to try','Sitios desde $149 · Inglés y español · Prueba sin registrarte')}</small></div>
<div class="stage">${accents()}<div class="phone"><img alt="" src="${images[0]}"><div>MESA<br>BARBER CO.<b>${tr('Book a cut','Reservar corte')} ↗</b></div></div><div class="ping"><i>✓</i><div><strong>${tr('Example booking','Ejemplo de reserva')}</strong><br>${tr('Classic cut · Tomorrow at 10 AM','Corte clásico · Mañana a las 10')}</div></div></div></div>
<section id="start-here">${section(tr('Interactive showroom / 09','Galería interactiva / 09'),tr('See your business here.','Imagina tu negocio aquí.'))}
<div class="row"><p>${tr('Pick a sample site. Make it yours, then try it as a customer.','Elige un ejemplo, personalízalo y pruébalo como cliente.')}</p>
<div class="links"><button class="alt" data-step="-1" aria-label="${tr('Previous','Anterior')}">←</button><button class="alt" data-step="1" aria-label="${tr('Next','Siguiente')}">→</button></div></div>
<div class="rail">${list.map((a,k)=>`<button class="tile" data-index="${k}" aria-pressed="${k===i}"><img src="${images[a[3]]}" alt=""><span>${a[+es]} <b>${k===i?'✓':'↗'}</b></span></button>`).join('')}</div>
<div class="build"><div class="panel">
<h3>${tr('Make it yours','Personalízalo')}</h3>
<label>${tr('Business name','Nombre del negocio')}<input id="business" maxlength="52" placeholder="${safe(list[i][2])}" value="${safe(name)}"></label>
<div class="row"><b>${tr('Brand color','Color')}</b><div class="links">${['#ff6550','#ffc456','#78e6c2','#c8abff'].map(x=>`<button class="swatch" data-color="${x}" aria-label="${x}" aria-pressed="${x===color()}" style="background:${x}"></button>`).join('')}<input type="color" id="tone" aria-label="${tr('Custom color','Color personalizado')}" value="${color()}"></div></div>
<label>${tr('Your featured product or service','Producto o servicio principal')}<input id="custom" maxlength="40" value="${safe(custom)}" placeholder="${split(list[i][5])}"></label>
<details><summary>${tr('Features I want','Funciones que quiero')} (${options.length})</summary>${checks(features,'feature',options)}</details>
<small>${tr('Template preview with sample prices. No real orders, payments or appointments.','Plantilla con precios de ejemplo. No se realizan pedidos, pagos ni citas.')}</small>
<div class="links">${link('mock',tr('Try the customer preview ↓','Probar como cliente ↓'))}</div>
<details id="demoTools"><summary>${tr('Share this example or estimate its cost','Compartir este ejemplo o calcular su precio')}</summary>
<div class="links"><button class="alt" id="share">${tr('Copy demo link','Copiar enlace')}</button><button class="alt" id="priceSelected">${tr('Estimate my selections','Calcular mi selección')}</button></div><small id="shareStatus" role="status"></small></details></div>
<div id="mock" class="preview"></div></div></section>
<details id="compare" class="visitor-tool"><summary>${tr('Compare a message with a website','Compara un mensaje con un sitio web')}</summary><div class="grid"><div>${section(tr('Before / After','Antes / Después'),tr('From a message to a website.','De un mensaje a una página.'))}<p>${tr('Drag the slider to compare two ways a customer could find your prices. Both examples use your selected concept.','Desliza para comparar dos formas de consultar precios con tu ejemplo elegido.')}</p>${link('start-here',tr('Switch industry ↑','Cambiar negocio ↑'),'alt')}</div>
<div><div class="compare" style="--cut:65%;--photo:url(${images[list[i][3]]})"><div style="text-align:right"><b>${tr('BEFORE','ANTES')}</b><br>${tr('How much is it?','¿Cuánto cuesta?')}<br>${tr('Message us for prices.','Pide precios por mensaje.')}<br>···</div><div class="after"><b>${tr('AFTER','DESPUÉS')}</b><h3 class="biz"></h3><span class="service"></span></div></div>
<label>${tr('Before and after','Antes y después')}<input id="slider" type="range" min="0" max="100" value="65"></label></div></div></details>
<section id="solutions">${section(tr('Services','Servicios'),tr('Get the right site for your business.','Crea el sitio que tu negocio necesita.'))}
<p>${tr('Start with a mobile website, then add bookings, menus, or forms if you need them. Already use a tool you like? We can link to it.','Empieza con un sitio para celular y añade reservas, menús o formularios si los necesitas. ¿Ya usas una herramienta? Podemos enlazarla.')}</p>
<details id="service-tools" class="visitor-tool"><summary>${tr('Explore services and free planning tools','Explora servicios y herramientas gratuitas')}</summary>
<div class="grid"><div class="panel"><label>${tr('My biggest challenge','Mi reto principal')}<select id="goal">${opts(needs,goal)}</select></label><div id="suggest"></div>${link('pricing',tr('Estimate a project ↓','Calcular precio ↓'),'alt')} <button class="alt" id="report">${tr('Save plan','Guardar plan')}</button><div id="reportExport" hidden></div></div>
<div class="panel"><h3>${tr('What is your time worth?','¿Cuánto vale tu tiempo?')}</h3>
<label>${tr('Hours you could save per week','Horas que podrías ahorrar por semana')} <output id="hoursout"></output><input id="hours" type="range" min="0" max="40" value="${hrs}"></label>
<label>${tr('Hourly value in USD','Valor por hora en USD')}<input type="number" id="rate" min="0" max="10000" value="${rate}"></label><div id="savings"></div><small>${tr('Illustrative value of time at 52 weeks a year. Actual savings depend on your process and costs.','Ejemplo con 52 semanas al año. El ahorro real depende de tus procesos y gastos.')}</small></div></div>
<details><summary>${tr('Explore all services','Explora todos los servicios')}</summary>${services.map((s,k)=>`<p><strong>${split(s)} · ${tr('from','desde')} $${serviceRates[k]}</strong><br>${split(info[k])}</p>`).join('')}</details>
<button class="alt" id="guide" aria-expanded="false">${tr('View service guide ↓','Ver guía de servicios ↓')}</button><div id="guidebox" hidden></div></details></section>
<section id="pricing">${section(tr('Starting prices','Precios iniciales'),tr('Know where pricing starts.','Conoce los precios iniciales.'))}
<div class="grid plan">${pricingCards()}</div>
<article id="local-seo" class="panel">
<div class="ey">${tr('Local SEO · Standalone or website add-on','SEO local · Por separado o con tu sitio')}</div>
<h3>${split(seoName)} · ${money(seoPrice)}</h3>
<p>${tr('One-time setup for one eligible local business location. Already have a website? Keep it.','Configuración única para una ubicación de negocio local elegible. Si ya tienes sitio web, puedes conservarlo.')}</p>
<ul>
<li>${tr('Set up or improve your Google Business Profile: category, hours, services and your website or booking link.','Configuramos o mejoramos tu Perfil de Empresa en Google: categoría, horario, servicios y enlace a tu sitio o reservas.')}</li>
<li>${tr('Check whether Google has indexed your site and help set up Search Console if you have site access.','Revisamos si Google ha indexado tu sitio y te ayudamos a configurar Search Console si tienes acceso al sitio.')}</li>
<li>${tr('Get a review link and a short message to ask customers for honest reviews.','Te damos un enlace y un mensaje breve para pedir reseñas honestas a tus clientes.')}</li>
</ul>
<div class="links"><a class="btn" href="#contact" data-quote="seo">${tr('Request Google & Maps setup','Solicitar configuración de Google y Maps')}</a></div>
<details><summary>${tr('What does Google charge? Will I rank first?','¿Cuánto cobra Google? ¿Apareceré primero?')}</summary>
<p>${tr('Google Business Profile and Search Console are free. The $99 is for our setup work. You keep ownership and may need to complete Google’s verification. Ads, monthly SEO and ranking guarantees are not included.','El Perfil de Empresa en Google y Search Console son gratis. Los $99 cubren nuestro trabajo. Tú conservas la propiedad y es posible que debas completar la verificación de Google. No incluye anuncios, SEO mensual ni garantías de posición.')}</p></details>
</article>
<small>${tr('Estimates are non-binding. Hosting, taxes, and third-party fees are separate.','Los estimados no son vinculantes. El alojamiento, impuestos y cargos externos se cobran por separado.')}</small>
<details id="estimate-tools" class="visitor-tool"><summary>${tr('Build a detailed estimate','Calcula un estimado detallado')}</summary>
<div class="grid"><div class="panel"><label>${tr('Starting package','Paquete inicial')}<select id="plan">${opts(packages,plan)}</select></label><p id="scope"></p>
<details><summary>${tr('Add features (extras only)','Añadir funciones adicionales')}</summary>${checks([...features,'Automation or AI|Automatización o IA','Analytics|Análisis'],'addon',extras)}</details>
<label>${tr('Monthly support','Soporte mensual')}<select id="support">${opts(['None|Sin soporte','Maintenance|Mantenimiento','Ongoing improvements|Mejoras continuas'],monthly)}</select></label></div>
<div class="panel"><div class="ey">${tr('Setup estimate','Estimado inicial')}</div><div id="estimate" aria-live="polite"></div><div id="breakdown"></div><small>${tr('Estimates exclude taxes, hosting and third-party fees. We confirm scope and pricing with you before starting.','Los estimados excluyen impuestos, alojamiento y servicios externos. Confirmamos el precio antes de empezar.')}</small><div class="links"><a class="btn" href="#contact" data-quote="estimate">${tr('Discuss this estimate','Consultar este estimado')}</a><button class="alt" id="save">${tr('Save estimate','Guardar estimado')}</button><div id="saveExport" hidden></div></div></div></div></details></section>
<section id="contact" class="grid"><div>${section(tr('Free concept / Las Cruces','Diseño gratis / Las Cruces'),tr('Let’s build yours.','Vamos a crearlo.'))}
<p>${tr('Send your idea and we’ll sketch out a concept before you commit. Have a booking system already? Include the link.','Envía tu idea y te proponemos un diseño antes de que te comprometas. Si ya tienes agenda en línea, incluye el enlace.')}</p>
<div class="links"><a class="alt" href="tel:+15752949522">(575) 294-9522</a><a class="alt" href="https://www.instagram.com/sammyvxi/" target="_blank" rel="noopener">Instagram ↗</a></div>
<small>ssmmy101@gmail.com · Facebook / Sammy Valenzuela</small>
<details><summary>${tr('What is free?','¿Qué es gratis?')}</summary><p>${tr('The initial concept and assessment are free. A working site and integrations are priced separately.','La propuesta inicial y la evaluación son gratis. El sitio y las integraciones se cotizan por separado.')}</p></details>
<details><summary>${tr('Can I keep my current tools?','¿Puedo conservar mis herramientas?')}</summary><p>${tr('We can review your booking or payment links and quote any extra integration work before building.','Revisamos tus enlaces de reservas o pagos y cotizamos el trabajo adicional antes de empezar.')}</p></details>
</div><div class="panel"><h3>${tr('Tell us about your project','Cuéntanos sobre tu proyecto')}</h3><form id="request" class="quote"><label>${tr('Business name','Tu negocio')}<input id="contactName" maxlength="52" value="${safe(name)}"></label>
<label>${tr('What would you like us to build?','¿Qué te gustaría cambiar?')}<textarea id="idea" rows="3" maxlength="500">${safe(idea)}</textarea></label>
<label><input type="checkbox" id="seoInterest" ${seoRequested?"checked":""}>${split(seoName)} · ${money(seoPrice)} ${tr('one time','pago único')}</label>
<label>${tr('Referred by (optional)','Quién te recomendó (opcional)')}<input id="ref" maxlength="50" value="${safe(ref)}"></label>
<label id="includeWrap" hidden><input type="checkbox" id="include" ${include?"checked":""}>${tr('Include my selected example or estimate','Incluir mi ejemplo o estimado seleccionado')}</label>
<label>${tr('Your name','Tu nombre')}<input id="customer" required maxlength="65" autocomplete="name" value="${safe(customer)}"></label>
<label>${tr('Email for your quote','Correo para la cotización')}<input type="email" id="reply" autocomplete="email" maxlength="140" required placeholder="you@example.com" value="${safe(reply)}"></label>
<div class="hp" aria-hidden="true"><input tabindex="-1" id="website" autocomplete="off" aria-label="Leave blank"></div>
<details><summary>${tr('Review my request','Revisar mi solicitud')}</summary><div id="review"></div></details>
<small>${tr('Send your contact details and request to Aztekk Digital through '+provider+'. No payment or commitment. Please leave out passwords and payment details.','Envía tus datos y solicitud a Aztekk Digital a través de '+provider+'. Sin pago ni compromiso. No incluyas contraseñas ni datos bancarios.')}</small>
<button id="sendQuote" class="btn" type="submit">${tr('Request my free quote →','Solicitar cotización gratis →')}</button>
<div id="delivery" role="status" aria-live="polite"></div>
<button type="button" class="alt" id="newQuote" hidden>${tr('Start a new request','Iniciar otra solicitud')}</button></form>
<details id="direct-contact"><summary>${tr('Other ways to get in touch','Otras formas de contactarnos')}</summary>
<div class="links"><a class="alt" id="email">${tr('Email my quote request','Solicitar por correo')} ↗</a><a class="alt" id="text">${tr('Text us','Mensaje')}</a><button class="alt" id="copy">${tr('Copy','Copiar')}</button></div><small id="response" role="status">${tr('Review the draft and tap send in your app. Or copy it and DM @sammyvxi.','Revisa el borrador y envíalo en tu aplicación o cópialo a Instagram @sammyvxi.')}</small></details></div></section>
<footer class="row"><span>▲ AZTEKK DIGITAL &nbsp; / &nbsp; LAS CRUCES, NM</span><button id="seasonSwitch"></button></footer>
<a class="btn sticky" href="#contact" hidden>${tr('Free concept ↗','Diseño gratis ↗')}</a></div>`;
intro=false;finishSeason();paint();sync();showTile();observe();
}
const item=k=>(!k&&custom.trim())||split(list[i][5+k]), cost=k=>Number(list[i][5+k].split('|')[2]);
const cart=()=>[2,5,8].includes(i);
function paint(){
const a=list[i],store=cart(),light=[2,3,4,6,8].includes(i);
const face=[3,4,6,8].includes(i)?'italic 500 clamp(38px,4vw,60px) Georgia':'900 clamp(34px,4vw,58px) Arial';
const title=store?tr('Build your order','Arma tu pedido'):i===4?tr('Estimate a project','Cotiza tu obra'):i===7?tr('Choose a membership','Elige tu plan'):tr('Pick a service','Elige un servicio');
const times=i===2?['15 min','30 min','45 min']:i===4?[tr('Call','Llamada'),tr('Email','Correo')]:i===7?['6 AM','12 PM','6 PM']:['10 AM','1 PM','3 PM'];
const variant=i===5?['S','M','L','XL']:i===0?['Alex','Sam']:i===1?[tr('Sedan','Sedán'),'SUV +$20']:i===3?[tr('Rose','Rosa'),tr('Pearl','Perla'),tr('Red','Rojo')]:i===6?[tr('Studio','Estudio'),tr('Outdoors','Exterior')]:[];
const sub=i===0?tr('Barber','Barbero'):i===1?tr('Vehicle','Vehículo'):i===3?tr('Nail color','Color'):i===5?tr('Size','Talla'):tr('Location','Lugar');
const key=k=>k+'-'+(i===5?extra:0);
let total=cost(pick)+(i===1&&extra?20:0),detail=item(pick);
if(store){
total=0;detail=Object.entries(qty).filter(([,v])=>v).map(([key,n])=>{let [k,v]=key.split('-').map(Number);total+=n*cost(k);return n+' × '+item(k)+(i===5?' ('+variant[v]+')':'')}).join(', ');
}else if(i===4){total*=area;detail+=' · '+area+' ft²'}
if(!store&&variant.length)detail+=' · '+sub+' / '+variant[extra];
const when=i===4?tr('Preferred reply','Respuesta'):i===7?tr('Trial class','Clase de prueba'):store?tr('Pickup','Recogida'):tr('Tomorrow','Mañana');
const summary=(detail||tr('Select an item','Elige algo'))+' · '+money(total)+(i===7?tr('/month','/mes'):'');
$('#mock').style.cssText='--paper:'+(light?'#fff8ef':'#17171b')+';--ink:'+(light?'#191412':'#fff')+';--face:'+face;
$('#mock').innerHTML=`<div class="cover"><img src="${images[a[3]]}" alt=""><span class="stamp">${tr('SAMPLE','EJEMPLO')} / ${industry().toUpperCase()}</span><h3 class="biz"></h3></div>
<div class="inside"><h3>${title}</h3>
${variant.length?'<b class="fine">'+sub+'</b>'+choices(variant,'variant',extra):''}
${[0,1,2].map(k=>`<div class="opt"><span>${safe(item(k))} · $${cost(k)}${i===4?'/ft²':i===7?tr('/mo','/mes'):''}</span>
${store?`<div class="links" style="flex-wrap:nowrap"><button aria-label="${tr('Remove','Quitar')} ${safe(item(k))}" data-minus="${k}">−</button>${qty[key(k)]||0}<button aria-label="${tr('Add','Añadir')} ${safe(item(k))}" data-plus="${k}">+</button></div>`:`<button class="pick" data-pick="${k}" aria-pressed="${pick===k}">${pick===k?'✓':tr('Pick','Elegir')}</button>`}</div>`).join('')}
${i===4?'<label>'+tr('Area','Área')+' (ft²)'+choices([60,120,250,500], 'area',[60,120,250,500].indexOf(area))+'</label>':''}
<div style="margin:14px 0 6px">${when}</div>${choices(times,'time',slot)}
<div class="fine" aria-live="polite">${safe(summary)}</div>
<button class="btn" id="try" ${!total?'disabled style="opacity:.55;cursor:default"':''}>${store?tr('Preview order','Ver pedido'):i===4?tr('Preview quote','Ver cotización'):tr('Preview booking','Ver reserva')} →</button>
${done?`<div class="receipt" role="status"><b>✓ ${tr('Customer preview','Vista del cliente')}</b><br>${safe(summary)}<br>${when} · ${times[slot]}<hr><b>${tr('Business inbox preview','Vista del negocio')}</b><br>${tr('New request','Nueva solicitud')} · ${safe(detail)} · ${times[slot]}<div class="fine">${tr('Simulation only. Nothing was sent.','Solo simulación. No se envió nada.')}</div>${demoQuote()}</div>`:''}</div>`;
}
const estimate=()=>extras.reduce((v,k)=>v.map((x,j)=>x+adds[k][j]),prices[plan].slice());
const addNames=[...features,'Automation or AI|Automatización o IA','Analytics|Análisis'];
function summary(){
return [split(packages[plan]),...extras.map(k=>split(addNames[k])),range(estimate()),range(support[monthly])+tr('/mo','/mes')].join(' · ');
}
function report(){return [split(needs[goal]),split(services[goal]),split(info[goal])].join('\n')}
function brief(){
 const chosen=$('#include').checked?[
  demoChosen?[industry(),name.trim()||tr('Example selected','Ejemplo seleccionado'),custom.trim(),options.length?tr('Requested features','Funciones deseadas')+' — '+options.map(k=>split(features[k])).join(', '):''].filter(Boolean).join(' / '):'',
  estimateChosen&&estimate()[1]?tr('Estimate','Estimado')+' — '+summary():''
 ].filter(Boolean):[];
 return [tr('Hi Aztekk! I’d like a free quote.','¡Hola Aztekk! Quiero una cotización gratis.'),customer,reply,name.trim(),idea.trim(),seoRequested?split(seoName)+' · '+money(seoPrice)+' '+tr('one time','pago único'):'',ref.trim()?tr('Referred by ','Recomendado por ')+ref.trim():'',...chosen].filter(Boolean).join('\n')
}
function sync(){
for(const key of ['save','report']){
 const box=$('#'+key+'Export');
 if(box&&!box.hidden){const txt=box.querySelector('textarea').value;if(!txt.includes(key==='save'?summary():report())||!txt.includes(name.trim()))box.hidden=true}
}
root.querySelectorAll('.biz').forEach(n=>n.textContent=biz());
$('.service').textContent=item(0)+' · $'+cost(0)+(i===4?'/ft²':'');
let rgb=color().slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);
$('#mock').style.setProperty('--tone',color());
$('#mock').style.setProperty('--fg',rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722>.18?'#090909':'#fff');
$('#suggest').innerHTML='<h3>'+split(services[goal])+'</h3><p>'+split(info[goal])+'</p>';
$('#hoursout').textContent=hrs;
$('#savings').innerHTML='<div class="giant">'+money(hrs*rate*52/12)+'</div>'+tr('per month','al mes')+' · '+money(hrs*rate*52)+tr(' per year',' al año');
$('#scope').textContent=split(['One mobile page, service list, contact links and one revision.|Una página móvil, servicios, contacto y un cambio.','Up to three pages, one booking link, loyalty or inquiry flow and two revisions.|Hasta tres páginas, un flujo de reservas, lealtad o consultas y dos cambios.','A small custom software project. Larger builds quoted separately.|Proyecto pequeño a medida. Proyectos grandes se cotizan aparte.','Add features to an existing site.|Añade funciones a tu sitio.'][plan]);
$('#estimate').innerHTML='<div class="giant">'+(estimate()[1]?range(estimate()):tr('Pick extras','Elige extras'))+'</div>'+range(support[monthly])+tr(' / month for support',' / mes de soporte');
$('#breakdown').innerHTML=extras.map(k=>'<small>+ '+split(addNames[k])+' · '+range(adds[k])+'</small>').join('');
$('#includeWrap').hidden=!(demoChosen||estimateChosen);
$('#include').checked=include&&(demoChosen||estimateChosen);
$('#seoInterest').checked=seoRequested;
$('#review').textContent=brief();
delivery();
$('#email').href='mailto:ssmmy101@gmail.com?subject=Aztekk%20Digital%20-%20SITE&body='+encodeURIComponent(brief());
$('#text').href='sms:+15752949522'+(/iPhone|iPad|iPod/.test(navigator.userAgent)?'':'?body='+encodeURIComponent(brief()));
}
let observer;
function observe(){
if(observer)observer.disconnect();
const update=()=>$('.sticky').hidden=$('.hero').getBoundingClientRect().bottom>0||$('#contact').getBoundingClientRect().top<innerHeight;
if('IntersectionObserver' in window){observer=new IntersectionObserver(update);observer.observe($('.hero'));observer.observe($('#contact'))}
update()
}
function delivery(){
const button=$('#sendQuote');
button.disabled=pending||success||unconfirmed;
$('#newQuote').hidden=!success;
button.textContent=pending?tr('Submitting…','Enviando…'):success?tr('Request submitted ✓','Solicitud enviada ✓'):tr('Request my free quote →','Solicitar cotización gratis →');
$('#delivery').textContent=acceptedRef?tr('Your request was accepted. Keep this reference','Solicitud aceptada. Guarda tu referencia')+' · '+acceptedRef:notice;$('#delivery').classList.toggle('ok',success);
}
root.onsubmit=async e=>{
e.preventDefault();
if(e.target.id!=='request'||pending||success||unconfirmed||$('#website').value)return;
const input=$('#reply');
reply=input.value.trim();customer=$('#customer').value.trim();
name=$('#contactName').value;idea=$('#idea').value;ref=$('#ref').value;
include=$('#include').checked;seoRequested=$('#seoInterest').checked;
if(!customer||!/^\S+@[^@\s]+\.[^@\s]+$/.test(reply)){
 notice=tr('Enter your name and a valid email address.','Escribe tu nombre y un correo válido.');delivery();return
}
if(!idea.trim()&&!seoRequested&&!(include&&(demoChosen||(estimateChosen&&estimate()[1])))){
 notice=tr('Add a short project description or include a selected example or estimate.','Describe tu proyecto o incluye un ejemplo o estimado seleccionado.');delivery();$('#idea').focus();return
}
const message=brief();
const refCode='AZ-'+Array.from(crypto.getRandomValues(new Uint8Array(5)),n=>n.toString(16).padStart(2,'0')).join('').toUpperCase();
const subject='Aztekk Digital | Quote request';
const payload=useWeb3?{access_key:web3Key,subject,from_name:'Aztekk Digital',name:customer,email:reply,message,reference:refCode}:{name:customer,email:reply,message,reference:refCode, _subject:'Aztekk Digital | Quote request',_template:'table',_url:'https://aztekk-digital.streamlit.app/'};
const ac=new AbortController(),timer=setTimeout(()=>ac.abort(),120000);
const slow=setTimeout(()=>{notice=tr('Waiting for confirmation. Keep this page open and submit only once.','Esperando confirmación. Mantén abierta esta página y envía la solicitud solo una vez.');delivery()},8000);
pending=true;notice='';delivery();
try{
const res=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify(payload),signal:ac.signal});
const answer=await res.json();
if(!useWeb3&&/activat|confirm your/i.test(answer.message||'')){
notice=tr('Email delivery is awaiting activation. Please use the email or text buttons below.','La entrega está pendiente de activación. Usa los botones de correo o mensaje.');return
}
if(!res.ok||!(answer.success===true||answer.success==='true'))throw Error('Unconfirmed');
success=true;acceptedRef=refCode;
}catch{
unconfirmed=true;
notice=tr('We couldn’t confirm delivery yet. Your request may still arrive. Please avoid resubmitting. Text us to check.','No pudimos confirmar el envío todavía. Puede llegar más tarde. Evita reenviarlo. Escríbenos para verificar.');
}finally{clearTimeout(timer);clearTimeout(slow);pending=false;delivery()}
};
function showTile(){const rail=$('.rail'),tile=rail.children[i];rail.scrollLeft+=tile.getBoundingClientRect().left-rail.getBoundingClientRect().left-3}
function switchTo(n){demoChosen=true;

i=(n+list.length)%list.length; pick=slot=extra=0;custom=tone='';qty={};done=false;
const y=$('.rail').getBoundingClientRect().top;
layout();const dy=$('.rail').getBoundingClientRect().top-y;if(Math.abs(dy)>1)root.closest('[data-testid="stMain"]')?.scrollBy(0,dy)
}
async function copy(value,target){
try{await navigator.clipboard.writeText(value);$(target).textContent=target==='#shareStatus'?tr('Industry link copied. Your personal details stay private.','Enlace del sector copiado, sin tus datos personales.'):tr('Copied!','¡Copiado!')}
catch{const ta=document.createElement('textarea');ta.readOnly=true;ta.value=value;$(target).replaceChildren(ta);ta.select()}
}
function guide(){
const page=`<!doctype html><html lang="${es?'es':'en'}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Aztekk Digital | ${tr('Services','Servicios')}</title>
<style>*{box-sizing:border-box}body{color:#161619;max-width:900px;margin:0 auto;font:16px/1.45 Arial;padding:5%}header{background:#101012;color:white;border-bottom:6px solid #fa4036;padding:26px}h1{font-size:clamp(34px,5vw,58px);line-height:1;letter-spacing:-.05em;margin:25px 0 8px}em{color:#ff5143;font-style:normal}article{border-bottom:1px solid #ccc;padding:12px 0;break-inside:avoid}p{margin:3px 0}aside{padding:18px 0}a{color:#a7281b}strong{float:right}@media print{body{padding:0;font-size:12px}header{background:white;color:black;padding:12px 0}article{padding:8px 0}}</style>
<header><b><em>▲</em> AZTEKK DIGITAL &nbsp; / &nbsp; LAS CRUCES, NM</b><h1>${tr('Your website, your way.','Tu sitio a tu manera.')}</h1>${tr('Starter website from $149 · Free initial concept','Sitio inicial desde $149 · Primera propuesta gratis')}</header>
<nav class="mobilelinks" id="mobilelinks" hidden>${link('start-here',tr('Examples','Ejemplos'),'alt')}${link('solutions',tr('Services','Servicios'),'alt')}${link('pricing',tr('Pricing','Precios'),'alt')}${link('contact',tr('Contact','Contacto'),'alt')}</nav>
${services.map((v,j)=>`<article><strong>${tr('From','Desde')} $${serviceRates[j]}</strong><b>${split(v)}</b><p>${split(info[j])}</p></article>`).join('')}
<aside>${tr('Starting prices in USD for limited scopes. Hosting, tax and third-party fees are separate. Ask for a written quote.','Precios iniciales en USD según el alcance. Alojamiento, impuestos y cargos externos aparte. Solicita una cotización.')}</aside>
<b><a href="https://aztekk-digital.streamlit.app/?lang=${es?'es':'en'}">${tr('Try the demos','Ver ejemplos')}</a> · <a href="mailto:ssmmy101@gmail.com">ssmmy101@gmail.com</a> · (575) 294-9522</b></html>`;
const box=$('#guidebox');
if(!box.hidden){box.hidden=true;$('#guide').setAttribute('aria-expanded','false');return}
box.innerHTML='<div class="panel"><h3>Aztekk Digital • '+tr('Services','Servicios')+'</h3><p>'+tr('Websites from $149 · Free initial concept','Sitios desde $149 · Primera propuesta gratis')+'</p>'+services.map((v,j)=>'<p><b>'+split(v)+' · '+tr('From','Desde')+' $'+serviceRates[j]+'</b><br>'+split(info[j])+'</p>').join('')+'<a class="btn" download="Aztekk-Digital-'+(es?'Servicios':'Services')+'.html">'+tr('Save HTML guide ↓','Guardar guía HTML ↓')+'</a></div>';
box.querySelector('a').href='data:text/html;charset=utf-8,'+encodeURIComponent(page);
box.querySelector('.panel').insertAdjacentHTML('beforeend',' <button class="alt" id="copyguide">'+tr('Copy guide','Copiar guía')+'</button><small role="status" id="guideStatus"></small>');
box.hidden=false;$('#guide').setAttribute('aria-expanded','true');$('#guide').scrollIntoView({block:'start'});
}
function download(value,key){
const box=$('#'+key+'Export'),text='Aztekk Digital · Las Cruces, NM\n'+value+'\nssmmy101@gmail.com';
box.hidden=false;box.style.width='100%';
box.innerHTML='<label>'+tr('Your summary','Tu resumen')+'<textarea rows="5" readonly></textarea></label><div class="links"><button class="btn" data-export="'+key+'">'+tr('Copy summary','Copiar resumen')+'</button><a class="alt" download="Aztekk-'+key+'.txt">'+tr('Download TXT','Descargar TXT')+'</a></div><small role="status" id="'+key+'Status"></small>';
box.querySelector('textarea').value=text;
box.querySelector('a').href='data:text/plain;charset=utf-8,'+encodeURIComponent(text);
box.scrollIntoView({block:'nearest'});
}
root.onkeydown=e=>{if(e.key==='Escape'&&!$('#mobilelinks').hidden){$('#mobilelinks').hidden=true;$('[data-nav]').setAttribute('aria-expanded','false');$('[data-nav]').focus()}};
root.oninput=e=>{
let n=e.target,v=n.value;
if(n.id==='contactName'||n.id==='business'){ $('#saveExport').hidden=true; $('#reportExport').hidden=true; }
if(['business','contactName','tone','custom','plan','support','include','seoInterest','customer','reply','idea','ref'].includes(n.id)||n.matches('.addon,.feature')){if(!pending&&!success&&!unconfirmed)notice='';$('#response').textContent=''}
switch(n.id){
case 'slider':$('.compare').style.setProperty('--cut',v+'%');return;
case 'business': case 'contactName':name=v;$('#business').value=$('#contactName').value=v;break;
case 'tone':tone=v;root.querySelectorAll('.swatch').forEach(x=>x.setAttribute('aria-pressed',x.dataset.color===v));break;
case 'custom':custom=v;done=false;paint();break;
case 'goal':goal=+v;break;case 'plan':plan=+v;estimateChosen=true;break;case 'support':monthly=+v;estimateChosen=true;break;
case 'hours':hrs=+v;break;case 'rate':rate=Math.max(0,Math.min(10000,+v||0));if(v!==''&&+v!==rate)n.value=rate;break;
case 'include':include=n.checked;break;case 'seoInterest':seoRequested=n.checked;break;case 'customer':customer=v;break;case 'reply':reply=v;break;case 'idea':idea=v;break;case 'ref':ref=v;break;
}
if(n.classList.contains('feature')){demoChosen=true;options=Array.from(root.querySelectorAll('.feature:checked'),x=>+x.value);n.closest('details').querySelector('summary').textContent=tr('Features I want','Funciones que quiero')+' ('+options.length+')'}
if(n.classList.contains('addon')){estimateChosen=true;extras=Array.from(root.querySelectorAll('.addon:checked'),x=>+x.value)}
sync()
};
root.onclick=e=>{
const b=e.target.closest('button,a');if(!b)return;
if(b.hasAttribute('data-nav')){const menu=$('#mobilelinks');menu.hidden=!menu.hidden;b.setAttribute('aria-expanded',!menu.hidden);return}
if(b.hash&&b.getAttribute('href').startsWith('#')){
 e.preventDefault();
 const fromMobile=b.closest('#mobilelinks');
 $('#mobilelinks').hidden=true;$('[data-nav]').setAttribute('aria-expanded','false');
 if(b.dataset.quote==='seo'){seoRequested=true;sync()}
 if(b.dataset.quote==='demo'){demoChosen=true;include=true;sync()}
 if(b.dataset.quote==='estimate'){estimateChosen=true;include=true;sync()}
 if(b.dataset.package!==undefined){plan=+b.dataset.package;estimateChosen=true;$('#plan').value=plan;sync()}
 const target=$(b.hash);
 if(target){if(target.tagName==='DETAILS')target.open=true;target.scrollIntoView({block:'start'});if(fromMobile){target.tabIndex=-1;target.focus({preventScroll:true})}}
 return
}
let d=b.dataset;
if(b.id==='seasonSwitch'){
 decorated=!decorated;finishSeason();
 try{localStorage.setItem('az-season',decorated?'on':'off')}catch{}
 return
}
if(b.id==='language'){
 const open=[...root.querySelectorAll('details[id][open]')].map(x=>x.id);
 es=!es;layout();open.forEach(id=>{const box=$('#'+id);if(box)box.open=true});$('#language').focus({preventScroll:true});return
}
if(b.id==='newQuote'){
 if(pending||!success)return;
 success=false;acceptedRef='';notice='';unconfirmed=false;include=false;seoRequested=false;idea='';ref='';layout();$('#idea').focus();return
}
if('index' in d||'step' in d){switchTo('index'in d?+d.index:i+(+d.step));return}
if(d.color){$('#tone').value=d.color;$('#tone').dispatchEvent(new Event('input',{bubbles:true}));return}
if(b.id==='guide')return guide();
if(b.id==='copyguide')return copy(['Aztekk Digital · Las Cruces, NM',...services.map((v,k)=>split(v)+' · '+tr('From','Desde')+' $'+serviceRates[k]+' — '+split(info[k])),tr('Estimates exclude taxes, hosting and external fees.','Estimados sin impuestos, alojamiento ni tarifas externas.'),'ssmmy101@gmail.com · (575) 294-9522'].join('\n'),'#guideStatus');
if(d.export)return copy($('#'+d.export+'Export textarea').value,'#'+d.export+'Status');
if(b.id==='priceSelected'){
 estimateChosen=true;demoChosen=true;$('#estimate-tools').open=true;
 plan=0;extras=[...options];$('#plan').value='0';
 root.querySelectorAll('.addon').forEach(x=>x.checked=extras.includes(+x.value));
 $('.addon').closest('details').open=!!extras.length;
 sync();$('#pricing').scrollIntoView({block:'start'});return;
}
if(b.id==='copy')return copy(brief(),'#response');
if(b.id==='share')return copy('https://aztekk-digital.streamlit.app/?demo='+encodeURIComponent(list[i][0])+'&lang='+(es?'es':'en'),'#shareStatus');
if(b.id==='save')return download((name.trim()?name.trim()+'\n':'')+(demoChosen?industry()+'\n':'')+summary()+'\n'+$('#scope').textContent+'\n'+tr('Illustrative estimate excluding taxes, hosting and third-party fees.','Estimado sin impuestos, alojamiento ni servicios externos.'),'save');
if(b.id==='report')return download((name.trim()?name.trim()+'\n':'')+report(),'report');
if(!b.closest('#mock'))return;
demoChosen=true;
done=b.id==='try';
if('pick'in d)pick=+d.pick;
if('time'in d)slot=+d.time;
if('variant'in d)extra=+d.variant;
if('area'in d)area=[60,120,250,500][+d.area];
if('plus'in d||'minus'in d){const k=(d.plus??d.minus)+'-'+(i===5?extra:0);qty[k]=Math.min(20,Math.max(0,(qty[k]||0)+('plus'in d?1:-1)))}
paint();sync();
if(done) $('.receipt').scrollIntoView({block:'nearest'});
else {let key=Object.keys(d)[0];if(key)$('#mock').querySelector('[data-'+key+'="'+d[key]+'"]')?.focus({preventScroll:true})}
};
layout();root.dataset.ready='1';
if(linkedDemo>=0)requestAnimationFrame(()=>$('#start-here').scrollIntoView({block:'start'}))
})();
