# Aztekk Digital

An independent local-business technology agency site and interactive sales demo, separate from Atlas.

## Features

- Bilingual English/Spanish landing page and nine interactive storefront examples
- Starting packages displayed up front; detailed estimates and planning tools are optional
- Real quote requests through the already configured Web3Forms form
- Clear separation between sample storefront actions and genuine project requests

Demo bookings, orders, and payments are simulations. Project quote requests are
real, and the form only attaches an example or estimate when the visitor opts in.
The sample business name is never inserted into a real quote. Estimates are
non-binding; the rules-based assessment is not an AI service.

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

Select the separate Marketing repository, branch `main`, and `app.py` as the entry point. Review app visibility before sharing. No secrets or database are required.

The original private Site and the detailing preview are separate and do not need to be modified.

