package com.example.sih_01.database

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import org.json.JSONArray
import org.json.JSONObject

/**
 * Native SQLite persistence for offline-first scans and queued farmer mutations on Android.
 */
class FarmMindLocalDb(context: Context) : SQLiteOpenHelper(context, "farmmind_mobile.db", null, 1) {

    override fun onCreate(db: SQLiteDatabase) {
        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS offline_queue (
                id TEXT PRIMARY KEY,
                op_type TEXT NOT NULL,
                payload_json TEXT NOT NULL,
                synced INTEGER NOT NULL DEFAULT 0,
                created_at INTEGER NOT NULL
            )
            """.trimIndent()
        )
    }

    override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) {
        db.execSQL("DROP TABLE IF EXISTS offline_queue")
        onCreate(db)
    }

    fun enqueueOperation(id: String, opType: String, payloadJson: String) {
        val values = ContentValues().apply {
            put("id", id)
            put("op_type", opType)
            put("payload_json", payloadJson)
            put("synced", 0)
            put("created_at", System.currentTimeMillis())
        }
        writableDatabase.insertWithOnConflict("offline_queue", null, values, SQLiteDatabase.CONFLICT_REPLACE)
    }

    fun getPendingCount(): Int {
        readableDatabase.rawQuery("SELECT COUNT(*) FROM offline_queue WHERE synced = 0", null).use { cursor ->
            return if (cursor.moveToFirst()) cursor.getInt(0) else 0
        }
    }

    fun getPendingJson(): String {
        val arr = JSONArray()
        readableDatabase.rawQuery(
            "SELECT id, op_type, payload_json, created_at FROM offline_queue WHERE synced = 0 ORDER BY created_at ASC",
            null
        ).use { c ->
            while (c.moveToNext()) {
                arr.put(
                    JSONObject()
                        .put("id", c.getString(0))
                        .put("type", c.getString(1))
                        .put("payload", c.getString(2))
                        .put("createdAt", c.getLong(3))
                )
            }
        }
        return arr.toString()
    }
}
