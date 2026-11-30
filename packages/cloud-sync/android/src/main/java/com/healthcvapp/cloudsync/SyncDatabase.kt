/** 应用私有 SQLite 唯一写入者；领取与进度更新均在数据库事务内完成。 */
package com.healthcvapp.cloudsync

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import org.json.JSONObject
import java.util.UUID

internal class SyncDatabase(context: Context, name: String = "rppg-cloud-sync.db") : SQLiteOpenHelper(context, name, null, 1), ProgressStore {
  private val processOwner = UUID.randomUUID().toString()
  override fun onCreate(db: SQLiteDatabase) {
    db.execSQL("CREATE TABLE progress (id INTEGER PRIMARY KEY AUTOINCREMENT, base TEXT NOT NULL, channel TEXT NOT NULL, user_id INTEGER NOT NULL, session_id TEXT NOT NULL, payload TEXT NOT NULL, claim TEXT, UNIQUE(base, channel, user_id, session_id))")
  }
  override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) = error("未知同步数据库版本")

  /** 同一应用进程唯一实例初始化；进程消失的 creating 必须变成未知，不能重建。 */
  @Synchronized fun recover() = transaction {
    execSQL("UPDATE progress SET claim=NULL")
    for (record in all()) if (record.phase == "creating") change(record.id) {
      it.put("phase", "create_unknown").put("errorCode", "CREATE_OUTCOME_UNKNOWN")
    }
  }
  @Synchronized fun register(data: JSONObject): Long = transaction {
    val values = ContentValues().apply {
      put("base", data.getString("serviceBaseUrl")); put("channel", data.getString("channel"))
      put("user_id", data.getLong("userId")); put("session_id", data.getString("sessionId")); put("payload", data.toString())
    }
    val inserted = insertWithOnConflict("progress", null, values, SQLiteDatabase.CONFLICT_IGNORE)
    if (inserted != -1L) inserted else rawQuery("SELECT id FROM progress WHERE base=? AND channel=? AND user_id=? AND session_id=?", arrayOf(data.getString("serviceBaseUrl"), data.getString("channel"), data.getLong("userId").toString(), data.getString("sessionId"))).use { check(it.moveToFirst()); it.getLong(0) }
  }
  @Synchronized fun all(): List<SyncRecord> = readableDatabase.rawQuery("SELECT id,payload FROM progress ORDER BY id", null).use { cursor ->
    buildList { while (cursor.moveToNext()) add(SyncRecord(cursor.getLong(0), JSONObject(cursor.getString(1)))) }
  }
  @Synchronized override fun get(id: Long): SyncRecord = readableDatabase.rawQuery("SELECT payload FROM progress WHERE id=?", arrayOf(id.toString())).use { check(it.moveToFirst()); SyncRecord(id, JSONObject(it.getString(0))) }
  @Synchronized override fun change(id: Long, update: (JSONObject) -> Unit): SyncRecord = transaction {
    val record = get(id)
    update(record.data)
    update("progress", ContentValues().apply { put("payload", record.data.toString()) }, "id=?", arrayOf(id.toString()))
    record
  }
  @Synchronized fun claim(id: Long): Boolean = transaction {
    update("progress", ContentValues().apply { put("claim", processOwner) }, "id=? AND claim IS NULL", arrayOf(id.toString())) == 1
  }
  @Synchronized fun release(id: Long) {
    writableDatabase.update("progress", ContentValues().apply { putNull("claim") }, "id=? AND claim=?", arrayOf(id.toString(), processOwner))
  }
  @Synchronized fun pauseAll(code: String) = transaction {
    for (record in all()) if (record.phase !in setOf("terminal", "create_unknown", "error")) change(record.id) {
      // 先保留创建未知，再表达撤权，不能把 creating 改成可重建 ready。
      it.put("phase", if (record.phase == "creating") "create_unknown" else "paused").put("errorCode", code)
    }
  }
  private fun <T> transaction(block: SQLiteDatabase.() -> T): T {
    val db = writableDatabase
    db.beginTransaction()
    try { val result = db.block(); db.setTransactionSuccessful(); return result } finally { db.endTransaction() }
  }
}
