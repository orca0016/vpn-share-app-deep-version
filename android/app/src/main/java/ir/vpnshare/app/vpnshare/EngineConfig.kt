package ir.vpnshare.app.vpnshare

import org.json.JSONObject

/** Immutable snapshot of everything the native engine needs to run. */
data class EngineConfig(
    val mode: String = "shareVpn",
    val profileName: String = "VpnShare",
    val httpPort: Int = 8080,
    val socksPort: Int = 1080,
    val pacPort: Int = 8081,
    val listenIp: String = "",
    val timeoutSec: Int = 30,
    val maxConnections: Int = 256,
    val lanOnly: Boolean = true,
    val authEnabled: Boolean = false,
    val authUsername: String = "",
    val authPassword: String = "",
    val upstreamProtocol: String = "",
    val upstreamHost: String = "",
    val upstreamPort: Int = 0,
    val upstreamUsername: String = "",
    val upstreamPassword: String = ""
) {
    val isManualMode: Boolean get() = mode == "manual"
    val hasUpstream: Boolean get() = upstreamHost.isNotEmpty() && upstreamPort > 0

    /** Handshake timeout clamped to a sane range. */
    val timeoutMs: Int
        get() {
            val seconds = if (timeoutSec < 5) 5 else if (timeoutSec > 300) 300 else timeoutSec
            return seconds * 1000
        }

    fun toJson(): JSONObject {
        val json = JSONObject()
        json.put("mode", mode)
        json.put("profileName", profileName)
        json.put("httpPort", httpPort)
        json.put("socksPort", socksPort)
        json.put("pacPort", pacPort)
        json.put("listenIp", listenIp)
        json.put("timeoutSec", timeoutSec)
        json.put("maxConnections", maxConnections)
        json.put("lanOnly", lanOnly)
        json.put("authEnabled", authEnabled)
        json.put("authUsername", authUsername)
        json.put("authPassword", authPassword)
        json.put("upstreamProtocol", upstreamProtocol)
        json.put("upstreamHost", upstreamHost)
        json.put("upstreamPort", upstreamPort)
        json.put("upstreamUsername", upstreamUsername)
        json.put("upstreamPassword", upstreamPassword)
        return json
    }

    companion object {
        fun fromJson(json: JSONObject?): EngineConfig {
            if (json == null) return EngineConfig()
            return EngineConfig(
                mode = json.optString("mode", "shareVpn"),
                profileName = json.optString("profileName", "VpnShare"),
                httpPort = json.optInt("httpPort", 8080),
                socksPort = json.optInt("socksPort", 1080),
                pacPort = json.optInt("pacPort", 8081),
                listenIp = json.optString("listenIp", ""),
                timeoutSec = json.optInt("timeoutSec", 30),
                maxConnections = json.optInt("maxConnections", 256),
                lanOnly = json.optBoolean("lanOnly", true),
                authEnabled = json.optBoolean("authEnabled", false),
                authUsername = json.optString("authUsername", ""),
                authPassword = json.optString("authPassword", ""),
                upstreamProtocol = json.optString("upstreamProtocol", ""),
                upstreamHost = json.optString("upstreamHost", ""),
                upstreamPort = json.optInt("upstreamPort", 0),
                upstreamUsername = json.optString("upstreamUsername", ""),
                upstreamPassword = json.optString("upstreamPassword", "")
            )
        }
    }
}
