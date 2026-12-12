# Aztekk Digital

An independent local-business technology agency site and interactive sales demo, separate from Atlas.

## Features

- Founding-client packages from $149, scoped service pricing and optional maintenance from $19/month
- Eight customizable business storefront concepts (barber, food truck, home services, retail, car detailing, creative studio, beauty & wellness, and other business)
- Transparent rules-based business assessment with downloadable recommendations
- Itemized project estimator with optional features and monthly support
- Responsive red-and-black design with compact mobile header and demo deep links

All sample customer workflows are simulations. No booking, order, payment, or inquiry is transmitted. Estimates are non-binding, and the assessment is rules-based rather than connected to an AI service. The project inquiry download is local only. Configure a public contact URL via AZTEKK_CONTACT_URL to enable direct contact; otherwise visitors are asked to reply to the DM that brought them here. Streamlit’s owner-only management UI may still appear when signed in; check the customer view in a private window.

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

