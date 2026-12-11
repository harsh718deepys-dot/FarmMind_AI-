import os
import tempfile
import unittest
from sqlalchemy import select, text
from sqlalchemy.exc import IntegrityError

from backend.app.core.database import Base, _build_engine
from backend.app.core.db_models import CropModel, FarmModel, SyncOperationModel, UserModel
from sqlalchemy.orm import sessionmaker


class TestDatabaseACIDProperties(unittest.TestCase):
    def setUp(self):
        self.tmpdir = tempfile.TemporaryDirectory()
        self.db_path = os.path.join(self.tmpdir.name, "acid_test.db")
        self.db_url = f"sqlite:///{self.db_path}"
        self.engine = _build_engine(self.db_url)
        Base.metadata.create_all(bind=self.engine)
        self.Session = sessionmaker(bind=self.engine, autoflush=False, autocommit=False)

    def tearDown(self):
        self.engine.dispose()
        self.tmpdir.cleanup()

    def test_pragmas_wal_foreign_keys_full_sync(self):
        """Verify WAL journaling, FULL synchronous durability, and foreign_keys enforcement."""
        with self.engine.connect() as conn:
            fk = conn.execute(text("PRAGMA foreign_keys")).scalar()
            jm = conn.execute(text("PRAGMA journal_mode")).scalar()
            sync_mode = conn.execute(text("PRAGMA synchronous")).scalar()
            self.assertEqual(fk, 1)
            self.assertEqual(str(jm).lower(), "wal")
            self.assertEqual(sync_mode, 2)  # 2 = FULL

    def test_atomicity_rollback_on_mid_transaction_failure(self):
        """Atomicity: if op 2 fails inside a transaction, op 1 must also roll back completely."""
        session = self.Session()
        try:
            with self.assertRaises(IntegrityError):
                session.add(
                    UserModel(
                        id="u-atomic",
                        username="atomic_user",
                        full_name="Atomic User",
                        password_hash="h",
                    )
                )
                # Invalid soil_ph=25.0 violates CHECK constraint (0..14)
                session.add(
                    FarmModel(
                        id="f-atomic",
                        owner_id="u-atomic",
                        name="Bad Farm",
                        soil_ph=25.0,
                    )
                )
                session.commit()
        finally:
            session.rollback()
            session.close()

        # Verify zero partial state persisted
        verify_session = self.Session()
        try:
            self.assertIsNone(verify_session.get(UserModel, "u-atomic"))
            self.assertIsNone(verify_session.get(FarmModel, "f-atomic"))
        finally:
            verify_session.close()

    def test_consistency_foreign_key_and_unique_constraints(self):
        """Consistency: orphan FK and duplicate unique username must both raise IntegrityError."""
        s = self.Session()
        try:
            # Orphan crop without existing farm must fail
            s.add(
                CropModel(
                    id="c-orphan",
                    farm_id="nonexistent-farm",
                    owner_id="nonexistent-user",
                    name="Cotton",
                )
            )
            with self.assertRaises(IntegrityError):
                s.commit()
            s.rollback()

            # Duplicate username must fail
            s.add(UserModel(id="u1", username="dup_user", full_name="A", password_hash="h"))
            s.commit()
            s.add(UserModel(id="u2", username="dup_user", full_name="B", password_hash="h"))
            with self.assertRaises(IntegrityError):
                s.commit()
            s.rollback()
        finally:
            s.close()

    def test_isolation_uncommitted_writes_hidden_until_commit(self):
        """Isolation: uncommitted changes in tx1 are not visible to tx2 until commit."""
        tx1 = self.Session()
        tx2 = self.Session()
        try:
            tx1.add(UserModel(id="u-iso", username="iso_user", full_name="Iso", password_hash="h"))
            tx1.flush()

            # Before commit: tx2 must NOT see dirty uncommitted row
            visible_before = tx2.scalar(select(UserModel).where(UserModel.username == "iso_user"))
            self.assertIsNone(visible_before)

            tx1.commit()
            tx2.expire_all()
            visible_after = tx2.scalar(select(UserModel).where(UserModel.username == "iso_user"))
            self.assertIsNotNone(visible_after)
            self.assertEqual(visible_after.id, "u-iso")
        finally:
            tx1.close()
            tx2.close()

    def test_durability_across_engine_dispose_and_reopen(self):
        """Durability: committed records survive closing pool and opening fresh engine."""
        s1 = self.Session()
        try:
            s1.add(
                SyncOperationModel(
                    op_id="op-durable-1",
                    user_id="user-durable",
                    op_type="UPDATE_LOCATION",
                    target_id="user-durable",
                    summary="Durable check",
                    payload_json='{"village":"Chinchavad"}',
                )
            )
            s1.commit()
        finally:
            s1.close()

        # Simulate process restart / fresh database connection
        self.engine.dispose()
        fresh_engine = _build_engine(self.db_url)
        FreshSession = sessionmaker(bind=fresh_engine)
        s2 = FreshSession()
        try:
            row = s2.scalar(select(SyncOperationModel).where(SyncOperationModel.op_id == "op-durable-1"))
            self.assertIsNotNone(row)
            self.assertIn("Chinchavad", row.payload_json)
        finally:
            s2.close()
            fresh_engine.dispose()


if __name__ == "__main__":
    unittest.main()
