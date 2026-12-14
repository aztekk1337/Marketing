from base64 import b64encode
from html import escape
from urllib.parse import urlencode

import streamlit as st

st.set_page_config(page_title="Aztekk Digital | Local business technology", page_icon="🔺", layout="wide", initial_sidebar_state="collapsed")
st.set_option("client.toolbarMode", "minimal")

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
</style>
<div class="ad-brand">
  <div class="ad-wordmark"><span class="ad-logo" aria-hidden="true">▲</span> AZTEKK DIGITAL</div>
  <span class="ad-tag">LAS CRUCES, NM &nbsp; / &nbsp; DIGITAL SOLUTIONS</span>
</div>
""")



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
        if st.button(d["action"], type="primary", width="stretch", key=f"demo-action-{industry}"):
            st.success(f"{selected} selected. {d['result']}")
        st.caption("Preview only. This demo doesn’t collect customer details or payments.")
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
    <div class="launch-banner"><strong>FOUNDING CLIENT OFFER</strong><span>Introductory websites from $149 · No obligation to explore.</span></div>
    <section class="sales-hero">
      <div class="sales-copy">
        <div class="ad-kicker">INDEPENDENT TECHNOLOGY PARTNER / LAS CRUCES</div>
        <h1>Grow local.<br><span>Go digital.</span></h1>
        <p>Websites, smarter workflows and custom software built around your business — not the other way around.</p>
        <div class="sales-actions"><a href="#start-here">Explore services ↓</a><a class="secondary" href="#contact">Request a free concept</a></div>
        <div class="sales-pill-row"><span>Custom-built</span><span>Mobile-first</span><span>Locally focused</span></div>
      </div>
      <div class="sales-visual" aria-hidden="true">
        <div class="system-head"><span>AZTEKK / SOLUTIONS</span><span>01 — 04</span></div>
        <div class="system-orbit"><div class="system-core">▲<small>AZTEKK</small></div>
          <span class="system-node top-left">WEB</span><span class="system-node top-right">AI</span>
          <span class="system-node bottom-left">BOOKINGS</span><span class="system-node bottom-right">DATA</span>
        </div>
        <div class="system-head"><span>INDEPENDENT BUSINESS</span><span>CONNECTED</span></div>
      </div>
    </section>
    <div class="sales-strip"><span>BARBERS</span><span>RESTAURANTS</span><span>DETAILERS</span><span>CREATIVES</span><span>LOCAL SHOPS</span><span>ANY SMALL BUSINESS</span></div>
    """)
    
    st.html('<div id="start-here" style="scroll-margin-top:1rem"></div>')
    overview, demo_tab, assessment_tab, estimate_tab = st.tabs(
        ["Our services", "Interactive demos", "Free assessment", "Project estimates"],
        default="Interactive demos" if st.query_params.get("demo", "") in DEMOS else "Our services"
    )
    
    with overview:
        st.html("""
        <section class="sales-section"><div class="ad-kicker">FOUNDING CLIENT PACKAGES</div><h2>Start small. Build what matters.</h2><p>Affordable introductory rates for local businesses. No mandatory monthly plan.</p></section>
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
        <div class="sales-callout"><strong>Not sure what you need?</strong><p>Try the free assessment or explore a simulated customer experience in the tabs above. No commitment required.</p></div>
        """)
    
    with demo_tab:
        st.html('<section class="sales-section"><div class="ad-kicker">CONCEPT PORTFOLIO</div><h2>See it in action.</h2><p>Choose an industry and customize the preview. These are example projects, not past customer work.</p></section>')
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
                st.download_button("Download estimate", estimate_summary, file_name="aztekk-project-estimate.txt", mime="text/plain", type="primary", width="stretch")

    st.html('<section class="sales-section" id="contact"><div class="ad-kicker">GET IN TOUCH</div><h2>Contact Aztekk Digital.</h2><p>Tell me what you want to improve. Let’s talk about a free concept and an affordable solution for your business.</p></section>')
    st.html("""
    <div class="contact-grid" aria-label="Contact Aztekk Digital">
      <a class="contact-card" href="mailto:ssmmy101@gmail.com?subject=Aztekk%20Digital%20-%20Project%20Inquiry">
        <span class="contact-label">EMAIL</span><strong>ssmmy101@gmail.com</strong><span class="contact-action">Send an email ↗</span>
      </a>
      <a class="contact-card" href="tel:+15752949522">
        <span class="contact-label">PHONE</span><strong>(575) 294-9522</strong><span class="contact-action">Call me ↗</span>
      </a>
      <a class="contact-card" href="https://www.instagram.com/sammyvxi/" target="_blank" rel="noopener noreferrer">
        <span class="contact-label">INSTAGRAM</span><strong>@sammyvxi</strong><span class="contact-action">Open profile ↗</span>
      </a>
      <div class="contact-card">
        <span class="contact-label">FACEBOOK</span><strong>Sammy Valenzuela</strong><span class="contact-action">Find me by name</span>
      </div>
    </div>
    """)
    with st.expander("Prepare a project inquiry"):
        inquiry = st.text_area("What would you like to improve?", placeholder="Example: I want customers to see my services and book online.", max_chars=500, key="inquiry")
        st.download_button("Save inquiry to share", "AZTEKK DIGITAL — PROJECT INQUIRY\n" + (inquiry.strip() or "I'd like a free concept and quote for my business."), file_name="aztekk-inquiry.txt", mime="text/plain", width="stretch")
        st.caption("This saves a text file only. You can attach it to an email or send it in a direct message.")
    st.html('<footer class="ad-foot"><span>AZTEKK DIGITAL · LAS CRUCES, NEW MEXICO</span><span>INDEPENDENT SOFTWARE & TECHNOLOGY</span></footer>')


render_sales()
