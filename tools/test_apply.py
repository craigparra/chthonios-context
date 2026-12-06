"""Run: .venv/bin/python -I -m unittest discover -s tools -p 'test_apply.py'"""
import unittest

from apply import list_path


class ListPathTest(unittest.TestCase):
    def test_statement(self):
        self.assertEqual(list_path("context.chthonios.org/v1", "Statement"), "statements")

    def test_vocabulary_kind_is_group_prefixed_plural(self):
        self.assertEqual(list_path("owl.chthonios.org/v1", "ObjectProperty"), "owl-object-properties")

    def test_iac_kind_is_the_kind_name(self):
        # iac kinds (Route, ResourceIndexPolicy) have no group-prefixed plural: iac-routes is a 400
        self.assertEqual(list_path("iac.chthonios.org/v1", "Route"), "Route")


if __name__ == "__main__":
    unittest.main()
