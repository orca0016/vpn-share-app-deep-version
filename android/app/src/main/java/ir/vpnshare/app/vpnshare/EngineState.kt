package ir.vpnshare.app.vpnshare

import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.atomic.AtomicLong

/**
 * Process wide engine state shared by the foreground service and the Capacitor
 * plugin. Counters are atomic because every relay thread updates them.
 */
object EngineState {

    @Volatile var running: Boolean = false
    @Volatile var killSwitchTripped: Boolean = false
    @Volatile var lastError: String? = null
    @Volatile var mode: String = "shareVpn"
    @Volatile var profileName: String = "VpnShare"
    @Volatile var authUsername: String = ""
    @Volatile var startedAt: Long = 0L
    @Volatile var authRequired: Boolean = false
    @Volatile var httpPort: Int = 8080
    @Volatile var socksPort: Int = 1080
    @Volatile var pacPort: Int = 8081
    @Volatile var upstreamProtocol: String = ""
    @Volatile var upstreamHost: String = ""
    @Volatile var upstreamPort: Int = 0
    @Volatile var upstreamUsername: String = ""

    val activeConnections = AtomicLong(0)
    val totalConnections = AtomicLong(0)
    val requests = AtomicLong(0)
    val bytesUp = AtomicLong(0)
    val bytesDown = AtomicLong(0)

    private val pendingLogs = ArrayList<String>()

    /** Queues a log line that is delivered to the WebView on the next `status()` call. */
    fun log(level: String, message: String) {
        synchronized(pendingLogs) {
            if (pendingLogs.size > 180) return
            val item = JSONObject()
            item.put("level", level)
            item.put("message", message)
            pendingLogs.add(item.toString())
        }
    }

    private fun drainLogs(): JSONArray {
        val array = JSONArray()
        synchronized(pendingLogs) {
            for (entry in pendingLogs) {
                try {
                    array.put(JSONObject(entry))
                } catch (e: Exception) {
                    // ignore malformed entry
                }
            }
            pendingLogs.clear()
        }
        return array
    }

    fun applyConfig(config: EngineConfig) {
        mode = config.mode
        profileName = config.profileName.ifEmpty { "VpnShare" }
        authUsername = if (config.authEnabled) config.authUsername else ""
        httpPort = config.httpPort
        socksPort = config.socksPort
        pacPort = config.pacPort
        authRequired = config.authEnabled
        upstreamProtocol = if (config.hasUpstream) config.upstreamProtocol.ifEmpty { "http" } else ""
        upstreamHost = config.upstreamHost
        upstreamPort = config.upstreamPort
        upstreamUsername = config.upstreamUsername
    }

    fun resetForStart() {
        killSwitchTripped = false
        lastError = null
        startedAt = 0L
        activeConnections.set(0)
        totalConnections.set(0)
        requests.set(0)
        bytesUp.set(0)
        bytesDown.set(0)
    }

    fun resetCounters() {
        running = false
        startedAt = 0L
        activeConnections.set(0)
    }

    /** Serialises everything the UI needs. Consumes pending native log lines. */
    fun statusJson(binder: NetworkBinder): JSONObject {
        val json = JSONObject()
        json.put("running", running)
        json.put("platform", "android")
        json.put("mode", mode)
        json.put("vpnActive", binder.isVpnActive())
        json.put("hotspotIp", binder.pickHotspotIp())
        json.put("localIps", JSONArray(binder.localIpv4Addresses()))
        json.put("httpPort", httpPort)
        json.put("socksPort", socksPort)
        json.put("pacPort", pacPort)
        json.put("activeConnections", activeConnections.get())
        json.put("totalConnections", totalConnections.get())
        json.put("requests", requests.get())
        json.put("bytesUp", bytesUp.get())
        json.put("bytesDown", bytesDown.get())
        json.put("startedAt", startedAt)
        json.put("authRequired", authRequired)
        json.put("killSwitchTripped", killSwitchTripped)
        json.put("lastError", lastError ?: JSONObject.NULL)
        json.put("nativeLogs", drainLogs())

        if (upstreamHost.isNotEmpty() && upstreamPort > 0) {
            val upstream = JSONObject()
            upstream.put("protocol", upstreamProtocol.ifEmpty { "http" })
            upstream.put("host", upstreamHost)
            upstream.put("port", upstreamPort)
            upstream.put("username", upstreamUsername)
            upstream.put("password", "")
            json.put("upstream", upstream)
        } else {
            json.put("upstream", JSONObject.NULL)
        }
        return json
    }
}
