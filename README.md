# Aztekk Digital

A reusable Streamlit demo for local businesses, including barbers, food trucks,
home services, and retail. Switch industries or enter a sample business name
without changing the code. Prices and calls to action are demonstrations only.
No database, API key, live booking, or payment integration. Independent of Atlas.

## Run locally
Python 3.12 recommended.
```sh
python -m pip install -r requirements.txt
python -m streamlit run app.py
```

## Test
```sh
python -m unittest discover -s tests -v
```

## Deploy on Streamlit Community Cloud
Unzip the package and push its contents (including the hidden `.streamlit`
directory) to a **separate** GitHub repository. In Streamlit, select that repo,
its default branch, and `app.py` as the entry point. Review the app's visibility
before sharing it. No secrets are needed.

The original private Site is separate and does not need to be modified.
