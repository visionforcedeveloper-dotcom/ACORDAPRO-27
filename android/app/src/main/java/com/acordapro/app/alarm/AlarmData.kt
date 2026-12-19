package com.acordapro.app.alarm

import org.json.JSONArray
import org.json.JSONObject

data class AlarmData(
    val id: String,
    val hour: Int,
    val minute: Int,
    val label: String,
    val enabled: Boolean,
    val repeatDays: List<Int>,
    val sound: String,
    val vibrate: Boolean,
    val snoozeEnabled: Boolean,
    val snoozeMinutes: Int,
    val mission: String = "none",
    val wallpaper: String? = null,
    val volume: Float = 1.0f          // 0.0–1.0, padrão máximo
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("id", id)
        put("hour", hour)
        put("minute", minute)
        put("label", label)
        put("enabled", enabled)
        put("repeatDays", JSONArray(repeatDays))
        put("sound", sound)
        put("vibrate", vibrate)
        put("snoozeEnabled", snoozeEnabled)
        put("snoozeMinutes", snoozeMinutes)
        put("mission", mission)
        put("volume", volume.toDouble())
        wallpaper?.let { put("wallpaper", it) }
    }

    companion object {
        fun fromJson(json: JSONObject): AlarmData {
            val daysArray = json.optJSONArray("repeatDays")
            val days = mutableListOf<Int>()
            daysArray?.let { arr ->
                for (i in 0 until arr.length()) days.add(arr.getInt(i))
            }
            return AlarmData(
                id = json.getString("id"),
                hour = json.getInt("hour"),
                minute = json.getInt("minute"),
                label = json.optString("label", "Alarme"),
                enabled = json.optBoolean("enabled", true),
                repeatDays = days,
                sound = json.optString("sound", "default"),
                vibrate = json.optBoolean("vibrate", true),
                snoozeEnabled = json.optBoolean("snoozeEnabled", false),
                snoozeMinutes = json.optInt("snoozeMinutes", 5),
                mission = json.optString("mission", "none"),
                volume = json.optDouble("volume", 1.0).toFloat(),
                wallpaper = json.optString("wallpaper", null).takeIf { it?.isNotBlank() == true }
            )
        }
    }
}
