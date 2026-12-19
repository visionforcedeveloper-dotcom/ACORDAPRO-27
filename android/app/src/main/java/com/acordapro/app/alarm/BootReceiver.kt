package com.acordapro.app.alarm

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log

class BootReceiver : BroadcastReceiver() {

    companion object {
        const val TAG = "BootReceiver"
    }

    override fun onReceive(context: Context, intent: Intent) {
        val action = intent.action
        if (action != Intent.ACTION_BOOT_COMPLETED &&
            action != "android.intent.action.QUICKBOOT_POWERON" &&
            action != "com.htc.intent.action.QUICKBOOT_POWERON"
        ) return

        Log.d(TAG, "Boot completed — rescheduling alarms")

        val alarms = AlarmRepository.loadAll(context)
        var rescheduled = 0
        alarms.forEach { alarm ->
            if (alarm.enabled) {
                AlarmScheduler.schedule(context, alarm)
                rescheduled++
            }
        }
        Log.d(TAG, "Rescheduled $rescheduled / ${alarms.size} alarms after boot")
    }
}
