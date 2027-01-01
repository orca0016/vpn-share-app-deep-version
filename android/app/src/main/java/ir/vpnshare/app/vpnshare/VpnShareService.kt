package ir.vpnshare.app.vpnshare

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.IBinder
import android.util.Log
import androidx.core.app.NotificationCompat
import ir.vpnshare.app.MainActivity
import org.json.JSONObject

/**
 * Foreground service that owns the local proxy servers.
 *
 * Responsibilities:
 *  - keep the process alive with an ongoing notification (with a Stop action),
 *  - start/stop ProxyServer + PacServer,
 *  - watchdog that trips the kill switch when the VPN disappears.
 */
class VpnShareService : Service() {

    companion object {
        const val ACTION_START = "ir.vpnshare.app.action.START_PROXY"
        const val ACTION_STOP = "ir.vpnshare.app.action.STOP_PROXY"
        const val EXTRA_CONFIG = "config"
        private const val CHANNEL_ID = "vpnshare_engine"
        private const val NOTIFICATION_ID = 4301

        /** `ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE` (API 34+). */
        private const val FOREGROUND_TYPE_SPECIAL_USE = 0x40000000

        @Volatile
        var instance: VpnShareService? = null
    }

    private lateinit var networkBinder: NetworkBinder
    private var proxyServer: ProxyServer? = null
    private var pacServer: PacServer? = null
    private var config: EngineConfig? = null

    @Volatile
    private var watchdogRunning = false
    private var watchdog: Thread? = null

    override fun onCreate() {
        super.onCreate()
        instance = this
        networkBinder = NetworkBinder(applicationContext)
        createNotificationChannel()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP -> {
                stopServers()
                EngineState.running = false
                EngineState.log("info", "سرور پروکسی به درخواست کاربر متوقف شد.")
                detachForeground()
                stopSelf()
                return START_NOT_STICKY
            }
            else -> {
                // The service must enter the foreground state immediately.
                pushForeground("در حال راه‌اندازی…", "آماده‌سازی سرورهای پروکسی")

                val parsed = parseConfig(intent?.getStringExtra(EXTRA_CONFIG))
                if (parsed == null) {
                    fail("پیکربندی سرور دریافت نشد.")
                    return START_NOT_STICKY
                }
                startServers(parsed)
            }
        }
        return START_STICKY
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onDestroy() {
        stopWatchdog()
        stopServers()
        instance = null
        super.onDestroy()
    }

    override fun onTaskRemoved(rootIntent: Intent?) {
        // Keep the proxy alive when the task is swiped away; the notification is
        // the user's way of stopping it.
        super.onTaskRemoved(rootIntent)
    }

    /* ------------------------------------------------------------------ */
    /* Server lifecycle                                                   */
    /* ------------------------------------------------------------------ */

    private fun parseConfig(raw: String?): EngineConfig? {
        if (raw.isNullOrEmpty()) return null
        return try {
            EngineConfig.fromJson(JSONObject(raw))
        } catch (e: Exception) {
            null
        }
    }

    private fun startServers(cfg: EngineConfig) {
        stopServers()
        config = cfg
        EngineState.applyConfig(cfg)
        EngineState.resetForStart()

        val modeLabel = if (cfg.isManualMode) "پروکسی بالادستی" else "اشتراک VPN"
        EngineState.log("info", "راه‌اندازی موتور پروکسی در حالت $modeLabel…")

        if (cfg.mode == "shareVpn" && !networkBinder.isVpnActive()) {
            fail("هیچ VPN فعالی پیدا نشد؛ ابتدا VPN را روشن کنید. اگر Split Tunneling فعال است این اپ را از آن خارج کنید.")
            return
        }
        if (cfg.isManualMode && !cfg.hasUpstream) {
            fail("آدرس و پورت پروکسی بالادستی تنظیم نشده است.")
            return
        }

        val host = if (cfg.listenIp.isNotBlank()) cfg.listenIp.trim() else networkBinder.pickHotspotIp()

        try {
            val listener = object : ProxyServer.Listener {
                override fun onLog(level: String, message: String) {
                    EngineState.log(level, message)
                    Log.i("VpnShare", "[$level] $message")
                }
            }
            val server = ProxyServer(cfg, networkBinder, listener)
            server.start()
            proxyServer = server

            val pac = PacServer(cfg, host) { level, message -> listener.onLog(level, message) }
            pac.start()
            pacServer = pac

            EngineState.running = true
            EngineState.startedAt = System.currentTimeMillis()
            EngineState.log(
                "success",
                "سرور فعال شد — HTTP ${cfg.httpPort} · SOCKS5 ${cfg.socksPort} · PAC ${cfg.pacPort} روی $host"
            )
            if (cfg.isManualMode) {
                EngineState.log(
                    "info",
                    "ترافیک خروجی از پروکسی ${cfg.upstreamProtocol.uppercase()} ${cfg.upstreamHost}:${cfg.upstreamPort} عبور می‌کند."
                )
            } else {
                EngineState.log("info", "سوکت‌های خروجی به شبکه VPN بایند شدند (Network.socketFactory).")
            }
            if (cfg.authEnabled) {
                EngineState.log("warn", "احراز هویت فعال است: فایل PAC نمی‌تواند یوزر/پس را حمل کند؛ پروکسی را دستی تنظیم کنید.")
            }

            pushForeground(
                "سرور فعال است",
                "$host · HTTP ${cfg.httpPort} · SOCKS5 ${cfg.socksPort}"
            )
            startWatchdog()
        } catch (e: Exception) {
            fail("راه‌اندازی سرور ناموفق بود: ${e.message ?: e.javaClass.simpleName}")
        }
    }

    private fun stopServers() {
        stopWatchdog()
        try {
            proxyServer?.stop()
        } catch (e: Exception) {
            Log.w("VpnShare", "proxy stop failed", e)
        }
        proxyServer = null
        try {
            pacServer?.stop()
        } catch (e: Exception) {
            Log.w("VpnShare", "pac stop failed", e)
        }
        pacServer = null
        EngineState.resetCounters()
    }

    private fun fail(message: String) {
        stopServers()
        EngineState.running = false
        EngineState.lastError = message
        EngineState.log("error", message)
        Log.e("VpnShare", message)
        detachForeground()
        stopSelf()
    }

    /* ------------------------------------------------------------------ */
    /* Kill switch                                                        */
    /* ------------------------------------------------------------------ */

    private fun startWatchdog() {
        stopWatchdog()
        watchdogRunning = true
        watchdog = Thread({
            while (watchdogRunning) {
                try {
                    Thread.sleep(2000)
                } catch (e: InterruptedException) {
                    break
                }
                val cfg = config ?: break
                if (cfg.mode == "shareVpn" && EngineState.running && !networkBinder.isVpnActive()) {
                    triggerKillSwitch()
                    break
                }
            }
        }, "vpnshare-watchdog")
        watchdog?.start()
    }

    private fun stopWatchdog() {
        watchdogRunning = false
        watchdog?.interrupt()
        watchdog = null
    }

    /** VPN vanished while sharing it: close everything so nothing leaks. */
    private fun triggerKillSwitch() {
        val message = "Kill Switch: اتصال VPN قطع شد؛ سرورهای پروکسی بسته شدند تا ترافیک نشت نکند."
        stopServers()
        EngineState.running = false
        EngineState.killSwitchTripped = true
        EngineState.lastError = message
        EngineState.log("error", message)
        detachForeground()
        stopSelf()
    }

    /* ------------------------------------------------------------------ */
    /* Notification                                                       */
    /* ------------------------------------------------------------------ */

    private fun createNotificationChannel() {
        val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (manager.getNotificationChannel(CHANNEL_ID) != null) return
        val channel = NotificationChannel(CHANNEL_ID, "VpnShare Proxy", NotificationManager.IMPORTANCE_LOW)
        channel.description = "وضعیت سرور پروکسی محلی"
        channel.setShowBadge(false)
        manager.createNotificationChannel(channel)
    }

    private fun buildNotification(title: String, content: String): Notification {
        val stopIntent = Intent(applicationContext, VpnShareService::class.java).setAction(ACTION_STOP)
        val stopPending = PendingIntent.getService(
            applicationContext,
            1,
            stopIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val openIntent = Intent(applicationContext, MainActivity::class.java)
            .setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
        val openPending = PendingIntent.getActivity(
            applicationContext,
            2,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        return NotificationCompat.Builder(applicationContext, CHANNEL_ID)
            .setContentTitle("VpnShare — $title")
            .setContentText(content)
            .setSmallIcon(android.R.drawable.ic_dialog_info)
            .setContentIntent(openPending)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setShowWhen(false)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .addAction(0, "توقف", stopPending)
            .build()
    }

    private fun pushForeground(title: String, content: String) {
        val notification = buildNotification(title, content)
        try {
            if (Build.VERSION.SDK_INT >= 34) {
                startForeground(NOTIFICATION_ID, notification, FOREGROUND_TYPE_SPECIAL_USE)
            } else {
                startForeground(NOTIFICATION_ID, notification)
            }
        } catch (e: Exception) {
            Log.e("VpnShare", "startForeground failed", e)
        }
    }

    private fun detachForeground() {
        try {
            stopForeground(STOP_FOREGROUND_REMOVE)
        } catch (e: Exception) {
            Log.w("VpnShare", "stopForeground failed", e)
        }
    }
}
