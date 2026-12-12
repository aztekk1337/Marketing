# Aztekk Digital

An independent local-business technology agency site and interactive sales demo, separate from Atlas.

## Features

- Service catalog and illustrative starting prices
- Eight customizable business storefront concepts (barber, food truck, home services, retail, car detailing, creative studio, beauty & wellness, and other business)
- Transparent rules-based business assessment with downloadable recommendations
- Itemized project estimator with optional features and monthly support
- Responsive red-and-black design

All sample customer workflows are simulations. No booking, order, payment, or inquiry is transmitted. Estimates are non-binding, and the assessment is rules-based rather than connected to an AI service. Before accepting live leads, configure a real contact destination.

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

The original private Site is separate and does not need to be modified.
