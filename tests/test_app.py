from pathlib import Path
import unittest
from streamlit.testing.v1 import AppTest

APP = Path(__file__).resolve().parents[1] / "app.py"

class DemoTest(unittest.TestCase):
    def setUp(self):
        self.app = AppTest.from_file(str(APP)).run()
        self.assertFalse(self.app.exception)

    def test_barber_books_demo_only(self):
        self.assertEqual(self.app.get("button_group")[0].value, "Barber")
        self.assertEqual(self.app.button[0].label, "Book")
        self.app.selectbox[0].select("Cut + beard").run()
        self.app.button[0].click().run()
        self.assertFalse(self.app.exception)
        self.assertIn("Cut + beard", self.app.success[0].value)
        self.assertIn("No appointment was made", self.app.success[0].value)

    def test_food_truck_order_and_switch(self):
        self.app.get("button_group")[0].set_value("Food Truck").run()
        self.assertFalse(self.app.exception)
        self.assertFalse(self.app.success)
        self.assertEqual(self.app.button[0].label, "Order")
        self.app.selectbox[0].select("Loaded fries").run()
        self.app.button[0].click().run()
        self.assertIn("Loaded fries", self.app.success[0].value)
        self.assertIn("No order was sent", self.app.success[0].value)
        self.app.get("button_group")[0].set_value("Retail").run()
        self.assertEqual(self.app.button[0].label, "Reserve an item")
        self.assertFalse(self.app.success)

    def test_custom_name_is_plain_text(self):
        marker = "<b>Example</b>"
        self.app.text_input[0].set_value(marker).run()
        self.assertTrue(any("&lt;b&gt;Example&lt;/b&gt;" in str(node.proto) for node in self.app.get("html")))
        self.assertFalse(self.app.exception)
