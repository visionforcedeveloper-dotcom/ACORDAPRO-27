package com.acordapro.app.alarm

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.TextView
import com.acordapro.app.MainActivity
import com.acordapro.app.R
import java.util.Calendar

/**
 * AlarmActivity — tela de alarme nativa do AcordaPro.
 *
 * Fluxo ao clicar "Iniciar Missão" / "Desligar":
 * 1. Persiste o alarmId no SharedPreferences (PREFS_NAME / KEY_PENDING_ALARM)
 * 2. Lança a MainActivity
 * 3. A MainActivity / AppNavigator lê o SharedPreferences ao montar/resumir
 * 4. AppNavigator navega para RingingScreen com o alarmId correto
 * 5. Após navegar, React Native limpa o valor do SharedPreferences
 *
 * Usar SharedPreferences é muito mais confiável do que DeviceEventEmitter
 * porque não depende de timing de inicialização do React Native.
 * O ForegroundService continua tocando durante toda a transição.
 */
class AlarmActivity : Activity() {

    companion object {
        const val EXTRA_ALARM_ID = "alarm_id"
        const val PREFS_NAME = "AcordaProAlarm"
        const val KEY_PENDING_ALARM = "pendingAlarmId"

        /** Grava o alarmId pendente. Lido pelo AppNavigator ao montar. */
        fun setPendingAlarm(context: Context, alarmId: String) {
            context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .edit().putString(KEY_PENDING_ALARM, alarmId).apply()
        }

        /** Lê e remove o alarmId pendente (consome o evento). */
        fun consumePendingAlarm(context: Context): String? {
            val prefs: SharedPreferences =
                context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            val id = prefs.getString(KEY_PENDING_ALARM, null)
            if (id != null) prefs.edit().remove(KEY_PENDING_ALARM).apply()
            return id
        }

        /** Apenas lê sem remover (para checar sem consumir). */
        fun getPendingAlarm(context: Context): String? =
            context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .getString(KEY_PENDING_ALARM, null)
    }

    private var alarmId: String? = null
    private val clockHandler = Handler(Looper.getMainLooper())
    private lateinit var timeTv: TextView

    private val clockRunnable = object : Runnable {
        override fun run() {
            updateClock()
            clockHandler.postDelayed(this, 1000)
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        alarmId = intent.getStringExtra(EXTRA_ALARM_ID) ?: run {
            finish()
            return
        }

        applyWindowFlags()
        setContentView(R.layout.activity_alarm)

        val alarm = alarmId?.let { AlarmRepository.findById(this, it) }

        timeTv = findViewById(R.id.tv_alarm_time)
        updateClock()

        val labelTv = findViewById<TextView>(R.id.tv_alarm_label)
        labelTv.text = alarm?.label?.ifBlank { "AcordaPro" } ?: "AcordaPro"

        // Botão principal: "Iniciar Missão" ou "Desligar"
        val hasMission = alarm?.mission != null && alarm.mission != "none"
        val dismissBtn = findViewById<Button>(R.id.btn_dismiss)
        dismissBtn.text = if (hasMission) "Iniciar Missão" else "Desligar"
        dismissBtn.setOnClickListener { openReactNative() }

        // Soneca
        val snoozeBtn = findViewById<Button>(R.id.btn_snooze)
        if (alarm?.snoozeEnabled == true) {
            snoozeBtn.text = "Soneca (${alarm.snoozeMinutes} min)"
            snoozeBtn.setOnClickListener { snooze() }
        } else {
            snoozeBtn.visibility = View.GONE
        }
    }

    override fun onResume() {
        super.onResume()
        clockHandler.post(clockRunnable)
    }

    override fun onPause() {
        super.onPause()
        clockHandler.removeCallbacks(clockRunnable)
    }

    private fun applyWindowFlags() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true)
            setTurnScreenOn(true)
        }
        window.addFlags(
            WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
                    WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON or
                    WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON or
                    WindowManager.LayoutParams.FLAG_DISMISS_KEYGUARD
        )
    }

    private fun updateClock() {
        val cal = Calendar.getInstance()
        timeTv.text = String.format(
            "%02d:%02d",
            cal.get(Calendar.HOUR_OF_DAY),
            cal.get(Calendar.MINUTE)
        )
    }

    private fun openReactNative() {
        val id = alarmId ?: return

        // ─── PASSO CRÍTICO ────────────────────────────────────────────────
        // Persiste o alarmId ANTES de abrir a MainActivity.
        // O AppNavigator vai ler isso quando o React Native estiver pronto —
        // sem depender de nenhum timing de DeviceEventEmitter.
        setPendingAlarm(this, id)
        // ─────────────────────────────────────────────────────────────────

        val mainIntent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or
                    Intent.FLAG_ACTIVITY_REORDER_TO_FRONT or
                    Intent.FLAG_ACTIVITY_SINGLE_TOP
            putExtra("alarmId", id)
            putExtra("fromAlarm", true)
            putExtra("action", "ringing")
        }
        startActivity(mainIntent)

        finish()
        overridePendingTransition(android.R.anim.fade_in, android.R.anim.fade_out)
    }

    private fun snooze() {
        val snoozeIntent = Intent(this, AlarmForegroundService::class.java).apply {
            action = AlarmForegroundService.ACTION_SNOOZE
            putExtra(AlarmForegroundService.EXTRA_ALARM_ID, alarmId)
        }
        startService(snoozeIntent)
        finish()
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() { /* bloqueia voltar */ }

    override fun onUserLeaveHint() { /* impede minimizar */ }
}
