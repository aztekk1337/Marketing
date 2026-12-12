import streamlit as st

st.set_page_config(page_title="Aztekk Digital | Business Demo", page_icon="🔴", layout="centered")

DEMOS = {
    "Barber": ("Sample Barber Studio", "A clean cut. An easy booking.",
               {"Classic cut": "$30", "Cut + beard": "$45", "Beard trim": "$20"},
               "Book", "Demo booking only. No appointment was made."),
    "Food Truck": ("Sample Food Truck", "Good food. Straight from the truck.",
                   {"Street taco trio": "$11", "Loaded fries": "$9", "Agua fresca": "$4"},
                   "Order", "Demo order only. No order was sent and no payment was taken."),
    "Home Services": ("Sample Home Services", "Get the job done without the back-and-forth.",
                      {"Basic service call": "From $75", "Maintenance visit": "From $95", "Custom project": "Quote"},
                      "Request a quote", "Demo request only. Nothing was sent."),
    "Retail": ("Sample Local Shop", "Find something good, right around the corner.",
               {"Signature item": "$24", "Gift bundle": "$38", "Seasonal special": "$18"},
               "Reserve an item", "Demo reservation only. Nothing was held or charged."),
}

st.caption("AZTEKK DIGITAL  /  LAS CRUCES, NM")
st.title("Your business, one tap away.")
st.write("Try a mobile storefront for the kind of business you run.")
industry = st.selectbox("Choose a business type", list(DEMOS))
default_name, headline, items, action, result = DEMOS[industry]

with st.expander("Customize the demo"):
    name = st.text_input("Business name", placeholder=default_name, max_chars=60)

with st.container(border=True):
    st.text(name.strip() or default_name)
    st.header(headline)
    st.caption("INTERACTIVE DEMO • SAMPLE PRICES")
    for item, price in items.items():
        st.write(f"**{item}** · {price}")
    selected = st.selectbox("Choose an item" if industry == "Food Truck" else "Choose an option",
                            list(items), key=f"demo-choice-{industry}")
    if st.button(action, type="primary", width="stretch", key=f"demo-action-{industry}"):
        st.success(f"{selected} selected. {result}")

st.caption("Preview only. No customer details, payments, bookings, or messages are collected.")
