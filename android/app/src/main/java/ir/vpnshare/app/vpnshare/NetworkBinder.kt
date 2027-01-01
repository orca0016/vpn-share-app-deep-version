package ir.vpnshare.app.vpnshare

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import java.net.Inet4Address
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.NetworkInterface
import java.net.Socket

/**
 * Selects the active network and builds outgoing sockets.
 *
 * When a VPN is up, `ConnectivityManager.getActiveNetwork()` reports the VPN
 * network (TRANSPORT_VPN) and `Network.socketFactory` produces sockets that are
 * bound to that network, so everything the proxy relays leaves the phone through
 * the tunnel instead of leaking via Wi-Fi/cellular.
 */
class NetworkBinder(context: Context) {

    private val appContext: Context = context.applicationContext

    private fun connectivityManager(): ConnectivityManager =
        appContext.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager

    fun activeNetwork(): Network? = try {
        connectivityManager().activeNetwork
    } catch (e: Exception) {
        null
    }

    fun capabilities(network: Network?): NetworkCapabilities? {
        if (network == null) return null
        return try {
            connectivityManager().getNetworkCapabilities(network)
        } catch (e: Exception) {
            null
        }
    }

    /** True when the currently active network is a VPN transport. */
    fun isVpnActive(): Boolean {
        val caps = capabilities(activeNetwork()) ?: return false
        return caps.hasTransport(NetworkCapabilities.TRANSPORT_VPN)
    }

    /**
     * Opens a TCP connection bound to the active network.
     * Throws on DNS/connect failures so callers can return an explicit error.
     */
    fun openSocket(host: String, port: Int, timeoutMs: Int): Socket {
        val network = activeNetwork()
        val socket: Socket = if (network != null) {
            network.socketFactory.createSocket() as Socket
        } else {
            Socket()
        }
        socket.tcpNoDelay = true
        socket.connect(InetSocketAddress(host, port), timeoutMs)
        return socket
    }

    /** DNS resolution through the active (VPN) network to avoid DNS leaks. */
    fun resolve(host: String): Array<InetAddress> {
        val network = activeNetwork()
        return if (network != null) network.getAllByName(host) else InetAddress.getAllByName(host)
    }

    /** All non-loopback IPv4 addresses of this device. */
    fun localIpv4Addresses(): List<String> {
        val result = ArrayList<String>()
        try {
            val interfaces = NetworkInterface.getNetworkInterfaces()
            while (interfaces != null && interfaces.hasMoreElements()) {
                val iface = interfaces.nextElement()
                if (!iface.isUp || iface.isLoopback) continue
                val addresses = iface.inetAddresses
                while (addresses.hasMoreElements()) {
                    val address = addresses.nextElement()
                    if (address is Inet4Address && !address.isLoopbackAddress) {
                        address.hostAddress?.let { if (!result.contains(it)) result.add(it) }
                    }
                }
            }
        } catch (e: Exception) {
            // Interface enumeration can fail while networks are switching.
        }
        return result
    }

    /**
     * Picks the address clients on the hotspot/LAN should connect to.
     * Classic Android hotspot gateways win, then any 192.168.x.x, then any
     * private address.
     */
    fun pickHotspotIp(): String {
        val candidates = localIpv4Addresses()
        val preferred = listOf("192.168.43.1", "192.168.42.129", "192.168.42.1", "192.168.49.1")
        for (ip in preferred) {
            if (candidates.contains(ip)) return ip
        }
        for (ip in candidates) {
            if (ip.startsWith("192.168.")) return ip
        }
        for (ip in candidates) {
            if (isPrivateIpv4(ip)) return ip
        }
        return "127.0.0.1"
    }

    companion object {
        /** RFC1918 / loopback / link-local IPv4 check. */
        fun isPrivateIpv4(ip: String): Boolean {
            val parts = ip.split(".")
            if (parts.size != 4) return false
            val numbers = IntArray(4)
            for (i in 0 until 4) {
                val value = parts[i].toIntOrNull() ?: return false
                if (value < 0 || value > 255) return false
                numbers[i] = value
            }
            if (numbers[0] == 10) return true
            if (numbers[0] == 127) return true
            if (numbers[0] == 192 && numbers[1] == 168) return true
            if (numbers[0] == 172 && numbers[1] in 16..31) return true
            if (numbers[0] == 169 && numbers[1] == 254) return true
            return false
        }
    }
}
