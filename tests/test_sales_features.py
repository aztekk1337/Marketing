"""Regression tests for the Aztekk Digital sales experience."""
import unittest
from pathlib import Path
from streamlit.testing.v1 import AppTest

APP = Path(__file__).resolve().parents[1] / "app.py"

class SalesExperienceTests(unittest.TestCase):
    def setUp(self):
        self.app = AppTest.from_file(str(APP), default_timeout=15).run()
        self.assertFalse(self.app.exception)

    def test_industry_demos(self):
        for industry in ("Barber", "Food Truck", "Home Services", "Retail",
                         "Car Detailing", "Creative Studio", "Beauty & Wellness",
                         "Other Business"):
            with self.subTest(industry=industry):
                self.app.selectbox(key="industry").set_value(industry).run()
                self.app.button(key=f"demo-action-{industry}").click().run()
                self.assertFalse(self.app.exception)
                self.assertIn("Demo", self.app.success[0].value)

    def test_assessment(self):
        self.app.multiselect(key="assessment-challenges").set_value([
            "Scheduling or messages take too much time",
            "I want more repeat customers and referrals",
        ]).run()
        self.assertFalse(self.app.exception)
        self.assertTrue(any("Booking & scheduling" in m.value for m in self.app.markdown))
        self.assertTrue(any("Loyalty & referrals" in m.value for m in self.app.markdown))

    def test_estimate(self):
        self.app.selectbox(key="estimate-package").set_value("Business growth").run()
        self.app.multiselect(key="estimate-addons").set_value(
            ["Digital loyalty system", "Analytics dashboard"]
        ).run()
        self.app.selectbox(key="estimate-support").set_value("Basic maintenance").run()
        self.assertFalse(self.app.exception)
        self.assertEqual([m.value for m in self.app.metric], ["$647 – $1,850", "$29 – $79"])

if __name__ == "__main__":
    unittest.main()
