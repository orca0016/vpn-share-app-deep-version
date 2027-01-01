package ir.vpnshare.app.vpnshare

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.graphics.BitmapFactory
import android.net.Uri
import android.os.PowerManager
import android.provider.MediaStore
import android.provider.Settings
import android.util.Log
import androidx.activity.result.ActivityResult
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import java.io.File

/**
 * Capacitor bridge for the native proxy engine.
 *
 * Methods: start / stop / status / getConnectionInfo / scanQr / shareProfile
 * plus battery optimisation helpers. All networking lives in Kotlin — the
 * WebView only renders UI and forwards user intent.
 */
@CapacitorPlugin(name = "VpnSharePlugin")
class VpnSharePlugin : Plugin() {

    private var pendingCaptureFile: File? = null

    private fun networkBinder(): NetworkBinder = NetworkBinder(context.applicationContext)

    /* ------------------------------------------------------------------ */
    /* Engine control                                                     */
    /* ------------------------------------------------------------------ */

    @PluginMethod
    fun start(call: PluginCall) {
        val appContext = context.applicationContext
        val config = EngineConfig(
            mode = call.getString("mode") ?: "shareVpn",
            profileName = call.getString("profileName") ?: "VpnShare",
            httpPort = call.getInt("httpPort") ?: 8080,
            socksPort = call.getInt("socksPort") ?: 1080,
            pacPort = call.getInt("pacPort") ?: 8081,
            listenIp = call.getString("listenIp") ?: "",
            timeoutSec = call.getInt("timeoutSec") ?: 30,
            maxConnections = call.getInt("maxConnections") ?: 256,
            lanOnly = call.getBoolean("lanOnly") ?: true,
            authEnabled = call.getBoolean("authEnabled") ?: false,
            authUsername = call.getString("authUsername") ?: "",
            authPassword = call.getString("authPassword") ?: "",
            upstreamProtocol = call.getString("upstreamProtocol") ?: "",
            upstreamHost = call.getString("upstreamHost") ?: "",
            upstreamPort = call.getInt("upstreamPort") ?: 0,
            upstreamUsername = call.getString("upstreamUsername") ?: "",
            upstreamPassword = call.getString("upstreamPassword") ?: ""
        )

        EngineState.lastError = null
        EngineState.killSwitchTripped = false

        try {
            val intent = Intent(appContext, VpnShareService::class.java)
                .setAction(VpnShareService.ACTION_START)
                .putExtra(VpnShareService.EXTRA_CONFIG, config.toJson().toString())
            ContextCompat.startForegroundService(appContext, intent)
        } catch (e: Exception) {
            call.reject("راه‌اندازی سرویس ناموفق بود: ${e.message ?: "unknown"}")
            return
        }

        // The service binds the sockets asynchronously; wait for a result.
        Thread({
            var waited = 0
            while (waited < 6000 && !EngineState.running && EngineState.lastError == null) {
                try {
                    Thread.sleep(100)
                } catch (e: InterruptedException) {
                    break
                }
                waited += 100
            }
            call.resolve(currentStatus())
        }, "vpnshare-start-wait").start()
    }

    @PluginMethod
    fun stop(call: PluginCall) {
        val appContext = context.applicationContext
        val service = VpnShareService.instance
        if (service == null) {
            EngineState.running = false
            EngineState.resetCounters()
            call.resolve(currentStatus())
            return
        }
        try {
            val intent = Intent(appContext, VpnShareService::class.java).setAction(VpnShareService.ACTION_STOP)
            appContext.startService(intent)
        } catch (e: Exception) {
            Log.w("VpnShare", "stop intent failed", e)
            EngineState.running = false
            EngineState.resetCounters()
        }
        Thread({
            var waited = 0
            while (waited < 2500 && EngineState.running) {
                try {
                    Thread.sleep(100)
                } catch (e: InterruptedException) {
                    break
                }
                waited += 100
            }
            call.resolve(currentStatus())
        }, "vpnshare-stop-wait").start()
    }

    @PluginMethod
    fun status(call: PluginCall) {
        call.resolve(currentStatus())
    }

    @PluginMethod
    fun getConnectionInfo(call: PluginCall) {
        val binder = networkBinder()
        val host = binder.pickHotspotIp()
        val info = JSObject()
        info.put("v", 1)
        info.put("name", EngineState.profileName)
        info.put("host", host)
        info.put("httpPort", EngineState.httpPort)
        info.put("socksPort", EngineState.socksPort)
        info.put("pacUrl", "http://$host:${EngineState.pacPort}/proxy.pac")
        info.put("mode", EngineState.mode)
        call.resolve(info)
    }

    /* ------------------------------------------------------------------ */
    /* QR scanning                                                        */
    /* ------------------------------------------------------------------ */

    @PluginMethod
    fun scanQr(call: PluginCall) {
        val currentActivity = activity
        if (currentActivity == null) {
            call.reject("فعالیت برنامه در دسترس نیست")
            return
        }

        val file = File(currentActivity.cacheDir, "qr-scan-${System.currentTimeMillis()}.jpg")
        pendingCaptureFile = file

        // Plugin calls arrive on a background thread; launching an activity must
        // happen on the UI thread.
        currentActivity.runOnUiThread {
            try {
                val uri = FileProvider.getUriForFile(currentActivity, currentActivity.packageName + ".fileprovider", file)
                val intent = Intent(MediaStore.ACTION_IMAGE_CAPTURE)
                intent.putExtra(MediaStore.EXTRA_OUTPUT, uri)
                intent.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION or Intent.FLAG_GRANT_READ_URI_PERMISSION)
                startActivityForResult(call, intent, "onScanResult")
            } catch (e: Exception) {
                pendingCaptureFile = null
                call.reject("باز کردن دوربین ناموفق بود: ${e.message ?: "unknown"}")
            }
        }
    }

    @ActivityCallback
    private fun onScanResult(call: PluginCall?, result: ActivityResult) {
        if (call == null) return
        val file = pendingCaptureFile
        pendingCaptureFile = null

        if (result.resultCode != Activity.RESULT_OK) {
            cleanup(file)
            call.reject("اسکن QR لغو شد")
            return
        }
        if (file == null || !file.exists()) {
            cleanup(file)
            call.reject("تصویری از دوربین دریافت نشد")
            return
        }

        try {
            val bitmap = BitmapFactory.decodeFile(file.absolutePath)
            if (bitmap == null) {
                call.reject("خواندن تصویر ناموفق بود")
                return
            }
            val text = QrManager.decode(bitmap)
            if (text == null) {
                call.reject("هیچ QR معتبری در تصویر پیدا نشد؛ تصویر واضح‌تری بگیرید یا محتوا را دستی بچسبانید.")
                return
            }
            val response = JSObject()
            response.put("raw", text)
            call.resolve(response)
        } catch (e: Exception) {
            call.reject("پردازش تصویر ناموفق بود: ${e.message ?: "unknown"}")
        } finally {
            cleanup(file)
        }
    }

    private fun cleanup(file: File?) {
        if (file == null) return
        try {
            if (file.exists()) file.delete()
        } catch (e: Exception) {
            // best effort
        }
    }

    /* ------------------------------------------------------------------ */
    /* Sharing                                                            */
    /* ------------------------------------------------------------------ */

    @PluginMethod
    fun shareProfile(call: PluginCall) {
        try {
            ShareManager.shareProfile(
                context.applicationContext,
                call.getString("text"),
                call.getString("imageDataUrl"),
                call.getString("fileName") ?: "vpnshare-profile",
                call.getString("mimeType") ?: "image/png"
            )
            call.resolve()
        } catch (e: Exception) {
            call.reject("اشتراک‌گذاری ناموفق بود: ${e.message ?: "unknown"}")
        }
    }

    /* ------------------------------------------------------------------ */
    /* Battery optimisation                                               */
    /* ------------------------------------------------------------------ */

    @PluginMethod
    fun requestBatteryExemption(call: PluginCall) {
        val appContext = context.applicationContext
        val currentActivity = activity

        val response = JSObject()
        response.put("granted", isBatteryExempt(appContext))

        if (currentActivity != null) {
            currentActivity.runOnUiThread {
                try {
                    val intent = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS)
                        .setData(Uri.parse("package:" + appContext.packageName))
                    currentActivity.startActivity(intent)
                } catch (e: Exception) {
                    try {
                        currentActivity.startActivity(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))
                    } catch (ignored: Exception) {
                        Log.w("VpnShare", "battery settings intent failed", ignored)
                    }
                }
            }
        }
        call.resolve(response)
    }

    @PluginMethod
    fun isIgnoringBatteryOptimizations(call: PluginCall) {
        val response = JSObject()
        response.put("granted", isBatteryExempt(context.applicationContext))
        call.resolve(response)
    }

    private fun isBatteryExempt(appContext: Context): Boolean {
        return try {
            val powerManager = appContext.getSystemService(Context.POWER_SERVICE) as PowerManager
            powerManager.isIgnoringBatteryOptimizations(appContext.packageName)
        } catch (e: Exception) {
            false
        }
    }

    /* ------------------------------------------------------------------ */
    /* Helpers                                                            */
    /* ------------------------------------------------------------------ */

    private fun currentStatus(): JSObject {
        return try {
            JSObject.fromJSONObject(EngineState.statusJson(networkBinder()))
        } catch (e: Exception) {
            Log.w("VpnShare", "status serialisation failed", e)
            JSObject()
        }
    }
}
