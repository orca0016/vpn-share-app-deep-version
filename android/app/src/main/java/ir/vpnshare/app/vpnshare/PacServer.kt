package ir.vpnshare.app.vpnshare

import java.io.BufferedInputStream
import java.io.Closeable
import java.io.IOException
import java.net.InetSocketAddress
import java.net.ServerSocket
import java.net.Socket
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Serves /proxy.pac over plain HTTP with the correct MIME type.
 * The generated script mirrors src/lib/pac.ts exactly.
 */
class PacServer(
    private val config: EngineConfig,
    private val host: String,
    private val listener: (String, String) -> Unit
) {

    private var server: ServerSocket? = null
    private val running = AtomicBoolean(false)

    @Throws(IOException::class)
    fun start() {
        val bindHost = if (IPV4_REGEX.matches(host)) host else "0.0.0.0"
        val socket = ServerSocket()
        socket.reuseAddress = true
        socket.bind(InetSocketAddress(bindHost, config.pacPort))
        server = socket
        running.set(true)
        Thread({ acceptLoop(socket) }, "vpnshare-pac-accept").start()
        listener("info", "PAC server listening on http://$host:${config.pacPort}/proxy.pac")
    }

    fun stop() {
        running.set(false)
        try {
            server?.close()
        } catch (e: Exception) {
            // already closed
        }
        server = null
    }

    private fun acceptLoop(serverSocket: ServerSocket) {
        while (running.get() && !serverSocket.isClosed) {
            val client: Socket
            try {
                client = serverSocket.accept()
            } catch (e: Exception) {
                if (!running.get()) break
                try {
                    Thread.sleep(120)
                } catch (interrupted: InterruptedException) {
                    break
                }
                continue
            }
            Thread({ handle(client) }, "vpnshare-pac-conn").start()
        }
    }

    private fun handle(client: Socket) {
        try {
            val address = client.inetAddress?.hostAddress ?: ""
            if (!NetworkBinder.isPrivateIpv4(address)) {
                listener("warn", "PAC request rejected from non-private address: $address")
                return
            }
            client.soTimeout = 5000
            val input = BufferedInputStream(client.getInputStream())
            val output = client.getOutputStream()

            val requestLine = readLine(input) ?: return
            // Drain the remaining request headers.
            while (true) {
                val line = readLine(input) ?: break
                if (line.isEmpty()) break
            }

            val parts = requestLine.split(" ")
            val method = parts.getOrElse(0) { "GET" }
            val rawTarget = parts.getOrElse(1) { "/" }
            val path = rawTarget.substringBefore('?')

            if (method != "GET" && method != "HEAD") {
                respond(output, method, 405, "Method Not Allowed", "text/plain; charset=utf-8", "Method Not Allowed")
                return
            }

            if (path == "/proxy.pac" || path == "/wpad.dat") {
                val body = buildPac(host, config.httpPort, config.socksPort)
                respond(output, method, 200, "OK", "application/x-ns-proxy-autoconfig", body)
                EngineState.requests.incrementAndGet()
            } else {
                respond(output, method, 404, "Not Found", "text/plain; charset=utf-8", "PAC file is served at /proxy.pac")
            }
        } catch (e: Exception) {
            // client aborted
        } finally {
            closeQuietly(client)
        }
    }

    private fun respond(output: java.io.OutputStream, method: String, code: Int, message: String, contentType: String, body: String) {
        val bytes = body.toByteArray(Charsets.UTF_8)
        val head = "HTTP/1.1 $code $message\r\n" +
            "Content-Type: $contentType\r\n" +
            "Content-Length: ${bytes.size}\r\n" +
            "Cache-Control: no-cache\r\n" +
            "Connection: close\r\n\r\n"
        output.write(head.toByteArray(Charsets.ISO_8859_1))
        if (method != "HEAD") output.write(bytes)
        output.flush()
    }

    private fun readLine(input: java.io.InputStream): String? {
        val buffer = StringBuilder()
        while (true) {
            val value = input.read()
            if (value < 0) return if (buffer.isEmpty()) null else buffer.toString()
            if (value == 10) return buffer.toString()
            if (value == 13) continue
            if (buffer.length > 4096) return null
            buffer.append(value.toChar())
        }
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

        /** Standard PAC: LAN destinations go direct, everything else via the phone. */
        fun buildPac(host: String, httpPort: Int, socksPort: Int): String {
            return "// VpnShare PAC — generated on device\n" +
                "// PAC cannot carry a username/password: if proxy auth is enabled,\n" +
                "// configure the proxy manually in the OS settings instead.\n" +
                "function FindProxyForURL(url, host) {\n" +
                "  if (\n" +
                "    isPlainHostName(host) ||\n" +
                "    shExpMatch(host, \"*.local\") ||\n" +
                "    isInNet(host, \"192.168.0.0\", \"255.255.0.0\") ||\n" +
                "    isInNet(host, \"10.0.0.0\", \"255.0.0.0\") ||\n" +
                "    isInNet(host, \"172.16.0.0\", \"255.240.0.0\") ||\n" +
                "    shExpMatch(host, \"127.0.0.1\") ||\n" +
                "    shExpMatch(host, \"localhost\")\n" +
                "  ) {\n" +
                "    return \"DIRECT\";\n" +
                "  }\n" +
                "  return \"SOCKS5 $host:$socksPort; HTTP $host:$httpPort; DIRECT\";\n" +
                "}\n"
        }
    }
}
