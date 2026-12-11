import os
import unittest
from backend.app.core.config import get_allowed_origins


class TestCorsConfig(unittest.TestCase):
    def test_default_origins_exclude_wildcard(self):
        os.environ.pop("ALLOWED_ORIGINS", None)
        origins = get_allowed_origins()
        self.assertIn("http://localhost:5173", origins)
        self.assertNotIn("*", origins)

    def test_env_origins_ignore_wildcard(self):
        os.environ["ALLOWED_ORIGINS"] = "https://farmmind.example, *, http://localhost:5173"
        origins = get_allowed_origins()
        self.assertEqual(origins, ["https://farmmind.example", "http://localhost:5173"])
        self.assertNotIn("*", origins)


if __name__ == "__main__":
    unittest.main()
