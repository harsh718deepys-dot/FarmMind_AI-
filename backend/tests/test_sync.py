import os
import tempfile
import unittest
from fastapi.testclient import TestClient

from backend.app.main import app


class TestSyncEndpoints(unittest.TestCase):
    def test_sync_push_and_state_roundtrip(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            db_path = os.path.join(tmpdir, "test_sync.db")
            os.environ["DATABASE_URL"] = f"sqlite:///{db_path}"

            from backend.app.core import database
            database.engine.dispose()
            database.engine = database._build_engine(os.environ["DATABASE_URL"])
            database.SessionLocal.configure(bind=database.engine)
            database.Base.metadata.create_all(bind=database.engine)

            try:
                with TestClient(app) as client:
                    payload = {
                        "userId": "user-nashik-1",
                        "operations": [
                            {
                                "id": "op-1",
                                "type": "UPDATE_LOCATION",
                                "targetId": "user-nashik-1",
                                "summary": "Update location: Chinchavad, Malegaon, Nashik, Maharashtra",
                                "payload": {
                                    "state": "Maharashtra",
                                    "district": "Nashik",
                                    "taluka": "Malegaon",
                                    "village": "Chinchavad",
                                },
                            }
                        ],
                    }
                    push_res = client.post("/api/v1/sync/push", json=payload)
                    self.assertEqual(push_res.status_code, 200)
                    push_data = push_res.json()
                    self.assertTrue(push_data["confirmed"])
                    self.assertEqual(push_data["syncedIds"], ["op-1"])

                    state_res = client.get("/api/v1/sync/state/user-nashik-1")
                    self.assertEqual(state_res.status_code, 200)
                    state_data = state_res.json()
                    self.assertEqual(state_data["location"]["village"], "Chinchavad")
                    self.assertEqual(state_data["location"]["taluka"], "Malegaon")
                    self.assertEqual(state_data["location"]["district"], "Nashik")
                    self.assertEqual(len(state_data["operations"]), 1)
            finally:
                database.engine.dispose()
                os.environ.pop("DATABASE_URL", None)


if __name__ == "__main__":
    unittest.main()
