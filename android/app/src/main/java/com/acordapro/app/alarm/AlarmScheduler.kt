package com.acordapro.app.alarm

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import android.util.Log
import java.util.Calendar

object AlarmScheduler {

    private const val TAG = "AlarmScheduler"

    fun schedule(context: Context, alarm: AlarmData) {
        val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        cancel(context, alarm.id)

        if (!alarm.enabled) return

        if (alarm.repeatDays.isEmpty()) {
            val triggerAt = nextTriggerMillis(alarm.hour, alarm.minute, -1)
            scheduleExact(context, alarmManager, alarm, triggerAt, alarm.id.hashCode())
        } else {
            alarm.repeatDays.forEach { day ->
                val triggerAt = nextTriggerMillis(alarm.hour, alarm.minute, day)
                val requestCode = "${alarm.id}_day$day".hashCode()
                scheduleExact(context, alarmManager, alarm, triggerAt, requestCode)
            }
        }
        Log.d(TAG, "Scheduled alarm ${alarm.id} at ${alarm.hour}:${alarm.minute}")
    }

    fun scheduleAt(context: Context, alarm: AlarmData, triggerAtMillis: Long) {
        val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        scheduleExact(context, alarmManager, alarm, triggerAtMillis, "${alarm.id}_snooze".hashCode())
    }

    fun cancel(context: Context, alarmId: String) {
        val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        // Cancel one-shot
        buildPendingIntent(context, alarmId, alarmId.hashCode())?.let {
            alarmManager.cancel(it)
        }
        // Cancel snooze
        buildPendingIntent(context, alarmId, "${alarmId}_snooze".hashCode())?.let {
            alarmManager.cancel(it)
        }
        // Cancel repeat days 0-6
        for (day in 0..6) {
            buildPendingIntent(context, alarmId, "${alarmId}_day$day".hashCode())?.let {
                alarmManager.cancel(it)
            }
        }
        Log.d(TAG, "Cancelled alarm $alarmId")
    }

    private fun scheduleExact(
        context: Context,
        alarmManager: AlarmManager,
        alarm: AlarmData,
        triggerAt: Long,
        requestCode: Int
    ) {
        val pi = buildPendingIntent(context, alarm.id, requestCode) ?: return
        try {
            // Usa setExactAndAllowWhileIdle para acordar o dispositivo sem
            // interferir com o app de relógio nativo do sistema.
            // setAlarmClock() registra no relógio nativo causando dois alarmes.
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                if (alarmManager.canScheduleExactAlarms()) {
                    alarmManager.setExactAndAllowWhileIdle(
                        AlarmManager.RTC_WAKEUP, triggerAt, pi
                    )
                } else {
                    // Fallback sem permissão de alarme exato
                    alarmManager.setAndAllowWhileIdle(
                        AlarmManager.RTC_WAKEUP, triggerAt, pi
                    )
                }
            } else {
                alarmManager.setExactAndAllowWhileIdle(
                    AlarmManager.RTC_WAKEUP, triggerAt, pi
                )
            }
        } catch (e: SecurityException) {
            Log.w(TAG, "setExactAndAllowWhileIdle permission denied: ${e.message}")
            alarmManager.set(AlarmManager.RTC_WAKEUP, triggerAt, pi)
        }
    }

    private fun buildPendingIntent(context: Context, alarmId: String, requestCode: Int): PendingIntent? {
        val intent = Intent(context, AlarmReceiver::class.java).apply {
            action = AlarmReceiver.ACTION_ALARM_TRIGGER
            putExtra(AlarmReceiver.EXTRA_ALARM_ID, alarmId)
        }
        return PendingIntent.getBroadcast(
            context,
            requestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
    }

    private fun nextTriggerMillis(hour: Int, minute: Int, dayOfWeek: Int): Long {
        val cal = Calendar.getInstance().apply {
            set(Calendar.HOUR_OF_DAY, hour)
            set(Calendar.MINUTE, minute)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }
        val nowMs = System.currentTimeMillis()
        if (dayOfWeek >= 0) {
            // dayOfWeek: 0=Sun...6=Sat → Calendar: 1=Sun...7=Sat
            val target = dayOfWeek + 1
            val current = cal.get(Calendar.DAY_OF_WEEK)
            var diff = target - current
            if (diff < 0) diff += 7
            // Usa < (estritamente menor) para não disparar imediatamente se for exatamente agora
            if (diff == 0 && cal.timeInMillis < nowMs + 60_000L) diff = 7
            cal.add(Calendar.DAY_OF_YEAR, diff)
        } else {
            // Alarme único: só agenda se for no futuro (pelo menos 30s à frente)
            if (cal.timeInMillis < nowMs + 30_000L) {
                cal.add(Calendar.DAY_OF_YEAR, 1)
            }
        }
        return cal.timeInMillis
    }
}
