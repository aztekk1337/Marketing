from base64 import b64encode
from html import escape

import streamlit as st

st.set_page_config(page_title="Aztekk Digital | Storefront Demo", page_icon="🔺", layout="wide")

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

st.html("""
<style>
:root { color-scheme: dark; }
.stApp { background:radial-gradient(ellipse at 25% 0%,#241515 0,transparent 43rem),#100f12; }
.stMainBlockContainer { max-width:76rem; padding-top:3.2rem; padding-bottom:2rem; }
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
  .stMainBlockContainer {padding:2.8rem 1rem 1.4rem;}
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
</style>
<div class="ad-brand">
  <div class="ad-wordmark"><span class="ad-logo" aria-hidden="true">▲</span> AZTEKK DIGITAL</div>
  <span class="ad-tag">LAS CRUCES, NM &nbsp; / &nbsp; LIVE DEMO</span>
</div>
""")

with st.container(key="demo-chooser"):
    industry = st.segmented_control("Choose a business type", list(DEMOS), default="Barber",
                                    required=True, key="industry", width="stretch")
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
    if st.button(d["action"], type="primary", width="stretch", key=f"demo-action-{industry}"):
        st.success(f"{selected} selected. {d['result']}")
    st.caption("Preview only. This demo doesn’t collect customer details or payments.")

st.html('<footer class="ad-foot"><span>AZTEKK DIGITAL</span><span>ONE DEMO. FOUR WAYS TO SHOW YOUR BUSINESS.</span></footer>')
