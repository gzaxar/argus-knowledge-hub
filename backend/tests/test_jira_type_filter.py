import unittest
from app.services.jira_type_filter import selected_object_type_ids

TYPES = [{"id": 1, "name": "Camera"}, {"id": 2, "name": "Chiller"},
         {"id": 3, "name": "Hardware", "abstractObjectType": True}]

class JiraTypeFilterTests(unittest.TestCase):
    def test_empty_filter_keeps_legacy_import(self):
        self.assertIsNone(selected_object_type_ids(TYPES, None))
        self.assertIsNone(selected_object_type_ids(TYPES, []))
    def test_one_type_is_an_exact_allowlist(self):
        self.assertEqual(selected_object_type_ids(TYPES, [" camera "]), {"1"})
    def test_explicit_types_and_ids_are_deduplicated(self):
        self.assertEqual(selected_object_type_ids(TYPES, ["Camera", "#1", "Chiller"]), {"1", "2"})
    def test_unknown_type_never_falls_back_to_full_import(self):
        with self.assertRaises(ValueError): selected_object_type_ids(TYPES, ["Camer"])
    def test_names_are_not_substring_matches(self):
        with self.assertRaises(ValueError): selected_object_type_ids(TYPES, ["Cam"])
    def test_ambiguous_names_require_id(self):
        types = TYPES + [{"id": 9, "name": "Camera"}]
        with self.assertRaises(ValueError): selected_object_type_ids(types, ["Camera"])
        self.assertEqual(selected_object_type_ids(types, ["#9"]), {"9"})
    def test_abstract_parent_does_not_expand_to_all_children(self):
        with self.assertRaises(ValueError): selected_object_type_ids(TYPES, ["Hardware"])
    def test_malformed_filter_fails_closed(self):
        for value in ["", "Camera", [""], [None], ["Camera"] * 101]:
            with self.subTest(value=value), self.assertRaises(ValueError): selected_object_type_ids(TYPES, value)


class JiraTypeFilterModelTests(unittest.TestCase):
    def test_request_and_saved_configuration_retain_selection(self):
        from app.schemas.import_job import JiraImportRequest
        from app.schemas.import_config import JiraImportConfigParams
        for model in [JiraImportRequest, JiraImportConfigParams]:
            args = dict(source="jira", base_url="https://jira.invalid", pat="test", jira_schema_id="44")
            self.assertEqual(model(**args, object_type_names=["Camera"]).object_type_names, ["Camera"])
            self.assertEqual(model(**args).object_type_names, [])

    def test_invalid_request_filter_is_not_coerced_to_all_types(self):
        from app.schemas.import_job import JiraImportRequest
        from pydantic import ValidationError
        with self.assertRaises(ValidationError):
            JiraImportRequest(source="jira", base_url="https://jira.invalid", pat="test", jira_schema_id="44", object_type_names="Camera")

if __name__ == "__main__": unittest.main()
