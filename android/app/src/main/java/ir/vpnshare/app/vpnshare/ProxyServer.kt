package ir.vpnshare.app.vpnshare

import android.util.Base64
import java.io.BufferedInputStream
import java.io.ByteArrayOutputStream
import java.io.Closeable
import java.io.IOException
import java.io.InputStream
import java.io.OutputStream
import java.net.InetSocketAddress
import java.net.ServerSocket
import java.net.Socket
import java.util.Collections
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Semaphore
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger

/**
 * Local HTTP + SOCKS5 proxy.
 *
 * Traffic leaves through:
 *  - the active VPN network (mode `shareVpn`), or
 *  - the configured upstream proxy (mode `manual`, HTTP or SOCKS5).
 *
 * Only private/loopback IPv4 clients are ever accepted, so the proxy can never
 * be reached from the public internet.
 */
class ProxyServer(
    private val config: EngineConfig,
    private val binder: NetworkBinder,
    private val listener: Listener
) {

    interface Listener {
        fun onLog(level: String, message: String)
    }

    private var httpServer: ServerSocket? = null
    private var socksServer: ServerSocket? = null
    private val running = AtomicBoolean(false)
    private val permits = Semaphore(if (config.maxConnections < 8) 8 else config.maxConnections)
    private val sockets: MutableSet<Socket> = Collections.newSetFromMap(ConcurrentHashMap<Socket, Boolean>())
    private val active = AtomicInteger(0)

    @Throws(IOException::class)
    fun start() {
        val rawHost = config.listenIp.trim()
        val bindHost = if (IPV4_REGEX.matches(rawHost)) rawHost else "0.0.0.0"

        val http = ServerSocket()
        http.reuseAddress = true
        http.bind(InetSocketAddress(bindHost, config.httpPort))

        val socks = ServerSocket()
        socks.reuseAddress = true
        socks.bind(InetSocketAddress(bindHost, config.socksPort))

        httpServer = http
        socksServer = socks
        running.set(true)

        Thread({ acceptLoop(http, false) }, "vpnshare-http-accept").start()
        Thread({ acceptLoop(socks, true) }, "vpnshare-socks-accept").start()

        listener.onLog("info", "HTTP proxy listening on $bindHost:${config.httpPort}")
        listener.onLog("info", "SOCKS5 proxy listening on $bindHost:${config.socksPort}")
    }

    fun stop() {
        running.set(false)
        closeQuietly(httpServer)
        closeQuietly(socksServer)
        httpServer = null
        socksServer = null
        for (socket in ArrayList(sockets)) {
            closeQuietly(socket)
        }
        sockets.clear()
        EngineState.activeConnections.set(0)
    }

    /* ------------------------------------------------------------------ */
    /* Accept loop                                                        */
    /* ------------------------------------------------------------------ */

    private fun acceptLoop(server: ServerSocket, socks: Boolean) {
        while (running.get() && !server.isClosed) {
            val client: Socket
            try {
                client = server.accept()
            } catch (e: Exception) {
                if (!running.get()) break
                try {
                    Thread.sleep(120)
                } catch (interrupted: InterruptedException) {
                    break
                }
                continue
            }
            dispatch(client, socks)
        }
    }

    private fun dispatch(client: Socket, socks: Boolean) {
        val remoteIp = client.inetAddress?.hostAddress ?: ""
        if (!NetworkBinder.isPrivateIpv4(remoteIp)) {
            listener.onLog("warn", "Rejected connection from non-private address: $remoteIp")
            closeQuietly(client)
            return
        }
        if (!permits.tryAcquire()) {
            listener.onLog("warn", "Connection limit (${config.maxConnections}) reached; refused $remoteIp")
            closeQuietly(client)
            return
        }

        active.incrementAndGet()
        EngineState.activeConnections.set(active.get().toLong())
        EngineState.totalConnections.incrementAndGet()
        sockets.add(client)

        Thread({
            try {
                client.soTimeout = config.timeoutMs
                if (socks) handleSocks(client) else handleHttp(client)
            } catch (e: Exception) {
                // Per-connection failures (client aborts, timeouts) are expected.
            } finally {
                sockets.remove(client)
                closeQuietly(client)
                active.decrementAndGet()
                EngineState.activeConnections.set(active.get().toLong())
                permits.release()
            }
        }, "vpnshare-conn").start()
    }

    /* ------------------------------------------------------------------ */
    /* HTTP proxy                                                         */
    /* ------------------------------------------------------------------ */

    private fun handleHttp(client: Socket) {
        val input = BufferedInputStream(client.getInputStream())
        val output = client.getOutputStream()
        val head = readHead(input) ?: return
        val lines = head.split("\r\n").filter { it.isNotEmpty() }
        if (lines.isEmpty()) return

        val parts = lines[0].split(" ")
        if (parts.size < 3) {
            writeSimpleResponse(output, 400, "Bad Request")
            return
        }
        val method = parts[0]
        val target = parts[1]

        if (config.authEnabled && !httpAuthOk(lines)) {
            writeSimpleResponse(
                output,
                407,
                "Proxy Authentication Required",
                "Proxy-Authenticate: Basic realm=\"VpnShare\"\r\n"
            )
            return
        }

        val isConnect = method.equals("CONNECT", ignoreCase = true)
        val hostPort = if (isConnect) parseHostPort(target) else parseAbsoluteUrl(target)
        if (hostPort == null) {
            writeSimpleResponse(output, 400, "Bad Request")
            return
        }
        val host = hostPort.first
        val port = hostPort.second
        EngineState.requests.incrementAndGet()

        try {
            if (config.hasUpstream && config.upstreamProtocol.equals("http", ignoreCase = true)) {
                forwardThroughHttpUpstream(client, input, output, lines, isConnect, host, port)
            } else if (isConnect) {
                val remote = connectDestination(host, port)
                output.write("HTTP/1.1 200 Connection Established\r\nProxy-Agent: VpnShare\r\n\r\n".toByteArray(Charsets.ISO_8859_1))
                output.flush()
                relay(client, input, output, remote, null, null)
            } else {
                val remote = connectDestination(host, port)
                val rewritten = rebuildHead(lines, absolute = false, upstreamAuth = null)
                relay(client, input, output, remote, null, rewritten.toByteArray(Charsets.ISO_8859_1))
            }
        } catch (e: Exception) {
            listener.onLog("warn", "HTTP relay to $host:$port failed: ${e.message ?: e.javaClass.simpleName}")
            try {
                writeSimpleResponse(output, 502, "Bad Gateway")
            } catch (ignored: Exception) {
                // client already gone
            }
        }
    }

    private fun forwardThroughHttpUpstream(
        client: Socket,
        input: InputStream,
        output: OutputStream,
        lines: List<String>,
        isConnect: Boolean,
        host: String,
        port: Int
    ) {
        val upstreamAuth = if (config.upstreamUsername.isNotEmpty()) {
            encodeBase64("${config.upstreamUsername}:${config.upstreamPassword}")
        } else {
            null
        }
        val remote = binder.openSocket(config.upstreamHost, config.upstreamPort, config.timeoutMs)
        try {
            val remoteOut = remote.getOutputStream()
            val remoteIn = BufferedInputStream(remote.getInputStream())

            if (isConnect) {
                val head = StringBuilder()
                head.append("CONNECT ").append(host).append(':').append(port).append(" HTTP/1.1\r\n")
                head.append("Host: ").append(host).append(':').append(port).append("\r\n")
                if (upstreamAuth != null) {
                    head.append("Proxy-Authorization: Basic ").append(upstreamAuth).append("\r\n")
                }
                head.append("\r\n")
                remoteOut.write(head.toString().toByteArray(Charsets.ISO_8859_1))
                remoteOut.flush()

                val responseHead = readHead(remoteIn)
                val status = responseHead?.split("\r\n")?.firstOrNull()?.split(" ")?.getOrNull(1) ?: ""
                if (status != "200") {
                    listener.onLog("warn", "Upstream HTTP proxy refused CONNECT (status $status)")
                    writeSimpleResponse(output, 502, "Bad Gateway")
                    closeQuietly(remote)
                    return
                }
                output.write("HTTP/1.1 200 Connection Established\r\nProxy-Agent: VpnShare\r\n\r\n".toByteArray(Charsets.ISO_8859_1))
                output.flush()
            } else {
                val rewritten = rebuildHead(lines, absolute = true, upstreamAuth = upstreamAuth)
                remoteOut.write(rewritten.toByteArray(Charsets.ISO_8859_1))
                remoteOut.flush()
            }

            remote.soTimeout = 0
            relay(client, input, output, remote, remoteIn, null)
        } finally {
            closeQuietly(remote)
        }
    }

    /** Rebuilds the request head: origin-form or absolute-form, connection: close. */
    private fun rebuildHead(lines: List<String>, absolute: Boolean, upstreamAuth: String?): String {
        val parts = lines[0].split(" ")
        val method = parts.getOrElse(0) { "GET" }
        val url = parts.getOrElse(1) { "/" }
        val version = parts.getOrElse(2) { "HTTP/1.1" }

        val builder = StringBuilder()
        val targetPath = if (absolute) url else originPath(url)
        builder.append(method).append(' ').append(targetPath).append(' ').append(version).append("\r\n")

        var hasHost = false
        for (index in 1 until lines.size) {
            val line = lines[index]
            val lower = line.lowercase()
            if (lower.startsWith("proxy-authorization:")) continue
            if (lower.startsWith("proxy-connection:")) continue
            if (lower.startsWith("connection:")) continue
            if (lower.startsWith("host:")) hasHost = true
            builder.append(line).append("\r\n")
        }
        if (!hasHost) {
            val parsed = if (absolute) parseAbsoluteUrl(url) else null
            if (parsed != null) {
                builder.append("Host: ").append(parsed.first)
                if (parsed.second != 80) builder.append(':').append(parsed.second)
                builder.append("\r\n")
            }
        }
        builder.append("Connection: close\r\n")
        if (upstreamAuth != null) {
            builder.append("Proxy-Authorization: Basic ").append(upstreamAuth).append("\r\n")
        }
        builder.append("\r\n")
        return builder.toString()
    }

    private fun httpAuthOk(lines: List<String>): Boolean {
        for (index in 1 until lines.size) {
            val line = lines[index]
            if (line.lowercase().startsWith("proxy-authorization:")) {
                val value = line.substring(line.indexOf(':') + 1).trim()
                if (!value.lowercase().startsWith("basic ")) return false
                val decoded = decodeBase64(value.substring(6).trim()) ?: return false
                return decoded == "${config.authUsername}:${config.authPassword}"
            }
        }
        return false
    }

    /* ------------------------------------------------------------------ */
    /* SOCKS5                                                             */
    /* ------------------------------------------------------------------ */

    private fun handleSocks(client: Socket) {
        val input = BufferedInputStream(client.getInputStream())
        val output = client.getOutputStream()

        val version = input.read()
        if (version != 5) return
        val methodCount = input.read()
        if (methodCount <= 0) return
        val methods = readExactly(input, methodCount) ?: return
        var offersUserPass = false
        var offersNoAuth = false
        for (method in methods) {
            val value = method.toInt() and 0xFF
            if (value == 0x02) offersUserPass = true
            if (value == 0x00) offersNoAuth = true
        }

        if (config.authEnabled) {
            if (!offersUserPass) {
                output.write(byteArrayOf(5, 0xFF.toByte()))
                output.flush()
                return
            }
            output.write(byteArrayOf(5, 0x02))
            output.flush()

            val authVersion = input.read()
            if (authVersion != 1) return
            val userLength = input.read()
            if (userLength < 0) return
            val userBytes = readExactly(input, userLength) ?: return
            val passLength = input.read()
            if (passLength < 0) return
            val passBytes = readExactly(input, passLength) ?: return
            val user = String(userBytes, Charsets.UTF_8)
            val pass = String(passBytes, Charsets.UTF_8)

            if (user != config.authUsername || pass != config.authPassword) {
                output.write(byteArrayOf(1, 1))
                output.flush()
                listener.onLog("warn", "SOCKS5 authentication failed for user '$user'")
                return
            }
            output.write(byteArrayOf(1, 0))
            output.flush()
        } else {
            if (!offersNoAuth) {
                output.write(byteArrayOf(5, 0xFF.toByte()))
                output.flush()
                return
            }
            output.write(byteArrayOf(5, 0x00))
            output.flush()
        }

        val requestVersion = input.read()
        if (requestVersion != 5) return
        val command = input.read()
        input.read() // reserved
        val addressType = input.read()

        val host: String
        when (addressType) {
            0x01 -> {
                val raw = readExactly(input, 4) ?: return
                host = (raw[0].toInt() and 0xFF).toString() + "." + (raw[1].toInt() and 0xFF) + "." +
                    (raw[2].toInt() and 0xFF) + "." + (raw[3].toInt() and 0xFF)
            }
            0x03 -> {
                val length = input.read()
                if (length < 0) return
                val raw = readExactly(input, length) ?: return
                host = String(raw, Charsets.US_ASCII)
            }
            0x04 -> {
                val raw = readExactly(input, 16) ?: return
                val parts = ArrayList<String>()
                for (index in 0 until 16 step 2) {
                    parts.add(Integer.toHexString(((raw[index].toInt() and 0xFF) shl 8) or (raw[index + 1].toInt() and 0xFF)))
                }
                host = parts.joinToString(":")
            }
            else -> {
                socksReply(output, 0x08)
                return
            }
        }

        val portBytes = readExactly(input, 2) ?: return
        val destPort = ((portBytes[0].toInt() and 0xFF) shl 8) or (portBytes[1].toInt() and 0xFF)

        if (command != 0x01) {
            // Only CONNECT is supported (BIND / UDP ASSOCIATE are rejected).
            socksReply(output, 0x07)
            return
        }
        if (host.isEmpty() || destPort <= 0) {
            socksReply(output, 0x01)
            return
        }

        EngineState.requests.incrementAndGet()
        val remote: Socket
        try {
            remote = connectDestination(host, destPort)
        } catch (e: Exception) {
            listener.onLog("warn", "SOCKS5 connect to $host:$destPort failed: ${e.message ?: e.javaClass.simpleName}")
            socksReply(output, 0x04)
            return
        }

        socksReply(output, 0x00)
        remote.soTimeout = 0
        relay(client, input, output, remote, null, null)
    }

    private fun socksReply(output: OutputStream, code: Int) {
        output.write(byteArrayOf(5, code.toByte(), 0, 1, 0, 0, 0, 0, 0, 0))
        output.flush()
    }

    /* ------------------------------------------------------------------ */
    /* Outgoing connections                                               */
    /* ------------------------------------------------------------------ */

    private fun connectDestination(host: String, port: Int): Socket {
        if (config.hasUpstream) {
            if (config.upstreamProtocol.equals("socks5", ignoreCase = true)) {
                return connectThroughSocks5Upstream(host, port)
            }
            // HTTP upstreams are handled per request in handleHttp().
        }
        // Share-VPN mode (or direct fallback): bind the socket to the active network.
        return binder.openSocket(host, port, config.timeoutMs)
    }

    /** SOCKS5 client handshake against the upstream proxy (remote DNS when possible). */
    private fun connectThroughSocks5Upstream(destHost: String, destPort: Int): Socket {
        val remote = binder.openSocket(config.upstreamHost, config.upstreamPort, config.timeoutMs)
        try {
            val output = remote.getOutputStream()
            val input = BufferedInputStream(remote.getInputStream())
            val needsAuth = config.upstreamUsername.isNotEmpty()

            if (needsAuth) {
                output.write(byteArrayOf(5, 2, 0, 2))
            } else {
                output.write(byteArrayOf(5, 1, 0))
            }
            output.flush()

            val greetingVersion = input.read()
            val chosenMethod = input.read()
            if (greetingVersion != 5) throw IOException("Invalid SOCKS5 upstream greeting")
            if (chosenMethod == 0x02) {
                val user = config.upstreamUsername.toByteArray(Charsets.UTF_8)
                val pass = config.upstreamPassword.toByteArray(Charsets.UTF_8)
                val authRequest = ByteArrayOutputStream()
                authRequest.write(1)
                authRequest.write(user.size)
                authRequest.write(user)
                authRequest.write(pass.size)
                authRequest.write(pass)
                output.write(authRequest.toByteArray())
                output.flush()

                val authVersion = input.read()
                val authStatus = input.read()
                if (authVersion != 1 || authStatus != 0) throw IOException("SOCKS5 upstream authentication failed")
            } else if (chosenMethod != 0x00) {
                throw IOException("SOCKS5 upstream rejected our authentication methods")
            }

            val request = ByteArrayOutputStream()
            request.write(5)
            request.write(1)
            request.write(0)

            val ipv4 = parseIpv4(destHost)
            if (ipv4 != null) {
                request.write(1)
                request.write(ipv4)
            } else {
                val hostBytes = destHost.toByteArray(Charsets.UTF_8)
                if (hostBytes.size > 255) throw IOException("Destination hostname too long")
                request.write(3)
                request.write(hostBytes.size)
                request.write(hostBytes)
            }
            request.write((destPort shr 8) and 0xFF)
            request.write(destPort and 0xFF)
            output.write(request.toByteArray())
            output.flush()

            val replyVersion = input.read()
            val replyCode = input.read()
            input.read() // reserved
            val addressType = input.read()
            if (replyVersion != 5 || replyCode != 0) throw IOException("SOCKS5 upstream connect failed (code $replyCode)")

            when (addressType) {
                0x01 -> skipBytes(input, 4)
                0x03 -> {
                    val length = input.read()
                    if (length > 0) skipBytes(input, length)
                }
                0x04 -> skipBytes(input, 16)
                else -> throw IOException("Unexpected SOCKS5 reply address type")
            }
            skipBytes(input, 2)
            remote.soTimeout = 0
            return remote
        } catch (e: Exception) {
            closeQuietly(remote)
            throw e
        }
    }

    /* ------------------------------------------------------------------ */
    /* Bidirectional relay                                                */
    /* ------------------------------------------------------------------ */

    private fun relay(
        client: Socket,
        clientIn: InputStream,
        clientOut: OutputStream,
        remote: Socket,
        remoteInOverride: InputStream?,
        prefix: ByteArray?
    ) {
        try {
            // Tunnels may idle for minutes (WebSockets, keep-alive); no read timeout.
            client.soTimeout = 0
            remote.soTimeout = 0
            val remoteOut = remote.getOutputStream()
            if (prefix != null) {
                remoteOut.write(prefix)
                remoteOut.flush()
            }
            val remoteIn = remoteInOverride ?: BufferedInputStream(remote.getInputStream())

            val upload = Thread({
                try {
                    pipe(clientIn, remoteOut, upstream = true)
                } catch (e: Exception) {
                    // client went away
                } finally {
                    try {
                        remote.shutdownOutput()
                    } catch (ignored: Exception) {
                    }
                }
            }, "vpnshare-relay-up")

            val download = Thread({
                try {
                    pipe(remoteIn, clientOut, upstream = false)
                } catch (e: Exception) {
                    // destination went away
                } finally {
                    try {
                        client.shutdownOutput()
                    } catch (ignored: Exception) {
                    }
                }
            }, "vpnshare-relay-down")

            upload.start()
            download.start()
            download.join()
            upload.join(2000)
        } catch (e: Exception) {
            // connection setup failed
        } finally {
            closeQuietly(remote)
        }
    }

    private fun pipe(input: InputStream, output: OutputStream, upstream: Boolean) {
        val buffer = ByteArray(16 * 1024)
        while (true) {
            val read = input.read(buffer)
            if (read < 0) break
            if (read == 0) continue
            output.write(buffer, 0, read)
            output.flush()
            if (upstream) {
                EngineState.bytesUp.addAndGet(read.toLong())
            } else {
                EngineState.bytesDown.addAndGet(read.toLong())
            }
        }
    }

    /* ------------------------------------------------------------------ */
    /* Helpers                                                            */
    /* ------------------------------------------------------------------ */

    /** Reads an HTTP head (up to CRLFCRLF) without consuming the body. */
    private fun readHead(input: InputStream): String? {
        val buffer = ByteArrayOutputStream()
        var matched = 0
        while (true) {
            val value = input.read()
            if (value < 0) return null
            buffer.write(value)
            if (value == 13) {
                matched = if (matched == 0 || matched == 2) matched + 1 else 0
            } else if (value == 10) {
                matched = if (matched == 1 || matched == 3) matched + 1 else 0
            } else {
                matched = 0
            }
            if (matched == 4) break
            if (buffer.size() > 65536) return null
        }
        return String(buffer.toByteArray(), Charsets.ISO_8859_1)
    }

    private fun readExactly(input: InputStream, count: Int): ByteArray? {
        val data = ByteArray(count)
        var offset = 0
        while (offset < count) {
            val read = input.read(data, offset, count - offset)
            if (read < 0) return null
            offset += read
        }
        return data
    }

    private fun skipBytes(input: InputStream, count: Int) {
        var remaining = count
        while (remaining > 0) {
            if (input.read() < 0) return
            remaining -= 1
        }
    }

    private fun parseHostPort(value: String): Pair<String, Int>? {
        val separator = value.lastIndexOf(':')
        if (separator <= 0) return null
        val host = value.substring(0, separator).trim('[', ']')
        val port = value.substring(separator + 1).trim().toIntOrNull() ?: return null
        if (host.isEmpty() || port <= 0 || port > 65535) return null
        return Pair(host, port)
    }

    private fun parseAbsoluteUrl(value: String): Pair<String, Int>? {
        val schemeEnd = value.indexOf("://")
        val rest = if (schemeEnd >= 0) value.substring(schemeEnd + 3) else value
        val slash = rest.indexOf('/')
        val authority = (if (slash >= 0) rest.substring(0, slash) else rest).substringAfterLast('@')
        if (authority.isEmpty()) return null
        return if (authority.contains(':')) parseHostPort(authority) else Pair(authority, 80)
    }

    private fun originPath(url: String): String {
        val schemeEnd = url.indexOf("://")
        if (schemeEnd < 0) return if (url.startsWith("/")) url else "/$url"
        val rest = url.substring(schemeEnd + 3)
        val slash = rest.indexOf('/')
        return if (slash >= 0) rest.substring(slash) else "/"
    }

    private fun parseIpv4(host: String): ByteArray? {
        val parts = host.split(".")
        if (parts.size != 4) return null
        val bytes = ByteArray(4)
        for (index in 0 until 4) {
            val value = parts[index].toIntOrNull() ?: return null
            if (value < 0 || value > 255) return null
            bytes[index] = value.toByte()
        }
        return bytes
    }

    private fun encodeBase64(value: String): String =
        Base64.encodeToString(value.toByteArray(Charsets.UTF_8), Base64.NO_WRAP)

    private fun decodeBase64(value: String): String? {
        return try {
            String(Base64.decode(value, Base64.DEFAULT), Charsets.UTF_8)
        } catch (e: Exception) {
            null
        }
    }

    private fun writeSimpleResponse(output: OutputStream, code: Int, message: String, extraHeaders: String = "") {
        val body = "<html><body><h3>$code $message</h3><p>VpnShare</p></body></html>"
        val bodyBytes = body.toByteArray(Charsets.UTF_8)
        val head = "HTTP/1.1 $code $message\r\n" +
            "Content-Type: text/html; charset=utf-8\r\n" +
            "Content-Length: ${bodyBytes.size}\r\n" +
            "Connection: close\r\n" +
            extraHeaders +
            "\r\n"
        output.write(head.toByteArray(Charsets.ISO_8859_1))
        output.write(bodyBytes)
        output.flush()
    }

    private fun closeQuietly(closeable: Closeable?) {
        if (closeable == null) return
        try {
            closeable.close()
        } catch (e: Exception) {
            // already closed
        }
    }

    companion object {
        private val IPV4_REGEX = Regex("^\\d{1,3}(\\.\\d{1,3}){3}$")
    }
}
