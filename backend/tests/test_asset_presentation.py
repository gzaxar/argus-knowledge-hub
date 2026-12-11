import unittest
from app.services.asset_presentation import DISPLAY_NAME, preserve_display_name


class DisplayNameTests(unittest.TestCase):
    def test_jira_refresh_retains_local_title_and_refreshes_source_attributes(self):
        existing = {DISPLAY_NAME: "M1 camera", "ip": "10.0.0.1"}
        incoming = {"ip": "10.0.0.2", "hostname": "cam-m1"}
        self.assertEqual(preserve_display_name(incoming, existing),
                         {**incoming, DISPLAY_NAME: "M1 camera"})
        self.assertEqual(existing["ip"], "10.0.0.1")
        self.assertNotIn(DISPLAY_NAME, incoming)

    def test_source_cannot_supply_or_override_local_title(self):
        self.assertEqual(preserve_display_name({DISPLAY_NAME: "source"}, None), {})
        self.assertEqual(preserve_display_name({DISPLAY_NAME: "source"}, {DISPLAY_NAME: "local"}),
                         {DISPLAY_NAME: "local"})

    def test_cleared_title_is_not_recreated_by_source(self):
        self.assertEqual(preserve_display_name({DISPLAY_NAME: "source"}, {DISPLAY_NAME: ""}), {})

    def test_invalid_values_do_not_become_titles(self):
        for value in [42, {}, [], "x" * 161, "bad\nname", "bad\x7fname"]:
            with self.subTest(value=value):
                self.assertEqual(preserve_display_name({}, {DISPLAY_NAME: value}), {})

    def test_original_name_and_identifiers_are_not_rewritten(self):
        incoming = {"name": "10.0.0.2", "key": "JIRA-12", "mac": "aa:bb"}
        self.assertEqual(preserve_display_name(incoming, {DISPLAY_NAME: "Camera"}),
                         {**incoming, DISPLAY_NAME: "Camera"})


if __name__ == "__main__":
    unittest.main()
