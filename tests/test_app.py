from pathlib import Path
import unittest
from streamlit.testing.v1 import AppTest

APP = Path(__file__).resolve().parents[1] / "app.py"

class DemoTest(unittest.TestCase):
    def setUp(self):
        self.app = AppTest.from_file(str(APP))
        self.app.query_params["classic"] = "1"
        self.app.run()
        self.assertFalse(self.app.exception)

    def test_barber_books_demo_only(self):
        self.assertEqual(self.app.selectbox(key="industry").value, "Barber")
        self.assertEqual(self.app.button(key="demo-action-Barber").label, "Preview booking")
        self.app.selectbox(key="demo-choice-Barber").select("Cut + beard").run()
        self.app.button(key="demo-action-Barber").click().run()
        self.assertFalse(self.app.exception)
        self.assertIn("Cut + beard", self.app.success[0].value)
        self.assertIn("No appointment was made", self.app.info[0].value)

    def test_food_truck_order_and_switch(self):
        self.app.selectbox(key="industry").set_value("Food Truck").run()
        self.assertFalse(self.app.exception)
        self.assertFalse(self.app.success)
        self.assertEqual(self.app.button(key="demo-action-Food Truck").label, "Preview pickup")
        self.app.selectbox(key="demo-choice-Food Truck").select("Loaded fries").run()
        self.app.button(key="demo-action-Food Truck").click().run()
        self.assertIn("Loaded fries", self.app.success[0].value)
        self.assertIn("No order was sent", self.app.info[0].value)
        self.app.selectbox(key="industry").set_value("Retail").run()
        self.assertEqual(self.app.button(key="demo-action-Retail").label, "Preview reservation")
        self.assertFalse(self.app.success)

    def test_custom_name_is_plain_text(self):
        marker = "<b>Example</b>"
        self.app.text_input[0].set_value(marker).run()
        self.assertTrue(any("&lt;b&gt;Example&lt;/b&gt;" in str(node.proto) for node in self.app.get("html")))
        self.assertFalse(self.app.exception)
