package com.acordapro.app.alarm

import android.content.Context
import android.content.SharedPreferences
import org.json.JSONArray
import org.json.JSONObject

object AlarmRepository {

    private const val PREFS_NAME = "acordapro_alarms"
    private const val KEY_ALARMS = "alarms_json"

    private fun prefs(context: Context): SharedPreferences =
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    fun saveAll(context: Context, alarms: List<AlarmData>) {
        val arr = JSONArray()
        alarms.forEach { arr.put(it.toJson()) }
        prefs(context).edit().putString(KEY_ALARMS, arr.toString()).apply()
    }

    fun loadAll(context: Context): List<AlarmData> {
        val raw = prefs(context).getString(KEY_ALARMS, null) ?: return emptyList()
        return try {
            val arr = JSONArray(raw)
            (0 until arr.length()).map { AlarmData.fromJson(arr.getJSONObject(it)) }
        } catch (e: Exception) {
            emptyList()
        }
    }

    fun save(context: Context, alarm: AlarmData) {
        val list = loadAll(context).toMutableList()
        val idx = list.indexOfFirst { it.id == alarm.id }
        if (idx >= 0) list[idx] = alarm else list.add(alarm)
        saveAll(context, list)
    }

    fun delete(context: Context, alarmId: String) {
        val list = loadAll(context).filter { it.id != alarmId }
        saveAll(context, list)
    }

    fun findById(context: Context, alarmId: String): AlarmData? =
        loadAll(context).find { it.id == alarmId }
}
