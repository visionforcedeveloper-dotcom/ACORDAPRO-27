package com.acordapro.app

import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.view.WindowManager

import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate

import expo.modules.ReactActivityDelegateWrapper
import com.acordapro.app.alarm.AlarmActivity

/**
 * MainActivity — principal Activity React Native.
 *
 * Quando aberta via AlarmActivity (fromAlarm=true):
 * - aplica setShowWhenLocked para aparecer sobre lock screen
 * - O alarmId já está persistido no SharedPreferences pelo AlarmActivity
 * - O AppNavigator (React Native) lê o SharedPreferences via AlarmNativeModule
 *   quando estiver pronto e navega para RingingScreen automaticamente
 *
 * Esta abordagem é muito mais confiável que DeviceEventEmitter porque não
 * depende de timing de inicialização do React Native.
 */
class MainActivity : ReactActivity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        setTheme(R.style.AppTheme)
        super.onCreate(null)
        applyAlarmWindowFlagsIfNeeded(intent)
    }

    override fun onNewIntent(intent: Intent?) {
        super.onNewIntent(intent)
        setIntent(intent)
        applyAlarmWindowFlagsIfNeeded(intent)
    }

    private fun applyAlarmWindowFlagsIfNeeded(intent: Intent?) {
        val fromAlarm = intent?.getBooleanExtra("fromAlarm", false) ?: false
        // Also apply if there's a pending alarm in SharedPreferences
        val hasPending = AlarmActivity.getPendingAlarm(this) != null
        if (fromAlarm || hasPending) {
            applyAlarmWindowFlags()
        }
    }

    private fun applyAlarmWindowFlags() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true)
            setTurnScreenOn(true)
        }
        window.addFlags(
            WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
                    WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON or
                    WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
        )
    }

    override fun getMainComponentName(): String = "main"

    override fun createReactActivityDelegate(): ReactActivityDelegate {
        return ReactActivityDelegateWrapper(
            this,
            BuildConfig.IS_NEW_ARCHITECTURE_ENABLED,
            object : DefaultReactActivityDelegate(this, mainComponentName, fabricEnabled) {}
        )
    }

    override fun invokeDefaultOnBackPressed() {
        if (Build.VERSION.SDK_INT <= Build.VERSION_CODES.R) {
            if (!moveTaskToBack(false)) super.invokeDefaultOnBackPressed()
            return
        }
        super.invokeDefaultOnBackPressed()
    }
}
