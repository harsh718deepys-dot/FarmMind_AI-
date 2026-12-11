import json
import os
import tempfile
import unittest
from fastapi.testclient import TestClient

from backend.app.main import app


class TestFarmMindBackendFull(unittest.TestCase):
    def test_auth_farms_crops_chatbot_mandi_and_sync(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            db_path = os.path.join(tmpdir, "test_full.db")
            os.environ["DATABASE_URL"] = f"sqlite:///{db_path}"

            # Rebuild engine/SessionLocal for isolated test database
            from backend.app.core import database
            database.engine.dispose()
            database.engine = database._build_engine(os.environ["DATABASE_URL"])
            database.SessionLocal.configure(bind=database.engine)
            database.Base.metadata.create_all(bind=database.engine)

            with TestClient(app) as client:
                # 1. Health
                h = client.get("/health")
                self.assertEqual(h.status_code, 200)
                self.assertEqual(h.json()["status"], "ok")

                # 2. Register with Argon2id + JWT cookie + Nashik location
                reg = client.post("/api/v1/auth/register", json={
                    "fullName": "Harshdeep Shisode",
                    "username": "harsh_test",
                    "age": "22",
                    "mobile": "9767239977",
                    "password": "secret123",
                    "stateName": "Maharashtra",
                    "district": "Nashik",
                    "taluka": "Malegaon",
                    "village": "Chinchavad",
                })
                self.assertEqual(reg.status_code, 200)
                reg_data = reg.json()
                self.assertTrue(reg_data["ok"])
                self.assertTrue(reg_data["token"])
                self.assertEqual(reg_data["user"]["location"]["village"], "Chinchavad")
                token = reg_data["token"]

                # 3. Verify JWT cookie/Bearer me()
                me = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
                self.assertEqual(me.status_code, 200)
                self.assertEqual(me.json()["user"]["username"], "harsh_test")

                # 4. Create Farm & Crop
                farm_res = client.post(
                    "/api/v1/farms",
                    json={
                        "name": "Malegaon Plot",
                        "area": "4.0 Acres",
                        "soilType": "Black Cotton Soil",
                        "soilPH": 6.9,
                        "location": {"state": "Maharashtra", "district": "Nashik", "taluka": "Malegaon", "village": "Chinchavad"},
                    },
                    headers={"Authorization": f"Bearer {token}"},
                )
                self.assertEqual(farm_res.status_code, 200)
                farm_id = farm_res.json()["farm"]["id"]

                crop_res = client.post(
                    "/api/v1/crops",
                    json={"farmId": farm_id, "name": "Cotton", "variety": "BG-II", "sowingDate": "2026-09-01", "area": "2.5 Acres"},
                    headers={"Authorization": f"Bearer {token}"},
                )
                self.assertEqual(crop_res.status_code, 200)
                self.assertEqual(crop_res.json()["crop"]["name"], "Cotton")

                # 5. Trained RAG Chatbot
                chat_res = client.post("/api/v1/chatbot/ask", json={
                    "query": "How to manage rice blast and nitrogen?",
                    "crop": "Rice",
                    "location": "Chinchavad, Malegaon, Nashik",
                    "lang": "en",
                })
                self.assertEqual(chat_res.status_code, 200)
                self.assertIn("Tricyclazole", chat_res.json()["answer"])

                # 6. Mandi API
                mandi_res = client.get("/api/v1/mandi/prices?crop=Cotton&state=Maharashtra&district=Nashik&taluka=Malegaon")
                self.assertEqual(mandi_res.status_code, 200)
                self.assertGreater(mandi_res.json()["modal"], 0)

                # 7. Community posts
                post_res = client.post(
                    "/api/v1/community/posts",
                    json={"text": "Checked cotton leaves in Malegaon.", "crop": "Cotton"},
                    headers={"Authorization": f"Bearer {token}"},
                )
                self.assertEqual(post_res.status_code, 200)
                posts = client.get("/api/v1/community/posts").json()["posts"]
                self.assertTrue(any("Malegaon" in p["text"] for p in posts))

            database.engine.dispose()
            os.environ.pop("DATABASE_URL", None)


if __name__ == "__main__":
    unittest.main()
